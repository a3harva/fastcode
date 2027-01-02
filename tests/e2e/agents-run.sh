#!/bin/sh
# Browser tests for the Agents view. Starts throwaway tmux sessions running a fake agent on a
# PRIVATE tmux server (its own -L socket, no config file), in temporary git worktrees, and points
# fastcode at that server with FASTCODE_TMUX_SOCKET. Never touches the user's tmux server.
# Usage: tests/e2e/agents-run.sh   (uses ./fastcode from the repo root)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/agents.mjs" "$work/agents.mjs"
sock="fc-e2e-$$"
FASTCODE_TMUX_SOCKET="$sock"; export FASTCODE_TMUX_SOCKET
unset TMUX TMUX_PANE
T() { tmux -L "$sock" -f /dev/null "$@"; }
fix="$work/agfix"
rm -rf "$fix" "$fix-wt" "$fix-outside" "$work/agbin"
mkdir -p "$fix" "$fix-wt" "$fix-outside" "$work/agbin"
# fake agents, named after the tools so fastcode recognises `node .../pi` and so on
for t in pi claude codex; do cp "$here/fake-agent.cjs" "$work/agbin/$t"; done
echo '{"type": "commonjs"}' > "$work/agbin/package.json"
(
    cd "$fix"
    git init -q -b main
    git config user.email t@example.com; git config user.name t
    echo "# demo" > README.md; git add -A; git commit -qm init
    git worktree add -q -b feat/one "$fix-wt/one"
    git worktree add -q -b feat/two "$fix-wt/two"
    cd "$fix-wt/one" && echo 1 > one.txt && git add -A && git commit -qm one && echo 2 >> one.txt && git commit -qam two
)
FASTCODE_CONFIG_DIR="$work/agents-config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
log="$work/agents-server.log"
cleanup() {
    [ -n "${pid:-}" ] && kill "$pid" 2>/dev/null || true
    T kill-server 2>/dev/null || true
    [ -n "${cpid:-}" ] && { pkill -P "$cpid" 2>/dev/null; kill "$cpid" 2>/dev/null; } || true
}
trap cleanup EXIT
# the fake agents report their state with this build (`fastcode agent ...`)
FASTCODE_BIN="$repo/fastcode"; export FASTCODE_BIN
T new-session -d -s ag-main -x 120 -y 36 -c "$fix" "node $work/agbin/pi"
T set-option -g status-right "e2e"
T new-session -d -s ag-one -x 120 -y 36 -c "$fix-wt/one" "node $work/agbin/claude --work 900"
T new-session -d -s ag-two -x 120 -y 36 -c "$fix-wt/two" "node $work/agbin/codex"
T set-option -t ag-two @fastcode_name "Docs writer"
T new-session -d -s ag-out -x 120 -y 36 -c "$fix-outside" "node $work/agbin/pi"
T new-session -d -s ag-shell -x 120 -y 36 -c "$fix" "sh"
# the "user's own terminal": a 100x30 client attached to ag-main
(sleep 3600 | script -qfc "stty rows 30 cols 100; tmux -L $sock attach -t ag-main" /dev/null >/dev/null 2>&1) &
cpid=$!
"$repo/fastcode" --no-open --port 0 "$fix" >"$log" 2>&1 &
pid=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node agents.mjs "$url" "$sock" "$fix" "$FASTCODE_CONFIG_DIR" "$work/agbin" "$pid"
