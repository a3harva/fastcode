#!/bin/sh
# Browser tests for the integrated terminal (xterm.js over the pty WebSocket), with latency
# numbers. Runs vim, less, top, tmux, python, claude and pi when installed. Usage: tests/e2e/term-run.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/term.mjs" "$work/term.mjs"
sh "$here/fixture.sh" "$work/tfix"
log="$work/term-server.log"
# a private config folder, so the tests never touch the real ~/.config/fastcode
FASTCODE_CONFIG_DIR="$work/term-config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
"$repo/fastcode" --no-open --port 0 "$work/tfix" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node term.mjs "$url" "$work/tfix"
