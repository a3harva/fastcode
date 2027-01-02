# px0 feature parity: what fastcode has, lacks, or does differently

fastcode is "styled after px0". This document lists every px0 feature we could find and
compares each one with fastcode as it is today.

| | Version compared | How it was checked |
|---|---|---|
| **px0** | v0.1.22 (2027-01-01), commit [`ba27239`][p-repo] | Read the repo (README, `docs/features/*`, `docs/internals/*`, Go and JS sources, settings schema, palette command list, keyboard handler), [changelog][w-changelog] v0.1.0 to v0.1.22, all 288 issues and PRs, the website, docs site, blog and third-party write-ups. Downloaded the checksum-verified `linux-amd64` release and ran it headless (`-no-telemetry -no-update -no-agent`) on its own repo, with Playwright screenshots of the overview, editor and settings. |
| **fastcode** | `main` at `aca8193` (includes the self-customisation work: config folder, user themes, `fastcode guide/config/theme`) | Read `README.md`, `docs/python.md`, `docs/customize.md`, `ui/index.html`, `web/src/*.js`, every `*.blood` source and `tests/e2e`. Every claim cites a file and line at that commit. |

Status key: ✅ fastcode has it · 🟡 partial or done differently · ❌ missing.
Effort: **S** about a day or less · **M** a few days · **L** a week or more.
"Unverified" means we could not confirm a claim from code or by running px0.

---

## 1. The short version

px0 and fastcode start from opposite ends:

- **px0 is a reading and review tool** for code written by AI agents. It has a custom
  virtualized read-only viewer, a minimal "quick edit" textarea (`Ctrl+E`), and it hands
  real edits to a coding-agent CLI (Claude Code, Codex, Aider, and others). Its newest
  features (v0.1.22) are AI-generated overviews, change walkthroughs and execution-flow
  diagrams, plus full pull-request review against GitHub, GitLab, Gitea/Forgejo and
  Bitbucket.
- **fastcode is a real editor.** It has CodeMirror 6 with autosave, rendered Markdown you
  can edit, an editable CSV grid, a deep Python language server integration, and an
  integrated terminal. It has no AI features and no forge (GitHub etc.) integration, and
  it does only read-only git.

So most of px0's gaps in fastcode fall into four groups:
1. AI and agent features
2. Writing to git (stage, commit, push) and PR/forge review
3. Settings UI and discoverability (a settings modal, 14 built-in themes, a command
   palette, Vim mode). fastcode now has a file-based config folder with user themes, fonts
   and custom CSS (`docs/customize.md`), but no in-app settings screen and only three
   settings keys
4. Breadth: 11 language servers and ~280 highlighted languages, against Python-only LSP
   and ~40 languages

Going the other way, fastcode has a lot px0 lacks: a real code editor, Markdown and CSV
editing, a terminal, deep Python tooling, folding, multi-cursor, PDF/audio/video viewers,
delete to Trash, a session token, a local branch-vs-base review, and customisation
without a rebuild (user themes that extend built-in ones, fonts, custom CSS, applied live,
with a `fastcode guide` written for AI agents). px0's own issue tracker requests many of
these (see §17).

### 1.1 Summary by area

| # | Area | ✅ | 🟡 | ❌ | Total |
|---|---|---:|---:|---:|---:|
| A | Code understanding (AI overview, walkthroughs, flows) | 0 | 1 | 11 | 12 |
| B | Coding-agent integration and threads | 0 | 1 | 10 | 11 |
| C | Selection actions and copy helpers | 0 | 4 | 4 | 8 |
| D | Navigation and search | 4 | 7 | 9 | 20 |
| E | Language intelligence (LSP) | 6 | 4 | 3 | 13 |
| F | Editor and code viewer | 6 | 3 | 7 | 16 |
| G | Markdown | 3 | 2 | 7 | 12 |
| H | CSV/TSV table view | 2 | 2 | 2 | 6 |
| I | Image viewer | 2 | 1 | 3 | 6 |
| J | File explorer, tabs and layout | 7 | 5 | 7 | 19 |
| K | Git | 7 | 3 | 13 | 23 |
| L | Pull-request review and forges | 1 | 1 | 14 | 16 |
| M | Multi-workspace workbench | 0 | 1 | 6 | 7 |
| N | Settings, themes, help and discoverability | 1 | 3 | 5 | 9 |
| O | Status bar and metrics | 2 | 1 | 1 | 4 |
| P | Server, remote access and security | 2 | 3 | 4 | 9 |
| Q | CLI, packaging, install and platforms | 1 | 4 | 6 | 11 |
| R | Extensibility | 1 | 0 | 2 | 3 |
| | **Total** | **45** | **46** | **114** | **205** |

### 1.2 The twelve most valuable gaps (details in §18)

| Gap | Status | Effort |
|---|---|---|
| Command palette (`Ctrl+Shift+P`, `>` prefix) — D3 | ❌ | S |
| Regex, case and whole-word options in workspace search and find — D6/D7/D11 | ❌ | S–M |
| Stage / unstage / commit / push / pull panel — K11–K15 | ❌ | M |
| Live file watching (tree, git, open tabs) instead of focus-only refresh — K2 | ❌ | M |
| Settings UI on top of the new `settings.json`, more keys (tab size, line height, cursor, wrap…) — N1/N2/F8–F10 | ❌/🟡 | M |
| More built-in themes, live preview in the theme picker — N3/N4 | 🟡 | S |
| Language servers beyond Python (TS, Go, Rust, C/C++…) — E1 | 🟡 | M–L |
| Intra-line (character) diff highlighting and an ignore-whitespace toggle — K5/K6 | ❌ | S–M |
| Copy reference / copy for agent (`path#L10-L25`, fenced with context) — C2/C3 | ❌ | S |
| Recent and unpushed commit browser with per-commit diffs — K16–K19 | ❌/🟡 | M |
| Coding-agent handoff (inline edit, threads) on top of the existing terminal — B1–B5 | ❌ | L |
| Forge PR review (GitHub first): comments, CI checks, review, merge — L* | ❌ | L |

---

## 2. Full feature list (status at a glance)

The detailed sections (§3–§17) give evidence for both sides and, for each gap, a
description, the user value, the effort and a suggested approach.

| ID | px0 feature | Status |
|---|---|---|
| A1 | Instant workspace overview (file count, language mix, git state) | ❌ |
| A2 | Active-changes table with plain-English symbol summaries and +/− counts | ❌ |
| A3 | Start-reading entrypoints, architecture map, guided reading path, explore strip | ❌ |
| A4 | Trace bar: AI traces any path as an execution-flow diagram | ❌ |
| A5 | Server-verified `# L<n>` line anchors (✓ Verified / ⚠ Unverified) | ❌ |
| A6 | Multi-turn inline follow-ups on flow cards | ❌ |
| A7 | Guided change walkthrough (brief, watch-outs, themes, review progress) | ❌ |
| A8 | Code-peek drawer (Diff / Source) beside the overview | ❌ |
| A9 | History rail of saved walkthroughs and traced flows | ❌ |
| A10 | Blind Commit & Push (stage all, AI message, commit, push) | ❌ |
| A11 | "Understand" a failing CI check | ❌ |
| A12 | Pinned home tab | 🟡 |
| B1 | Harness detection and picker (8 CLIs) with model picker | ❌ |
| B2 | Inline agent edit on a selection (`Alt+E`) | ❌ |
| B3 | Batch of queued edit comments, "Apply all" | ❌ |
| B4 | Threads: multi-turn, persisted agent conversations anchored to code | ❌ |
| B5 | Per-turn worktree snapshots, turn diffs and "Revert turn" | ❌ |
| B6 | Commit with AI (message from staged diff + instructions) | ❌ |
| B7 | Rebase / Merge with AI when pull cannot fast-forward | ❌ |
| B8 | Agent safety: overlap guard, tab-close guard, localhost-only dispatch, timeout | ❌ |
| B9 | Auto-reload of tabs after an agent writes files | 🟡 |
| B10 | Thread scopes in PR review (whole PR / my changes / selection) | ❌ |
| B11 | Custom harness command template (`-agent "cmd {prompt}"`) | ❌ |
| C1 | Selection action bar in the status bar + right-click menu | ❌ |
| C2 | Copy reference `path#L10-L25` (`Alt+C`) | ❌ |
| C3 | Copy for agent: fenced, line-numbered, with context (`Alt+A`) | ❌ |
| C4 | Find usages of selection (`Alt+U`) | 🟡 |
| C5 | Line-number hover menu (thread, edit, copy ref, review comment) | ❌ |
| C6 | Copy raw Markdown / formatted text from preview | 🟡 |
| C7 | Copy relative / absolute path / file name from tree | 🟡 |
| C8 | Clean copy that excludes gutters and diff signs | 🟡 |
| D1 | Fuzzy go-to-file (`Ctrl+P`) with highlighted matches | ✅ |
| D2 | Recency boost in quick open | ❌ |
| D3 | Command palette (`Ctrl+Shift+P`, `>` in `Ctrl+P`, ~37 commands) | ❌ |
| D4 | Palette modes: `@` symbols, `:` line, theme picker, open PR | 🟡 |
| D5 | Workspace text search grouped by file | ✅ |
| D6 | Regex in workspace search | ❌ |
| D7 | Smart case / case-sensitive workspace search | ❌ |
| D8 | Configurable max results | ❌ |
| D9 | `.gitignore` and `files.exclude` respected by tree, quick open and search | 🟡 |
| D10 | Long-line snippet elision around the match | ❌ |
| D11 | In-file find: match-case toggle (and regex per docs) | ❌ |
| D12 | In-file find bar with counter, selection pre-seed, Enter/Shift+Enter | ✅ |
| D13 | Scrollbar markers for find hits | ❌ |
| D14 | Go to line and column (`:line:col`) | 🟡 |
| D15 | Back / forward history across searches, line jumps and symbols | 🟡 |
| D16 | Symbol outline for every language (regex fallback without LSP) | 🟡 |
| D17 | Persistent Symbols side panel (inspector) | 🟡 |
| D18 | Open `file:line[:col]` from the CLI | 🟡 |
| D19 | Find / search inside rendered Markdown and the CSV table | ✅ |
| D20 | Keyboard shortcut to refresh the workspace (`Mod+Shift+R`) | ❌ |
| E1 | Language servers for 11 languages, lazily spawned | 🟡 |
| E2 | Go to definition (`F12`, `Ctrl+click`) | ✅ |
| E3 | Find all references (`Shift+F12`) | ✅ |
| E4 | Hover cards | ✅ |
| E5 | Diagnostics inline and in a Problems pane | ✅ |
| E6 | Call hierarchy / Call Trails (`Alt+Shift+H`) | ❌ |
| E7 | Read-only tabs for library / stdlib definitions | ✅ |
| E8 | In-app language-server installer recipes | ❌ |
| E9 | Language-server manager (list, start, stop) | ✅ |
| E10 | Regex outline when no server is installed | ❌ |
| E11 | Setting to turn hover cards off | 🟡 |
| E12 | LSP hovers, diagnostics and go-to-definition inside diff views | 🟡 |
| E13 | `-no-lsp` flag | 🟡 |
| F1 | Editing | ✅ (fastcode goes far beyond) |
| F2 | Syntax highlighting for ~280 languages | 🟡 |
| F3 | Bracket pair colorization | ❌ |
| F4 | Occurrence highlighting | ✅ |
| F5 | Active-line highlight | ✅ |
| F6 | Word wrap toggle (`Alt+Z`) | ✅ |
| F7 | Line-number toggle (`Alt+L`) | ❌ |
| F8 | Font size, font family and line height settings | 🟡 |
| F9 | Cursor style and blink settings | ❌ |
| F10 | Tab size setting | ❌ |
| F11 | Render whitespace setting | ❌ |
| F12 | Scroll beyond last line | ❌ |
| F13 | Vim keybindings (normal/visual, LSP motions, cheat sheet) | ❌ |
| F14 | Virtualized rendering of 400,000-line files | 🟡 |
| F15 | Keyboard caret, selection and Home/End/Page navigation | ✅ |
| F16 | Select-all and clean copy | ✅ |
| G1 | Rendered GFM by default, `Alt+M` toggle | ✅ |
| G2 | GitHub alert callouts (`[!NOTE]` …) | ❌ |
| G3 | Mermaid diagrams (lazy-loaded, zoom, fullscreen) | ❌ |
| G4 | Highlighted code fences | ✅ |
| G5 | Copy button on code blocks | ❌ |
| G6 | Footnotes | ❌ |
| G7 | Reading position kept when toggling preview/source | 🟡 |
| G8 | Sanitized HTML | ✅ |
| G9 | Image lightbox in preview | ❌ |
| G10 | Broken-image warning card | ❌ |
| G11 | Anchor and `#L42` links | 🟡 |
| G12 | Setting for whether Markdown opens rendered | ❌ |
| H1 | CSV/TSV as a table with sticky header | ✅ |
| H2 | Delimiter sniffing (comma, tab, semicolon, pipe) | ❌ |
| H3 | Gutter numbered by source line (multi-line cells) | 🟡 |
| H4 | Row cap (1,000 rows / 1 MB) with "Open Source" footer | ❌ |
| H5 | Long cells wrap | 🟡 |
| H6 | `table.preview.open` setting | ✅ (always on) |
| I1 | Images open as tabs | ✅ |
| I2 | Zoom (5%–3200%), fit, 1:1, pan | ❌ |
| I3 | Background modes (checkerboard / dark / light) | 🟡 |
| I4 | Smooth vs pixelated rendering | ❌ |
| I5 | Image size and dimensions shown | ✅ |
| I6 | SVG, AVIF, ICO, BMP support | ❌ (unverified) |
| J1 | File tree | ✅ |
| J2 | Git badges in the tree | ✅ |
| J3 | Dirty markers on ancestor folders | ✅ |
| J4 | `.gitignore` dimming | ❌ |
| J5 | Compact single-child folder chains | ❌ |
| J6 | Auto-reveal the active file | ✅ |
| J7 | Expand all / collapse all | 🟡 |
| J8 | Toggle sidebar (`Ctrl+B`) | 🟡 |
| J9 | Files / Changes switch | ✅ |
| J10 | New file and new folder | 🟡 |
| J11 | Deleted files shown in tree and opened as diffs | ✅ |
| J12 | Keyboard navigation in the tree | ❌ |
| J13 | Tab switching keys (`Ctrl+Tab`, `Alt+1…9`) | ❌ |
| J14 | Tab context menu (close others, to the right/left, all) | ❌ |
| J15 | Reopen closed tab (`Alt+Shift+T`) | ❌ |
| J16 | Session restore (tabs, expanded folders) | 🟡 |
| J17 | Right-hand inspector with tabs, toggle (`Ctrl+J`) | 🟡 |
| J18 | Resizable panels | ✅ |
| J19 | Reveal in explorer from tab menu / palette | ❌ |
| K1 | Status badges M/A/D/U/R | 🟡 |
| K2 | Live status over SSE, `.git` stat fast path, file watching | ❌ |
| K3 | Gutter change bars | ✅ |
| K4 | Split and unified diff vs HEAD (`Ctrl+D`) | ✅ |
| K5 | Intra-line character diff (Myers) with insertion carets | ❌ |
| K6 | Ignore-whitespace toggle | ❌ |
| K7 | Expand 15 lines of context per hunk | 🟡 |
| K8 | Previous / next hunk | ✅ |
| K9 | Previous / next changed file | ✅ |
| K10 | "Viewed" marks with auto-advance | ✅ |
| K11 | Per-file stage / unstage tick, partial-stage `!` | ❌ |
| K12 | Stage / unstage / discard a single hunk | ❌ |
| K13 | Commit panel (auto-stage, `Ctrl+Enter`) | ❌ |
| K14 | Push (sets upstream on first push) | ❌ |
| K15 | Pull, fast-forward only | ❌ |
| K16 | Recent commits list with files and stats | 🟡 |
| K17 | Unpushed commits section (`@{u}..HEAD`) | ❌ |
| K18 | Commit hover card (author, message, diffstat, copy SHA) | ❌ |
| K19 | Commit-pinned diff tabs with ‹ › file stepping | ❌ |
| K20 | Git errors shown in-panel, abort for a half-done rebase/merge | ❌ |
| K21 | Syntax-highlighted diffs | ✅ |
| K22 | Safe-directory and unborn-HEAD handling | ✅ (unborn HEAD unverified) |
| K23 | `-no-git` flag | ❌ |
| L1 | `px0 <pr-url>` opens a PR | ❌ |
| L2 | GitHub, GitLab, Gitea/Forgejo, Bitbucket Cloud | ❌ |
| L3 | PR checked out as a git worktree of your clone, clone discovery | ❌ |
| L4 | Diff against merge-base | 🟡 |
| L5 | Top PR strip with rendered description popover | ❌ |
| L6 | Live CI checks with failure logs, 30 s polling | ❌ |
| L7 | Existing comments and threaded replies | ❌ |
| L8 | Draft inline review comments (`Alt+R`), persisted per PR | ❌ |
| L9 | Submit review: Comment / Approve / Request changes | ❌ |
| L10 | Mergeability pill | ❌ |
| L11 | Merge / squash / rebase with a merge dialog | ❌ |
| L12 | Push back to the PR branch, force-with-lease, pull PR head | ❌ |
| L13 | Forge Connect dialog and token discovery (env, `gh`, `glab`) | ❌ |
| L14 | Batch-apply review comments with an agent | ❌ |
| L15 | Per-file "Viewed" in the PR | ✅ |
| L16 | Open PR from the palette | ❌ |
| M1 | Launchpad when run with no arguments | ❌ |
| M2 | Folder completion and filesystem browser | ❌ |
| M3 | Recent and pinned workspaces with live branch/status pills | ❌ |
| M4 | Child process per workspace, stop and idle shutdown | ❌ |
| M5 | Single instance (second run focuses the first) | ❌ |
| M6 | Stable address per workspace (`/w/<id>/`) | 🟡 |
| M7 | Aggregate CPU/RAM chip across workspaces | ❌ |
| N1 | Settings UI (categories, search, pills, reset, live preview) | ❌ |
| N2 | Settings JSON file in `~/.px0`, with a JSON editor | 🟡 |
| N3 | 14 themes | 🟡 |
| N4 | Theme picker with live preview | 🟡 |
| N5 | OS light/dark following | ❌ (px0 lacks it too) |
| N6 | Keyboard shortcut sheet (`?`) | ✅ |
| N7 | Tips system (floating tip, Tips tab) | ❌ |
| N8 | Vim cheat sheet | ❌ |
| N9 | Shortcut hints in buttons and palette | ❌ |
| O1 | CPU · RAM · LSP memory chip with breakdown | ❌ |
| O2 | Version in status bar | 🟡 |
| O3 | LSP status indicator | ✅ |
| O4 | Selection stats, file size, cursor position | ✅ |
| P1 | `-host` to bind other interfaces, with network URLs printed | ❌ |
| P2 | `-base-path` for reverse proxies | ❌ |
| P3 | Host-header / DNS-rebinding and same-origin checks | 🟡 |
| P4 | Workspace path confinement | ✅ |
| P5 | Symlink handling | 🟡 |
| P6 | Strict CSP on all responses | 🟡 |
| P7 | `/api/raw` downloads non-images as attachments | ✅ |
| P8 | Tokens stripped from errors, masked in settings | ❌ |
| P9 | Idle memory scavenger | ❌ |
| Q1 | Single self-contained binary | ✅ |
| Q2 | Prebuilt binaries for 15 OS/arch targets | ❌ |
| Q3 | `curl … install.sh \| sh` installer | ❌ |
| Q4 | Self-update (`--update`, checksums, background check) | ❌ |
| Q5 | `-version` / `-v` | ❌ |
| Q6 | `-quiet`, `-verbose`, `-no-color` | ❌ |
| Q7 | Dockerfile / container use | ❌ |
| Q8 | macOS, Windows, BSD, WSL | 🟡 |
| Q9 | Reproducible benchmark script vs other editors | 🟡 |
| Q10 | Fonts and vendor assets served locally | 🟡 |
| Q11 | Anonymous telemetry (opt-out) | 🟡 (fastcode has none on purpose) |
| R1 | Themes as one CSS file each, documented tokens | ✅ (fastcode goes further) |
| R2 | Forge provider interface | ❌ |
| R3 | Harness presets and templates | ❌ |

---

## 3. A. Code understanding (px0's v0.1.22 centrepiece)

px0 now opens on a pinned "px0" overview tab instead of an empty editor. Most of it needs a
coding-agent CLI. Only the static overview (A1–A3) works without one.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| A1 | Static overview: file count, language mix pills, "working tree clean / N modified / unpushed / pull request" | [code-understanding.md §1][p-cu]; `understanding.go`; seen when running v0.1.22 ("189 files in JavaScript & Markdown · working tree clean", "JavaScript 30%…") | Empty state shows key hints only (`ui/index.html:600-615`) | ❌ |
| A2 | Active Changes table: each changed file, touched functions/types in plain English, +/−; updates live | [code-understanding.md §1][p-cu] | Git bar shows "N changed" (`ui/index.html:559`, `refreshGit` 751-764); PR view lists files with +/− | ❌ |
| A3 | "Start reading" entrypoints, "Architecture" subsystems with file counts, guided reading path (entrypoints → core → tests), explore strip | [changelog v0.1.22][w-changelog]; seen when running | — | ❌ |
| A4 | Trace bar: type a question, the harness returns a left-to-right flow DAG with pseudocode; ←/→/↑/↓ between nodes, `P` hides pseudocode, Fit to screen | [code-understanding.md §3][p-cu]; `web/src/flowgraph.js` (1,256 lines) | — | ❌ |
| A5 | `POST /api/understanding/verify` checks each node's file and line range on disk and adds ✓ Verified / ⚠ Unverified | [code-understanding.md §3][p-cu] | — | ❌ |
| A6 | Follow-up questions inside each flow card, answers stacked with clickable `file:line` | [code-understanding.md §3][p-cu] | — | ❌ |
| A7 | "Build walkthrough": Change Brief, Watch-Outs & Risks, 2–6 themes with Before/After, key hunks, review checkboxes, per-theme Trace | [code-understanding.md §2][p-cu] | — | ❌ |
| A8 | Code Peek drawer with Diff/Source toggle, highlighted line range, "Open in Read ↗" | [code-understanding.md §4][p-cu] | — | ❌ |
| A9 | History rail of saved walkthroughs and flows in the sidebar | [changelog v0.1.22][w-changelog]; seen when running ("Saved walkthroughs and traced flows appear here.") | — | ❌ |
| A10 | Blind Commit & Push with click-to-cancel | [code-understanding.md §5][p-cu] | No commit or push (§13) | ❌ |
| A11 | "Understand" a failing CI check → traced flow | [github-pr-review.md][p-pr] | No CI (§14) | ❌ |
| A12 | Pinned home tab at the left of the tab bar | seen when running | fastcode's empty state is a start page of sorts, but not a tab | 🟡 |

**Gaps**

- **A1–A3 Static overview (M).** *What:* a home tab with the repository summary, language
  mix, changed files with symbol names, and likely entrypoints. *Value:* orientation in
  an unfamiliar repo without any AI cost. *Approach:* a new `/api/overview` route in
  `server.blood` that reuses `list_files` (extension counts), `git_info` and the PR
  `compare` stats. Entrypoints come from simple rules (`main.*`, `package.json` `main`,
  `pyproject` scripts, `__main__.py`). Symbol names can come from the existing server
  highlighter tokens or from the Python LSP. Render it as the empty state in
  `ui/index.html`.
- **A4–A9, A11 AI understanding (L).** *What:* AI-generated flows and walkthroughs with
  line anchors checked on disk. *Value:* px0's main differentiator, aimed at reviewing
  large AI-written changes. *Approach:* this needs B1 (running a harness) first. A
  server route would run the chosen CLI non-interactively under a pty (reuse the
  `term.blood` plumbing) and ask for JSON. Verifying anchors is then cheap in Blood:
  check each path exists and its lines are in range. The flow graph UI is large
  (px0's is ~2,800 lines of JS across `flowgraph.js` and `understanding.js`).
  Consider it only after B1–B4 prove useful.
- **A10 Blind Commit & Push (S once K13/K14/B6 exist).**

---

## 4. B. Coding-agent integration and threads

px0 drives local agent CLIs headlessly. fastcode can *run* the same CLIs interactively in
its terminal (tested with Claude Code and pi in `tests/e2e/term.mjs`), but the editor
never talks to them.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| B1 | Detects Claude Code, Gemini CLI, Cursor Agent, Antigravity, OpenCode, Codex, Aider, Goose; harness + model picker; `agent.harness`, `agent.timeoutSeconds` (10–600 s), `agent.autoAcceptEdits` | [agent-editing.md][p-agent]; `agent.go`; `internal/settings/settings.go` | None. Agent CLIs run in the terminal (README "Terminal") | ❌ |
| B2 | Select code, `Alt+E`, write an instruction, Apply now (`Ctrl+Enter`) | [agent-editing.md][p-agent] | — | ❌ |
| B3 | Queue several comments, "Apply all (N)" (`Ctrl+Shift+Enter`) as one coordinated run | [agent-editing.md §Batching][p-agent] | — | ❌ |
| B4 | Threads (`Alt+T`): right sidebar, streamed tool steps and reply, persisted on disk, resumable sessions for Claude/Cursor, transcript replay for the others, delete, "This file" filter | [threads.md][p-threads]; `web/src/thread.js` | — | ❌ |
| B5 | Snapshot commits before/after each turn (not touching `HEAD` or the index); per-turn diff with `[f`/`]f`; "Revert turn" | [threads.md][p-threads]; changelog v0.1.20 | — | ❌ |
| B6 | Commit with AI using `git.commitMessageInstruction` | [git-integration.md][p-git] | — | ❌ |
| B7 | On diverged pull: Rebase with AI / Merge with AI, Finish with AI, Abort | [git-integration.md §Catching up][p-git] | — | ❌ |
| B8 | Overlap guard for edits on the same lines, confirm before closing a tab with a running edit, agent endpoints only accepted via localhost or IP, inline error with stdout/stderr | [agent-editing.md §Safety][p-agent] | — | ❌ |
| B9 | Tabs reload in place when the agent finishes, scroll kept | [agent-editing.md][p-agent] | Tabs reload only on window **focus** (`ui/index.html:1242-1252`); a clean tab reloads silently, a dirty one gets a Reload / Keep mine banner | 🟡 |
| B10 | PR thread scope chips: Whole PR / My changes / Selection | [threads.md §PR][p-threads] | — | ❌ |
| B11 | `-agent` accepts a preset name or a template containing `{prompt}` | `main.go:54` | — | ❌ |

**Gaps**

- **B1 + B2 Harness picker and inline edit (M).** *Value:* turn "select code, describe
  change" into one keystroke. It fits fastcode users who already run agents in the
  terminal. *Approach:* fastcode already has a pty layer. The simplest version
  *types the prompt into a terminal session*: open or reuse a terminal tab, then send
  `claude -p '<prompt with path:lines>'` (or any command template from settings). This
  needs no new process code and keeps output visible. A headless version would spawn
  through the same pty code in `term.blood` with a job id. When the run ends, refresh
  open tabs (see K2).
- **B3 Batch (S after B2).** Collect comments in a side list and send them as one prompt.
- **B4 Threads (L).** Needs persisted transcripts (a JSON file per workspace under
  `$XDG_STATE_HOME/fastcode/`) and parsing of each CLI's stream-json output. A cheaper
  fastcode-style alternative: "Start thread" opens a terminal tab running the agent
  CLI interactively, with the selection as the first message. The CLI keeps its own
  session.
- **B5 Turn snapshots (M).** `git stash create` / `git write-tree` before and after a run
  give commit ids without touching `HEAD`. The diff view can then compare two trees
  (needs K19-style ref support in `gitview.blood`).
- **B6/B7 (S/M)** after K13/K15.
- **B8 (S)** guards, as part of B2.
- **B9 (M)** is really K2 (live watching).
- **B11 (S)** is a settings key holding a command template.

---

## 5. C. Selection actions and copy helpers

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| C1 | While text is selected, the left of the status bar becomes an action bar (Copy Source, Copy Ref, Copy Context, Find Usages, Edit, Thread); same actions on right-click | [selection-actions.md][p-sel]; `web/src/selbar.js` | Status bar shows position only (`updateStatus`, `ui/index.html:1157`). Right-click in the editor is the browser menu | ❌ |
| C2 | `Alt+C` copies `path/to/file.go#L42-L68` or `file.go:42` | [selection-actions.md §4][p-sel] | — | ❌ |
| C3 | `Alt+A` copies a fenced, language-tagged, line-numbered snippet with context for LLMs | [selection-actions.md §5][p-sel] | — | ❌ |
| C4 | `Alt+U` find usages (LSP refs, falls back to text search) | [selection-actions.md §6][p-sel] | `Shift+F12` references, Python only (`showReferences`, `ui/index.html:2799-2823`). `Ctrl+Shift+F` does not pre-fill from the selection (unverified) | 🟡 |
| C5 | Hovering a line number shows an icon whose menu has Start Thread, Edit Inline, Copy Ref, Copy with Context, Add Review Comment | [selection-actions.md §Line actions][p-sel] | Clicking a line number in a diff jumps to the file (`ui/index.html:3063-3067`) | ❌ |
| C6 | Copy Raw Markdown of a preview selection; `Ctrl+C` in preview copies rich HTML and plain text | [selection-actions.md §2–3][p-sel] | The rendered Markdown is contentEditable, so the browser copies rich text natively. No "copy as Markdown source" | 🟡 |
| C7 | Tree menu: copy relative path, absolute path, file name | changelog v0.1.10 | Tree menu has "Copy path" (relative) only (`ui/index.html:913-922`) | 🟡 |
| C8 | Copy never includes line numbers or diff `+/-` signs; diff selections map to working-tree lines | [selection-actions.md §Split diff][p-sel] | CodeMirror copies clean text. Diff views are HTML tables, so copying across a split diff likely grabs both sides and the gutter (**unverified**) | 🟡 |

**Gaps**

- **C2/C3 Copy reference and copy for agent (S).** *Value:* pasting precise context into
  an agent running in fastcode's own terminal is a daily action. *Approach:* two
  commands in `web/src/editor.js` that read `state.selection` plus the tab path. Bind
  them to `Alt+C` and `Alt+A` and put them in the command palette (D3). Add a
  "Send to terminal" variant that writes the text into the active terminal through the
  existing WebSocket. That would go beyond px0.
- **C1/C5 Selection bar and line menu (S–M).** A small action strip in `#status` while
  the selection is non-empty. A CodeMirror `gutter` marker opens a menu with the same
  actions.
- **C6 (S)** Serialize the selected blocks with the existing Markdown serializer
  (`serialize`, `ui/index.html:1544-1586`).
- **C7 (S)** Two more items in the tree context menu (`/api/info` already returns the root).
- **C8 (S)** A `copy` handler on diff tables that copies only the code cells of one side.

---

## 6. D. Navigation and search

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| D1 | Fuzzy file finder, boundary/camelCase scoring, highlighted characters, 95k files in ~6 ms | [fuzzy-file-search.md][p-fuzzy]; `internal/fuzzy` | Fuzzy finder with consecutive/boundary scoring, top 200, highlights (`fuzzy` `ui/index.html:2225`, `drawPalette` 2212-2220); file list from `git ls-files`, up to 200,000 files, a few ms per keystroke on 98k files ([docs/search.md](search.md)) | ✅ |
| D2 | Tab history boost: recently opened files rank first | [fuzzy-file-search.md][p-fuzzy] | No recency weighting (no "recent"/"mru" in `ui/index.html`) | ❌ |
| D3 | Command palette (`Ctrl+Shift+P`, `Ctrl+K`, or `>` in `Ctrl+P`) with ~37 commands (File, Preferences, Go to, Threads, Git, Help) | `web/src/palette.js:35-82`; `shortcuts.js:148-161`; seen when running | No command palette. The `#palette` widget is reused for files, line, symbols, interpreter, LSP menu and quick fixes (`openPalette`, `ui/index.html:2211`). `Ctrl+Shift+P` has no handler | ❌ |
| D4 | `@` symbols, `:` line, theme list with live preview, "Open PR: <url>" | `palette.js:160-195` | `#` project symbols, `:` line (`ui/index.html:2249-2256`) | 🟡 |
| D5 | Workspace search in the right inspector, grouped, collapsible, counts | [workspace-search.md][p-search] | Bottom-panel search, grouped by file, clickable, 200 ms debounce (`runSearch`, `ui/index.html:2776-2793`; `search_text`, `server.blood:462-483`) | ✅ |
| D6 | Regular expressions (Go RE2) | [workspace-search.md][p-search] | Substring only: `ascii_lower_str(...).contains` (`server.blood:462-483`) | ❌ |
| D7 | Smart case (default), case toggle | [workspace-search.md][p-search]; changelog v0.1.13 | Always case-insensitive | ❌ |
| D8 | `search.maxResults` 50–10,000 | settings schema | Fixed 2,000 hits, 2 MB/file (`server.blood:459, 468`) | ❌ |
| D9 | `.gitignore` honoured everywhere, plus `files.exclude` globs | [indexing-and-ignore.md][p-ignore]; `internal/ignore` | Quick open and search follow `.gitignore` (`git ls-files`, `rg`) plus a fixed skip list for dependency folders (`search.blood`, [docs/search.md](search.md)). The tree does not, and there are no user globs | 🟡 |
| D10 | Long lines cut down to the area around the match | [workspace-search.md][p-search] | Shows the line (truncation **unverified**) | ❌ |
| D11 | Find bar: match-case toggle (v0.1.13). Docs also claim a regex toggle | [in-file-search.md][p-find]; changelog v0.1.13; regex toggle **unverified** in code | Case-insensitive substring only. `ed.find` has a `caseSensitive` parameter that the UI never passes (`web/src/editor.js:565-573`). No replace either (CodeMirror `searchKeymap` is imported but not loaded, `editor.js:19`) | ❌ |
| D12 | Find bar with count, selection pre-seed, Enter/Shift+Enter, F3 | [in-file-search.md][p-find] | `#findbar` with counter, pre-fill, Enter/Shift+Enter, ≤20,000 matches (`ui/index.html:2147-2204`) | ✅ |
| D13 | Match ticks on the scrollbar (`#minimap-hits`, setting `editor.minimap.enabled`, which is hit markers, not a code minimap) | `web/src/find.js:58-80`; `settings.js:138` | — | ❌ |
| D14 | `Ctrl+G` accepts `line` or `line:col` | [in-file-search.md][p-find] | `Ctrl+G` / `:N` go to line (`ui/index.html:2211-2216`); column not parsed (**unverified**) | 🟡 |
| D15 | Alt+←/→ history across search hits, go-to-line and symbol jumps | [in-file-search.md][p-find]; `web/src/history.js` | Alt+←/→ history of LSP jumps only (100 entries, `NAV`, `ui/index.html:2411-2420`); otherwise switches tabs | 🟡 |
| D16 | Outline for every language: LSP symbols, or regex for Go, Rust, TS/JS, Python, C/C++, Java, Ruby… | [symbol-outline.md][p-outline]; `internal/symbols` | Outline, breadcrumbs and project symbols for Python with a language server only; other files get a toast (`ui/index.html:2623`) | 🟡 |
| D17 | Persistent Symbols tab in the right inspector | [symbol-outline.md][p-outline] | Breadcrumbs plus an outline palette; no persistent panel | 🟡 |
| D18 | `px0 main.go:42[:10]` opens at that line | [changelog v0.1.3][w-changelog] | `fastcode file.py` opens the file (`main.blood:145-159, 192-195`); no `:line` | 🟡 |
| D19 | Find in Markdown preview and in the table | [markdown-preview.md][p-md] | `findRoot` searches the rendered Markdown and the PR view (`ui/index.html:2142`) | ✅ |
| D20 | `Mod+Shift+R` re-index and git refresh | `shortcuts.js:164` | Refresh button in the tree (`ui/index.html:947`). `Ctrl+Shift+R` is taken by the PR view | ❌ |

**Gaps**

- **D3 Command palette (S).** *Value:* discoverability, and one home for the many
  commands fastcode already has but only reachable by key or menu (fold all, inlays,
  format on save, terminal, PR mode, theme, autosave…). *Approach:* the palette widget
  exists. Add a `commands` mode: a JS array of `{name, key, run}`, fuzzy-filtered by
  the existing `fuzzy()`. Bind `Ctrl+Shift+P` and `F1` (already let through the
  terminal at `ui/index.html:3118-3121`) and `>` in `Ctrl+P`.
- **D6/D7/D8/D10 Search options (S–M).** Add `re=1&case=1&word=1` to `/api/search`. Use
  Blood's `regex` package if available (**unverified**; otherwise shell out to
  `git grep -P`/`rg` when present). Add toggle buttons like VS Code's. Return a
  trimmed window around the match.
- **D9 Ignore rules (M).** Parse `.gitignore` (the Blood `git` package already classifies
  ignored paths in status, `gitview.blood:50`). Apply it in `list_files` and
  `search_text`, and dim ignored entries in the tree (J4).
- **D11 Find options and replace (S).** Pass `caseSensitive` through. Add regex and
  whole-word toggles with `RegExp` in `ed.find`. Optionally load CodeMirror's
  `searchKeymap` panel for replace (beyond px0, which has no replace).
- **D2 (S)** Keep an MRU list in the session and boost scores. **D13 (S)** via a
  scrollbar overlay or `@codemirror/view` `scrollPastEnd`-style decoration.
  **D14 (S)**. **D15 (S)** push `NAV` entries from find, go-to-line and palette jumps.
  **D18 (S)** parse a `:line[:col]` suffix in `main.blood` and add `#path:line` to the
  URL. **D20 (S)**.
- **D16/D17 Outline for non-Python files (M).** Either add language servers (E1) or
  write a simple line-regex outline per language. The server highlighter in
  `highlight.blood` already lexes, so it could emit `def`/`class`/`fn`/`func` names.

---

## 7. E. Language intelligence (LSP)

fastcode's Python support is deeper than px0's for any single language. px0 is wider.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| E1 | gopls, rust-analyzer, typescript-language-server, pyright/pylsp/ruff, clangd, zls, lua-language-server, solargraph, jdtls, omnisharp, texlab; spawned lazily | [lsp-code-intelligence.md][p-lsp]; `lsp.go` | Python only: ty, basedpyright, pyright (`lsp.blood:36-51`; `isPython`, `web/src/editor.js:87`) | 🟡 |
| E2 | F12 / Ctrl+click, opens other files | [lsp-code-intelligence.md][p-lsp] | F12 / Ctrl+click with a link underline, across files and into libraries (`editor.js:495, 516-530`) | ✅ |
| E3 | Shift+F12 in the inspector | same | Shift+F12 in the bottom panel with previews (`ui/index.html:2799-2823`) | ✅ |
| E4 | Hover type + docs | same | Hover after 350 ms, sanitized HTML (`editor.js:366, 372`) | ✅ |
| E5 | `publishDiagnostics` badges in code and diff; Problems pane (v0.1.11) | same; changelog v0.1.11 | Squiggles, gutter, Problems panel (`Ctrl+Shift+M`), status counts, F8 (`paintProblems`, `ui/index.html:2763`) | ✅ |
| E6 | Call Trails: incoming/outgoing call hierarchy tree (`Alt+Shift+H`) | [lsp-code-intelligence.md][p-lsp]; `web/src/calls.js` | Not implemented (`callHierarchy` absent) | ❌ |
| E7 | External stdlib definitions as read-only tabs | same | Library `.py/.pyi` files open read-only with 🔒 (`/api/external`, `server.blood:506-519`) | ✅ |
| E8 | "LSP: set up" shows OS-specific install commands and runs them in the background (`/api/lsp/install`) | [lsp-code-intelligence.md][p-lsp]; `web/src/lspsetup.js` | Documented in `docs/python.md`; no in-app installer | ❌ |
| E9 | Server manager popup: list, start, stop | changelog v0.1.11 | LSP menu: restart, on/off, choose server, type-checking level, inlays, format on save (`lspMenu`, `ui/index.html:2390-2405`) | ✅ |
| E10 | Regex outline fallback | [symbol-outline.md][p-outline] | — | ❌ |
| E11 | `lsp.hover.enabled` | settings schema | LSP on/off only | 🟡 |
| E12 | Diagnostics, hover and go-to-definition in split and unified diffs | changelog v0.1.11–v0.1.12 | Diffs are static HTML with click-to-jump line numbers | 🟡 |
| E13 | `-no-lsp` | `main.go:44` | LSP toggle in the UI (`fastcode.lsp`) | 🟡 |

**Gaps**

- **E1 More languages (M per language family, L overall).** *Value:* highest for
  non-Python users. Today they get no navigation at all. *Approach:* `lsp.blood` is
  already generic: it runs a command under a pty with Content-Length framing. Generalise
  it into a table of `{languages, command candidates, init options}`, allow one server
  per language, and key `usesLsp`/`isPython` in `editor.js` on that table. Start with
  typescript-language-server, gopls, rust-analyzer and clangd. Many Python-specific
  parts (interpreter picker, ruff format) stay Python-only.
- **E6 Call hierarchy (M).** `textDocument/prepareCallHierarchy` plus `incomingCalls`/
  `outgoingCalls`, shown as a tree in the bottom panel next to References. ty and
  pyright both support it (**unverified** for ty).
- **E8 Installer (S–M).** A menu item that opens a terminal tab running
  `uv tool install ty` (or the right command for the language). This reuses the
  terminal rather than a hidden installer.
- **E10 (M)** see D16. **E11/E13 (S).** **E12 (M)** the diff is static HTML, so
  diagnostics could be mapped onto new-side line numbers.

---

## 8. F. Editor and code viewer

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| F1 | Read-only viewer; `Ctrl+E` swaps in a plain textarea (Tab = 4 spaces, keeps indent, `Ctrl+S`, confirm over 10,000 lines / 1 MB) | [file-editing.md][p-edit] | Full CodeMirror 6: always editable, autosave, undo history, multi-cursor, rectangular selection, folding, bracket matching and auto-close, comment toggle, move/copy line, autocomplete (README "Code"; `editor.js:477-513`) | ✅ |
| F2 | ~280 languages via Chroma, windowed | [syntax-highlighting.md][p-hl] | 14 Lezer languages + ~20 legacy modes in the editor (`LANGS`, `editor.js:46-86`); server lexer for ~40 extensions (`highlight.blood:5-31`) | 🟡 |
| F3 | Rainbow bracket pairs (`editor.bracketPairColorization`) | [syntax-highlighting.md][p-hl] | `bracketMatching` only | ❌ |
| F4 | Occurrence highlight | same | `highlightSelectionMatches` + LSP document highlights, read/write colours (`editor.js:482`; `ui/index.html:2561`) | ✅ |
| F5 | Active line highlight (`editor.renderLineHighlight`) | same | `highlightActiveLine(Gutter)` (always on) | ✅ |
| F6 | `Alt+Z` wrap | [in-file-search.md][p-find] | `Alt+Z` and status-bar Wrap, persisted (`toggleWrap`, `ui/index.html:3093`) | ✅ |
| F7 | `Alt+L` and `editor.lineNumbers` | same | Always shown | ❌ |
| F8 | `editor.fontSize` 9–32, `fontFamily`, `lineHeight` 14–48 | [settings-and-configuration.md][p-settings] | `settings.json` `fontFamily` (CSS font list) and `fontSize` (8–40 px), validated, applied live; line height follows the size (×1.55), not settable on its own (`parse_settings` / `settings_css`, `customize.blood:467-480, 489-500`; `docs/customize.md` "Fonts") | 🟡 |
| F9 | `editor.cursorStyle` line/block/underline; `cursorBlinking` | same | CodeMirror default cursor | ❌ |
| F10 | `editor.tabSize` 2/4/8 | same | Tab size fixed at 4; indent unit auto-detected as tab or 4 spaces (`editor.js:476`) | ❌ |
| F11 | `editor.renderWhitespace` none/boundary/selection/all | `settings.js:129-136` | `highlightSpecialChars` only | ❌ |
| F12 | `editor.scrollBeyondLastLine` | settings | Not enabled | ❌ |
| F13 | Vim mode: h/j/k/l, w/b/e, 0/^/$, gg/G, `:N`, Ctrl+u/d/b/f, `/`, n/N, v/V, y, gd/gr/gh/K/gc, mode pill, cheat sheet | [vim-mode.md][p-vim]; changelog v0.1.6; `web/src/vim.js` (759 lines) | None (no "vim" outside terminal tests) | ❌ |
| F14 | ~60 DOM rows for any size; claims 200 MB / 400,000-line files open instantly | [editor-virtualization.md][p-virt] | CodeMirror virtualizes the viewport. Text files over 16 MB open as binary (`MAX_TEXT_BYTES`, `server.blood:115, 364`); the whole file is sent to the browser | 🟡 |
| F15 | Caret, Shift-selection, word jumps, Home/End, Ctrl+Home/End | [in-file-search.md][p-find] | CodeMirror `defaultKeymap` | ✅ |
| F16 | `Ctrl+A` select all; copy without gutter | [selection-actions.md][p-sel] | CodeMirror | ✅ |

**Gaps**

- **F8/F10 Line height and tab size (S).** Storage now exists (`settings.json`, parsed in
  `parse_settings`, `customize.blood`). Add `lineHeight` and `tabSize` keys there, pass
  them in `UserConfig`, and apply them in `applyConfig` (`ui/index.html:750`): CSS `--lh`
  and an `EditorState.tabSize` / `indentUnit` compartment in `editor.js`.
- **F3 Bracket colours (S).** A small CodeMirror view plugin (or the community
  `@replit/codemirror-rainbow-brackets`-style approach) bundled in `editor.js`.
- **F7/F9/F11/F12 (S each).** `lineNumbers()` in a compartment; cursor CSS;
  `highlightWhitespace()`; `scrollPastEnd()`. All are stock CodeMirror. Until then,
  hiding line numbers or restyling the cursor is possible by hand in `custom.css`
  (e.g. `.cm-lineNumbers { display: none }`), which is why these stay ❌: there is no
  setting.
- **F13 Vim mode (S–M).** `@replit/codemirror-vim` gives a fuller Vim than px0's
  (insert mode, operators, registers) in a compartment behind a setting. Add a mode pill
  in the status bar.
- **F2 More languages (M).** Add `@codemirror/legacy-modes` entries (most are one line
  each in `LANGS`). Extend `highlight.blood`'s generic lexer table for diffs and
  fences.
- **F14 Huge files (M).** Raise or make configurable the 16 MB limit, and warn before
  loading very large files. A true windowed read needs a range API (`/api/open?from=&to=`)
  and is L.

---

## 9. G. Markdown

fastcode *edits* rendered Markdown. px0 only previews it (edits go through the textarea
or an agent). px0's preview has more rendering features.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| G1 | GFM preview by default (goldmark), `Alt+M` toggle | [markdown-preview.md][p-md] | Rendered, **editable** GFM (Blood `md`, `doc.blood:14-16`); `Alt+M` source toggle (`toggleMdView`, `ui/index.html:3095`) | ✅ |
| G2 | `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]` callouts | `web/src/markdown.js:278-295` | Rendered as plain blockquotes (no alert handling in `ui/index.html` or `doc.blood`) | ❌ |
| G3 | Mermaid, theme-aware, zoom 25–400 %, pan, fullscreen, lazy-loaded from same origin (cached in `~/.px0/cache/vendor`) | [markdown-preview.md][p-md]; `web/src/mermaid.js`; changelog v0.1.14, v0.1.16 | None | ❌ |
| G4 | Chroma-highlighted fences with language badge | same | Server-highlighted fences (`highlightFences`, `ui/index.html:1591-1605`) | ✅ |
| G5 | Copy button on each code block, with a ✓ flash | same | None | ❌ |
| G6 | Footnotes (`extension.Footnote`) | `internal/render/render.go:802` | Not found in Blood's `md` package | ❌ |
| G7 | Reading position carried between preview and source | same | `setView` toggles the view; position mapping **not found** | 🟡 |
| G8 | Inert-DOM allowlist sanitizer | same | Raw HTML disabled (`unsafe_html: false`); raw HTML blocks shown as labelled source | ✅ |
| G9 | Click an image to open a lightbox with "Open in tab" | [image-viewer.md][p-img] | Images render inline via `/raw` (`fixNodes`, `ui/index.html:1487-1504`) | ❌ |
| G10 | Broken images become a warning card | same | Browser broken-image icon | ❌ |
| G11 | `#heading` and `#L42` links | [markdown-preview.md][p-md] | `#anchor` links scroll by heading slug; relative links open files (`ui/index.html:1859-1866, 2077`). No `#L42` | 🟡 |
| G12 | `markdown.preview.open` setting | settings | Always opens rendered | ❌ |

**Gaps**

- **G3 Mermaid (M).** *Value:* architecture docs and AI-written docs use it heavily.
  *Approach:* lazy-load `mermaid` as a separate bundle like `term.bundle.js` (keep it
  out of `assets.blood` until first use). Render ```` ```mermaid ```` blocks as
  diagrams in preview. Keep them as editable source blocks in the Markdown editor (a
  "diagram / source" toggle per block).
- **G2 Alerts (S).** After rendering, restyle blockquotes whose first line is
  `[!KIND]`. Because fastcode writes untouched blocks back byte for byte, this is purely
  visual and safe.
- **G5 Copy buttons (S)** on `pre` blocks (no serialization impact).
- **G6 Footnotes (M)** needs support in Blood's `md` package.
- **G7 (S)** Map the top visible block's byte range to a source line (the block map
  already has byte offsets).
- **G9/G10 (S)** lightbox and error card. **G11 (S)** `#L42` → open source view at that
  line. **G12 (S)** with N1.

---

## 10. H. CSV/TSV table

fastcode's grid is **editable** (px0's is read-only). px0's is more robust for large or
odd files.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| H1 | Table with sticky header, `Alt+M` toggle | [table-view.md][p-table] | Editable grid, sticky header and row numbers, +/− row/column, quoting preserved (`parseCsv`/`buildCsv`, `ui/index.html:1402-1479`) | ✅ |
| H2 | Delimiter sniffed from the first line (comma, tab, `;`, `\|`) | same; `internal/table` | Extension only: `.tsv` → tab, otherwise comma (`ui/index.html:1422`) | ❌ |
| H3 | Gutter shows each row's *source line* (skips for multi-line cells) | same | Row index numbers | 🟡 |
| H4 | First 1,000 rows or 1 MB, footer with "Open Source" | same | Renders every row into one `<table>`, no cap | ❌ |
| H5 | Cells ~48 chars wide, long text wraps | same | Cell sizing from browser table layout (**unverified**) | 🟡 |
| H6 | `table.preview.open` | settings | Always opens as a grid | ✅ |

**Gaps:**
- **H2 (S)** Port px0's "most frequent delimiter outside quotes" rule to `parseCsv`, and
  keep the delimiter for writing back.
- **H4 (M)** For an editable grid, cap rendering (render the first N rows and add "Show
  more") or virtualize rows. Saving must still write the untouched tail unchanged.
- **H3 (S)**.

---

## 11. I. Image viewer

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| I1 | Image tabs | [image-viewer.md][p-img] | Image viewer (`buildMedia`, `ui/index.html:1393`) | ✅ |
| I2 | Wheel zoom around the pointer, `+`/`-`, `0` fit, `1` actual size, drag to pan, arrow keys nudge | same | Centred, natural size; no zoom (searched "zoom") | ❌ |
| I3 | `b` cycles checkerboard / dark / light | same | Checkerboard only | 🟡 |
| I4 | `p` smooth / pixelated (auto for icons ≤64 px) | same | — | ❌ |
| I5 | Dimensions, zoom and file size in the status bar | changelog v0.1.6 | Natural size and file size shown | ✅ |
| I6 | svg, png, jpg, webp, gif, avif, ico, bmp | same | Image kinds in `file_kind` (`server.blood:338-340`); exact list **unverified** | ❌ (unverified) |

**Gap I2–I4 (S–M):** a small viewer in `ui/index.html` using CSS `transform` on the `<img>`
and `image-rendering: pixelated`. No server changes.

---

## 12. J. File explorer, tabs and layout

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| J1 | Dense tree with bounded parallel indexing | [file-explorer.md][p-tree] | Lazy tree, dirs first (`drawDir`, `ui/index.html:841`; `/api/list`) | ✅ |
| J2 | M/A/D/U/R badges | same | M/A/D/U badges, coloured names (`paintGit`, `ui/index.html:815-827`) | ✅ |
| J3 | Ancestor dirty markers | same | Dot on dirty folders | ✅ |
| J4 | Ignored files dimmed and left out of search | same | Dot-files drawn faint; `.gitignore` not used | ❌ |
| J5 | `explorer.compactFolders`: `a/b/c` on one row | same | — | ❌ |
| J6 | `explorer.autoReveal` | same | `revealInTree` (`ui/index.html:925-942`) | ✅ |
| J7 | Expand all (batched, skips ignored dirs, cancellable) and collapse all | same | Collapse all only (`ui/index.html:946`) | 🟡 |
| J8 | `Ctrl+B` toggles the sidebar | same | Double-clicking the resizer hides it; no way back except a reload (`ui/index.html:968`) | 🟡 |
| J9 | Files / Changes segmented switch, auto-falls back when clean | [git-integration.md][p-git] | "Changes only" toggle (`drawChanged`, `ui/index.html:859`) | ✅ |
| J10 | New File and New Folder (header, tree menu, palette) | [file-editing.md][p-edit] | New file (+ button, "New file here…"); **no new folder** (only `/api/new` for files) | 🟡 |
| J11 | Deleted files kept in the tree, struck through, open as diff | changelog v0.1.11 | D struck through; deleted files open as a diff (`ui/index.html:1033, 1052`) | ✅ |
| J12 | Arrow-key tree navigation (issue #180, closed) | [issue #180][i-180] | None (ArrowDown handled only in the palette and branch picker) | ❌ |
| J13 | `Ctrl+Tab`, `Alt+1…9` | [file-explorer.md][p-tree] | `Alt+←/→` previous/next tab when there is no jump history (`ui/index.html:3144`) | ❌ |
| J14 | Tab right-click: Close, Close Others, Close All, to the Right/Left, Reveal | same; changelog v0.1.22 | Middle-click close only (`ui/index.html:981-986`) | ❌ |
| J15 | Reopen closed tab | `shortcuts.js:192` | — | ❌ |
| J16 | Server-side session (`/api/session`: tabs, tree state, drafts) | changelog v0.1.9 | `localStorage` per root: first 12 tabs, active tab, open dirs (`saveSession`, `ui/index.html:973, 3174-3178`). Per browser, not per machine | 🟡 |
| J17 | Right inspector (References, Symbols, Calls, Search, Problems, Tips) with `Ctrl+J`, resizable | `index.html` titles; `shortcuts.js:154` | Bottom panel (Problems, References, Search, Terminal), resizable, maximize (`openPanel`, `ui/index.html:2650-2681`). No toggle key for the whole panel | 🟡 |
| J18 | Resizable sidebar, inspector, threads, git panel | index.html | Sidebar 180–640 px and panel height, persisted | ✅ |
| J19 | "Reveal Active File in Explorer" command and tab menu item | `palette.js:64` | Auto-reveal only | ❌ |

**Gaps**

- **J13/J14/J15 Tab management (S).** Standard keys and a tab context menu reusing
  `showCtx` (`ui/index.html:895`). Keep a closed-tab stack for reopening.
- **J8 (S)** `Ctrl+B` plus a visible button to bring the sidebar back. This fixes a real
  dead end today.
- **J10 New folder (S)** `/api/new?dir=1` in `server.blood` calling the same
  `mkdir -p`.
- **J12 (S–M)** Roving focus with arrow keys, Enter and Left/Right to collapse.
- **J5 (S)**, **J7 (S)**, **J4 (M)** see D9, **J19 (S)**, **J16 (M)** if sessions
  should follow the user across browsers. **J17 (S)** `Ctrl+J` to toggle the panel.

---

## 13. K. Git

fastcode's git is **read-only**, through Blood's pure `git` package plus `git fetch`. px0
covers the whole everyday loop.

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| K1 | M, A, D, U, R badges; partial-stage state | [git-integration.md][p-git]; changelog v0.1.21 | M/A/D/U (`git_info`, `gitview.blood:73-91`); no R | 🟡 |
| K2 | SSE `/api/stream` pushes status; `.git/index`, `HEAD`, `packed-refs` stat checks catch terminal git commands in under 1 ms; file watcher reloads tabs; pauses when the tab is hidden | [git-integration.md][p-git]; [file-reload-and-updates.md][p-reload] | Status refreshes on window focus, after save and on Refresh (`ui/index.html:1218, 1242-1243, 947`). No watching, polling or SSE | ❌ |
| K3 | Gutter bars (`git.gutterIndicators`) | same | `rebuildGutter` (`ui/index.html:1292-1303`) | ✅ |
| K4 | `Ctrl+D` split/unified vs HEAD, split is default | same | `Ctrl+D` split/unified, persisted, function-name hunk headers, whole-file expand (`buildDiff`, `ui/index.html:1350-1380`) | ✅ |
| K5 | Token-level Myers diff with sub-character refinement; insertion carets | same; `web/src/diff.js:689-897` | Line-level only | ❌ |
| K6 | Ignore leading/trailing whitespace (`diffEditor.ignoreTrimWhitespace`, default on) | same | — | ❌ |
| K7 | "↕ Expand" 15 lines above a hunk (upward expansion still requested, issue #222) | same | "Expand whole file" / Collapse only | 🟡 |
| K8 | `[c` / `]c` hunks | same | `[` / `]` hunks and buttons (`stepHunk`, `ui/index.html:1381`) | ✅ |
| K9 | `[f` / `]f` changed files | same | Previous/next changed file in diff view | ✅ |
| K10 | "✓ Viewed" auto-advances | same | PR view Viewed checkboxes, `V` marks and advances (`setViewed`, `ui/index.html:3037`) | ✅ |
| K11 | Stage tick per tree row; red `!` when a staged file has new edits | same | — | ❌ |
| K12 | Stage / unstage / discard one hunk (`git apply --unidiff-zero`) | same; changelog v0.1.20 | — | ❌ |
| K13 | Git panel: branch, staged/changed counts, message box, Commit (auto-stages all when nothing is staged), `Ctrl+Enter`, empty-message shake | same | — | ❌ |
| K14 | Push to upstream; offers to set upstream on a first push | same | — | ❌ |
| K15 | Pull, fast-forward only; divergence card | same | `git fetch --all --prune` only (`fetch_remotes`, `pr.blood:181-197`) | ❌ |
| K16 | Recent commits in the panel: expand to author, time, files with A/M/D/R and +/−; 100 files per page; keyboard | same; changelog v0.1.17 | PR view lists commits on the branch since base (≤500; `pr.blood:135-141`); no per-commit files | 🟡 |
| K17 | Unpushed section (`@{u}..HEAD`) labelled with the upstream ref | same | — | ❌ |
| K18 | Hover card: author, full message, diffstat, Copy SHA, GitHub author link | same | — | ❌ |
| K19 | Diff tab pinned to a commit (`@03beaf0`) with ‹ › file stepping | same | — | ❌ |
| K20 | In-panel error cards; Abort a half-done rebase or merge | same | Fetch errors shown as toasts | ❌ |
| K21 | Chroma-highlighted diff hunks | changelog v0.1.10 | Server-highlighted diffs | ✅ |
| K22 | `safe.directory` checks; unborn HEAD | same | Blood `git` reads the repo directly. Unborn-HEAD behaviour **unverified** | ✅ |
| K23 | `-no-git` | `main.go:45` | — | ❌ |

**Gaps**

- **K11–K15 Stage / commit / push / pull (M).** *Value:* closes the loop. Today users
  must drop to the terminal for every commit. *Approach:* new POST routes in a
  `gitops.blood` (`/api/git/stage`, `unstage`, `commit`, `push`, `pull`). Run the `git`
  CLI the way `fetch_remotes` already does (no prompt, timeout, stderr returned), since
  credential helpers and hooks must run. UI: a collapsible panel at the bottom of the
  sidebar (branch, message box, buttons) and a tick in each changed tree row. Pull with
  `--ff-only` and show a clear message on divergence.
- **K12 Hunk staging (M).** Build a one-hunk patch from the data the diff view already
  has and pipe it to `git apply --cached [--reverse]`. Discard uses
  `git apply --reverse`.
- **K2 Live updates (M).** The HTTP server is single-threaded (`lsp.blood:206-211`). Two
  options fit: (a) cheap polling of `.git/index`/`HEAD` mtimes plus open files' mtimes
  every 1–2 s from the browser (a `/api/stat` batch route), or (b) an inotify watcher on
  the terminal thread's epoll loop that pushes events over the existing WebSocket. (a) is
  simpler and cross-platform. (b) is instant.
- **K5 Intra-line diff (S–M).** Pair deleted/added line runs client-side and run a word
  or char diff (a small Myers in JS, or Blood's `diff` package via an `inline=1` option
  on `/api/diff`).
- **K6 (S)** `git diff -w`-style: strip whitespace before comparing, in `gitview.blood`.
- **K16–K19 History browsing (M).** Routes for `log -n`, per-commit file list with
  numstat, and per-commit file diff (`ref=` parameter on `/api/diff`, which
  `compare_file` already half does). Show them in a "Commits" section and pin diff tabs
  to a SHA.
- **K1 (S)** detect renames. **K7 (S)** partial context expansion. **K20 (S)**.
  **K23 (S)**.

---

## 14. L. Pull-request review and forges

fastcode's PR view is **local-only**: it compares any branch with a base (`git diff
base...head`). px0's is a full forge client. Interestingly, px0 *lacks* the local
"branch vs base" review that fastcode has. Four open px0 issues ask for it (§16).

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| L1 | `px0 <pr-url>` with a CLI spinner; merged PRs get a badge | [github-pr-review.md][p-pr] | — | ❌ |
| L2 | GitHub, GitLab (self-hosted, nested groups), Gitea/Forgejo/Codeberg, Bitbucket Cloud | same; `forge.go` | — | ❌ |
| L3 | Worktree of an existing local clone (found via remotes, recent folders, a 1.5 s scan) or a partial clone under `~/.px0/repos` | [workbench.md §Pull requests][p-wb] | — | ❌ |
| L4 | Diff against the PR's merge-base | [github-pr-review.md][p-pr] | `git diff base...head` for any local ref, base guessed from develop/dev/main/master (`compare`, `pr.blood:110-143`; `guessBase`, `ui/index.html:2862`) | 🟡 |
| L5 | One-line top strip: `#N Title` popover with author, refs, rendered description | same | PR header with counts and commits (`drawPrHead`, `ui/index.html:2970-2993`) — no forge metadata | ❌ |
| L6 | CI pill (`✓ 11/12`), popover sorted failure → pending → success, durations, failure log excerpts, 30 s polling | same; changelog v0.1.22 | — | ❌ |
| L7 | Conversation and inline comment threads with replies | same | — | ❌ |
| L8 | Draft comments (`Alt+R` or line menu), saved per PR across reopenings | same | — | ❌ |
| L9 | Submit review: Comment / Approve / Request changes, with forge-specific mapping | same | — | ❌ |
| L10 | Status pill: Ready to merge, Checks failing, Conflicts, Behind, Blocked, Draft, Rebasing… | same | — | ❌ |
| L11 | Split merge button (merge / squash / rebase), dialog with editable title/body, AI rewrite, pinned to the reviewed head | same | — | ❌ |
| L12 | Push to the PR's real head (forks included); force-with-lease after rebase; pull the PR head | same | — | ❌ |
| L13 | Connect dialog with the token page link and scopes; token checked before saving; discovery from settings → env → `gh`/`glab`; tokens only sent to their configured host | same | — | ❌ |
| L14 | ⚡ Batch Apply drafts with an agent | same | — | ❌ |
| L15 | Per-file "Viewed" | same | Viewed checkboxes keyed per root + base...head, reset when a file's stats change (`fileStamp`, `ui/index.html:2839`) | ✅ |
| L16 | Palette "Git: Open Pull Request…" | `palette.js:77` | — | ❌ |

**Gaps**

- **GitHub PR review, first slice (L).** *Value:* review without leaving the editor.
  *Approach:* start with GitHub only. Use `gh` when it is installed (no token handling
  in fastcode at all). Steps:
  1. `gh pr checkout` into a `git worktree`.
  2. `gh pr view --json` for the strip (title, body, author, refs).
  3. `gh pr checks` for CI.
  4. `gh api` for comments and for submitting a review.

  The existing PR view already renders stacked diffs against a merge base, so it becomes
  the review surface. Add a comment gutter to its diff tables. Drafts go in a JSON file
  under `$XDG_STATE_HOME/fastcode/pr/<owner>/<repo>/<n>.json`.
- **Other forges (L each)** only if wanted. Follow px0's provider interface (`forge.go`).
- **L10–L12 Merge and push (M)** after the first slice, through `gh pr merge` and
  `git push --force-with-lease`.

---

## 15. M. Multi-workspace workbench

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| M1 | `px0` with no arguments opens a launchpad (path/PR box, Current Directory card, `+ Launch PR URL`, New tab) | [workbench.md][p-wb] | `fastcode` with no PATH opens the current directory (`main.blood`) | ❌ |
| M2 | Folder completion (Tab, ↑/↓, `git` tags, hidden with a leading dot) and a Browse panel | same | — | ❌ |
| M3 | Recent list (≤50 unpinned) with branch and `clean`/`N changed` pills; pin, stop, remove; saved in `$XDG_STATE_HOME/px0/workbench.json` | same | — | ❌ |
| M4 | Each workspace is a child px0 under `/w/<id>/`; stopped after 30 min without an open tab | same | One process per folder | ❌ |
| M5 | Running `px0` again focuses the existing workbench | same | A second run starts a second server on the next port (4848–4900, `listen_any`, `main.blood:102-118`) | ❌ |
| M6 | Stable bookmarkable `/w/<id>/` address | same; px0 issue #210 still asks for a fixed URL per project | URL holds a fresh random token each run, so bookmarks break; the port is usually 4848 | 🟡 |
| M7 | Workbench status chip sums CPU/RAM/LSP over all workspaces | same | — | ❌ |

**Gaps:** M1–M5 is **L** and arguably outside fastcode's "open a folder" scope. A lighter
fit (**S–M**): a "Recent folders" list on the empty state (stored in
`$XDG_STATE_HOME/fastcode/recent.json`) plus an "Open folder…" command that starts another
fastcode for that folder and opens its tab. For **M6 (S)**, an opt-in stable token (for
example derived from the root path and stored in a user-only file) would make bookmarks
work.

---

## 16. N–R. Settings, status bar, server, packaging, extensibility

### N. Settings, themes, help

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| N1 | Settings modal (`Ctrl+,`): categories, search, type and default badges, value pills, Modified badge with Reset, live preview, UI/JSON switch | [settings-and-configuration.md][p-settings]; seen when running | No settings UI. Settings are a file plus CLI (`fastcode config`, `fastcode theme …`, `docs/customize.md`); other options live in scattered menus (LSP menu, Autosave and Wrap buttons) | ❌ |
| N2 | `~/.px0/settings.json` (or `$XDG_CONFIG_HOME/px0/`), 41 keys, raw JSON editor in the modal | `internal/settings/settings.go` | `settings.json` in the config folder (`$FASTCODE_CONFIG_DIR`, else `$XDG_CONFIG_HOME/fastcode`, else `~/.config/fastcode`; `config_dir`, `customize.blood:163`) with 3 keys: `theme`, `fontFamily`, `fontSize`. Validated (`fastcode theme check`), unknown keys reported, applied live within ~2 s by polling `GET /api/customize` (`pollConfig`, `ui/index.html:761`). No in-app editor. Everything else (wrap, diff layout, autosave, inlays, format on save, LSP choice, type checking) is still browser `localStorage` | 🟡 |
| N3 | 14 themes: Catppuccin Mocha (default) and Latte, GitHub Dark, Tokyo Night, Dracula, Gruvbox Dark/Light, Nord, Solarized Dark/Light, Monokai, One Dark, Rose Pine, Light | [themes-and-styling.md][p-themes]; `web/themes/*.css` | 4 built-in themes: GitHub Dark (default), Tokyo Night, Catppuccin Mocha, Paper (CSS blocks at the top of `ui/index.html`; `FALLBACK_THEMES`, `ui/index.html:741`). **Plus unlimited user themes** as `themes/<id>.json` with `extends`, scaffolded by `fastcode theme new <id> --from <id>` (`parse_theme`, `customize.blood:291`). The guide tells users to *add* Gruvbox, Nord, Solarized, Dracula themselves (`docs/customize.md` "Change the theme") | 🟡 |
| N4 | Palette "Select Theme…" with arrow-key live preview, Esc restores; "Next Theme" | `palette.js:68-69, 179` | The theme button opens a fuzzy theme picker listing built-in and user themes ("yours"), with an "Add or change themes…" entry; the choice is saved to `settings.json` (`POST /api/theme`) and also re-colours open terminals (`themePicker`/`pickTheme`, `ui/index.html:768-781`; `setTheme` 744-749). No preview while moving through the list, no "Next theme" key | 🟡 |
| N5 | — (px0 issue #224 asks for an OS-following auto theme) | [issue #224][i-224] | — | ❌ |
| N6 | `?` shortcut sheet (with version, links to tips and Vim help) | `shortcuts.js:62-84` | `?` help sheet and Help button (`ui/index.html:3161`) | ✅ |
| N7 | Floating tip after ~1.8 s, Tips tab (searchable, categories), 36 tips, fetched from `px0.ai/tips.json` with offline fallback, `tips.enabled` | [tips-system.md][p-tips]; seen when running ("TIP Navigation 1/36") | — | ❌ |
| N8 | Vim cheat sheet | `vim.js` | — | ❌ |
| N9 | Shortcut keycaps shown in buttons and palette entries (`withKeys`) | `palette.js` | Status-bar titles mention some keys | ❌ |

**Gaps:**
- **N2 More keys (S each).** The file, validation, live reload and CLI now exist. Move the
  remaining `localStorage` options into `settings.json` (wrap, diff layout, autosave,
  format on save, inlay hints, LSP server, type checking) through `parse_settings` and
  `applyConfig`, as `docs/customize.md` "For developers" describes. Migrate existing
  `localStorage` values once, like the `mdedit.*` migration at `ui/index.html:677-683`.
  That makes settings follow the user rather than the browser.
- **N1 Settings screen (M).** With N2 done, a modal (`Ctrl+,`) generated from a schema
  array `{key, title, type, default, options}`, saving through a `POST /api/settings`
  next to the existing `POST /api/theme` (`select_theme`, `customize.blood:637`). Keep
  the file as the source of truth, as the theme picker already does.
- **N3 More built-in themes (S).** px0's palettes are MIT-licensed CSS blocks. Either add
  them as built-in `:root[data-theme]` blocks (they are then listed by
  `fastcode theme list` automatically) or ship them as ready-made `themes/*.json`
  examples for the config folder. Credit px0, as the README already does.
- **N4 Live preview (S).** Apply the highlighted theme while moving through the picker
  and restore the current one on Esc; add a "Next theme" command.
- **N5 (S)** `prefers-color-scheme` "auto" (beyond px0).
- **N7 (M, optional)** Tips. Keep them offline (no network fetch).
- **N9 (S)**.

### O. Status bar and metrics

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| O1 | `CPU · RAM · LSP` chip (getrusage), popup breakdown; LSP memory | changelog v0.1.5, v0.1.11; seen when running ("CPU 2.6% · RAM 26.2 MB") | None in the UI (memory measured offline, README "Memory") | ❌ |
| O2 | Version in the status bar and help sheet | `shortcuts.js:63` | Hard-coded "v0.2.0" in the footer (`ui/index.html:562`) while `package.blood` says 0.1.0 | 🟡 |
| O3 | LSP indicator and setup hint | index.html | LSP state dot + server name, click for menu; interpreter; problems counts (`paintLangStatus`, `ui/index.html:2358`) | ✅ |
| O4 | File size, position, selection stats | index.html | File size, `Ln, Col`, save state (`updateStatus`, `ui/index.html:1157-1163`) | ✅ |

**Gaps:**
- **O1 (S)** `/api/info` could add RSS from `/proc/self/status` and the LSP child's RSS.
  That fits fastcode's focus on memory.
- **O2 (S)** Generate the version from `package.blood` in `tools/embed.sh`.

### P. Server, remote access, security

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| P1 | `-host 0.0.0.0` prints a `network:` URL for each IPv4; warns that anyone reachable can edit | [remote-workspaces.md][p-remote]; README | 127.0.0.1 only: `http.listen` binds loopback (Blood `pkg/http`, `listen` → `listen_on(LOOPBACK, …)`); terminal on `127.0.0.1:0` (`main.blood:198`) | ❌ |
| P2 | `-base-path /rev-123/` / `server.basePath`, injects `<base href>` | same | — | ❌ |
| P3 | Host must be an IP or localhost, and Origin must match (DNS rebinding, CSRF). Open issue #241: some GET endpoints miss the check | `server.go:2749-2766`; [issue #241][i-241] | Random 128-bit token on every `/api/*` and `/raw` call (`server.blood:194, 228`). Terminal WebSocket also checks Origin (`term.blood:134-136, 300`). No Host check on HTTP | 🟡 |
| P4 | `safePath` rejects traversal | same | `safe_join` rejects absolute, `\`, NUL and `..` (`server.blood:290-299`) | ✅ |
| P5 | Symlink cycles handled; **open issue #186**: symlinks can escape the workspace | [issue #186][i-186] | Symlinks not resolved, so one pointing outside is followed (`server.blood:305-312`). `/api/external` serves any absolute `.py`/`.pyi` | 🟡 |
| P6 | Strict CSP on every response | changelog v0.1.11; `server.go:347` | `Content-Security-Policy: sandbox` on `/raw` (except PDF); none on the page | 🟡 |
| P7 | Non-image `/api/raw` as attachment + nosniff | changelog v0.1.11 | `/raw` with nosniff, `no-store` and a sandbox CSP (`server.blood:432-443`) | ✅ |
| P8 | Tokens stripped from errors; masked in settings (open issue #268: still returned by `/api/settings`) | [github-pr-review.md][p-pr]; [issue #268][i-268] | No secrets handled | ❌ (n/a until L13) |
| P9 | `debug.FreeOSMemory()` after 15 s idle | [editor-virtualization.md][p-virt] | Not needed in the same way (Blood has no garbage-collected heap; fastcode alone is 5–15 MB per README) | ❌ |

**Gaps:**
- **P1/P2 Remote (M).** A `--host` flag passed to `http.listen_on`. The terminal needs a
  second port exposed, or better, proxy the terminal WebSocket through the main port.
  Keep the token and add a loud warning. Also add a Host/Origin check.
- **P3 (S)** Add a Host header check on the HTTP API (defence in depth next to the token).
- **P5 (S)** Resolve the real path in `safe_join` and require it to stay under the root
  (px0 still has this bug open).
- **P6 (S)** Add a CSP to `/`. Self-host the JetBrains Mono font first (Q10). The page
  now carries an inline `<style id="fc-user-css">` and an inline `window.FC_CONFIG`
  script (`config_head`, `customize.blood:601-603`), so the policy needs a nonce or hash
  for those (or move them to fetched resources).

### Q. CLI, packaging, platforms

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| Q1 | One static Go binary, UI via `go:embed` | README | One binary, UI embedded by `tools/embed.sh` into `assets.blood` (README "Build and test"). Since the customisation work the binary also has subcommands: `fastcode guide`, `config`, `theme list/set/new/show/check/vars` (`CUSTOMIZE_USAGE`, `customize_cli.blood:6-15`); px0 has no equivalent (see §17). No `--version` yet (Q5) | ✅ |
| Q2 | 15 release binaries: darwin amd64/arm64, freebsd amd64/arm64, linux 386/amd64/arm/arm64/riscv64, netbsd, openbsd amd64/arm64, windows 386/amd64/arm64, plus checksums | [releases][p-releases] (v0.1.22 assets) | Build from source only | ❌ |
| Q3 | `curl -fsSL https://px0.ai/install.sh \| sh` (prefers writable `~/.local/bin`) | README; `install.sh` | `./build.sh install` copies to `~/.local/bin` | ❌ |
| Q4 | `--update` with SHA-256 check; background check with a restart notice; `-no-update` | changelog v0.1.3, v0.1.11, v0.1.14 | — | ❌ |
| Q5 | `-version`, `-v` | `main.go:46-47` | — | ❌ |
| Q6 | `-quiet`, `-verbose` (request log), `-no-color` | `main.go:50-52` | — | ❌ |
| Q7 | `Dockerfile`; container recipe in docs | repo root | — | ❌ |
| Q8 | macOS, Linux, BSD, Windows; WSL browser-launch delay | releases; changelog v0.1.3 | Linux/WSL in practice (ptys, epoll, freedesktop Trash); macOS probable; no Windows (`safe_join` rejects `\`) | 🟡 |
| Q9 | `benchmark.sh` with a 3 GB corpus and a VS Code comparison; BENCHMARKS.md | repo | Measured PSS tables in the README; no script | 🟡 |
| Q10 | Mermaid cached and served from the same origin. But the page itself loads JetBrains Mono from Google Fonts | `web/index.html:11-13` | Also loads Google Fonts (`ui/index.html:8-10`) | 🟡 |
| Q11 | Anonymous PostHog telemetry, on by default, `-no-telemetry` to opt out | `internal/telemetry/telemetry.go`; `main.go:53` | No telemetry or network calls besides fonts and `git fetch` | 🟡 (by design) |

**Gaps:**
- **Q5/Q6 (S).**
- **Q2/Q3 (M)** A release workflow building Linux x86_64/arm64 (and macOS if Blood
  targets it), plus a checksum file. An install script only once releases exist.
- **Q4 (M)** only after Q2.
- **Q10 (S)** Embed the font (woff2 in `assets.blood`) so fastcode works fully offline
  and can ship a strict CSP.
- **Q9 (S)** A script around the existing measurement method.
- **Q11** Do not add telemetry: fastcode having none is a deliberate advantage.

### R. Extensibility

| ID | px0 | px0 evidence | fastcode | Status |
|---|---|---|---|---|
| R1 | One CSS file per theme with a documented token list; adding a theme means copying a CSS file into `web/themes/` and **rebuilding** px0 ([styling-and-themes.md §3][p-styling]) | `web/themes/` | User themes are JSON files in the config folder, no rebuild: `extends` another theme, only the changed colours listed, validated (`fastcode theme check`), applied live; every colour documented (`fastcode theme vars`, `docs/customize.md` "Colours"); terminal palette per theme; `custom.css` for anything else (`customize.blood`, `load_config` 536, `config_head` 601) | ✅ |
| R2 | `GitProvider` interface for forges | `forge.go` | — | ❌ |
| R3 | Harness presets and `{prompt}` templates | `agent.go`; `px0-ai/harness` module | — | ❌ |

**Gaps:** **R2/R3** follow L and B. The customisation pattern in `docs/customize.md`
("To add another kind of customisation (keybindings, say)…") is the natural place for
future extension points such as keybindings or agent command templates (B11).

---

## 17. Where fastcode goes beyond px0

All of these are verified in fastcode's code. Where px0's own issues request the same
thing, the issue is linked.

| fastcode feature | fastcode evidence | px0 |
|---|---|---|
| **A real code editor**: CodeMirror 6, no edit mode, multi-cursor (`Ctrl+Alt+↑/↓`), rectangular selection, auto-close brackets, comment toggle, move/copy/delete line, indent commands, undo history | `web/src/editor.js:477-513` | Read-only viewer plus textarea quick edit ([file-editing.md][p-edit]) |
| **Autosave** (1 s after typing, on tab switch, blur or close) with Edited / Saving… / Saved states; hash-checked saves that never overwrite external changes (409 → Reload / Keep mine) | README "Saving"; `ui/index.html:1172-1194, 1208`; `server.blood:381-392` | Manual `Ctrl+S` in edit mode only |
| **Code folding** (syntax and indentation, fold-all keys) | `editor.js:153-168, 486, 492-494` | Missing; [issue #260][i-260] |
| **Editable rendered Markdown** with byte-exact write-back of untouched blocks, a format bar, typing shortcuts and HTML/Markdown paste | README; `doc.blood`; `ui/index.html:1506-2138` | Preview only |
| **Editable CSV/TSV grid** (add/remove rows and columns, quoting preserved) | `ui/index.html:1402-1479` | Read-only table |
| **Integrated terminal**: xterm.js + WebGL, several shells, survives page reloads with scrollback replay, flow control, full-screen TUIs, agent CLIs | `term.blood`; `web/src/term.js`; `tests/e2e/term.mjs` | Missing; [issue #159][i-159] asks for an integrated terminal with harness sessions |
| **Deep Python tooling**: completion with auto-imports, signature help, rename with preview, quick fixes, organize imports, ruff/black formatting and format-on-save, inlay hints, go to implementation, breadcrumbs, workspace symbols, interpreter discovery (venv, Poetry, Pipenv, pyenv, conda, uv) and switching | README; `docs/python.md`; `ui/index.html:2346-2646`; `pyenv.blood` | Definition, references, hover, diagnostics, call hierarchy only; no completion, rename or formatting |
| **Breadcrumbs** | `paintCrumbs`, `ui/index.html:2603` | Missing; [issue #117][i-117] |
| **Local branch-vs-base review** (`git diff base...head` for any local ref, fuzzy branch picker, Fetch, commits list, stacked lazy diffs, J/K/V keys, Viewed memory) | `pr.blood`; `ui/index.html:2836-3091` | Only HEAD diffs locally; [#288][i-288], [#271][i-271], [#86][i-86], [#71][i-71] ask for this |
| **Delete to the system Trash** (restorable) from the tree or the Del key | `server.blood:409-430`; `ui/index.html:881-894, 3148-3152` | No delete at all |
| **PDF, audio and video viewers** | `ui/index.html:1394-1395` | Missing; [issue #73][i-73] (PDF) |
| **Session token** on every API call and an Origin-checked terminal | `main.blood:58-69`; `server.blood:194, 228`; `term.blood:134-136` | No token; relies on Host/Origin checks, with open issues [#241][i-241] and [#207][i-207] |
| **No telemetry, no auto-update network calls** | whole codebase | Anonymous PostHog telemetry on by default (`internal/telemetry`) |
| **Customisation without rebuilding**: user themes as JSON with `extends` (change one colour), validation with exact error lines, a per-theme terminal palette, `fontFamily`/`fontSize`, `custom.css`, all picked up by open pages within ~2 s without reload | `customize.blood`; `docs/customize.md`; `pollConfig`, `ui/index.html:761` | New themes are CSS files compiled into the binary; adding one means editing `web/themes/` and rebuilding ([styling-and-themes.md §3][p-styling]) |
| **Agent-friendly configuration**: `fastcode guide` prints a complete customisation guide, also written as `AGENTS.md` into the config folder on start; terminal shells get `FASTCODE_CONFIG_DIR`, `FASTCODE_GUIDE` and `FASTCODE_BIN`, so an AI agent in fastcode's own terminal can retheme fastcode; `fastcode theme new/check/set` give it a scaffold-validate-apply loop | `customize_cli.blood` (`write_agent_guide` 135); `main.blood:206-211`; `term.blood` `TermConfig.env` | Agents are used to edit code, not to configure px0; settings only through the modal or `settings.json` |
| **Theme CLI**: `fastcode theme list/set/new/show/check/vars` | `customize_cli.blood:6-15` | Themes only from the palette or Settings |
| **Lower memory for the server process**: 5–15 MB | README "Memory" | ~20–30 MB RSS claimed ([BENCHMARKS.md][p-bench]); not measured side by side here |
| **Problems panel and F8 next-problem** | `ui/index.html:2763`; `editor.js:496` | Problems pane exists (v0.1.11); no F8 found |
| **Bottom panel with references, search, problems and terminal together** | `ui/index.html:620, 2650` | Right inspector without a terminal |

---

## 18. Prioritised roadmap

The order favours value per effort and fit with fastcode's "editor first, no cloud"
character. Each line names the gap IDs above.

### 18.1 Quick wins (S, about a day each)

1. **Command palette** (`Ctrl+Shift+P`, `F1`, `>` in `Ctrl+P`) listing every existing
   command with its key — D3, N9.
2. **Find and search options**: match case, whole word, regex in the find bar; same three
   in workspace search; a configurable result cap — D6, D7, D8, D11.
3. **Tab keys and menu**: `Ctrl+Tab`, `Alt+1…9`, close others/right/left/all, reopen
   closed tab — J13, J14, J15.
4. **`Ctrl+B` sidebar toggle** with a visible restore button (today a hidden sidebar
   cannot come back) — J8.
5. **Copy reference / copy for agent / send selection to terminal** — C2, C3. This goes
   beyond px0, thanks to the terminal.
6. **More built-in themes** (port px0's MIT palettes, or ship them as example theme files)
   and live preview in the existing theme picker — N3, N4.
7. **New folder**, copy absolute path / file name — J10, C7.
8. **Markdown polish**: alert callouts, copy buttons on code blocks, image lightbox,
   broken-image card — G2, G5, G9, G10.
9. **Image zoom, pan and background modes** — I2–I4.
10. **CSV delimiter sniffing** — H2.
11. **CLI basics**: `--version`, `fastcode file:line[:col]` — Q5, D18.
12. **Stock CodeMirror options**: rainbow brackets, render whitespace, scroll past end,
    line-number toggle — F3, F7, F11, F12.
13. **Security tidy-ups**: realpath check in `safe_join`, Host check, CSP on `/`,
    self-hosted font — P3, P5, P6, Q10.
14. **Correct version string** in the footer — O2.

### 18.2 High-value items (M)

1. **Git write loop**: stage/unstage ticks, commit panel, push, fast-forward pull, then
   hunk stage/discard — K11–K15, K12, K20.
2. **Live updates**: mtime polling (or inotify on the terminal thread) for git status, the
   tree and open tabs — K2, B9.
3. **Settings**: move the remaining `localStorage` options into the new `settings.json`,
   add tab size, line height and cursor keys, then a settings screen over the file —
   N1, N2, F8–F10.
4. **Language servers beyond Python** by generalising `lsp.blood` (TypeScript, Go, Rust,
   C/C++ first), plus a regex outline fallback — E1, E10, D16.
5. **Intra-line diff** and ignore-whitespace — K5, K6.
6. **Commit history browser**: recent and unpushed commits, per-commit file diffs pinned
   to a SHA, hover card — K16–K19.
7. **`.gitignore`-aware** quick open, search and tree dimming, plus user exclude globs —
   D9, J4.
8. **Mermaid** in Markdown (lazy bundle) — G3.
9. **Call hierarchy** for Python — E6.
10. **Vim mode** via `@replit/codemirror-vim` — F13.
11. **Static repository overview** on the empty state (no AI) — A1–A3.

### 18.3 Nice-to-haves and big bets (L, or outside today's scope)

1. **Agent handoff**: harness picker, inline edit and batches, built on the existing pty
   layer; later threads with per-turn snapshots and revert — B1–B8, B11.
2. **GitHub PR review** through `gh`: worktree checkout, description, CI checks, inline
   comments, submit review, merge — L1–L16. Other forges later.
3. **AI understanding**: change walkthroughs and verified execution flows — A4–A11.
4. **Remote mode**: `--host`, terminal proxied over the main port, `--base-path` — P1, P2.
5. **Multi-workspace launchpad** (or just a recent-folders list) — M1–M7.
6. **Releases**: prebuilt binaries, install script, self-update — Q2–Q4.
7. **Resource chip** in the status bar (RSS of fastcode and the language server) — O1.
8. **Tips system** (offline only) — N7.
9. **Huge-file mode** with ranged reads, and a capped or virtualized CSV grid — F14, H4.

---

## 19. Notes and limits

- The px0 docs lag its code in places. The code and the running binary were treated as
  ground truth:
  - The website says "Tokyo Night by default", but `settings.go` and the docs say
    Catppuccin Mocha.
  - `editor.minimap.enabled` is search-hit markers on the scrollbar, not a code minimap.
    The code minimap request is still open ([issue #101][i-101]).
  - The regex toggle in px0's in-file find is described in the docs but we did not find
    it in `find.js` (**unverified**).
- px0's AI, PR-forge, workbench-PR and agent features were **not exercised live**. px0
  was run with `-no-agent` and no forge token. Those rows rely on px0's docs, changelog
  and source.
- Performance numbers for px0 are its own claims ([BENCHMARKS.md][p-bench],
  [benchmarks page][w-bench]). No side-by-side measurement was made for this document.
- Counting: each row in §2 counts once. Rows marked "n/a" or "by design" still count with
  the status shown.

---

## 20. Sources

All accessed 2027-01-02.

**px0 repository** (commit `ba27239d1c2cec456f4ab159d1959324e5afea49`, tag v0.1.22)

- [p-repo]: https://github.com/px0-ai/px0
- [p-releases]: https://github.com/px0-ai/px0/releases/tag/v0.1.22
- [p-cu]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/code-understanding.md
- [p-wb]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/workbench.md
- [p-pr]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/github-pr-review.md
- [p-git]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/git-integration.md
- [p-lsp]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/lsp-code-intelligence.md
- [p-search]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/workspace-search.md
- [p-fuzzy]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/fuzzy-file-search.md
- [p-outline]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/symbol-outline.md
- [p-find]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/in-file-search.md
- [p-agent]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/agent-editing.md
- [p-threads]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/threads.md
- [p-sel]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/selection-actions.md
- [p-settings]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/settings-and-configuration.md
- [p-themes]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/themes-and-styling.md
- [p-vim]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/vim-mode.md
- [p-edit]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/file-editing.md
- [p-tree]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/file-explorer.md
- [p-md]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/markdown-preview.md
- [p-table]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/table-view.md
- [p-img]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/image-viewer.md
- [p-virt]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/editor-virtualization.md
- [p-remote]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/remote-workspaces.md
- [p-tips]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/tips-system.md
- [p-hl]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/syntax-highlighting.md
- [p-reload]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/file-reload-and-updates.md
- [p-ignore]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/indexing-and-ignore.md
- [p-styling]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/styling-and-themes.md
- [p-bench]: https://github.com/px0-ai/px0/blob/ba27239/BENCHMARKS.md
- Source files cited by path (`main.go`, `server.go`, `forge.go`, `agent.go`,
  `internal/settings/settings.go`, `internal/telemetry/telemetry.go`,
  `internal/render/render.go`, `web/src/palette.js`, `web/src/shortcuts.js`,
  `web/src/settings.js`, `web/src/markdown.js`, `web/src/diff.js`, `web/src/find.js`,
  `web/src/vim.js`, `web/themes/*.css`, `web/index.html`) are at the same commit under
  `https://github.com/px0-ai/px0/blob/ba27239/<path>`.

**px0 issues**

- Full list: https://github.com/px0-ai/px0/issues?q=is%3Aissue (288 issues and PRs
  retrieved through the GitHub API)
- [i-71]: https://github.com/px0-ai/px0/issues/71
- [i-73]: https://github.com/px0-ai/px0/issues/73
- [i-86]: https://github.com/px0-ai/px0/issues/86
- [i-101]: https://github.com/px0-ai/px0/issues/101
- [i-117]: https://github.com/px0-ai/px0/issues/117
- [i-159]: https://github.com/px0-ai/px0/issues/159
- [i-180]: https://github.com/px0-ai/px0/issues/180
- [i-186]: https://github.com/px0-ai/px0/issues/186
- [i-207]: https://github.com/px0-ai/px0/issues/207
- [i-224]: https://github.com/px0-ai/px0/issues/224
- [i-241]: https://github.com/px0-ai/px0/issues/241
- [i-260]: https://github.com/px0-ai/px0/issues/260
- [i-268]: https://github.com/px0-ai/px0/issues/268
- [i-271]: https://github.com/px0-ai/px0/issues/271
- [i-288]: https://github.com/px0-ai/px0/issues/288

**px0 website, docs and write-ups**

- [w-home]: https://px0.ai/
- [w-changelog]: https://px0.ai/changelog
- [w-docs]: https://px0.ai/docs
- [w-bench]: https://px0.ai/benchmarks
- Blog post "IDEs are dead, long live the IDE" (2026-09-15):
  https://px0.ai/blog/ides-are-dead-long-live-the-ide/
- Docs guides:
  - https://px0.ai/docs/guides/review-workbench/
  - https://px0.ai/docs/guides/github-pr-review/
  - https://px0.ai/docs/getting-started/quickstart/
  - https://px0.ai/docs/reference/architecture-and-internals/
- Third-party:
  - Tom Rochette's notes on px0: https://tomrochette.com/agents/surfaces/px0/
  - Hacker News submission "Px0 – a fast, lightweight, read-only IDE" (2026-09-13), via
    https://hngrok.com/item/49683668/px0-a-fast-lightweight-read-only-ide
- Local run: px0 v0.1.22 `linux-amd64` release binary (SHA-256 verified against
  `checksums.txt`), run headless against its own repository and viewed with Playwright
  Chromium (overview tab, editor, settings modal, palette).

[p-repo]: https://github.com/px0-ai/px0/tree/ba27239d1c2cec456f4ab159d1959324e5afea49
[p-releases]: https://github.com/px0-ai/px0/releases/tag/v0.1.22
[p-cu]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/code-understanding.md
[p-wb]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/workbench.md
[p-pr]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/github-pr-review.md
[p-git]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/git-integration.md
[p-lsp]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/lsp-code-intelligence.md
[p-search]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/workspace-search.md
[p-fuzzy]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/fuzzy-file-search.md
[p-outline]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/symbol-outline.md
[p-find]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/in-file-search.md
[p-agent]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/agent-editing.md
[p-threads]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/threads.md
[p-sel]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/selection-actions.md
[p-settings]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/settings-and-configuration.md
[p-themes]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/themes-and-styling.md
[p-vim]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/vim-mode.md
[p-edit]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/file-editing.md
[p-tree]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/file-explorer.md
[p-md]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/markdown-preview.md
[p-table]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/table-view.md
[p-img]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/image-viewer.md
[p-virt]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/editor-virtualization.md
[p-remote]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/remote-workspaces.md
[p-tips]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/tips-system.md
[p-hl]: https://github.com/px0-ai/px0/blob/ba27239/docs/features/syntax-highlighting.md
[p-reload]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/file-reload-and-updates.md
[p-ignore]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/indexing-and-ignore.md
[p-styling]: https://github.com/px0-ai/px0/blob/ba27239/docs/internals/styling-and-themes.md
[p-bench]: https://github.com/px0-ai/px0/blob/ba27239/BENCHMARKS.md
[w-changelog]: https://px0.ai/changelog
[w-bench]: https://px0.ai/benchmarks
[i-71]: https://github.com/px0-ai/px0/issues/71
[i-73]: https://github.com/px0-ai/px0/issues/73
[i-86]: https://github.com/px0-ai/px0/issues/86
[i-101]: https://github.com/px0-ai/px0/issues/101
[i-117]: https://github.com/px0-ai/px0/issues/117
[i-159]: https://github.com/px0-ai/px0/issues/159
[i-180]: https://github.com/px0-ai/px0/issues/180
[i-186]: https://github.com/px0-ai/px0/issues/186
[i-207]: https://github.com/px0-ai/px0/issues/207
[i-224]: https://github.com/px0-ai/px0/issues/224
[i-241]: https://github.com/px0-ai/px0/issues/241
[i-260]: https://github.com/px0-ai/px0/issues/260
[i-268]: https://github.com/px0-ai/px0/issues/268
[i-271]: https://github.com/px0-ai/px0/issues/271
[i-288]: https://github.com/px0-ai/px0/issues/288
