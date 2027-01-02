This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).

## After merging to main

Whenever a task is finished and merged into `main`, install the new build so the `fastcode` command on this machine is the latest:

1. In the main checkout, on `main`, run `./build.sh install`. It rebuilds the web bundle (if `web/node_modules` exists), re-embeds the assets, builds the binary and copies it to `~/.local/bin/fastcode` (or `$PREFIX/bin`).
2. Check it worked: `git status` is still clean (the rebuilt bundles match what is committed), and the installed `fastcode` shows the new behaviour (for example `fastcode --help`).
3. A `fastcode` that is already running keeps the old version until it is restarted. Say so in your report; do not kill it yourself.
