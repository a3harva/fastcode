#!/bin/sh
# Browser tests for the TypeScript / JavaScript language features. Needs Node and a TypeScript
# language server (TypeScript 7's tsc, tsgo, vtsls or typescript-language-server).
# Usage: tests/e2e/tslsp-run.sh [tsc|tsgo|vtsls|typescript-language-server]
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/tslsp.mjs" "$work/tslsp.mjs"
sh "$here/tsfixture.sh" "$work/tsfix"
# typescript-language-server drives tsserver, which TypeScript 7 no longer ships: give the
# project its own TypeScript 5, as a real project would have
if [ "${1:-}" = typescript-language-server ]; then
    [ -d "$work/ts5/node_modules/typescript" ] || (mkdir -p "$work/ts5" && cd "$work/ts5" && npm init -y >/dev/null && npm i typescript@5 >/dev/null)
    ln -s "$work/ts5/node_modules/typescript" "$work/tsfix/node_modules/typescript"
fi
log="$work/tslsp-server.log"
# a private config folder, so the tests never touch the real ~/.config/fastcode
FASTCODE_CONFIG_DIR="$work/tslsp-config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
"$repo/fastcode" --no-open --port 0 "$work/tsfix" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node tslsp.mjs "$url" "$work/tsfix" "${1:-}"
