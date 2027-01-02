#!/bin/sh
# Browser tests for fastcode. Needs Node; installs Playwright's headless Chromium on first run.
# Usage: tests/e2e/run.sh   (from anywhere; builds nothing, uses ./fastcode from the repo root)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/e2e.mjs" "$work/e2e.mjs"
sh "$here/fixture.sh" "$work/fixture"
# a private Trash, so the delete tests never touch the real one
XDG_DATA_HOME="$work/xdg"; export XDG_DATA_HOME
rm -rf "$XDG_DATA_HOME"
log="$work/server.log"
# a private config folder, so the tests never touch the real ~/.config/fastcode
FASTCODE_CONFIG_DIR="$work/config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
"$repo/fastcode" --no-open --port 0 "$work/fixture" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node e2e.mjs "$url" "$work/fixture"
