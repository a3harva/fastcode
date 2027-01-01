#!/bin/sh
# Builds fastcode. `./build.sh install` also copies it to ~/.local/bin (or $PREFIX/bin).
set -eu
cd "$(dirname "$0")"
# The editor bundle is committed; rebuild it when the web sources are installed.
if [ -d web/node_modules ]; then (cd web && npm run --silent build >/dev/null); fi
sh tools/embed.sh
blood build -o fastcode
if [ "${1:-}" = install ]; then
    dest="${PREFIX:-$HOME/.local}/bin"
    mkdir -p "$dest"
    install -m 755 fastcode "$dest/fastcode"
    echo "installed $dest/fastcode"
fi
