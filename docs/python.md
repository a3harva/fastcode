# Python in fastcode

fastcode gives Python files the language features VS Code has: go to definition, references,
hover, autocomplete, rename, quick fixes, errors, outline, formatting and interpreter
selection. It gets them from a **language server**: [ty](https://github.com/astral-sh/ty)
(Astral's type checker, written in Rust) by default, or basedpyright / pyright (the engine behind
VS Code's Pylance) as a fallback. fastcode starts the server itself and talks to it; you only
install it.

Folding, highlighting and search work without any of this.

## 1. Install

| What | Needed for | Required? |
|---|---|---|
| A language server: **ty** (recommended), or basedpyright / pyright | every Python feature below | yes |
| A Python interpreter, ideally a project venv | resolving imports of installed packages | recommended |
| **ruff** | formatting with ruff, and organize imports when the server is ty | optional (black also formats) |

### Language server

**ty** (recommended), via [uv](https://docs.astral.sh/uv/):

```sh
curl -LsSf https://astral.sh/uv/install.sh | sh     # if you don't have uv
uv tool install ty
ty --version                                        # check it
```

ty is a single native program. On a 178-file project, fastcode plus ty used about 75 MB of
memory, against about 500 MB with basedpyright, and it starts in well under a second.

Alternatives, if you prefer Pyright's checker or ty is missing a feature you need:

```sh
uv tool install basedpyright          # basedpyright --version
npm install -g pyright               # pyright --version (needs Node.js)
```

**Which one runs.** fastcode tries, in order: **ty**, `basedpyright-langserver`,
`pyright-langserver`, looking on your `PATH` plus `~/.local/bin` (where `uv tool install` puts
them). So installing ty makes it the default, and removing it falls back automatically. To pin
one, open the language server menu (click the server name in the status bar) and pick
**Server: ty / basedpyright / pyright**, or **Server: automatic** to go back to the order above.
The choice is remembered per browser.

**What differs between them**

| | ty | basedpyright | pyright |
|---|---|---|---|
| Memory (178-file project) | ~75 MB | ~500 MB | ~500 MB |
| Definition, references, hover, rename, outline, symbols, highlights, signature help, completion with auto-import, errors | yes | yes | yes |
| Quick fix: add missing import (Ctrl+.) | yes | yes | no |
| Inlay type hints | yes | yes | no |
| Organize imports (Shift+Alt+O) | via ruff (must be installed) | built in | built in |
| Type checking strictness in the menu | no: configure rules in `ty.toml` or `[tool.ty]` in `pyproject.toml` | off / basic / standard / strict | off / basic / standard / strict |
| Changing the interpreter | restarts the server (about a second) | applied live | applied live |

The error messages also differ: ty's rules are its own (`unresolved-import`,
`invalid-assignment`, …), see [ty's rule list](https://docs.astral.sh/ty/reference/rules/).

### A virtual environment for your project

The server finds imports like `requests` in the environment you select. Create one the usual
way and install your dependencies into it:

```sh
cd myproject
uv venv .venv && uv pip install -r requirements.txt
# or: python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

fastcode also finds Poetry, Pipenv, pyenv (`.python-version`), conda and uv-managed
Pythons, `$VIRTUAL_ENV` if fastcode is started from an activated shell, and system `python3`.

### Formatter (optional)

```sh
uv tool install ruff                 # global, or:
.venv/bin/pip install ruff           # per project (black works too)
```

Check it: `ruff --version` (or `black --version`). fastcode prefers the one in the selected
environment, then ruff on `PATH` or `~/.local/bin`, then black. With ty, **Organize imports**
also uses ruff (its import-sorting rules, `ruff check --select I --fix`), so install ruff if you
want that.

## 2. Use

```sh
fastcode myproject
```

Open a `.py` file. The status bar (bottom right) shows three things for Python files:

- **`⊗ 2 ⚠ 0`**: error and warning counts. Click for the Problems panel.
- **`● ty`**: the server is running (green). Click for the language server menu.
- **`Python 3.12.3 (.venv)`**: the selected interpreter. Click to choose another.

The server starts when you open the first Python file (TypeScript and JavaScript files get their
own server, see [typescript.md](typescript.md)). The first time, it needs a few seconds to analyse the project; errors and
go-to-definition start working once the dot turns green.

### Reading code (works in Source view)

| Feature | How |
|---|---|
| Go to definition | **F12**, or **Ctrl+click** a name. Works across files and into installed packages, which open read-only (🔒 in the tab). |
| Back / forward after a jump | **Alt+←** / **Alt+→** |
| Find all references | **Shift+F12**. Results appear in the bottom panel, grouped by file; click one to jump. |
| Hover | Rest the mouse on a name: its type and docstring. |
| Highlight uses | Put the cursor on a name; its other uses in the file are highlighted. |
| Outline of the file | **Ctrl+Shift+O**, or the **Outline** button at the right of the breadcrumb bar. The breadcrumbs show class › method for the cursor line; click a part to jump. |
| Symbol in the whole project | **Ctrl+P**, then type **`#`** and a name (`#make_user`). **Ctrl+T** does the same, but browsers usually keep Ctrl+T for a new tab. |
| Errors | Squiggles under the code, dots in the gutter. **Ctrl+Shift+M** opens the Problems panel, **F8** goes to the next one. |
| Fold | Arrows in the gutter, **Ctrl+Shift+[** / **]**, fold all **Ctrl+K Ctrl+0**, unfold all **Ctrl+K Ctrl+J**. |
| Search all files | **Ctrl+Shift+F** |

### Editing (just type; changes save automatically a second after you stop)

| Feature | How |
|---|---|
| Autocomplete | Appears as you type and after `.`; **Ctrl+Space** to ask. **Enter** or **Tab** accepts. Picking a name from another module adds its import line. |
| Signature help | Shows the parameters while you type inside a call's `(`. |
| Rename | **F2** on a name, type the new one, **Enter**. Every use in every project file is changed (unsaved until you save; Autosave saves them). **Shift+Enter** shows the changes first, with Apply / Discard. |
| Quick fix | **Ctrl+.** on a problem, e.g. add a missing import. |
| Organize imports | **Shift+Alt+O** |
| Format | **Shift+Alt+F** (ruff or black) |

Autosave saves a second after you stop typing (and when you switch tabs or windows); **Ctrl+S**
saves at once. Format on save runs on Ctrl+S only, so the code doesn't shift under you mid-edit.

### Language server menu (click the server name in the status bar)

- **Restart language server**: after installing packages or if something looks stale.
- **Turn language server off / on**: takes effect after a page reload.
- **Select Python interpreter…**: same as clicking the interpreter.
- **Server: automatic / ty / basedpyright / pyright**: which language server to run (restarts it).
- **Type checking: off / basic / standard / strict** (basedpyright and pyright only): how picky
  the errors are. Default standard. With ty, set rules in `ty.toml` or `[tool.ty.rules]` in
  `pyproject.toml` instead.
- **Show / hide inlay type hints**: greyed types after variables and return types.
- **Turn format on save on / off**: formats Python files with ruff/black when you press Ctrl+S.

These settings are remembered per browser. The interpreter choice is remembered per project.

## 3. Troubleshooting

**Status bar says "No language server" (red).** None of `ty`, `basedpyright-langserver` or
`pyright-langserver` was found. Install one (section 1, `uv tool install ty`), check `command -v
ty`, then use **Restart language server** from the menu or reload the page. If it's installed
somewhere unusual, put that folder on `PATH` before running `fastcode`. If you pinned a server in
the menu that isn't installed, fastcode falls back to the automatic order.

**"Language server stopped".** The server crashed or was killed. Choose **Restart language
server**. If it keeps stopping, run it in a terminal to see its error: `ty server` (or
`basedpyright-langserver --stdio`).

**`Import "x" could not be resolved`, or go to definition doesn't reach a package.** The selected
interpreter doesn't have the package.
1. Click the interpreter in the status bar and pick the project's venv. Not listed? Use
   **Enter interpreter path…** and give e.g. `/path/to/project/.venv/bin/python`.
2. Install the package into that environment (`.venv/bin/pip install x`).
3. **Restart language server**.
For your own code in subfolders (`from app.models import …`), open fastcode on the project
root, not a subfolder. Project settings are honoured as they are in other editors: for ty,
`ty.toml` or `[tool.ty]` in `pyproject.toml` (e.g. `environment.extra-paths`); for the Pyright
servers, `pyrightconfig.json` or `[tool.pyright]` (e.g. `extraPaths`).

**"No Python found" in the status bar.** No working interpreter was found; install Python 3 or
create a venv, then pick it.

**"No formatter found".** Install ruff or black (section 1), either in the project venv or
globally. **"Failed to parse …"** means the file has a syntax error; fix it first.

**"Organizing imports needs ruff".** With ty, Shift+Alt+O uses ruff: `uv tool install ruff`.

**Too many or too few errors.** With basedpyright or pyright, change **Type checking** in the
menu. With ty, turn individual rules up or down in `pyproject.toml`, e.g.
`[tool.ty.rules]` `possibly-unresolved-reference = "ignore"`.

**Something works with basedpyright but not ty.** ty is young and moving fast; pick
**Server: basedpyright** in the menu (after `uv tool install basedpyright`) to compare.

**Autocomplete, rename or quick fixes do nothing.** Library files (🔒, opened by jumping into an
installed package) are read-only; everything else is editable.
