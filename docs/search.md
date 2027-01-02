# Quick open and search in files

How fastcode finds files (Ctrl+P) and text (Ctrl+Shift+F), and what that costs on large
projects. The code is in `search.blood` (server) and `findFiles`, `pathScore`, `drawPalette`
and `runSearch` in `ui/index.html`.

## How it works

**The file list.** In a git work tree the list comes from `git ls-files`: tracked files, plus
untracked files that `.gitignore` does not exclude. Deleted files are dropped, and untracked
files inside dependency and build folders (`node_modules`, `.venv`, `target`, `dist`, `build`,
…) are skipped even when nothing ignores them. Outside git, fastcode walks the folder and
skips those folders. Up to 200,000 files are listed.

The page fetches the list about 1.5 s after it loads, in git projects, so the first Ctrl+P
doesn't wait for it. It fetches it again in the background when Ctrl+P opens and the list is
more than 30 s old (files made in the terminal, or by an agent, show up), and at once after
the refresh button, a new file or a delete.

**Quick open.** Filtering happens in the page:

- Each path is scored without building any HTML. The scorer finds the query's characters in
  order, then walks back from the last one so the matches sit as close together as they can.
  It rewards runs of consecutive characters, the start of a path segment or word (after `/`,
  `_`, `-`, `.`, space), camelCase humps, matches in the file name, and the whole query
  appearing in the file name (most of all at its start). It takes points off for gaps, long
  paths and deep folders.
- While you keep typing, only the previous query's matches are scored again.
- Only the best 200 are kept (a heap), and only about 40 rows are drawn. More are drawn when
  you scroll or arrow down to them. Laying out 200 rows cost more than finding them.
- The matched characters are shown in bold, split at the path's last `/`. This fixed
  rows that used to show as `b>Kconfig<`.

**Search in files.** This search ignores case and looks for the text as typed (no regular
expressions).

- When `rg` (ripgrep) is on the `PATH`, fastcode runs it with `--fixed-strings
  --ignore-case --hidden`. It reads rg's output as it arrives and stops rg after 2,000 hits.
  rg follows `.gitignore`. Dependency and cache folders are skipped everywhere, and `build`
  and `dist` are skipped outside git only.
- Without rg, the built-in search reads each listed file (skipping files over 2 MB before
  reading them, and binary files). It compares the query's first two bytes at 32 positions at
  a time, folding ASCII case. Only files that match are split into lines.
- `/api/search?mode=builtin` forces the built-in search, for tests and benchmarks.
- Hits come back sorted by path and line. A long line is cut to 240 bytes around the match.
- The panel waits 80 ms after a keystroke (it used to wait 200 ms). A newer query cancels
  the request still in flight. The first 100 hits are drawn at once, and the rest follow in
  chunks, so typing stays responsive.

## Numbers

Measured with `tools/search-bench.sh FOLDER [BINARY]`. The machine was a 12-CPU Linux machine
(WSL2), with the files already in the page cache. Two shallow clones of open-source
repositories were used:

- **Large:** a C kernel, 98,477 tracked files, 1.9 GB.
- **Medium:** a TypeScript editor, 21,778 files, 433 MB, no `node_modules`.

"Keystroke" means typing the query one character at a time. Each step is timed from the input
event to the updated list, median over 3 rounds. Search times are the HTTP round trip
(median of 3). "Panel" adds drawing the results in the page.

### Large project (98,477 files)

| | before | after | px0 0.1.22 |
|---|---|---|---|
| Files listed | 50,092 (**cut at 50,000**) | 98,477 | 98,111 |
| `/api/files` | 77–106 ms, 1.9 MB | 310–430 ms, 4.1 MB (fetched while idle) | index built at start, 257 ms |
| Ctrl+P, first list | 90–140 ms | **6–13 ms** (list already fetched); 370–400 ms with no list | — |
| Keystroke `kconfig` | 101–125 ms (max 180) | **3–5 ms** (max 30) | 4.0 ms* |
| Keystroke `drivers/net/eth` | 109–126 ms | **5–6 ms** | 3.1 ms* |
| Keystroke `mainc` | 101–114 ms | **8–10 ms** | 4.0 ms* |
| Keystroke, no match | 95–127 ms | **2 ms** | 3.6 ms* |
| Search `main` (2,000+ hits) | 44 ms | **13–15 ms** | 22 ms |
| Search `copyright` | 110–120 ms | **21 ms** | 21 ms |
| Search `static int` | 56 ms | **16 ms** | 40 ms |
| Search, no match | 380–420 ms (half the files) | **110 ms** (all files) | 2,300–3,500 ms |
| Panel `copyright`: first hits / all | 153–183 ms | **35 ms** / 91 ms | — |
| Panel, no match | 363–413 ms | **137 ms** | — |
| Built-in search (no rg), no match | 380–420 ms (the only search; half the files) | 770–900 ms (all files) | — |

### Medium project (21,778 files)

| | before | after | px0 0.1.22 |
|---|---|---|---|
| Ctrl+P, first list | 96–109 ms | **12 ms** (list already fetched); 155–173 ms with no list | index built at start, 556 ms |
| Keystroke `kconfig` | 78 ms (max 164) | **5 ms** | 4.2 ms* |
| Keystroke `mainc` | 112 ms | **5–8 ms** | 3.3 ms* |
| Search `main` | 89 ms | **22–24 ms** | 14 ms |
| Search `static int` (21 hits) | 231 ms | **43–46 ms** | 55 ms |
| Search, no match | 172–191 ms | **40–44 ms** | 34 ms |
| Panel `main`: first hits / all | 178 ms | **33–41 ms** / 150 ms | — |
| Built-in search (no rg), no match | 182 ms (the only search) | 184 ms | — |

\* px0 ranks files on its server. Its numbers are the HTTP round trip for the best 120 and
leave out drawing them in the page. fastcode's numbers include drawing. The top result was
the same as px0's for every query above. px0 stops a search at its own result limit (247–875
hits here), where fastcode stops at 2,000.

### Where the time went before

1. **Quick open scored and built HTML for every path on every keystroke, then sorted them
   all.** This cost about 100 ms per keystroke at 50,000 paths. Now fastcode scores the
   paths without HTML, rescans only the earlier matches, keeps the top results in a heap and
   draws about 40 rows.
2. **The file list stopped at 50,000 files.** On the large project, half the files could not be
   found at all, and search in files only searched that half.
3. **Search in files lowercased every file, twice, one query at a time, on one thread.** rg
   does the same work in parallel and stops as soon as it has 2,000 hits.
4. **Drawing 2,000 hits took 60–100 ms before anything showed.** The first 100 are drawn first
   now.
5. **The panel waited 200 ms** before searching, and it never cancelled a request that a newer
   query had replaced.

### Left open

- The file list costs 0.3–0.4 s on a 100,000-file git project, mostly `git ls-files` scanning
  for untracked files. The server answers one request at a time, so a request made during
  that time waits. The list is fetched while idle to hide this. An index kept up to date in
  the background, on its own thread, would remove the cost.
- Without rg, the built-in search runs on one thread (about 0.8 s over 1.9 GB).
- There are no regular expressions, case or whole-word options, recency boost, or
  `files.exclude` setting yet (see `docs/px0-parity.md`, section D).
