#!/bin/sh
# Builds a fresh git fixture for e2e2.mjs at $1.
set -eu
dir="$1"
rm -rf "$dir" "$dir-origin.git" "$dir-other"
mkdir -p "$dir/src/nested" "$dir/img"
here=$(cd "$(dirname "$0")" && pwd)
cd "$dir"
git init -q -b main
git config user.email t@t; git config user.name t
cp "$here/fixture-readme.md" README.md
printf 'import os\n\ndef main():\n    print("hi")\n\nprint(os.getcwd())\n' > app.py
printf 'name,qty\n"a, b",2\nc,3\n' > data.csv
printf 'export function deep(x: number): string {\n  return `v${x}`; // note\n}\n' > src/nested/deep.ts
printf '\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\1\0\0\0\1\x08\x06\0\0\0\x1f\x15\xc4\x89\0\0\0\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\0\0\0\0IEND\xaeB`\x82' > img/dot.png
mkdir -p docs/img && cp img/dot.png docs/img/dot.png
git add -A && git commit -qm init
# A PR: main gained a feature commit after develop branched off, and develop moved on too.
git branch develop
mkdir -p lib && printf 'def feature():\n    return "new"\n' > lib/feature.py
git add -A && git commit -qm "Add feature"
git checkout -q develop && printf 'base only\n' > base_only.txt && git add -A && git commit -qm "Base moves on" && git checkout -q main
# A remote: origin has every branch; then someone else pushes `hotfix`, which only a fetch sees.
git clone -q --bare . "$dir-origin.git"
git remote add origin "$dir-origin.git" && git fetch -q origin
git clone -q "$dir-origin.git" "$dir-other"
(cd "$dir-other" && git config user.email o@o && git config user.name o && git checkout -q -b hotfix && printf 'fix\n' > fix.txt && git add -A && git commit -qm fix && git push -q origin hotfix)
sed -i 's/A second line/A 2nd line/' README.md
printf 'remember\n' > todo.txt
