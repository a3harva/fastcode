# TypeScript and JavaScript in fastcode

fastcode gives `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs` and `.cjs` files the
same language features as Python files: go to definition, references, hover, autocomplete with
auto-imports, rename, quick fixes, errors, outline, inlay hints, organize imports and
formatting. They come from a **language server**: by default the native one that ships with
**TypeScript 7** (`tsc --lsp`, Microsoft's Go port of the compiler), with
[tsgo](https://www.npmjs.com/package/@typescript/native-preview),
[vtsls](https://github.com/yioneko/vtsls) and
[typescript-language-server](https://github.com/typescript-language-server/typescript-language-server)
as fallbacks. fastcode starts the server itself when you open the first TypeScript or
JavaScript file; you only install it.

Folding, highlighting and search work without any of this.

## 1. Install

You need Node.js (for `npm`) and one language server. The recommended one is TypeScript 7
itself:

```sh
npm install -g typescript     # TypeScript 7 or later
tsc --version                 # check it: "Version 7.x"
```

That one package is the compiler and the language server. It is a native program; npm's `tsc`
is a small launcher that replaces itself with it, so no Node.js process stays running.

Alternatives:

```sh
npm install -g @typescript/native-preview   # tsgo: nightly builds of the same native server
npm install -g @vtsls/language-server       # vtsls: VS Code's TypeScript extension as a server (bundles TypeScript 5)
npm install -g typescript-language-server   # needs TypeScript 5 or 6 in the project (npm i -D typescript@5)
```

**Which one runs.** fastcode tries, in order: **`tsc`** (only if it is version 7 or later; an
older `tsc` has no language server and is skipped), **`tsgo`**, **`vtsls`**,
**`typescript-language-server`**. It looks on your `PATH`, then in the project's
`node_modules/.bin`, `~/.local/bin`, npm's and nvm's global folders, pnpm and bun, so a server
installed with `npm install -g` under nvm is found even when fastcode was started from a shell
without nvm. To pin one, click the server name in the status bar and pick **Server: …**, or
**Server: automatic** to go back to the order above. The choice is remembered per browser.

The project is read the way `tsc` reads it: `tsconfig.json` (or `jsconfig.json`), `paths`,
project references, and the packages and their types in `node_modules`. Run `npm install` in
the project so imports of packages resolve.

## 2. Why TypeScript 7 (the numbers)

All four servers were measured on the same machine (a laptop CPU with 12 threads available, Linux) against the
`src` folder of an open-source web framework written in TypeScript: 268 `.ts`/`.tsx` files,
87,000 lines, no `node_modules` installed. Each run starts the server, sends `initialize`,
opens one 460-line file and asks for go to definition on an import, the file's errors, hover,
references and member completion. Times are the median of 5 runs, in milliseconds; memory is
PSS (proportional set size) of the server and all its child processes after the requests, in
MB, the same measure as the [Memory](../README.md#memory) section of the README. The scripts
are not in this repository; the method is above.

| Server | Start (initialize) | Open → go to definition | Open → errors | Hover | References | Completion | Memory |
|---|---|---|---|---|---|---|---|
| **tsc 7.1.2** `--lsp` | 58 | **87** | **165** | 3 | 7 | 4 | **143** |
| tsgo 7.0.0-dev (20260707) | 49 | 101 | 266 | 5 | 7 | 4 | 201 |
| typescript-language-server 6.1.0 (TypeScript 5.9.3) | 122 | 442 | 840 | 46 | 881 | 30 | 603 |
| vtsls 0.3.0 (TypeScript 5.9.3) | 154 | 468 | 1,615 | 22 | 749 | 31 | 643 |

fastcode plus its TypeScript server, same project, 2 files open, after hover, references,
completion and a project symbol search (fastcode itself was under 5 MB of that):

| Language server | fastcode + server |
|---|---|
| tsc 7.1.2 (default) | 151 |
| tsgo | 200 |
| typescript-language-server | 532 |
| vtsls | 551 |

So the native server answers first errors about 5–10× sooner, references about 100× sooner,
and uses about a quarter of the memory of the tsserver-based servers. It is also a single
process; the other two run Node.js plus two tsserver processes. The stable `tsc` did a little
better than the nightly `tsgo` here, and is the one most projects will have anyway, so it comes
first.

**Biome and oxc** were checked too. Both are fast, but their language servers only lint and
format: Biome's (`biome lsp-proxy`) and oxc's (`oxlint --lsp`) advertise no definition, hover,
completion, references or rename, because neither has a type checker. They are not offered.

## 3. What each server can do

| | tsc 7 / tsgo | vtsls | typescript-language-server |
|---|---|---|---|
| Definition, references, hover, rename, outline, project symbols, highlights, signature help, completion with auto-import, errors, quick fixes, inlay hints, formatting | yes | yes | yes |
| Organize imports (Shift+Alt+O) | yes | yes | yes (fastcode runs its "remove unused" and "sort" actions) |
| Errors | asked for after each edit (pull diagnostics) | pushed by the server | pushed by the server |
| Needs Node.js while running | no | yes | yes |
| Needs TypeScript in the project | no | no (bundles 5.x; uses the project's if it has one) | yes, 5 or 6 (TypeScript 7 has no tsserver) |

## 4. Use

```sh
fastcode myproject
```

Open a `.ts` or `.js` file. The status bar (bottom right) shows:

- **`⊗ 2 ⚠ 0`**: error and warning counts. Click for the Problems panel.
- **`● tsc`**: the TypeScript server is running (green). Click for the language server menu.

There is no interpreter button; that is for Python. A project with both Python and TypeScript
runs both servers, each started by the first file of its language, and the status bar follows
the file you are looking at.

The keys are the same as for Python:

| Feature | How |
|---|---|
| Go to definition | **F12**, or **Ctrl+click** a name. Into other files, into `node_modules`, and into TypeScript's own `lib.*.d.ts` for built-ins such as `console` (both opened read-only, 🔒). |
| Back / forward | **Alt+←** / **Alt+→** |
| References | **Shift+F12** (bottom panel, grouped by file) |
| Hover | Rest the mouse on a name: its type and JSDoc. |
| Outline, breadcrumbs | **Ctrl+Shift+O**; the bar above the code shows class › method. |
| Project symbols | **Ctrl+P** then **`#`** and a name, or **Ctrl+T** |
| Errors | Squiggles, gutter dots, **Ctrl+Shift+M** for the Problems panel, **F8** for the next one |
| Autocomplete | As you type and after `.`; **Ctrl+Space** to ask. Picking a name exported by another file or package adds its import. |
| Signature help | Inside a call's `(` |
| Rename | **F2**, type, **Enter** (every file), or **Shift+Enter** to preview |
| Quick fix | **Ctrl+.**, e.g. add a missing import |
| Organize imports | **Shift+Alt+O**: removes unused imports and sorts the rest |
| Format | **Shift+Alt+F**, with the server's formatter (TypeScript's own, as in VS Code). Format on save (menu) runs it on Ctrl+S. |
| Inlay hints | Menu → **Show inlay type hints**: parameter names at literals, variable, return and property types. |

JavaScript files get types from JSDoc and from the packages they import. Add `// @ts-check` at
the top of a file, or `"checkJs": true` in `jsconfig.json` / `tsconfig.json`, to see type errors
in JavaScript too.

### Language server menu (click the server name)

- **Restart language server**: after `npm install`, or if something looks stale.
- **Turn language server off / on**: for every language; takes effect after a page reload.
- **Server: automatic / tsc / tsgo / vtsls / typescript-language-server**: which one to run.
- **Show / hide inlay type hints**, **Turn format on save on / off**: shared with Python.

## 5. Troubleshooting

**"No language server" (red).** None of the servers was found. Run `npm install -g typescript`
and check `tsc --version` says 7 or later, then **Restart language server** or reload the page.
If `tsc --version` says 5.x, you have an older TypeScript first on your `PATH`; install
`@typescript/native-preview` (tsgo) instead, or put TypeScript 7 first.

**"initialize failed: Could not find a valid TypeScript installation".**
typescript-language-server needs TypeScript 5 or 6 in the project (`npm i -D typescript@5`).
Pick **Server: automatic** to use the native server instead.

**Imports of packages show errors, or go to definition doesn't reach them.** Run `npm install`
(or pnpm / yarn) in the project, then **Restart language server**. Open fastcode on the folder
with `tsconfig.json`, not a subfolder.

**Something works in one server but not another.** Pick another under **Server:** in the
menu to compare.
