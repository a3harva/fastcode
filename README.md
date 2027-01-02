# fastcode

A local file editor written in [Blood](https://github.com/anomalyco/blood), styled after [px0](https://github.com/px0-ai/px0).
Run `fastcode .` and a browser tab opens on the folder.

fastcode itself uses about 5–15 MB of memory; almost everything else is the language server,
and that grows with the project. With ty, fastcode plus its language server used 75 MB on a
178-file Python project, against 496 MB with basedpyright; with TypeScript 7's native server,
151 MB on a 268-file TypeScript project, against 532–551 MB with the tsserver-based servers.
See [Memory](#memory) for how this was measured.

- **Markdown** is edited rendered, like a document. Blocks you don't touch are written back
  byte for byte; only edited blocks are turned back into Markdown.
- **Code** opens in a CodeMirror 6 editor: syntax highlighting for 40+ languages, folding
  (gutter arrows, Ctrl+Shift+[ / ], Ctrl+K Ctrl+0 / Ctrl+K Ctrl+J for all), bracket matching,
  multiple cursors. Just click and type, as in VS Code: there is no edit mode, and changes save
  themselves (see Saving below).
- **Python** gets VS Code's language features through [ty](https://github.com/astral-sh/ty)
  (Astral's Rust type checker; basedpyright or pyright as a fallback), which fastcode starts
  and talks to itself. **Setup and usage: [docs/python.md](docs/python.md).**
  - go to definition (F12, Ctrl+click), into other files and installed packages (opened
    read-only), with Alt+← / Alt+→ back and forward
  - find all references (Shift+F12), outline and breadcrumbs (Ctrl+Shift+O), project symbols (Ctrl+T)
  - hover types and docstrings, signature help, highlights of the symbol under the cursor,
    inlay type hints (toggle in the language server menu)
  - errors and warnings as squiggles, a Problems panel (Ctrl+Shift+M), F8 for the next one
  - autocomplete with auto-imports (Ctrl+Space), rename across files (F2, Shift+Enter to
    preview), quick fixes (Ctrl+.), organize imports (Shift+Alt+O)
  - formatting with ruff or black (Shift+Alt+F), optional format on save
  - Python environments found the way VS Code finds them: `$VIRTUAL_ENV`, `.venv`/`venv`,
    Poetry, Pipenv, pyenv, conda, uv, system Python. The status bar shows the interpreter;
    click it to switch.
- **TypeScript and JavaScript** (`.ts` `.tsx` `.mts` `.cts` `.js` `.jsx` `.mjs` `.cjs`) get
  the same features through TypeScript 7's native language server (`tsc --lsp`, from
  `npm install -g typescript`; tsgo, vtsls or typescript-language-server as fallbacks), with
  formatting and organize imports from the server. It was the fastest and lightest of the four
  measured. **Setup, usage and the numbers: [docs/typescript.md](docs/typescript.md).** Each
  language's server starts when its first file opens, so a project with both runs both.
- **Go to file** (Ctrl+P) and **search in files** (Ctrl+Shift+F), both following `.gitignore`
  and fast on 100,000-file projects: a few milliseconds per keystroke in Ctrl+P, and search
  through `rg` when it is installed (with a built-in fallback). How it works and the numbers:
  [docs/search.md](docs/search.md).
- **Git**: the tree marks changed files (`M`, `A`, `D`, `U`), the gutter marks changed lines,
  and **Diff** (Ctrl+D) shows the file against `HEAD`, side by side or unified (Blood's `git` package).
- **PR view** (the PR button, or Ctrl+Shift+R): every file your branch changed since it left a
  base branch such as `develop` (`git diff develop...HEAD`), stacked for skimming, with the
  commits, line counts, and Viewed checkboxes that remember what you've read. Branches are
  picked from a search box (fuzzy, or type any ref), and **Fetch** (top right) runs
  `git fetch --all --prune` so remote branches are current. J/K step between
  files, `[`/`]` between hunks, V marks the current file viewed.
- **Agents view** (the Agents button, or Ctrl+Shift+A): the AI coding agents (pi, Claude Code,
  Codex, aider, opencode, Gemini CLI) running in tmux in this folder or any git worktree of the
  same repository. A card per agent shows whether it is working or done (agents can
  report it themselves with `fastcode agent working|done "note"`), its note or last line, and its worktree and branch (+N commits vs main). Clicking a card shows the
  agent's real tmux session in the centre, exactly as it looks in your own terminal, and you can
  type into it. The eye marks an agent completed (tmux is not touched); the x kills its tmux
  session after a confirm. See [Agents](#agents) and [docs/agents.md](docs/agents.md).
- **Files**: New file (the + button), and **Delete** from the right-click menu in the tree or
  the Del key on the selected file or folder. Deleted files go to the system Trash
  (`~/.local/share/Trash`, the same one your file manager uses), so they can be restored.
- **Terminal** (Ctrl+`, or Terminal in the status bar; Ctrl+Shift+` for another): your `$SHELL`
  in xterm.js (WebGL), talking over a WebSocket straight to the shell's pty on a dedicated
  thread, not through the editor's HTTP server. Shells survive a page reload and reattach with
  their scrollback. Full-screen programs work: vim, less, top, tmux, python, and agent CLIs
  such as Claude Code and pi. Heavy output is sent in large batches and throttled to what the
  page has drawn, so Ctrl+C stays instant during a flood.
- **CSV/TSV** open as an editable grid. Images, PDFs, audio and video open in a viewer.
- **Themes and customisation** without rebuilding: built-in GitHub Dark, Tokyo Night,
  Catppuccin Mocha and Paper, plus your own themes, fonts and CSS in `~/.config/fastcode`,
  applied live. Ask an AI agent in fastcode's terminal ("add a Gruvbox theme", "make the
  sidebar darker"); it finds the instructions with `fastcode guide`. See [Customising](#customising).

```
fastcode [PATH] [--port N] [--no-open]
fastcode guide | config | theme list|set|new|show|check|vars
fastcode agent working|done [NOTE] | agent hooks
```

## Saving

Autosave is on by default and works like VS Code's `"files.autoSave": "afterDelay"`: a file is
saved 1 second after you stop typing, and straight away when you switch tabs, switch to another
window, or close the page. The tab dot and the status bar show Edited, Saving… and Saved. Click
**Autosave** in the status bar to turn it off; then Ctrl+S saves, and the browser warns before
closing with unsaved changes. If the file changed on disk meanwhile, nothing is overwritten: a
banner offers Reload or Keep mine.

## Customising

fastcode reads themes and settings from a config folder, `$FASTCODE_CONFIG_DIR`, else
`$XDG_CONFIG_HOME/fastcode`, else `~/.config/fastcode`. Nothing needs rebuilding, and open
pages pick up changes within 2 seconds.

| File | Purpose |
|---|---|
| `settings.json` | `{"theme": "gruvbox-dark", "fontFamily": "\"Fira Code\", monospace", "fontSize": 14}`, plus an optional `"terminal"` section (font, colours, a Windows Terminal scheme) |
| `themes/<id>.json` | your themes: `name`, `type` (dark/light), `extends` (optional), `colors`, `terminal` |
| `custom.css` | any other CSS, applied last |
| `AGENTS.md` | instructions for AI agents, written by fastcode on start |
| `agents.json` | agents marked completed in the Agents view |

```
fastcode theme list                         # * marks the selected theme
fastcode theme set catppuccin-mocha         # same as picking it with the palette button
fastcode theme new gruvbox-dark --from github-dark   # a complete theme file to edit
fastcode theme check                        # one line per problem; exit 1 if any
fastcode theme vars                         # every colour, and what it paints
```

A theme can extend another and list only what changes:
`{"name": "Darker", "extends": "github-dark", "colors": {"bg2": "#000000"}}`.

**With an AI agent.** Ask Claude Code, pi, Codex or similar to "change fastcode's theme to
Gruvbox" or "make the sidebar darker". The agent is pointed to the instructions from
`fastcode --help`, `fastcode guide`, the `AGENTS.md` in the config folder, and the
`FASTCODE_CONFIG_DIR`, `FASTCODE_GUIDE` and `FASTCODE_BIN` variables that fastcode's terminal
sets. The full reference, with every colour, is [docs/customize.md](docs/customize.md).

## Agents

The Agents view manages AI coding agents that run in tmux. It lists every tmux pane whose
folder is the project or one of its git worktrees (`git worktree list`) and that runs an agent:
`pi`, `claude`, `codex`, `aider`, `opencode` or `gemini`, directly, as a child of the pane's
shell, or as the script `node`/`python` runs. Agents in other folders are not shown.

```
tmux new -s search-perf -c ~/src/app-wt/search pi      # shows up as "search-perf"
tmux set -t search-perf @fastcode_name "File search"   # optional: a nicer card name
```

- **Cards** (right): two states, *working* and *done*. Agents report theirs with
  `fastcode agent working "note"` / `fastcode agent done "note"` (pane options on their own tmux
  pane; `fastcode agent hooks` prints Claude Code and pi hooks that do it automatically).
  Without a report, the screen decides (a busy marker or recent output means working). The
  card shows the note, or the last meaningful line of the pane, and worktree and branch chips.
  Cards stay put: oldest session first, new agents at the bottom, never reordered by status or
  output. The view polls every 2 seconds, only while it is open. An agent whose session ends
  stays as done, marked "session ended", until dismissed.
- **Terminal** (centre): the real tmux session in xterm.js, with the agent's own UI and your
  tmux status bar, filling the whole centre. tmux sizes the window to whichever terminal you
  used last (`window-size latest`): fastcode here, your own terminal when you type there.
  Leaving the view only detaches.
- **Eye**: marks the agent completed and moves it to **Completed agents** at the bottom
  (collapsed). Stored in `agents.json` in the config folder, per session name and creation time.
  The eye in the Completed list brings it back.
- **x**: after a confirm that names the session, `tmux kill-session`. Its worktree and branch
  are kept. Killing the session fastcode runs in, or one another terminal is showing, needs a
  second "Kill anyway".

Keys in the view: ↑/↓ (or J/K) pick a card, Enter focuses its terminal, Ctrl+Shift+A goes back
to the code. Details, the status rules and the tmux sizing choice: [docs/agents.md](docs/agents.md).

## Keys

| Keys | Action |
|---|---|
| Ctrl+P | Go to file |
| Ctrl+F / Ctrl+G | Find in file / go to line |
| Ctrl+E | Back to the code editor from a preview or diff |
| Right-click, Del | File menu in the tree; move the selected file or folder to the Trash |
| Ctrl+S | Save now (also runs format on save, if on) |
| Ctrl+D | Diff against HEAD |
| Alt+M | Markdown preview / source |
| Alt+Z, Alt+W | Wrap, close tab |
| Alt+← / Alt+→ | Back / forward after a jump when the cursor is in code and there is jump history; otherwise previous / next tab |
| `[` `]` | Previous / next hunk in a diff |
| Ctrl+Shift+R | PR view on/off |
| Ctrl+Shift+A | Agents view on/off; ↑/↓ pick an agent there |
| F12 / Ctrl+click, Shift+F12 | Go to definition, find references (Python, TypeScript, JavaScript) |
| Ctrl+Shift+O, Ctrl+P then `#` | Symbol in file, symbol in project (Ctrl+T too, where the browser allows it) |
| F2, Ctrl+., Ctrl+Space | Rename, quick fix, autocomplete |
| Shift+Alt+F, Shift+Alt+O | Format, organize imports |
| Ctrl+Shift+M, F8 | Problems panel, next problem |
| Ctrl+Shift+F | Search in files |
| Ctrl+` / Ctrl+Shift+` | Show or hide the terminal / open another |
| Ctrl+Shift+[ / ] | Fold / unfold |
| J / K, V | PR view: next / previous file, mark viewed |

## Layout

| File | Contents |
|---|---|
| `main.blood` | Command line, port, browser launch |
| `customize.blood` | The config folder: settings, user themes (parsing, validation, `extends`), CSS for the page |
| `customize_cli.blood` | `fastcode guide`, `fastcode config`, `fastcode theme ...` and the generated `AGENTS.md` |
| `server.blood` | HTTP routes (`http` package), file access, session token |
| `doc.blood` | Splits Markdown into top-level blocks with exact byte ranges (`md` package) |
| `highlight.blood` | Per-line highlighting into px0's token classes (`syntax` package) |
| `gitview.blood` | Status and file diffs against `HEAD` (`git` package) |
| `pr.blood` | Branch list, merge base, and branch-against-base diffs for the PR view |
| `term.blood` | The terminal server: one epoll loop on its own thread, WebSocket ↔ pty, flow control |
| `web/src/term.js` | The terminal UI (xterm.js), bundled to `ui/term.bundle.js` and loaded on first use |
| `lsp.blood` | Starts one language server per language under a pty and relays its messages: Python (ty, basedpyright, pyright) and TypeScript/JavaScript (tsc 7, tsgo, vtsls, typescript-language-server) |
| `pyenv.blood` | Finds Python environments; runs ruff or black |
| `web/src/editor.js` | The code editor (CodeMirror 6 + its LSP client), bundled to `ui/editor.bundle.js` |
| `ui/index.html` | The whole browser UI |
| `assets.blood` | Generated from `ui/index.html` and the editor bundle by `tools/embed.sh` |

## Memory

Proportional set size (PSS) in MB, measured on Linux before the integrated terminal was added.
**The browser tab is not included.** No comparison with other editors was measured.

fastcode and its language server, 178-file Python project, 2 files open, after using hover,
references, completion and symbol search:

| Language server | fastcode + server |
|---|---|
| ty (default) | 75 |
| basedpyright | 496 |

Day-to-day use with ty, sampled twice a second for 50 seconds:

| Project | Low | Peak | fastcode alone |
|---|---|---|---|
| 178 Python files, active editing | 65 | 157 | 7–10 |
| 471 Python files, loaded but idle | 386 | 387 | 14.5 |

Language servers alone, same requests, 178-file project, no virtual environment, one run
each:

| Server | 2 files open | After use |
|---|---|---|
| ty 1.5.0 | 70 | 128 |
| Zuban 0.11.2 | 48 | 118 |
| Pyrefly 1.5.3 | 237 | 238 |
| basedpyright 1.40.3 | 355 | 494 |

fastcode and its TypeScript server, the `src` folder of an open-source TypeScript web framework
(268 files, 87,000 lines, no `node_modules`), 2 files open, after the same requests. Server-only
numbers and timings are in [docs/typescript.md](docs/typescript.md#2-why-typescript-7-the-numbers).

| Language server | fastcode + server |
|---|---|
| tsc 7.1.2 `--lsp` (default) | 151 |
| tsgo 7.0.0-dev | 200 |
| typescript-language-server 6.1.0 | 532 |
| vtsls 0.3.0 | 551 |

## Build and test

```
./build.sh            # bundle the editor (if web/node_modules exists), embed the UI, build ./fastcode
./build.sh install    # also copy it to ~/.local/bin
blood test            # Blood unit tests
tests/e2e/run.sh      # browser tests (Node + headless Chromium)
tests/e2e/lsp-run.sh [ty|basedpyright-langserver|pyright-langserver]
                      # Python language feature tests (also needs uv, the server, ruff)
tests/e2e/tslsp-run.sh [tsc|tsgo|vtsls|typescript-language-server]
                      # TypeScript/JavaScript language feature tests (needs the server)
tests/e2e/term-run.sh # terminal tests: vim, less, top, tmux, python, claude, pi when installed
tests/e2e/customize-run.sh  # user themes, settings and live reload from a temporary config folder
tests/e2e/agents-run.sh     # Agents view, with fake agents on a private tmux server (needs tmux)
tools/search-bench.sh FOLDER [BINARY]  # time Ctrl+P and search in files on a project (docs/search.md)
(cd web && npm install)   # only to change the editor bundle
```

Python features need a language server (`uv tool install ty`, or basedpyright / pyright);
formatting needs `ruff` or `black`, and organize imports with ty needs `ruff`. See [docs/python.md](docs/python.md).
TypeScript and JavaScript features need `npm install -g typescript` (version 7 or later) or
another server from [docs/typescript.md](docs/typescript.md).

The server listens on 127.0.0.1 only, every API call needs the random token printed in the
URL, and paths can't leave the folder you opened. The terminal's WebSocket port is also
127.0.0.1 only and needs the same token, and it only accepts connections from the editor's own
page (checked with the `Origin` header), so other websites can't open a shell. An agent
terminal (`tmux=<session>`) only attaches to a session name made of letters, digits, `-` and
`_` that `tmux list-sessions` lists; nothing from the URL is ever run as a command. The x only
kills sessions that are agents of the opened folder.

## License

MIT, see [LICENSE](LICENSE). The look and colour themes follow [px0](https://github.com/px0-ai/px0) (MIT, Copyright (c) 2026 Arpit Bhayani).
