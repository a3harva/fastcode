import { chromium } from "playwright";
const url = process.argv[2], root = process.argv[3], want = process.argv[4] || "";
(await import("child_process")).execSync(`cd ${root} && git checkout -q . && git clean -qfd app`);
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; page.on("pageerror", e => errs.push(String(e)));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
let pass = 0, fail = 0;
const skip = name => console.log("SKIP", name);
const check = (name, ok, info) => { if (ok) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, info ?? ""); } };
const shot = n => page.screenshot({ path: `lsp-${n}.png` });
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(w => { localStorage.clear(); if (w) localStorage.setItem("fastcode.server", w); }, want);
await page.reload({ waitUntil: "domcontentloaded" });
await page.click('#tree .tr.dir[data-dir="app"]');
await page.click('#tree .tr.file[data-file="app/service.py"]');
await page.waitForFunction(() => LSP.state === "ready", null, { timeout: 20000 });
const srv = await page.evaluate(() => LSP.server);
console.log("server:", srv);
check("language server ready", !want || srv === want, srv);
await page.waitForFunction(() => [...LSP.diags.values()].some(l => l.length), null, { timeout: 20000 });
const cm = async fn => page.evaluate(fn);
/* go to line helper: put cursor at (line, col) */
const at = (line, col) => page.evaluate(([l, c]) => S.active.cm.gotoLine(l, c), [line, col]);
/* 1. diagnostics */
check("error squiggles drawn", await page.$$eval(".cm-lintRange-error", x => x.length) >= 1);
check("status bar counts problems", /⊗ [1-9]/.test(await page.textContent("#st-problems")), await page.textContent("#st-problems"));
await page.keyboard.press("Control+Shift+M");
await page.waitForSelector("#panel .pp-item");
check("Problems panel lists diagnostics", (await page.textContent("#panel-body")).includes("undefined_name"));
await page.click('#panel .pp-item:has-text("undefined_name")');
await page.waitForFunction(() => S.active.curLine === 28);
check("clicking a problem jumps to it", true);
await page.keyboard.press("Control+Shift+M");
/* 1b. diagnostics follow typing: add an error, then remove it */
const errCount = () => page.evaluate(() => (LSP.diags.get([...LSP.diags.keys()].find(u => u.endsWith("/app/service.py"))) || []).filter(d => (d.severity || 1) === 1).length);
const before = await errCount();
await page.evaluate(() => { const v = S.active.cm.view; v.dispatch({ changes: { from: v.state.doc.length, insert: "\nzz_typo_name\n" } }); });
await page.waitForFunction(n => (LSP.diags.get([...LSP.diags.keys()].find(u => u.endsWith("/app/service.py"))) || []).filter(d => (d.severity || 1) === 1).length > n, before, { timeout: 10000 }).catch(() => {});
const during = await errCount();
const sb = await page.textContent("#st-problems");
await page.evaluate(() => { const v = S.active.cm.view, t = v.state.doc.toString(), i = t.indexOf("\nzz_typo_name\n"); v.dispatch({ changes: { from: i, to: i + "\nzz_typo_name\n".length - 1 } }); });
await page.waitForFunction(n => (LSP.diags.get([...LSP.diags.keys()].find(u => u.endsWith("/app/service.py"))) || []).filter(d => (d.severity || 1) === 1).length === n, before, { timeout: 10000 }).catch(() => {});
check("errors update while typing (added, then cleared)", during === before + 1 && (await errCount()) === before && sb.includes("⊗ " + (before + 1)), `${before} -> ${during} -> ${await errCount()} | ${sb}`);
await page.waitForFunction(() => !S.active.dirty, null, { timeout: 5000 }).catch(() => {});
/* 2. env */
check("status bar shows the venv", (await page.textContent("#st-env")).includes(".venv"), await page.textContent("#st-env"));
/* 3. folding */
const foldable = await cm(() => S.active.cm.foldableLines());
check("class and functions are foldable", foldable.includes(6) && foldable.includes(7) && foldable.includes(22), JSON.stringify(foldable));
await at(10, 5); await page.keyboard.press("Control+Shift+BracketLeft");
check("Ctrl+Shift+[ folds the function", await cm(() => S.active.cm.foldedCount()) === 1);
await page.keyboard.press("Control+Shift+BracketRight");
check("Ctrl+Shift+] unfolds it", await cm(() => S.active.cm.foldedCount()) === 0);
await page.keyboard.press("Control+k"); await page.keyboard.press("Control+0");
check("fold all", await cm(() => S.active.cm.foldedCount()) >= 2);
await shot("lsp-fold");
await page.keyboard.press("Control+k"); await page.keyboard.press("Control+j");
check("unfold all", await cm(() => S.active.cm.foldedCount()) === 0);
await page.click(".cm-foldGutter .cm-gutterElement:nth-child(7) span").catch(() => {});
/* 4. hover */
await at(24, 18);
const word = await page.locator(".cm-line", { hasText: 'alice = svc.add("alice")' }).boundingBox();
await page.mouse.move(word.x + 160, word.y + 8);
await page.waitForSelector(".cm-tooltip-hover", { timeout: 8000 }).catch(() => {});
const hov = await page.textContent(".cm-tooltip-hover").catch(() => "");
check("hover shows the type", /add|User/.test(hov), hov);
await shot("lsp-hover");
await page.mouse.move(700, 800);
/* 5. go to definition (F12) across files, then back */
await at(24, 18);
await page.keyboard.press("F12");
await page.waitForFunction(() => S.active.path === "app/service.py" && S.active.curLine === 10, null, { timeout: 8000 }).catch(() => {});
check("F12 jumps within the file (svc.add -> def add)", await cm(() => S.active.curLine) === 10, await cm(() => S.active.path + ":" + S.active.curLine));
await at(3, 27);
await page.keyboard.press("F12");
await page.waitForFunction(() => S.active.path === "app/models.py", null, { timeout: 8000 }).catch(() => {});
check("F12 on an import opens the defining file", await cm(() => S.active.path + ":" + S.active.curLine) === "app/models.py:6", await cm(() => S.active.path + ":" + S.active.curLine));
await page.keyboard.press("Alt+ArrowLeft");
await page.waitForFunction(() => S.active.path === "app/service.py");
check("Alt+Left goes back", await cm(() => S.active.curLine) === 3, await cm(() => S.active.curLine));
/* Ctrl+click */
await page.mouse.move(700, 800);
const xy = await page.evaluate(() => { const v = S.active.cm.view; const i = v.state.doc.toString().indexOf("make_user(name)") + 3; const c = v.coordsAtPos(i); return [c.left + 1, (c.top + c.bottom) / 2]; });
await page.keyboard.down("Control");
await page.mouse.click(xy[0], xy[1]);
await page.keyboard.up("Control");
await page.waitForFunction(() => S.active.path === "app/models.py", null, { timeout: 8000 }).catch(() => {});
check("Ctrl+click goes to definition in another file", await cm(() => S.active.path + ":" + S.active.curLine) === "app/models.py:20", await cm(() => S.active.path + ":" + S.active.curLine));
/* into an installed package */
await page.click('.tab:has-text("service.py")');
await at(19, 27);
await page.keyboard.press("F12");
await page.waitForFunction(() => S.active.external, null, { timeout: 10000 }).catch(() => {});
check("F12 into an installed package opens it read-only", await cm(() => S.active.external && /site-packages\/requests\/api\.py$/.test(S.active.path)), await cm(() => S.active.path));
check("library file is not editable", await page.$eval("#edit-switch", e => e.hidden));
await shot("lsp-lib");
await page.keyboard.press("Alt+ArrowLeft");
await page.waitForFunction(() => S.active.path === "app/service.py");
/* 6. references */
await at(11, 20);
await page.keyboard.press("Shift+F12");
await page.waitForSelector("#panel .pp-item", { timeout: 8000 });
const refs = await page.textContent("#panel-body");
check("Shift+F12 lists references across files", /references? to/.test(refs) && refs.includes("models.py") && refs.includes("service.py"), refs.slice(0, 120));
await shot("lsp-refs");
await page.click("#panel-close");
/* 7. outline / symbols */
await page.keyboard.press("Control+Shift+O");
await page.waitForSelector(".pal-item");
const syms = await page.$$eval(".pal-item", x => x.map(i => i.textContent));
check("Ctrl+Shift+O lists symbols", syms.some(s => s.includes("UserService")) && syms.some(s => s.includes("export")), syms.slice(0, 5).join("|"));
await page.keyboard.type("export"); await page.keyboard.press("Enter");
await page.waitForFunction(() => S.active.curLine === 15);
check("picking a symbol jumps to it", true);
await page.waitForFunction(() => !document.querySelector("#crumbs").hidden && document.querySelector("#crumbs").textContent.includes("export"), null, { timeout: 5000 }).catch(() => {});
check("breadcrumbs show class › method", /UserService.*export/.test(await page.textContent("#crumbs")), await page.textContent("#crumbs"));
await page.keyboard.press("Control+t");
await page.keyboard.type("make_us");
await page.waitForFunction(() => [...document.querySelectorAll(".pal-item")].some(i => i.textContent.includes("make_user")), null, { timeout: 8000 }).catch(() => {});
check("Ctrl+T finds project symbols", (await page.textContent("#palette-list")).includes("models.py"), await page.textContent("#palette-list"));
await page.keyboard.press("Enter");
await page.waitForFunction(() => S.active.path === "app/models.py" && S.active.curLine === 20, null, { timeout: 5000 }).catch(() => {});
check("workspace symbol jumps", await cm(() => S.active.path + ":" + S.active.curLine) === "app/models.py:20");
await page.click('.tab:has-text("service.py")');
await page.keyboard.press("Control+p"); await page.keyboard.type("#make_us");
await page.waitForFunction(() => document.querySelector("#palette-list").textContent.includes("models.py"), null, { timeout: 8000 }).catch(() => {});
await page.keyboard.press("Enter");
await page.waitForFunction(() => S.active.path === "app/models.py" && S.active.curLine === 20, null, { timeout: 5000 }).catch(() => {});
check("Ctrl+P then # finds project symbols", await cm(() => S.active.path + ":" + S.active.curLine) === "app/models.py:20");
/* 8. document highlight */
await page.click('.tab:has-text("service.py")');
await at(24, 7);
await page.waitForSelector(".fc-hl-read, .fc-hl-write", { timeout: 5000 }).catch(() => {});
check("uses of the symbol under the cursor are highlighted", await page.$$eval(".fc-hl-read, .fc-hl-write", x => x.length) >= 2);
/* 9. edit: autocomplete, signature help */
check("Python file is editable without an edit mode", await cm(() => !S.active.cm.isReadOnly()));
await at(26, 29); await page.keyboard.press("End"); await page.keyboard.press("Enter");
await page.keyboard.type("alice.bi");
await page.waitForSelector(".cm-tooltip-autocomplete", { timeout: 8000 }).catch(() => {});
const comp = await page.textContent(".cm-tooltip-autocomplete").catch(() => "");
check("autocomplete offers methods", comp.includes("birthday"), comp);
await shot("lsp-complete");
await page.keyboard.press("Enter");
await page.keyboard.type("(");
const line = await cm(() => { const v = S.active.cm.view; return v.state.doc.lineAt(v.state.selection.main.head).text; });
check("completion inserted", line.trim().startsWith("alice.birthday("), line);
await page.keyboard.press("Escape");
await page.evaluate(() => { const v = S.active.cm.view, l = v.state.doc.lineAt(v.state.selection.main.head); v.dispatch({ changes: { from: l.from, to: l.to, insert: "    " }, selection: { anchor: l.from + 4 } }); });
await page.keyboard.type("alice.greet(");
await page.waitForSelector(".cm-lsp-signature-tooltip", { timeout: 6000 }).catch(() => {});
check("signature help while typing a call", (await page.textContent(".cm-lsp-signature-tooltip").catch(() => "")).includes("other"), await page.textContent(".cm-lsp-signature-tooltip").catch(() => ""));
await page.keyboard.press("Escape");
await page.keyboard.type("bob");
/* auto import via completion */
await page.keyboard.press("End"); await page.keyboard.press("Enter"); await page.keyboard.type("x = OrderedDi");
await page.waitForSelector(".cm-tooltip-autocomplete", { timeout: 8000 }).catch(() => {});
await page.waitForFunction(() => [...document.querySelectorAll(".cm-tooltip-autocomplete li")].some(li => li.textContent.startsWith("OrderedDict")), null, { timeout: 8000 }).catch(() => {});
const comp2 = await page.textContent(".cm-tooltip-autocomplete").catch(() => "");
await page.waitForTimeout(400);
check("auto-import completion offered", comp2.includes("OrderedDict"), comp2.slice(0, 200));
await page.waitForFunction(() => (document.querySelector(".cm-tooltip-autocomplete li[aria-selected]") || {}).textContent?.startsWith("OrderedDict"), null, { timeout: 4000 }).catch(() => {});
for (let i = 0; i < 3; i++) {
  await page.keyboard.press("Enter");
  const ok = await page.waitForFunction(() => /import OrderedDict/.test(S.active.cm.getText()), null, { timeout: 2000 }).then(() => true, () => false);
  if (ok || !(await page.$(".cm-tooltip-autocomplete"))) break;
}
const txt = await cm(() => S.active.cm.getText());

check("accepting it adds the import", /from (collections|typing) import OrderedDict/.test(txt), txt.slice(0, 120));
/* 10. rename */
await page.evaluate(() => { const ed = S.active.cm; const t = ed.getText(); const i = t.indexOf("alice = svc"); ed.gotoPos(i + 1); });
await page.keyboard.press("F2");
await page.waitForSelector("#rename-box input", { timeout: 5000 });
await page.fill("#rename-box input", "alicia");
await page.keyboard.press("Enter");
await page.waitForFunction(() => /alicia = svc/.test(S.active.cm.getText()), null, { timeout: 6000 }).catch(() => {});
const rn = await cm(() => S.active.cm.getText());
check("F2 renames every use", !/\balice\b(?!")/.test(rn.replace(/"alice"/g, "")) && (rn.match(/alicia/g) || []).length >= 3, (rn.match(/alicia/g) || []).length);
/* rename across files: rename User.greet -> say_hi from service.py */
await page.evaluate(() => { const ed = S.active.cm; const t = ed.getText(); const i = t.indexOf("greet(bob)"); ed.gotoPos(i + 1); });
await page.keyboard.press("F2");
await page.waitForSelector("#rename-box input");
await page.fill("#rename-box input", "say_hi");
await page.keyboard.press("Enter");
await page.waitForFunction(() => S.tabs.some(t => t.path === "app/models.py" && t.cm && /def say_hi/.test(t.cm.getText())), null, { timeout: 8000 }).catch(() => {});
check("rename updates other files", await cm(() => S.tabs.some(t => t.path === "app/models.py" && t.cm && /def say_hi/.test(t.cm.getText()))));
/* 11. quick fix: undefined OrderedDict removed? use a fresh unresolved import: add "os.path" usage without import */
await page.keyboard.press("Control+End"); await page.keyboard.press("Enter"); await page.keyboard.type("p = Path('x')");
await page.waitForTimeout(2500);
await page.evaluate(() => { const ed = S.active.cm; const t = ed.getText(); ed.gotoPos(t.indexOf("Path('x')") + 1); });
await page.keyboard.press("Control+.");
await page.waitForSelector(".pal-item", { timeout: 8000 }).catch(() => {});
const fixes = await page.textContent("#palette-list").catch(() => "");
const plainPyright = srv === "pyright-langserver";   // no import fixes or inlay hints in plain pyright
if (plainPyright) skip("Ctrl+. offers an import fix"); else check("Ctrl+. offers an import fix", /import/i.test(fixes) && /Path/.test(fixes), fixes.slice(0, 200));
await page.keyboard.press("Enter");
await page.waitForFunction(() => /from pathlib import Path/.test(S.active.cm.getText()), null, { timeout: 6000 }).catch(() => {});
if (plainPyright) { skip("quick fix adds the import"); await page.keyboard.press("Escape"); await page.evaluate(() => { const ed = S.active.cm; ed.view.dispatch({ changes: { from: 0, insert: "from pathlib import Path\n" } }); }); }
else check("quick fix adds the import", await cm(() => /from pathlib import Path/.test(S.active.cm.getText())));
/* 12. organize imports + format */
await page.keyboard.press("Alt+Shift+O");
await page.waitForTimeout(1500);
const org = await cm(() => S.active.cm.getText().split("\n").slice(0, 6).join("\n"));
check("organize imports sorts them", org.indexOf("from collections") < org.indexOf("from pathlib") || org.indexOf("import json") < org.indexOf("import requests"), org);
await page.evaluate(() => { const ed = S.active.cm; ed.setText(ed.getText().replace("def export(self) -> str:", "def export( self )->str :").replace(/\n\s*alicia\.say_hi\([^\n]*\n/, "\n")); });
await page.keyboard.press("Alt+Shift+F");
await page.waitForFunction(() => /def export\(self\) -> str:/.test(S.active.cm.getText()), null, { timeout: 8000 }).catch(() => {});
if (0) console.log(await page.textContent("#toast"), await cm(() => S.active.view));
check("Shift+Alt+F formats with ruff", await cm(() => /def export\(self\) -> str:/.test(S.active.cm.getText())));
/* 13. save, errors refresh */
await page.keyboard.press("Control+s");
await page.waitForFunction(() => !S.active.dirty, null, { timeout: 5000 }).catch(() => {});
check("saved to disk", (await import("fs")).readFileSync(`${root}/app/service.py`, "utf8").includes("alicia"));
/* 14. inlay hints */
await page.click("#st-lsp"); await page.keyboard.type("inlay"); await page.keyboard.press("Enter");
await page.waitForSelector(".fc-inlay", { timeout: 8000 }).catch(() => {});
if (plainPyright) skip("inlay type hints"); else check("inlay type hints", await page.$$eval(".fc-inlay", x => x.length) >= 1);
await shot("lsp-inlay");
/* 14b. switching the interpreter takes effect (a package only in the second venv) */
const fsx = await import("fs");
fsx.writeFileSync(`${root}/app/jokes.py`, "import pyjokes\n\nprint(pyjokes.get_joke())\n");
await page.evaluate(() => openFile("app/jokes.py"));
const unresolved = () => cm(() => [...(LSP.diags.entries())].some(([u, l]) => u.endsWith("/app/jokes.py") && l.some(d => /pyjokes/.test(d.message))));
await page.waitForFunction(() => [...LSP.diags.keys()].some(u => u.endsWith("/app/jokes.py")), null, { timeout: 15000 }).catch(() => {});
check("import missing from the selected venv is flagged", await unresolved());
await page.evaluate(r => setPython(r + "/.venv2/bin/python"), root);
await page.waitForFunction(() => ![...(LSP.diags.entries())].some(([u, l]) => u.endsWith("/app/jokes.py") && l.some(d => /pyjokes/.test(d.message))) && LSP.state === "ready", null, { timeout: 25000 }).catch(() => {});
check("switching interpreter resolves it", !(await unresolved()));
await page.evaluate(r => setPython(r + "/.venv/bin/python"), root);
await page.waitForFunction(() => LSP.state === "ready", null, { timeout: 25000 }).catch(() => {});
/* 15. interpreter picker */
await page.click("#st-env");
await page.waitForFunction(() => [...document.querySelectorAll(".pal-item")].some(i => i.textContent.includes("global")), null, { timeout: 15000 }).catch(() => {});
const envs = await page.textContent("#palette-list");
check("interpreter picker lists venv and system python", envs.includes(".venv") && envs.includes("global"), envs.slice(0, 200));
await shot("lsp-env");
await page.keyboard.press("Escape");
/* 16. search in files */
await page.keyboard.press("Control+Shift+F");
await page.keyboard.type("make_user");
await page.waitForSelector("#ps-results .pp-item", { timeout: 5000 }).catch(() => {});
check("search in files", (await page.textContent("#ps-count")).includes("2 files"), await page.textContent("#ps-count"));
await shot("lsp-search");
console.log(`${pass}/${pass + fail} passed`);
console.log("page errors:", errs.join("\n") || "none");
await b.close();
process.exit(fail ? 1 : 0);
