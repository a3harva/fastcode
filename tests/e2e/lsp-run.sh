#!/bin/sh
# Browser tests for the Python language features. Needs Node, uv, basedpyright or pyright,
# and ruff on PATH. Usage: tests/e2e/lsp-run.sh [ty|basedpyright-langserver|pyright-langserver]
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=${TMPDIR:-/tmp}/fastcode-e2e-run
mkdir -p "$work"
if [ ! -d "$work/node_modules/playwright" ]; then
    (cd "$work" && npm init -y >/dev/null && npm i playwright@1 >/dev/null && npx playwright install chromium-headless-shell)
fi
cp "$here/lsp.mjs" "$work/lsp.mjs"
sh "$here/pyfixture.sh" "$work/pyfix"
log="$work/lsp-server.log"
# a private config folder, so the tests never touch the real ~/.config/fastcode
FASTCODE_CONFIG_DIR="$work/lsp-config"; export FASTCODE_CONFIG_DIR
rm -rf "$FASTCODE_CONFIG_DIR"
"$repo/fastcode" --no-open --port 0 "$work/pyfix" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cd "$work" && node lsp.mjs "$url" "$work/pyfix" "${1:-}"
