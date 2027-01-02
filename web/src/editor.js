/* fastcode's code editor: CodeMirror 6 with folding, search, git gutter, and a language server
   client (CodeMirror's lsp-client) talking to the Blood server's /api/lsp bridge. The page
   (ui/index.html) drives it through the global `FCE`. */
import { EditorState, Compartment, StateField, StateEffect, RangeSetBuilder, Text, Prec } from "@codemirror/state";
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection,
  dropCursor, rectangularSelection, crosshairCursor, highlightSpecialChars, gutter, GutterMarker,
  Decoration, WidgetType, ViewPlugin,
} from "@codemirror/view";
import {
  defaultKeymap, history, historyKeymap, indentWithTab, toggleComment, selectLine,
} from "@codemirror/commands";
import {
  foldGutter, foldKeymap, codeFolding, foldService, indentOnInput, bracketMatching, syntaxHighlighting,
  HighlightStyle, indentUnit, foldAll, unfoldAll, foldCode, unfoldCode, StreamLanguage, LanguageSupport,
  foldable, foldEffect, foldedRanges, unfoldEffect, syntaxTree, foldInside,
} from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, startCompletion, completionStatus, acceptCompletion, selectedCompletion, closeCompletion } from "@codemirror/autocomplete";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { lintGutter, setDiagnostics, nextDiagnostic, lintKeymap } from "@codemirror/lint";
import { tags as t } from "@lezer/highlight";
import {
  LSPClient, LSPPlugin, Workspace, serverCompletion, hoverTooltips, signatureHelp, serverDiagnostics,
  jumpToDefinition, jumpToTypeDefinition, jumpToDeclaration, jumpToImplementation, findReferences,
  closeReferencePanel, renameSymbol,
} from "@codemirror/lsp-client";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { markdown } from "@codemirror/lang-markdown";
import { rust } from "@codemirror/lang-rust";
import { cpp } from "@codemirror/lang-cpp";
import { go } from "@codemirror/lang-go";
import { java } from "@codemirror/lang-java";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { xml } from "@codemirror/lang-xml";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { r } from "@codemirror/legacy-modes/mode/r";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { kotlin, scala, csharp, dart } from "@codemirror/legacy-modes/mode/clike";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { haskell } from "@codemirror/legacy-modes/mode/haskell";
import { erlang } from "@codemirror/legacy-modes/mode/erlang";
import { nginx } from "@codemirror/legacy-modes/mode/nginx";
import { protobuf } from "@codemirror/legacy-modes/mode/protobuf";

/* ---------- languages ---------- */
const legacy = m => new LanguageSupport(StreamLanguage.define(m));
const LANGS = {
  py: () => python(), pyi: () => python(), pyw: () => python(),
  js: () => javascript({ jsx: true }), mjs: () => javascript(), cjs: () => javascript(), jsx: () => javascript({ jsx: true }),
  ts: () => javascript({ typescript: true }), mts: () => javascript({ typescript: true }), cts: () => javascript({ typescript: true }),
  tsx: () => javascript({ typescript: true, jsx: true }),
  json: () => json(), jsonc: () => json(), webmanifest: () => json(), ipynb: () => json(),
  html: () => html(), htm: () => html(), vue: () => html(), svelte: () => html(),
  css: () => css(), scss: () => css(), less: () => css(),
  md: () => markdown(), markdown: () => markdown(), mdx: () => markdown(),
  rs: () => rust(), c: () => cpp(), h: () => cpp(), cc: () => cpp(), cpp: () => cpp(), cxx: () => cpp(), hpp: () => cpp(), hh: () => cpp(),
  go: () => go(), java: () => java(), sql: () => sql(), yaml: () => yaml(), yml: () => yaml(),
  xml: () => xml(), svg: () => xml(), plist: () => xml(), xsd: () => xml(),
  sh: () => legacy(shell), bash: () => legacy(shell), zsh: () => legacy(shell), fish: () => legacy(shell), ksh: () => legacy(shell),
  toml: () => legacy(toml), lock: () => legacy(toml), ini: () => legacy(properties), cfg: () => legacy(properties), conf: () => legacy(properties), env: () => legacy(properties), properties: () => legacy(properties),
  rb: () => legacy(ruby), lua: () => legacy(lua), pl: () => legacy(perl), pm: () => legacy(perl), r: () => legacy(r),
  swift: () => legacy(swift), kt: () => legacy(kotlin), kts: () => legacy(kotlin), scala: () => legacy(scala), cs: () => legacy(csharp), dart: () => legacy(dart),
  diff: () => legacy(diff), patch: () => legacy(diff), ps1: () => legacy(powerShell), cmake: () => legacy(cmake),
  hs: () => legacy(haskell), erl: () => legacy(erlang), proto: () => legacy(protobuf),
  blood: () => rust(),
};
const NAMES = { dockerfile: () => legacy(dockerFile), makefile: () => legacy(shell), "cmakelists.txt": () => legacy(cmake), "nginx.conf": () => legacy(nginx),
  ".bashrc": () => legacy(shell), ".zshrc": () => legacy(shell), ".profile": () => legacy(shell), ".env": () => legacy(properties), ".gitignore": () => legacy(properties) };
function languageFor(path) {
  const base = path.split("/").pop().toLowerCase();
  if (NAMES[base]) return NAMES[base]();
  if (base.startsWith("dockerfile")) return legacy(dockerFile);
  const ext = base.includes(".") ? base.split(".").pop() : "";
  return LANGS[ext] ? LANGS[ext]() : null;
}
export const isPython = path => /\.(py|pyi|pyw)$/i.test(path);

/* ---------- theme: px0 palettes through the page's CSS variables ---------- */
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.modifier], color: "var(--k)" },
  { tag: [t.bool, t.null, t.atom], color: "var(--k)" },
  { tag: [t.self], color: "var(--nb)", fontStyle: "italic" },
  { tag: [t.typeName, t.className, t.namespace], color: "var(--nc)" },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName), t.macroName], color: "var(--nf)" },
  { tag: [t.definition(t.variableName)], color: "var(--nv)" },
  { tag: [t.standard(t.variableName), t.standard(t.name)], color: "var(--nb)" },
  { tag: [t.constant(t.variableName), t.constant(t.name)], color: "var(--no)" },
  { tag: [t.propertyName, t.attributeName], color: "var(--na)" },
  { tag: [t.string, t.special(t.string), t.character, t.docString, t.regexp, t.url], color: "var(--s)" },
  { tag: [t.escape], color: "var(--m)" },
  { tag: [t.number, t.integer, t.float, t.unit], color: "var(--m)" },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: "var(--c)", fontStyle: "italic" },
  { tag: [t.operator, t.derefOperator, t.arithmeticOperator, t.logicOperator, t.compareOperator, t.updateOperator, t.definitionOperator], color: "var(--o)" },
  { tag: [t.punctuation, t.separator, t.bracket, t.paren, t.squareBracket, t.brace, t.angleBracket], color: "var(--p)" },
  { tag: [t.meta, t.annotation, t.processingInstruction], color: "var(--nd)" },
  { tag: [t.tagName], color: "var(--nt)" },
  { tag: [t.heading], color: "var(--accent-fg)", fontWeight: "600" },
  { tag: [t.emphasis], fontStyle: "italic" }, { tag: [t.strong], fontWeight: "600" },
  { tag: [t.link], color: "var(--s)", textDecoration: "underline" },
  { tag: [t.inserted], color: "var(--gi)" }, { tag: [t.deleted], color: "var(--gd)" },
  { tag: [t.invalid], color: "var(--err)" },
]);
const theme = EditorView.theme({
  "&": { height: "100%", color: "var(--fg)", backgroundColor: "var(--bg)", fontSize: "var(--fs)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "var(--lh)", fontFeatureSettings: '"calt" 1, "zero" 1, "ss01" 1' },
  ".cm-content": { caretColor: "var(--fg)", paddingBottom: "40vh" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--fg)", borderLeftWidth: "2px" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "var(--sel) !important" },
  ".cm-activeLine": { backgroundColor: "var(--cur)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--cur)", color: "var(--fg)" },
  ".cm-gutters": { backgroundColor: "var(--bg)", color: "var(--faint)", border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 6px 0 14px", minWidth: "4ch", fontVariantNumeric: "tabular-nums" },
  ".cm-foldGutter .cm-gutterElement": { width: "14px", color: "var(--faint)", cursor: "pointer", textAlign: "center" },
  ".cm-foldGutter .fc-fold-open": { opacity: "0", transition: "opacity .15s" },
  ".cm-gutters:hover .cm-foldGutter .fc-fold-open": { opacity: "1" },
  ".cm-foldGutter .fc-fold-closed": { color: "var(--accent-fg)" },
  ".cm-foldGutter .cm-gutterElement:hover": { color: "var(--fg)" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--bg3)", border: "1px solid var(--line)", color: "var(--dim)", borderRadius: "3px", padding: "0 5px", margin: "0 3px" },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": { backgroundColor: "var(--bg4)", outline: "1px solid var(--line)" },
  ".cm-selectionMatch": { backgroundColor: "rgba(127,127,127,.18)" },
  ".cm-tooltip": { backgroundColor: "var(--bg3)", border: "1px solid var(--line)", color: "var(--fg)", borderRadius: "var(--r)", boxShadow: "var(--shadow)" },
  ".cm-tooltip-hover": { maxWidth: "640px", maxHeight: "360px", overflow: "auto" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "var(--mono)", fontSize: "12px", maxHeight: "16em" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--sel)", color: "var(--fg)" },
  ".cm-completionDetail": { color: "var(--faint)", fontStyle: "normal", marginLeft: "1em" },
  ".cm-completionInfo": { maxWidth: "480px", padding: "6px 9px" },
  ".cm-completionIcon": { opacity: ".8" },
  ".cm-lsp-documentation": { fontFamily: "var(--ui)", fontSize: "12.5px", lineHeight: "1.5" },
  ".cm-lsp-documentation pre, .cm-lsp-documentation code": { fontFamily: "var(--mono)", fontSize: "12px" },
  ".cm-lsp-documentation pre": { backgroundColor: "var(--bg2)", padding: "6px 8px", borderRadius: "4px", overflow: "auto" },
  ".cm-lsp-signature-tooltip": { fontFamily: "var(--mono)", fontSize: "12px" },
  ".cm-lsp-active-parameter": { color: "var(--accent-fg)", fontWeight: "600" },
  ".cm-panels": { backgroundColor: "var(--bg2)", color: "var(--fg)", borderColor: "var(--line)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--line)" },
  ".cm-lsp-reference-panel": { fontFamily: "var(--mono)", fontSize: "12px", maxHeight: "220px" },
  ".cm-lsp-reference-panel li[aria-selected]": { backgroundColor: "var(--sel)" },
  ".cm-panel.cm-panel-lint": { display: "none" },
  ".cm-diagnostic": { fontFamily: "var(--ui)", fontSize: "12.5px" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--err)", textDecorationSkipInk: "none", textUnderlineOffset: "3px" },
  ".cm-lintRange-warning": { backgroundImage: "none", textDecoration: "underline wavy var(--mark-active)", textDecorationSkipInk: "none", textUnderlineOffset: "3px" },
  ".cm-lintRange-info, .cm-lintRange-hint": { backgroundImage: "none", textDecoration: "underline dotted var(--dim)", textUnderlineOffset: "3px" },
  ".cm-lint-marker": { width: "0.8em", height: "0.8em" },
  ".fc-git": { width: "3px", padding: "0", marginRight: "2px" },
  ".fc-git .cm-gutterElement": { padding: "0" },
  ".fc-git-add": { backgroundColor: "var(--gi)", height: "100%" },
  ".fc-git-mod": { backgroundColor: "var(--accent)", height: "100%" },
  ".fc-git-del": { height: "100%", position: "relative" },
  ".fc-git-del::after": { content: '""', position: "absolute", left: "0", bottom: "-3px", borderLeft: "4px solid var(--gd)", borderTop: "3px solid transparent", borderBottom: "3px solid transparent" },
  ".fc-find": { backgroundColor: "var(--mark)" },
  ".fc-find-on": { backgroundColor: "var(--mark-active)", color: "var(--on-mark-active)" },
  ".fc-hl-read": { backgroundColor: "rgba(127,127,127,.2)", borderRadius: "2px" },
  ".fc-hl-write": { backgroundColor: "rgba(210,153,34,.22)", borderRadius: "2px" },
  ".fc-inlay": { color: "var(--faint)", backgroundColor: "var(--bg3)", borderRadius: "3px", padding: "0 3px", margin: "0 1px", fontSize: "88%", fontStyle: "normal" },
  ".fc-link": { textDecoration: "underline", cursor: "pointer", color: "var(--accent-fg)" },
});

/* ---------- folding: syntax where the language has it, indentation everywhere else ---------- */
function indentFold(state, from, to) {
  const line = state.doc.lineAt(from);
  if (!line.text.trim()) return null;
  const tabSize = state.tabSize;
  const col = s => { let c = 0; for (const ch of s) { if (ch === " ") c++; else if (ch === "\t") c += tabSize - (c % tabSize); else break; } return c; };
  const base = col(line.text);
  let end = null;
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const l = state.doc.line(n);
    if (!l.text.trim()) continue;
    if (col(l.text) > base) end = l; else break;
  }
  return end ? { from: line.to, to: end.to } : null;
}
class FoldMarker extends GutterMarker {
  constructor(open) { super(); this.open = open; }
  toDOM() {
    const s = document.createElement("span");
    s.className = this.open ? "fc-fold-open" : "fc-fold-closed";
    s.textContent = this.open ? "⌄" : "›";
    s.title = this.open ? "Fold (Ctrl+Shift+[)" : "Unfold (Ctrl+Shift+])";
    return s;
  }
}

/* ---------- git gutter ---------- */
class GitMark extends GutterMarker { constructor(kind) { super(); this.kind = kind; } toDOM() { const d = document.createElement("div"); d.className = "fc-git-" + this.kind; return d; } }
const gitMarks = { add: new GitMark("add"), mod: new GitMark("mod"), del: new GitMark("del") };
const setGit = StateEffect.define();
const gitField = StateField.define({
  create: () => ({}),
  update(v, tr) { for (const e of tr.effects) if (e.is(setGit)) return e.value; return tr.docChanged ? {} : v; },
});
const gitGutter = gutter({
  class: "fc-git",
  markers(view) {
    const marks = view.state.field(gitField), b = new RangeSetBuilder(), doc = view.state.doc;
    for (const n of Object.keys(marks).map(Number).sort((a, b) => a - b)) if (n >= 1 && n <= doc.lines) b.add(doc.line(n).from, doc.line(n).from, gitMarks[marks[n]]);
    return b.finish();
  },
  initialSpacer: () => gitMarks.add,
});

/* ---------- find in file, and other decoration layers set from outside ---------- */
function decoLayer() {
  const set = StateEffect.define();
  const field = StateField.define({
    create: () => Decoration.none,
    update(v, tr) { v = v.map(tr.changes); for (const e of tr.effects) if (e.is(set)) v = e.value; return v; },
    provide: f => EditorView.decorations.from(f),
  });
  return { set, field };
}
const findLayer = decoLayer(), hlLayer = decoLayer(), inlayLayer = decoLayer(), linkLayer = decoLayer();
const findMark = Decoration.mark({ class: "fc-find" }), findOn = Decoration.mark({ class: "fc-find-on" });

class InlayWidget extends WidgetType {
  constructor(text, left, right) { super(); this.text = text; this.left = left; this.right = right; }
  eq(o) { return o.text === this.text && o.left === this.left && o.right === this.right; }
  toDOM() { const s = document.createElement("span"); s.className = "fc-inlay"; s.textContent = (this.left ? " " : "") + this.text + (this.right ? " " : ""); return s; }
  ignoreEvent() { return true; }
}

/* ---------- the language server connections: one per language ---------- */
/* Which language server a file goes to, and the languageId it is opened with. TypeScript's
   server also serves JavaScript. */
const LSP_LANGS = [
  [/\.(py|pyi|pyw)$/i, "python", "python"],
  [/\.(ts|mts|cts)$/i, "typescript", "typescript"], [/\.tsx$/i, "typescript", "typescriptreact"],
  [/\.(js|mjs|cjs)$/i, "typescript", "javascript"], [/\.jsx$/i, "typescript", "javascriptreact"],
];
export function lspLang(path) { const m = LSP_LANGS.find(([re]) => re.test(path)); return m ? m[1] : null; }
const languageIdOf = path => { const m = LSP_LANGS.find(([re]) => re.test(path)); return m ? m[2] : "plaintext"; };
const H = { host: null, onDiag: null, onState: null };
const LS = {};
function conn(lang) {
  return LS[lang] || (LS[lang] = {
    lang, client: null, sid: 0, state: "off", server: "", alive: false, sendQ: Promise.resolve(),
    handlers: [], diags: new Map(), fast: 0, settings: {}, pullTimer: null,
  });
}
/* the connection for a request: the file's language, else the one asked for, else any running one */
function connFor(params, lang) {
  const uri = params && params.textDocument && params.textDocument.uri;
  const l = (uri && lspLang(uri)) || lang || Object.keys(LS).find(k => LS[k].state === "ready");
  return l ? conn(l) : null;
}
function setState(L, s, detail) { L.state = s; if (H.onState) H.onState(L.lang, s, detail || ""); }
function deliver(L, msgs) {
  for (const m of msgs) {
    if (m.id != null && m.method) { serverRequest(L, m); continue; }
    if (m.method === "$/progress" || m.method === "window/workDoneProgress/create") continue;
    const s = JSON.stringify(m);
    for (const h of L.handlers) h(s);
  }
}
async function serverRequest(L, m) {
  let result = null, error = null;
  try {
    if (m.method === "workspace/configuration") result = (m.params.items || []).map(it => configFor(L, it.section));
    else if (m.method === "workspace/applyEdit") result = { applied: await H.host.applyWorkspaceEdit(m.params.edit) };
    else if (m.method === "window/showDocument") { await H.host.displayUri(m.params.uri, m.params.selection); result = { success: true }; }
    else if (m.method === "workspace/diagnostic/refresh") { result = null; pullAll(L); }
    else if (["client/registerCapability", "client/unregisterCapability", "window/workDoneProgress/create", "workspace/semanticTokens/refresh", "workspace/inlayHint/refresh"].includes(m.method)) result = null;
    else error = { code: -32601, message: "Method not implemented" };
  } catch (e) { error = { code: -32603, message: String(e && e.message || e) }; }
  rawSend(L, JSON.stringify(error ? { jsonrpc: "2.0", id: m.id, error } : { jsonrpc: "2.0", id: m.id, result }));
}
/* TypeScript's settings: inlay hints on, and the formatter's defaults. The same preferences go
   to tsserver-based servers at initialize. */
const TS_PREFS = {
  includeInlayParameterNameHints: "literals", includeInlayFunctionParameterTypeHints: true, includeInlayVariableTypeHints: true,
  includeInlayPropertyDeclarationTypeHints: true, includeInlayFunctionLikeReturnTypeHints: true, includeInlayEnumMemberValueHints: true,
  includeCompletionsForModuleExports: true, includeCompletionsWithInsertText: true, importModuleSpecifierPreference: "shortest",
};
const TS_SECTION = {
  inlayHints: { parameterNames: { enabled: "literals" }, parameterTypes: { enabled: true }, variableTypes: { enabled: true },
    propertyDeclarationTypes: { enabled: true }, functionLikeReturnTypes: { enabled: true }, enumMemberValues: { enabled: true } },
  suggest: { autoImports: true, includeCompletionsForImportStatements: true }, preferences: { importModuleSpecifier: "shortest" },
  format: { insertSpaceAfterCommaDelimiter: true, insertSpaceBeforeAndAfterBinaryOperators: true, insertSpaceAfterKeywordsInControlFlowStatements: true },
  tsserver: { maxTsServerMemory: 3072 },
};
function configFor(L, section) {
  const s = L.settings;
  let all;
  if (L.lang === "typescript") all = { typescript: { ...TS_SECTION, inlayHints: { ...TS_SECTION.inlayHints, ...TS_PREFS } }, javascript: { ...TS_SECTION, inlayHints: { ...TS_SECTION.inlayHints, ...TS_PREFS } }, vtsls: { autoUseWorkspaceTsdk: true } };
  else {
    const analysis = { autoImportCompletions: true, autoSearchPaths: true, useLibraryCodeForTypes: true, diagnosticMode: s.diagnosticMode || "openFilesOnly", typeCheckingMode: s.typeCheckingMode || "standard",
      inlayHints: { variableTypes: true, functionReturnTypes: true, callArgumentNames: true, genericTypes: false } };
    // ty reads its section once, at startup (it ignores didChangeConfiguration), so the page
    // restarts it when the interpreter changes.
    const ty = { diagnosticMode: s.diagnosticMode || "openFilesOnly", completions: { autoImport: true },
      inlayHints: { variableTypes: true, callArgumentNames: true, parameterTypes: true, returnTypes: true },
      configuration: s.pythonPath ? { environment: { python: s.pythonPath } } : {} };
    all = { python: { pythonPath: s.pythonPath || undefined, analysis }, basedpyright: { analysis, disableOrganizeImports: false }, pyright: { disableOrganizeImports: false }, ty };
  }
  if (!section) return all;
  let v = all;
  for (const k of section.split(".")) { v = v && v[k]; }
  return v === undefined ? null : v;
}
function rawSend(L, msg) {
  const sid = L.sid;
  if (msg.includes('"method":"initialize"')) {
    const m = JSON.parse(msg);
    if (m.method === "initialize") {
      const name = decodeURIComponent(H.host.rootUri.split("/").pop() || "root");
      m.params.workspaceFolders = [{ uri: H.host.rootUri, name }];
      m.params.rootPath = decodeURIComponent(H.host.rootUri.replace(/^file:\/\//, ""));
      m.params.capabilities.workspace = { ...(m.params.capabilities.workspace || {}), workspaceFolders: true };
      m.params.clientInfo = { name: "fastcode" };
      if (L.lang === "typescript") m.params.initializationOptions = { preferences: TS_PREFS, hostInfo: "fastcode" };
      msg = JSON.stringify(m);
    }
  }
  L.fast = 20;
  L.sendQ = L.sendQ.then(async () => {
    if (!L.alive || sid !== L.sid) return;
    const r = await fetch(H.host.api("/api/lsp/send", { sid, lang: L.lang }), { method: "POST", body: msg });
    if (r.status === 410) { lost(L, sid); return; }
    if (r.ok) deliver(L, await r.json());
  }).catch(() => {});
}
function lost(L, sid) {
  if (sid !== L.sid || !L.alive) return;
  L.alive = false;
  setState(L, "stopped", "The language server stopped.");
  if (L.client) L.client.disconnect();
}
async function pollLoop(L, sid) {
  while (L.alive && sid === L.sid) {
    try {
      const r = await fetch(H.host.api("/api/lsp/recv", { sid, wait: 15, lang: L.lang }));
      if (r.status === 410) { lost(L, sid); return; }
      const msgs = r.ok ? await r.json() : [];
      if (msgs.length) { deliver(L, msgs); L.fast = 20; }
    } catch (_) {}
    const pending = L.client && L.client.requests && L.client.requests.length;
    const delay = pending || L.fast > 0 ? 30 : document.hidden ? 1500 : 250;
    if (L.fast > 0) L.fast--;
    await new Promise(res => setTimeout(res, delay));
  }
}
/* Pull diagnostics (LSP 3.17): servers such as TypeScript's native one answer
   textDocument/diagnostic instead of pushing publishDiagnostics, so the page asks after each
   edit and hands the answer to the same path pushed diagnostics take. */
const pulls = L => !!(L.client && L.client.serverCapabilities && L.client.serverCapabilities.diagnosticProvider);
async function pullOne(L, uri) {
  if (!pulls(L) || L.state !== "ready") return;
  let res;
  try { L.client.sync(); res = await L.client.request("textDocument/diagnostic", { textDocument: { uri } }); } catch (_) { return; }
  if (!res || res.kind === "unchanged" || !L.client.workspace.getFile(uri)) return;
  deliver(L, [{ jsonrpc: "2.0", method: "textDocument/publishDiagnostics", params: { uri, diagnostics: res.items || [] } }]);
}
function pullAll(L) { if (L.client && L.client.workspace) for (const f of L.client.workspace.files) pullOne(L, f.uri); }
function schedulePull(L, delay) { if (!pulls(L)) return; clearTimeout(L.pullTimer); L.pullTimer = setTimeout(() => pullAll(L), delay); }
class FcWorkspace extends Workspace {
  constructor(client, L) { super(client); this.L = L; this.files = []; this.versions = Object.create(null); }
  nextVersion(uri) { return this.versions[uri] = (this.versions[uri] ?? -1) + 1; }
  syncFiles() {
    const out = [];
    for (const file of this.files) {
      const plugin = LSPPlugin.get(file.view); if (!plugin) continue;
      const changes = plugin.unsyncedChanges;
      if (!changes.empty) { out.push({ changes, file, prevDoc: file.doc }); file.doc = file.view.state.doc; file.version = this.nextVersion(file.uri); plugin.clear(); }
    }
    if (out.length) schedulePull(this.L, 350);
    return out;
  }
  openFile(uri, languageId, view) {
    const old = this.getFile(uri);
    if (old) { old.view = view; return; }
    const file = { uri, languageId, version: this.nextVersion(uri), doc: view.state.doc, view, getView() { return this.view; } };
    this.files.push(file);
    this.client.didOpen(file);
    if (pulls(this.L)) setTimeout(() => pullOne(this.L, uri), 50);
  }
  closeFile(uri, view) {
    const file = this.getFile(uri);
    if (file && file.view === view) { this.files = this.files.filter(f => f !== file); this.client.didClose(uri); }
  }
  async requestFile(uri) {
    const open = this.getFile(uri); if (open) return open;
    const text = await H.host.fetchText(uri);
    if (text == null) return null;
    return { uri, languageId: languageIdOf(uri), version: 0, doc: Text.of(text.split("\n")), getView: () => null };
  }
  async displayFile(uri) { return await H.host.displayUri(uri); }
}
/* LSPClient.sync, except that changes to small files also go as edits rather than the whole text:
   vtsls loses track of a small file after whole-text changes (tsserver then fails with "Bad line
   number" and the server exits). */
function incrementalSync() {
  for (const { file, changes, prevDoc } of this.workspace.syncFiles()) {
    for (const mapping of this.activeMappings || []) mapping.addChanges(file.uri, changes);
    if (!this.supportSync) continue;
    let contentChanges;
    if (this.supportSync === 2) {
      const pos = at => { const l = prevDoc.lineAt(at); return { line: l.number - 1, character: at - l.from }; };
      contentChanges = [];
      changes.iterChanges((fromA, toA, _fb, _tb, inserted) => contentChanges.push({ range: { start: pos(fromA), end: pos(toA) }, text: inserted.toString() }));
      contentChanges.reverse();
    } else contentChanges = [{ text: file.doc.toString() }];
    this.notification("textDocument/didChange", { textDocument: { uri: file.uri, version: file.version }, contentChanges });
  }
}
const highlightFor = name => /^py/.test(name) ? python().language : /^(ts|typescript|tsx)/.test(name) ? javascript({ typescript: true, jsx: /x/.test(name) }).language : /^(js|javascript|jsx)/.test(name) ? javascript({ jsx: true }).language : null;
export async function lspStart(lang = "python") {
  const L = conn(lang);
  if (L.state === "starting") return;
  L.alive = false;
  setState(L, "starting");
  let info;
  try {
    const r = await fetch(H.host.api("/api/lsp/start", { lang }) + "&server=" + encodeURIComponent(L.settings.server || ""), { method: "POST" });
    info = await r.json();
    if (!r.ok) { setState(L, "missing", info.message || "cannot start"); return; }
  } catch (e) { setState(L, "stopped", String(e)); return; }
  L.sid = info.sid; L.server = info.server; L.alive = true; L.sendQ = Promise.resolve();
  const transport = { send: m => rawSend(L, m), subscribe: h => L.handlers.push(h), unsubscribe: h => { L.handlers = L.handlers.filter(x => x !== h); } };
  if (!L.client) {
    L.client = new LSPClient({
      rootUri: H.host.rootUri, timeout: 20000,
      workspace: c => new FcWorkspace(c, L),
      sanitizeHTML: s => s.replace(/<(script|iframe|object|embed|style)[\s\S]*?<\/\1\s*>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ""),
      highlightLanguage: highlightFor,
      notificationHandlers: {
        "textDocument/publishDiagnostics": (client, params) => { L.diags.set(params.uri, params.diagnostics); if (H.onDiag) H.onDiag(params.uri, params.diagnostics); return false; },
        "window/showMessage": (client, params) => { if (H.host.toast) H.host.toast(params.message); return true; },
        "window/logMessage": () => true,
      },
      unhandledNotification: () => {},
      extensions: [
        hoverTooltips({ hoverTime: 350 }), signatureHelp(), serverDiagnostics(),
        { clientCapabilities: { textDocument: {
          inlayHint: { dynamicRegistration: false }, documentHighlight: { dynamicRegistration: false },
          documentSymbol: { hierarchicalDocumentSymbolSupport: true, symbolKind: { valueSet: Array.from({ length: 26 }, (_, i) => i + 1) } },
          codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ["", "quickfix", "refactor", "refactor.extract", "refactor.inline", "refactor.rewrite", "source", "source.organizeImports"] } }, isPreferredSupport: true, resolveSupport: { properties: ["edit"] } },
          rename: { prepareSupport: true }, typeDefinition: { linkSupport: false }, declaration: { linkSupport: false },
          completion: { completionItem: { snippetSupport: false, resolveSupport: { properties: ["documentation", "detail", "additionalTextEdits"] } } },
          publishDiagnostics: { relatedInformation: true, tagSupport: { valueSet: [1, 2] } },
          diagnostic: { dynamicRegistration: false, relatedDocumentSupport: false },
          formatting: { dynamicRegistration: false },
        }, workspace: { configuration: true, applyEdit: true, workspaceEdit: { documentChanges: true }, symbol: {}, didChangeConfiguration: { dynamicRegistration: false }, diagnostics: { refreshSupport: true } },
          window: { showDocument: { support: true }, workDoneProgress: false } } },
      ],
    });
  }
  L.client.connect(transport);
  L.client.sync = incrementalSync;
  pollLoop(L, L.sid);
  try { await L.client.initializing; setState(L, "ready", info.server); pullAll(L); }
  catch (e) { setState(L, "stopped", "initialize failed: " + (e && e.message || e)); }
}
export function lspConfigure(settings, lang = "python") {
  const L = conn(lang);
  L.settings = { ...L.settings, ...settings };
  if (L.client && L.client.connected && L.state === "ready") L.client.notification("workspace/didChangeConfiguration", { settings: configFor(L, "") });
}
export function lspRequest(method, params, lang) {
  const L = connFor(params, lang);
  if (!L || !L.client || L.state !== "ready") return Promise.reject(new Error("The language server is not running"));
  L.client.sync();
  return L.client.request(method, params);
}
export function lspNotify(method, params, lang) {
  const L = connFor(params, lang);
  if (L && L.client && L.state === "ready") { L.client.notification(method, params); if (method === "textDocument/didSave") schedulePull(L, 100); }
}
export const lspInfo = (lang = "python") => { const L = conn(lang); return { state: L.state, server: L.server, diags: L.diags, capabilities: L.client && L.client.serverCapabilities || {} }; };
export const lspCan = (lang, cap) => { const L = LS[lang]; return !!(L && L.client && L.client.serverCapabilities && L.client.serverCapabilities[cap]); };

/* ---------- completion: the server's items, resolved on pick so auto-imports arrive ---------- */
const KIND = { 1: "text", 2: "method", 3: "function", 4: "function", 5: "property", 6: "variable", 7: "class", 8: "interface", 9: "namespace", 10: "property", 11: "keyword", 12: "constant", 13: "enum", 14: "keyword", 15: "text", 16: "constant", 17: "text", 18: "text", 19: "namespace", 20: "enum", 21: "constant", 22: "class", 23: "keyword", 24: "keyword", 25: "type" };
/* Long lists (TypeScript offers every global) are cut to the items matching what was typed, in
   order, before the first 400 are shown. */
const fuzzy = (word, label) => { let i = 0; const w = word.toLowerCase(), l = label.toLowerCase(); for (const ch of l) if (ch === w[i]) i++; return i >= w.length; };
async function lspCompletions(context) {
  const view = context.view, plugin = view && LSPPlugin.get(view);
  const L = plugin && Object.values(LS).find(c => c.client === plugin.client);
  if (!plugin || !L || L.state !== "ready") return null;
  const word = context.matchBefore(/[\w$]*$/);
  const trigger = context.state.sliceDoc(context.pos - 1, context.pos);
  if (!context.explicit && !(word && word.from < word.to) && trigger !== ".") return null;
  plugin.client.sync();
  let res;
  try {
    res = await plugin.client.request("textDocument/completion", {
      textDocument: { uri: plugin.uri }, position: plugin.toPosition(context.pos),
      context: trigger === "." ? { triggerKind: 2, triggerCharacter: "." } : { triggerKind: 1 },
    });
  } catch (_) { return null; }
  if (!res || context.aborted) return null;
  const typed = word ? word.text : "";
  const items = (Array.isArray(res) ? res : res.items).filter(it => !typed || fuzzy(typed, it.filterText || it.label));
  const from = word ? word.from : context.pos;
  return {
    from,
    validFor: res.isIncomplete ? undefined : /^[\w$]*$/,
    options: items.slice(0, 400).map(item => ({
      label: item.label,
      detail: item.labelDetails && item.labelDetails.description ? item.labelDetails.description : (item.detail || ""),
      type: KIND[item.kind] || "text",
      boost: item.sortText ? -Math.min(99, parseInt(item.sortText, 36) % 100 || 0) / 100 : 0,
      info: item.documentation ? () => docInfo(plugin, item.documentation) : async () => {
        try { const r = await plugin.client.request("completionItem/resolve", item); if (r && r.documentation) return docInfo(plugin, r.documentation); } catch (_) {}
        return null;
      },
      apply: (view2, completion, a, b) => {
        const text = (item.textEdit && item.textEdit.newText) || item.insertText || item.label;
        view2.dispatch({ changes: { from: a, to: b, insert: text }, selection: { anchor: a + text.length }, userEvent: "input.complete" });
        const addExtra = extra => {
          if (!extra || !extra.length) return;
          const doc = view2.state.doc, pos = p => { const line = doc.line(Math.min(doc.lines, p.line + 1)); return Math.min(line.to, line.from + p.character); };
          const changes = extra.map(e => ({ from: pos(e.range.start), to: pos(e.range.end), insert: e.newText })).filter(c => c.to <= a || c.from >= a + text.length);
          if (changes.length) view2.dispatch({ changes, userEvent: "input.complete" });
        };
        if (item.additionalTextEdits) addExtra(item.additionalTextEdits);
        else if (item.data) plugin.client.request("completionItem/resolve", item).then(r => addExtra(r && r.additionalTextEdits), () => {});
      },
    })),
  };
}
function docInfo(plugin, doc) {
  const dom = document.createElement("div");
  dom.className = "cm-lsp-documentation cm-lsp-completion-documentation";
  dom.innerHTML = plugin.docToHTML(doc);
  return dom;
}

/* Enter/Tab accept the highlighted item even while a refreshed list is still loading (the
   server marks Python lists incomplete, so every keystroke re-queries). */
function acceptShown(view) {
  if (acceptCompletion(view)) return true;
  if (completionStatus(view.state) === null) return false;
  const opt = selectedCompletion(view.state);
  if (!opt || typeof opt.apply !== "function") return false;
  const head = view.state.selection.main.head, w = view.state.wordAt(head);
  const from = w && w.to === head ? w.from : head;
  closeCompletion(view);
  opt.apply(view, opt, from, head);
  return true;
}

/* ---------- editors ---------- */
const uriOf = path => H.host.uriOf(path);
export function create(opts) {
  const ro = new Compartment(), wrapC = new Compartment(), lspC = new Compartment(), langC = new Compartment();
  const lang = languageFor(opts.path);
  const lspl = lspLang(opts.path), usesLsp = !!(opts.lsp && lspl), L = usesLsp ? conn(lspl) : null;
  const pluginFor = () => L.client.plugin(uriOf(opts.path), languageIdOf(opts.path));
  const indent = /^\t/m.test(opts.text) ? "\t" : "    ";
  const exts = [
    lineNumbers(), gitGutter, gitField,
    foldGutter({ markerDOM: open => new FoldMarker(open).toDOM() }), codeFolding({ placeholderText: "⋯" }),
    highlightSpecialChars(), history(), drawSelection(), dropCursor(), EditorState.allowMultipleSelections.of(true),
    indentOnInput(), bracketMatching(), closeBrackets(), rectangularSelection(), crosshairCursor(),
    highlightActiveLine(), highlightActiveLineGutter(), highlightSelectionMatches(),
    syntaxHighlighting(highlight), theme, indentUnit.of(indent), EditorState.tabSize.of(4),
    findLayer.field, hlLayer.field, inlayLayer.field, linkLayer.field,
    langC.of(lang || []),
    (!lang || lang.language instanceof StreamLanguage || isPython(opts.path) || /\.(ya?ml)$/i.test(opts.path)) ? foldService.of(indentFold) : [],
    ro.of(EditorState.readOnly.of(!!opts.readOnly)),
    wrapC.of(opts.wrap ? EditorView.lineWrapping : []),
    autocompletion({ activateOnTyping: true, maxRenderedOptions: 80, icons: true, override: usesLsp ? [lspCompletions] : null }),
    lintGutter(),
    keymap.of([
      { key: "Mod-k Mod-0", run: foldAll, preventDefault: true }, { key: "Mod-k Mod-j", run: unfoldAll, preventDefault: true },
      { key: "Mod-k Mod-[", run: foldCode }, { key: "Mod-k Mod-]", run: unfoldCode },
      { key: "F12", run: v => (H.host.pushNav(), jumpToDefinition(v)), preventDefault: true },
      { key: "Mod-F12", run: jumpToImplementation, preventDefault: true },
      { key: "Escape", run: closeReferencePanel },
      { key: "F8", run: nextDiagnostic }, { key: "Mod-Space", run: startCompletion },
      { key: "Mod-/", run: toggleComment }, { key: "Mod-l", run: selectLine },
      ...closeBracketsKeymap, ...foldKeymap, ...completionKeymap,
      ...defaultKeymap.filter(b => b.key !== "Mod-Enter"), ...historyKeymap, indentWithTab,
    ]),
    lspC.of(usesLsp && L.client ? pluginFor() : []),
    EditorView.updateListener.of(u => {
      if (u.docChanged && opts.onChange) opts.onChange(u);
      if ((u.selectionSet || u.docChanged) && opts.onCursor) {
        const head = u.state.selection.main.head, line = u.state.doc.lineAt(head);
        opts.onCursor(line.number, head - line.from + 1, u);
      }
      for (const tr of u.transactions) if (tr.isUserEvent("select.definition") && opts.onJump) opts.onJump(tr.startState.selection.main.head);
    }),
    EditorView.domEventHandlers({
      mousedown(e, view) {
        if (!(e.ctrlKey || e.metaKey) || e.button !== 0 || !usesLsp) return false;
        const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }); if (pos == null) return false;
        e.preventDefault();
        H.host.pushNav();
        view.dispatch({ selection: { anchor: pos } });
        jumpToDefinition(view);
        return true;
      },
      mousemove(e, view) { if (usesLsp) ctrlLink(view, e); return false; },
      mouseleave(e, view) { clearLink(view); return false; },
    }),
    Prec.highest(keymap.of(opts.keys || [])),
    Prec.high(keymap.of(usesLsp ? [{ key: "Enter", run: acceptShown }, { key: "Tab", run: acceptShown }] : [])),
    keymap.of(opts.lowKeys || []),
    EditorView.contentAttributes.of({ "data-fc-code": "1" }),
  ];
  const view = new EditorView({ parent: opts.parent, state: EditorState.create({ doc: opts.text, extensions: exts }) });
  const ed = {
    getText: () => view.state.doc.toString(),
    setText(text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); },
    setReadOnly(on) { if (view.state.readOnly !== on) view.dispatch({ effects: ro.reconfigure(EditorState.readOnly.of(on)) }); },
    isReadOnly: () => view.state.readOnly,
    setWrap(on) { view.dispatch({ effects: wrapC.reconfigure(on ? EditorView.lineWrapping : []) }); },
    view, path: opts.path, usesLsp, lang: lspl,
    lspOn: usesLsp && !!L.client,
    attachLsp() { if (usesLsp && L.client && !this.lspOn) { this.lspOn = true; view.dispatch({ effects: lspC.reconfigure(pluginFor()) }); } },
    detachLsp() { this.lspOn = false; view.dispatch({ effects: lspC.reconfigure([]) }); },
    /* replaces the text with the smallest change, keeping the cursor and scroll */
    replaceMinimal(next) {
      const cur = view.state.doc.toString(); if (cur === next) return false;
      let a = 0; while (a < cur.length && a < next.length && cur[a] === next[a]) a++;
      let b = 0; while (b < cur.length - a && b < next.length - a && cur[cur.length - 1 - b] === next[next.length - 1 - b]) b++;
      view.dispatch({ changes: { from: a, to: cur.length - b, insert: next.slice(a, next.length - b) }, userEvent: "format" });
      return true;
    },
    applyLspEdits(edits, userEvent) {
      const doc = view.state.doc, pos = p => { const line = doc.line(Math.min(doc.lines, p.line + 1)); return Math.min(line.to, line.from + p.character); };
      view.dispatch({ changes: edits.map(e => ({ from: pos(e.range.start), to: pos(e.range.end), insert: e.newText })), userEvent: userEvent || "lsp" });
    },
    coordsAtCursor: () => view.coordsAtPos(view.state.selection.main.head),
    head: () => view.state.selection.main.head,
    selection: () => view.state.selection.main,
    wordAt: pos => view.state.wordAt(pos),
    slice: (a, b) => view.state.sliceDoc(a, b),
    visibleRange: () => view.viewport,
    lines: () => view.state.doc.lines,
    gotoLine(n, col = 1, focus = true) {
      n = Math.max(1, Math.min(view.state.doc.lines, n | 0));
      const line = view.state.doc.line(n), pos = Math.min(line.to, line.from + Math.max(0, col - 1));
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "center" }) });
      if (focus) view.focus();
    },
    gotoPos(pos, focus = true) { pos = Math.max(0, Math.min(view.state.doc.length, pos)); view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "center" }) }); if (focus) view.focus(); },
    setGit(marks) { view.dispatch({ effects: setGit.of(marks) }); },
    /* find: returns the number of matches; step moves to the next or previous one */
    find(q, caseSensitive) {
      this._find = [];
      if (q) {
        const text = view.state.doc.toString(), hay = caseSensitive ? text : text.toLowerCase(), needle = caseSensitive ? q : q.toLowerCase();
        for (let i = hay.indexOf(needle); i >= 0 && this._find.length < 20000; i = hay.indexOf(needle, i + Math.max(1, needle.length))) this._find.push([i, i + needle.length]);
      }
      this._findIdx = -1; this._paintFind();
      return this._find.length;
    },
    findStep(dir) {
      if (!this._find || !this._find.length) return -1;
      const head = view.state.selection.main.from;
      if (this._findIdx < 0) { let i = this._find.findIndex(([a]) => a >= head); if (dir < 0) i = (i < 0 ? this._find.length : i) - 1; this._findIdx = i < 0 ? 0 : i; }
      else this._findIdx = (this._findIdx + dir + this._find.length) % this._find.length;
      this._paintFind();
      const [a, b] = this._find[this._findIdx];
      view.dispatch({ selection: { anchor: a, head: b }, effects: EditorView.scrollIntoView(a, { y: "center" }) });
      return this._findIdx;
    },
    clearFind() { this._find = []; this._paintFind(); },
    _paintFind() {
      const b = new RangeSetBuilder();
      (this._find || []).forEach(([a, c], i) => b.add(a, c, i === this._findIdx ? findOn : findMark));
      view.dispatch({ effects: findLayer.set.of(b.finish()) });
    },
    setHighlights(ranges) { view.dispatch({ effects: hlLayer.set.of(Decoration.set(ranges.map(([a, b, write]) => Decoration.mark({ class: write ? "fc-hl-write" : "fc-hl-read" }).range(a, b)), true)) }); },
    setInlays(items) { view.dispatch({ effects: inlayLayer.set.of(Decoration.set(items.map(([pos, text, l, r]) => Decoration.widget({ widget: new InlayWidget(text, l, r), side: 1 }).range(pos)), true)) }); },
    setDiagnostics(list) { view.dispatch(setDiagnostics(view.state, list)); },
    foldAll: () => foldAll(view), unfoldAll: () => unfoldAll(view),
    foldedCount: () => { let n = 0; foldedRanges(view.state).between(0, view.state.doc.length, () => { n++; }); return n; },
    foldableLines() { const out = []; for (let n = 1; n <= view.state.doc.lines; n++) { const l = view.state.doc.line(n); if (foldable(view.state, l.from, l.to)) out.push(n); } return out; },
    toPos: (p) => { const line = view.state.doc.line(Math.min(view.state.doc.lines, p.line + 1)); return Math.min(line.to, line.from + p.character); },
    toLsp: (pos) => { const line = view.state.doc.lineAt(pos); return { line: line.number - 1, character: pos - line.from }; },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
    run: cmd => cmd(view),
  };
  return ed;
}
function ctrlLink(view, e) {
  if (!(e.ctrlKey || e.metaKey)) { clearLink(view); return; }
  const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
  const w = pos != null && view.state.wordAt(pos);
  if (!w) { clearLink(view); return; }
  view.dispatch({ effects: linkLayer.set.of(Decoration.set([Decoration.mark({ class: "fc-link" }).range(w.from, w.to)])) });
  view._fcLink = true;
}
function clearLink(view) { if (view._fcLink) { view._fcLink = false; view.dispatch({ effects: linkLayer.set.of(Decoration.none) }); } }
addEventListener("keyup", e => { if (e.key === "Control" || e.key === "Meta") for (const v of document.querySelectorAll(".cm-editor")) { const ev = EditorView.findFromDOM(v); if (ev) clearLink(ev); } });

export function init(host) { H.host = host; H.onDiag = host.onDiagnostics; H.onState = host.onLspState; }
export const commands = { completionStatus, acceptCompletion, renameSymbol, jumpToDefinition, jumpToTypeDefinition, jumpToDeclaration, jumpToImplementation, findReferences, foldAll, unfoldAll, foldCode, unfoldCode, startCompletion, nextDiagnostic, toggleComment };
export { EditorView };
