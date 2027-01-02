<!-- The part up to "For developers" is `FASTCODE_CONFIG_DIR="~/.config/fastcode" fastcode guide`; regenerate it when the guide changes. -->

# Customising fastcode

fastcode is a browser-based editor. Its look is customised through files in a config
folder, not in its source: **do not edit or rebuild fastcode**. Open fastcode pages pick up
changes to these files within about 2 seconds, with no reload. This guide is complete: you
don't need fastcode's source to customise it.

Config folder: `~/.config/fastcode`
(`$FASTCODE_CONFIG_DIR`, else `$XDG_CONFIG_HOME/fastcode`, else `~/.config/fastcode`)

| File | Purpose |
|---|---|
| `settings.json` | `{"theme": "<id>", "fontFamily": "...", "fontSize": 14, "terminal": {...}}` |
| `themes/<id>.json` | your themes; `<id>` is lowercase letters, digits, `-`, `_` |
| `custom.css` | extra CSS for anything themes can't do, applied last |

Run the commands below as `fastcode ...`. Inside fastcode's terminal, if `fastcode` is not on
PATH, use `"$FASTCODE_BIN" ...` instead.

## Change the theme

1. `fastcode theme list` shows the theme ids; `*` marks the selected one.
2. `fastcode theme set <id>` selects one.

The selected theme lives only in `settings.json` (`"theme"`); the theme button in the page
writes there too, so nothing in the browser overrides it.

If the theme asked for is not listed (for example Gruvbox, Nord, Solarized, Dracula), add it
first as below, then set it.

## Add a theme

1. `fastcode theme new <id> --from github-dark` (or `--from light` for a light theme) writes
   `themes/<id>.json` with every colour filled in.
2. Edit that file: set `"name"`, `"type"` (`"dark"` or `"light"`), and replace the values in
   `"colors"` and `"terminal"` with the new palette. `fastcode theme vars` says what each
   colour paints. Keep enough contrast between `fg`/`dim`/`faint` and the backgrounds.
3. `fastcode theme check`, and fix every line it prints until it prints `ok`.
4. `fastcode theme set <id>`.

## Change one colour ("make the sidebar darker")

Built-in themes live inside the binary; don't edit them. Make a theme that extends the
current one and lists only what changes, e.g. `themes/my-dark.json`:

    {"name": "My Dark", "extends": "github-dark", "colors": {"bg2": "#000000"}}

Then `fastcode theme check` and `fastcode theme set my-dark`. To change a user theme, edit
its file directly. Which colour paints what: the table below (the sidebar is `bg2`, the
editor `bg`, the status bar and tab strip `bg2`, borders `line`).

## Fonts

In `settings.json`: `"fontFamily": ""Fira Code", monospace"` (a CSS font list) and
`"fontSize": 14` (code font size in px, 8 to 40). Keep the other keys as they are.

## Terminal font and colours

Both kinds of terminal (the bottom panel and the Agents view) use the code font at 13px and
the theme's `"terminal"` colours. To change that, add a `"terminal"` object to
`settings.json`; every key is optional:

    "terminal": {
      "fontFamily": "Cascadia Mono, monospace",
      "fontSize": 14,
      "colors": { "background": "#0c0c0c", "red": "#c50f1f" },
      "scheme": "One Half Dark",
      "schemeFile": "<path to Windows Terminal's settings.json>"
    }

- `fontSize`: 6 to 40 px. `colors`: the same keys as a theme's `"terminal"` (below).
- `scheme` + `schemeFile`: use a colour scheme defined in the `"schemes"` list of Windows
  Terminal's `settings.json` (its built-in schemes are not in that file; copy one there
  first). `colors` still wins over the scheme. Windows Terminal keeps the file in
  `%LOCALAPPDATA%\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json`;
  under WSL, give its path through the Windows drive mount.

## Anything else

`custom.css` is plain CSS applied after the themes, e.g. `#side { font-size: 14px; }`.
Use theme colours as `var(--bg2)` and so on. Prefer a theme for colour changes.

## The Agents view: report your state

If you are an AI agent running in tmux, tell fastcode's Agents view what you are doing:
`fastcode agent working "short note"` when you start on a task, and
`fastcode agent done "short note"` when you finish or need the user. The note is shown on
your card. `fastcode agent hooks` prints hooks for Claude Code and pi that do this
automatically.

## Check your work

`fastcode theme check` validates `settings.json` and every theme file and prints one line
per problem (`themes/x.json: colors.bg: not a colour: ...`). It exits 0 and prints `ok` when
everything is valid. A theme with problems is not offered in the editor. `fastcode theme
show <id>` prints a theme's final colours.

## Theme file

    {
      "name": "Gruvbox Dark",
      "type": "dark",
      "extends": "github-dark",
      "colors": { "bg": "#282828", "fg": "#ebdbb2", "k": "#fb4934" },
      "terminal": { "red": "#cc241d", "brightRed": "#fb4934" }
    }

- `name`: shown in the theme picker. `type`: `"dark"` or `"light"`.
- `extends` (optional): a theme id to start from; only the colours you list change.
  Without it, every required colour must be set.
- `colors`: values are `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`,
  `transparent`, or `var(--<another colour>)`.
- `terminal` (optional): the built-in terminal's colours; hex or `rgb()` only. Keys:
  background, foreground, cursor, cursorAccent, selectionBackground, black, red, green, yellow, blue, magenta, cyan, white, brightBlack, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan, brightWhite. Unset ones use a default palette for the theme's type;
  `background`/`foreground`/`cursor` default to `bg`/`fg`/`accent-fg`.

## Colours

| Colour | Required | Paints |
|---|---|---|
| `bg` | yes | main background: code and document views, the active tab |
| `bg2` | yes | sidebar (file tree), tab strip, toolbars, status bar, menus |
| `bg3` | yes | hover background, inputs, toggles, tooltips, the terminal tab bar |
| `bg4` | yes | scrollbar thumb, pressed buttons, matching bracket |
| `fg` | yes | main text and the text cursor |
| `dim` | yes | secondary text: panel headings, inactive tabs |
| `faint` | yes | least important text: line numbers, icons, hints |
| `line` | yes | borders and dividers |
| `accent` | yes | accent fills: primary buttons, focus ring, unsaved dot, changed-line gutter |
| `accent-fg` | yes | accent text: active items, Markdown headings, the terminal cursor |
| `on-accent` | no | text drawn on an accent fill (default #fff) |
| `sel` | yes | selected text, selected tree row and list item |
| `mark` | yes | find-in-file matches |
| `mark-active` | yes | current find match, warnings, the 'edited' dot |
| `on-mark-active` | no | text on the current find match (default: bg) |
| `cur` | yes | current-line highlight, striped CSV rows |
| `shadow` | no | box-shadow of popups, e.g. 0 4px 16px rgba(0, 0, 0, 0.6) |
| `err` | yes | errors: squiggles, Problems counts |
| `k` | yes | syntax: keywords, true/false/null |
| `kt` | no | syntax: type keywords (default: k) |
| `s` | yes | syntax: strings, links |
| `c` | yes | syntax: comments |
| `cp` | no | syntax: preprocessor comments (default: k) |
| `m` | yes | syntax: numbers, escapes |
| `nf` | yes | syntax: function names |
| `nc` | no | syntax: types, classes, namespaces (default: nf) |
| `nb` | no | syntax: builtins, self (default: nf) |
| `nv` | no | syntax: variable definitions, parameters (default: fg) |
| `no` | no | syntax: constants (default: m) |
| `na` | no | syntax: properties, attributes (default: nf) |
| `nt` | no | syntax: HTML/XML tags (default: k) |
| `nd` | no | syntax: decorators, annotations (default: k) |
| `np` | no | syntax: parameter names (default: fg) |
| `o` | no | syntax: operators (default: fg) |
| `p` | no | syntax: punctuation and brackets (default: dim) |
| `gi` | no | diff: added lines and git 'A' marks (default: s) |
| `gd` | no | diff: deleted lines and git 'D' marks (default: err) |
| `gi-bg` | no | diff: added-line background (default: transparent) |
| `gd-bg` | no | diff: deleted-line background (default: transparent) |

## For developers

- The config folder is read by `load_config` in `customize.blood` on every page load (the
  server puts the result in the page as `window.FC_CONFIG` and `<style id="fc-user-css">`) and
  on every `GET /api/customize`, which the page polls every 2 seconds while visible. A change in
  any file changes `version`, and the page re-applies the CSS and theme in place.
- Built-in themes are the `:root[data-theme="..."]` blocks in `ui/index.html`; `builtin_themes`
  reads them back out of the embedded page, so `fastcode theme list/show/new` always match the
  binary. The list of theme colours and their descriptions is `theme_vars` in
  `customize.blood`; this guide's table, `fastcode theme vars` and validation all come from it.
- The theme picker saves its choice to `settings.json` (`POST /api/theme`), so the file is the
  one place the selected theme lives.
- Terminal shells get `FASTCODE_CONFIG_DIR`, `FASTCODE_GUIDE` (the `AGENTS.md` fastcode writes
  into the folder on start, unless you replaced it with your own) and `FASTCODE_BIN`.
- Values are validated before they reach the page's CSS: colours must look like colours, and
  nothing may contain `;`, braces, quotes or `<`, so a file cannot break out of its rule or of
  the `<style>` element. `custom.css` is taken as is, except that it must not contain `</style`.
- To add another kind of customisation (keybindings, say): add a key to `settings.json` in
  `parse_settings` (or a new file read in `load_config`), pass it to the page in `UserConfig`,
  apply it in `applyConfig` in `ui/index.html`, add a `fastcode` subcommand in
  `customize_cli.blood` if it needs one, and a section to the guide.
- `"terminal"` in `settings.json` is `TermSettings` in `customize.blood`: `load_config` resolves
  a Windows Terminal scheme (`windows_terminal_scheme`, which reads that program's JSON with
  comments) and puts the final colours in `settings.terminal.colors`; the page applies them in
  `termTheme` and the font in `termFont`, for the bottom panel and the Agents view alike.
- `agents.json` holds the agents marked completed in the Agents view (see
  [agents.md](agents.md)); it is not part of `load_config`.
- Tests: `customize_tests.blood` (parsing, validation, loading) and
  `tests/e2e/customize-run.sh` (the browser side).
