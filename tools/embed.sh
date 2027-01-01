#!/bin/sh
# Regenerates assets.blood from ui/index.html and ui/editor.bundle.js (Blood has no file
# embedding, so each is a raw string literal with enough `#`s that its text can't close it early).
set -eu
cd "$(dirname "$0")/.."
emit() {  # function-name file doc
    hashes='#'
    while grep -q "\"$hashes" "$2"; do hashes="$hashes#"; done
    printf '/// %s Generated from %s by tools/embed.sh; do not edit.\npub fn %s() -> str {\n    r%s"' "$3" "$2" "$1" "$hashes"
    cat "$2"
    printf '"%s\n}\n\n' "$hashes"
}
{
    printf 'namespace fastcode\n\n'
    emit ui_html ui/index.html "The editor page."
    emit editor_js ui/editor.bundle.js "The code editor (CodeMirror 6 and its language server client), built from web/src by esbuild."
    emit term_js ui/term.bundle.js "The terminal (xterm.js), built from web/src/term.js by esbuild."
} > assets.blood
