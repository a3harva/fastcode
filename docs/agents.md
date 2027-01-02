# The Agents view

fastcode's third view (after Code and PR) is for the AI coding agents you run in tmux: pi,
Claude Code, Codex, aider, opencode, Gemini CLI. Open it with the **Agents** button in the top
bar or **Ctrl+Shift+A**. The file tree is hidden; the project name is at the top, the selected
agent's live terminal fills the centre, and a card per agent sits on the right, with
**Completed agents (N)** folded at the bottom.

## Which agents are shown

An agent is a tmux pane that

1. has its current folder in the project or in any git worktree of the same repository (the
   folders `git worktree list --porcelain` prints for the opened folder; the deepest one that
   contains the pane wins), and
2. runs an agent program: the pane's foreground command, or the nearest process below the
   pane's shell (breadth-first over `ps`, so a `pi` that starts a `claude -p` helper is still
   `pi`), is one of `pi`, `claude`, `codex`, `aider`, `opencode`, `gemini`: as the program
   itself, or as the script an interpreter runs (`node .../bin/codex`,
   `node .../@anthropic-ai/claude-code/cli.js`, `python -m aider`).

Plain shells, other programs, and agents in other folders are not listed. There is no
"whole machine" switch yet.

The card's name is the tmux session name, or the session's `@fastcode_name` option if set:

    tmux set -t my-session @fastcode_name "TypeScript LSP"

The rules are pure functions in `agents.blood` (`detect_tool`, `tool_of`, `match_worktree`),
tested in `agents_tests.blood`.

## Status

The view polls `GET /api/agents` every 2 seconds, and only while it is open (plus once when the
page loads, for the count on the button). One poll runs two small shell scripts: a snapshot
(`git worktree list`, `tmux list-panes -a`, `tmux list-clients`, `ps`), then, for agent panes
only, `tmux capture-pane -p -J` of the last 40 lines and `git rev-list --count main..HEAD` per
worktree.

| Status | Rule |
|---|---|
| working | a busy marker near the bottom of the screen (pi's `⠴ Working ───`, Claude's or Codex's `esc to interrupt`), or output in the last 3 seconds (`window_activity`) |
| waiting for input | otherwise: quiet at its prompt |
| exited | the pane is dead, or the session or agent disappeared since the last poll (kept until you dismiss the card) |

The card also shows the status's age, the tool, the **last meaningful line** (the screen above
the agent's input box and status rows, skipping rules, box edges, spinners and prompts), and
chips for the worktree (`project root` for the main checkout) and the branch with the number of
commits ahead of `main` (or `master`). Waiting agents sort first, then working ones, newest
output first. The button's badge counts waiting agents (amber) or, if none, working ones.

## The terminal

The centre is the agent's real tmux session: an xterm.js terminal (the same code as the bottom
panel's) on the terminal server's WebSocket with `tmux=<session>`, which runs
`tmux attach-session -t =<session>` in a pty instead of your shell. It shows the agent's own UI
and your tmux status bar, with no restyling, and you type straight into it. These terminals are
separate from the bottom panel's.

**Sizing.** fastcode attaches straight to the agent's session. There is no grouped `fc-view-*`
session, so nothing can leak and the status bar shows your session's real name.

- *While your own terminal is attached to that session*, fastcode's client gets the tmux client
  flag `ignore-size`, so your terminal alone decides the window size. The xterm takes exactly
  your client's columns and rows (from `tmux list-clients`) and scales its font down if that
  doesn't fit, so lines wrap exactly as in your terminal and nothing resizes under you.
- *Otherwise* fastcode attaches as a normal client, fills the centre, and tmux sizes the window
  to it. `ignore-size` can't be used here: tmux 3.4 skips `ignore-size` clients whenever any
  normal client is attached anywhere on the server (`ignore_client_size` in `resize.c`), so the
  window would stay at its old size.

fastcode tells its own clients apart from yours by their parent process (the tmux client is
fastcode's child) or the `ignore-size` flag. When that changes (you attach or detach your
terminal), the view reattaches in the other mode at the next poll.

A grouped session (`new-session -t`) was considered and rejected: the windows are still shared,
so the size fight is the same; it adds a session that can leak; and its status bar shows the
group's name instead of yours.

**Switching** between agents keeps the four most recently viewed terminals attached and
hidden. Measured in `tests/e2e/agents-run.sh`: a first open takes about 150–350 ms (load the
xterm, attach, first redraw); switching back to a kept one is under 100 ms.

**Detaching.** Leaving the view, closing the page or dropping the WebSocket hangs up the tmux
client (the terminal server sends SIGHUP to the pty instead of keeping it, as it does for
shells). The agent keeps running.

**Safety.** `tmux=` only accepts names made of letters, digits, `-` and `_` that
`tmux list-sessions` lists, as an argv (no shell). The token and `Origin` checks of the
terminal server apply as for any terminal.

## Eye and x

- **Eye** (on a card when you hover it, and in the terminal's header): *mark completed*. The
  agent moves to **Completed agents**; tmux is not touched. The choice is stored in
  `agents.json` in the config folder, `{"hidden": ["<session>@<session_created>"]}`, so a new
  session that reuses the name shows up again. Keys of sessions that no longer exist are
  dropped on the next change. The eye in the Completed list brings an agent back.
- **x**: *kill*. A popover asks "Kill tmux session X? Its worktree and branch are kept.", then
  fastcode runs `tmux kill-session -t =X`. The server only kills sessions that are agents of
  the opened folder. It works from the cards, the header and the Completed list. On an exited
  card, both buttons just dismiss it.

## Fonts and colours

The agent terminal uses the same font, size and palette as the bottom-panel terminal, so
nothing changes unless you set something. The optional `"terminal"` section of
`settings.json` changes both kinds of terminal:

    "terminal": {
      "fontFamily": "Cascadia Mono, monospace",
      "fontSize": 14,
      "colors": { "background": "#0c0c0c" },
      "scheme": "One Half Dark",
      "schemeFile": "<path to Windows Terminal's settings.json>"
    }

`scheme` + `schemeFile` import a colour scheme from the `"schemes"` list of Windows Terminal's
`settings.json` (comments and trailing commas are allowed; its built-in schemes are not in that
file). `colors` wins over the scheme, and both win over the theme's `"terminal"` colours.
Truecolor output from agents is shown as is. See [customize.md](customize.md).

## tmux server

fastcode talks to the tmux server in `$TMUX` when it runs inside tmux, else tmux's default.
`FASTCODE_TMUX_SOCKET` overrides it: a name (`tmux -L`) or, with a `/`, a path (`tmux -S`).
The browser tests use it to run on a private server, so they never touch your sessions.

## Code

| Part | Where |
|---|---|
| listing, status, eye, kill | `agents.blood` (`list_agents`, `set_hidden`, `kill_agent`); routes `/api/agents`, `/api/agents/hide`, `/api/agents/kill` in `server.blood` |
| tmux attach | `term.blood` (`tmux=` and `ignore=` in the upgrade request, `tmux_attach_args`) |
| the view | the `Agents view` section of `ui/index.html` (`AG`, `agPoll`, `agDraw`, `agShowTerm`, `agSize`) |
| terminal settings | `customize.blood` (`TermSettings`, `windows_terminal_scheme`) |
| tests | `agents_tests.blood`; `tests/e2e/agents-run.sh` + `agents.mjs` with `fake-agent.cjs` |

## Not in v1

- A "New agent" button (pick a worktree, a tool and a prompt).
- Showing agents from other folders.
- Windows Terminal's built-in schemes (only the ones in its `settings.json`).
