#!/bin/sh
# Benchmarks quick open and search in files on FOLDER (see docs/search.md).
# Usage: tools/search-bench.sh FOLDER [BINARY]   BINARY defaults to ./fastcode.
# Uses the Playwright install that tests/e2e/run.sh makes under ${TMPDIR:-/tmp}.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/.." && pwd)
bin=${2:-$repo/fastcode}
work=${TMPDIR:-/tmp}/fastcode-e2e-run
[ -d "$work/node_modules/playwright" ] || { echo "run tests/e2e/run.sh once first (installs Playwright)"; exit 1; }
log=$(mktemp)
FASTCODE_CONFIG_DIR="$work/bench-config" "$bin" --no-open --port 0 "$1" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true; rm -f "$log"' EXIT
for _ in $(seq 30); do grep -q 'http://' "$log" && break; sleep 0.3; done
url=$(grep -o 'http://[^ ]*' "$log")
cp "$here/search-bench.mjs" "$work/search-bench.mjs"
cd "$work" && node search-bench.mjs "$url"
