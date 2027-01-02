#!/bin/sh
# Browser tests for user customisation: a temporary config folder with a user theme, settings
# and custom.css, edited while the page is open. Usage: tests/e2e/customize-run.sh
# (uses ./fastcode from the repo root; never touches the real ~/.config/fastcode)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/customize.mjs" "$work/customize.mjs"
sh "$here/fixture.sh" "$work/cfix"
FASTCODE_CONFIG_DIR="$work/customize-config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
mkdir -p "$FASTCODE_CONFIG_DIR/themes"
# a theme and settings written the way the guide tells an agent to
"$repo/fastcode" theme new gruvbox-dark --from github-dark >/dev/null
node -e '
const fs = require("fs"), p = process.argv[1], t = JSON.parse(fs.readFileSync(p, "utf8"));
t.name = "Gruvbox Dark"; t.colors.bg = "#282828"; t.colors.bg2 = "#1d2021"; t.colors.fg = "#ebdbb2"; t.terminal.red = "#cc241d";
fs.writeFileSync(p, JSON.stringify(t, null, 2));
' "$FASTCODE_CONFIG_DIR/themes/gruvbox-dark.json"
"$repo/fastcode" theme check >/dev/null
"$repo/fastcode" theme set gruvbox-dark >/dev/null
log="$work/customize-server.log"
"$repo/fastcode" --no-open --port 0 "$work/cfix" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node customize.mjs "$url" "$FASTCODE_CONFIG_DIR" "$repo/fastcode"
