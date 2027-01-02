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

There are two states: **working** (blue, with a spinner) and **done** (green, with a check).

**Agents report their own state.** An agent in tmux runs

    fastcode agent working "Writing the migration"
    fastcode agent done "Ready for review: 3 commits on feat/x"

which sets options on its own tmux pane (`$TMUX_PANE`, and nothing else): `@fastcode_status`
(`working` or `done`), `@fastcode_note` (unset without a note) and `@fastcode_at` (when). The
poll reads them with the panes. The note replaces the card's grey last line. Outside tmux the
command fails with "not inside tmux". It honours `FASTCODE_TMUX_SOCKET` like the rest of
fastcode. `fastcode guide` tells agents about it.

| Reported | Shown |
|---|---|
| `working` | working |
| `done` | done, unless a busy marker (below) is on screen *and* the window printed something after the report: then working, so a stale done can't hide new work |
| nothing | working if there is a busy marker near the bottom of the screen (pi's `⠴ Working ───`, Claude's spinner row `✻ Thinking…`, or `esc to interrupt`) or output in the last 3 seconds (`window_activity`); otherwise done |

A pane whose process has exited is done. So is an agent whose session or process disappeared
since the last poll: its card stays, marked "session ended", until you dismiss it.

**Automatic hooks** (optional, never installed by fastcode): `fastcode agent hooks` prints
both of these.

- Claude Code, in `~/.claude/settings.json`:

      {
        "hooks": {
          "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "fastcode agent working || true" }] }],
          "Stop": [{ "hooks": [{ "type": "command", "command": "fastcode agent done || true" }] }]
        }
      }

- pi, as `~/.pi/agent/extensions/fastcode-status.ts` (or `pi -e <file>`). It uses
  `agent_settled` rather than `agent_end`, because pi may retry or continue after `agent_end`:

      import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

      export default function (pi: ExtensionAPI) {
        const bin = process.env.FASTCODE_BIN || "fastcode";
        const report = (state: string) => {
          if (process.env.TMUX_PANE) pi.exec(bin, ["agent", state]).catch(() => {});
        };
        pi.on("agent_start", async () => report("working"));
        pi.on("agent_settled", async () => report("done"));
      }

  Tested: loaded with `pi -e` in tmux, it set `working` when a prompt started and `done` when
  pi finished.

The card also shows the status's age, the tool, the **last meaningful line** (the screen above
the agent's input box and status rows, skipping rules, box edges, spinners and prompts), and
chips for the worktree (`project root` for the main checkout) and the branch with the number of
commits ahead of `main` (or `master`). Cards are pinned: they are ordered by session creation
time (`#{session_created}`, then pane), oldest first, so new agents are added at the bottom and
nothing moves when a status or the output changes; an ended card keeps its place. The Completed
list is in the order the agents were marked completed. The button's badge counts working
agents; the line at the top reads "N working · N done · N completed".

## The terminal

The centre is the agent's real tmux session: an xterm.js terminal (the same code as the bottom
panel's) on the terminal server's WebSocket with `tmux=<session>`, which runs
`tmux attach-session -t =<session>` in a pty instead of your shell. It shows the agent's own UI
and your tmux status bar, with no restyling, and you type straight into it. These terminals are
separate from the bottom panel's.

**Sizing.** The terminal always fills the centre panel, width and height: it is re-fitted when
it is shown, when you switch agents and whenever the panel resizes, and it has no scrollback
of its own (tmux keeps the history), so no cells go to a scrollbar. fastcode attaches straight
to the agent's session as a normal client. There is no grouped `fc-view-*` session, so nothing
can leak and the status bar shows your session's real name. With tmux's default
`window-size latest`, the window takes the size of the client used last: fastcode's while you
use the Agents view, your own terminal's again when you type there. Both agents redraw on the
change.

With several terminals on one session (your own, a second fastcode page), tmux's "latest" is
the client that last attached, typed or changed size. A fastcode page that only *shows* or
focuses a kept terminal would do none of these, and tmux would draw its dotted "window smaller
than this terminal" area. So whenever an agent terminal is shown again, focused, or the page
gets focus, the page sends `t` to the terminal server, which finds fastcode's own tmux client
by its process id (`list-clients -F '#{client_pid} #{client_name}'`) and runs
`switch-client -c <client> -t =<session>`, which makes that client the latest. At most once
every half second (a click always); keystrokes count by themselves.

Earlier builds attached with the client flag `ignore-size` and gave the xterm your own
terminal's exact size. That left an empty strip beside the terminal whenever the sizes
differed, and tmux 3.4 ignores `ignore-size` clients altogether whenever any normal client is
attached anywhere on the server (`ignore_client_size` in `resize.c`). A grouped session
(`new-session -t`) doesn't help either: the windows are still shared, so the size follows the
same rule, and it adds a session that can leak.

fastcode tells its own tmux clients apart from yours by their parent process (the tmux client
is fastcode's child). That count is what the kill confirmation warns about.

**Switching** between agents keeps the four most recently viewed terminals attached and
hidden. Measured in `tests/e2e/agents-run.sh`: a first open takes about 130–350 ms (load the
xterm, attach, first redraw), and switching back to a kept one about 80–120 ms.

**Server gone.** If fastcode stops, or restarts (which gives it a new token), an open page
shows "fastcode stopped" or "This page's session has ended" instead of going quiet. The agents
in tmux keep running either way.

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
- **x**: *kill*. A popover names the session ("Kill tmux session X?", with the card's name, the
  tool and the worktree; "Its worktree and branch are kept."), then fastcode runs
  `tmux kill-session -t =X`. The server only kills sessions that are agents of the opened
  folder. Two cases get an extra warning and a **Kill anyway** button, and the server refuses
  them without that second confirmation (`force=1`):
  - the session fastcode itself runs in (from `$TMUX_PANE`);
  - a session that another terminal is showing right now (a tmux client that isn't
    fastcode's), which may be the terminal you are using. It works from the cards, the header and the Completed list. On the card of
  an agent whose session ended, both buttons just dismiss it.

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
