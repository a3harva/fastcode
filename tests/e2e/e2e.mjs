// End-to-end checks for the px0-style fastcode UI. Usage: node e2e.mjs URL ROOT (see run.sh)
import { chromium } from "playwright";
import fs from "node:fs";

const [url, root] = process.argv.slice(2);
const read = p => fs.readFileSync(`${root}/${p}`, "utf8");
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "\n     " + String(detail).slice(0, 900)}`); };
function diff(a, b) {
  const al = a.split("\n"), bl = b.split("\n"); const out = [];
  for (let i = 0; i < Math.max(al.length, bl.length); i++) if (al[i] !== bl[i]) out.push(`${i + 1}: -${JSON.stringify(al[i])} +${JSON.stringify(bl[i])}`);
  return out.slice(0, 8).join("\n     ");
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error" && !/fonts\.g/.test(m.text()) && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
let confirmAnswer = true;
page.on("dialog", d => d.type() === "confirm" ? (confirmAnswer ? d.accept() : d.dismiss()) : d.accept(d.message().startsWith("New file") ? "notes/new.md" : d.defaultValue()));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());

await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(() => { localStorage.clear(); });
await page.goto(url + "#README.md", { waitUntil: "domcontentloaded" }); await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector(".md h1");
await page.waitForTimeout(800); // fenced-code highlighting is async
const ser = () => page.evaluate(() => S.active.views.preview.serialize());
const status = () => page.textContent("#st-save");
const waitSaved = () => page.waitForFunction(() => document.querySelector("#st-save").textContent === "Saved", null, { timeout: 5000 });

/* ---- tree and git ---- */
check("tree shows git badges", (await page.textContent('#tree .tr.file[data-file="README.md"] .gs')) === "M", await page.innerHTML("#tree"));
check("branch shown", (await page.textContent("#git-branch")) === "main");
check("untracked file is U", (await page.textContent('#tree .tr.file[data-file="todo.txt"] .gs').catch(() => "")) === "U");

/* ---- markdown preview ---- */
const original = read("README.md");
check("unedited markdown serializes byte-for-byte", (await ser()) === original, diff(original, await ser()));
check("fenced code is highlighted", await page.$eval(".md pre[data-lang=js]", p => !!p.querySelector("i.k")).catch(() => false));
await page.click(".pane:not([hidden]) .md h1"); await page.keyboard.press("End"); await page.keyboard.type(" v2");
let out = await ser();
check("heading edit touches only that block", out === original.replace("# Demo doc", "# Demo doc v2"), diff(original, out));
check("tab shows unsaved dot", !!(await page.$(".tab.active .tab-dirty-dot")));
await page.click(".pane:not([hidden]) .md li input[type=checkbox]");
out = await ser();
check("checkbox toggles the task", out.includes("- [x] todo item"), diff(original, out));
await page.click(".pane:not([hidden]) .md > p:last-child");
await page.keyboard.type("## New section"); await page.keyboard.press("Enter");
await page.keyboard.type("Some **bold** and *it* and `code` here.");
out = await ser();
check("markdown input rules", out.endsWith("## New section\n\nSome **bold** and *it* and `code` here.\n"), JSON.stringify(out.slice(-100)));
await page.keyboard.press("Enter"); await page.keyboard.type("- one"); await page.keyboard.press("Enter"); await page.keyboard.type("two");
out = await ser();
check("'- ' starts a list", out.includes("here.\n\n- one\n- two\n"), JSON.stringify(out.slice(-60)));
for (const piece of ["---\ntitle: Demo\n---", "| Name | Value |", "<details><summary>Raw HTML</summary>kept</details>", "[r]: https://example.com", "```js\nconst x = 1;\n```"])
  check("kept verbatim: " + piece.split("\n")[0], out.includes(piece));
await page.keyboard.press("Control+s"); await waitSaved();
check("Ctrl+S saves markdown", read("README.md") === out, diff(out, read("README.md")));
check("saved tab drops the dot", !(await page.$(".tab.active .tab-dirty-dot")));

/* source view and edit mode */
await page.click('#md-switch button[data-md="source"]');
await page.waitForSelector(".pane:not([hidden]) .codeview:not([hidden]) .cm-content");
const rowCount = await page.evaluate(() => S.active.cm.lines());
check("source view has a row per line", rowCount === read("README.md").split("\n").length, rowCount);
check("source is editable right away (no Edit button)", await page.evaluate(() => !S.active.cm.isReadOnly()) && await page.$eval("#edit-switch", e => e.hidden));
await page.click(".pane:not([hidden]) .codeview:not([hidden]) .cm-content");
await page.keyboard.press("Control+End"); await page.keyboard.type("Typed in the editor.\n");
const typedAt = Date.now();
await page.waitForFunction(() => document.querySelector("#st-save").textContent === "Saved", null, { timeout: 5000 });
const took = Date.now() - typedAt;
check("autosave writes raw text about a second after typing stops", read("README.md").endsWith("Typed in the editor.\n") && took >= 700 && took < 3000, took + " ms " + JSON.stringify(read("README.md").slice(-60)));
await page.click('#md-switch button[data-md="preview"]');
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .md");
check("preview rebuilt from edited text", (await page.textContent(".pane:not([hidden]) .view:not([hidden]) .md")).includes("Typed in the editor."));
check("preview round-trips after edit mode", (await ser()) === read("README.md"), diff(read("README.md"), await ser()));

/* paste */
await page.click(".pane:not([hidden]) .md > p:last-child");
await page.evaluate(() => { const dt = new DataTransfer(); dt.setData("text/plain", "### Pasted\n\n- a\n- b"); document.querySelector(".pane:not([hidden]) .view:not([hidden]) .md").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
await page.waitForSelector(".md h3");
check("pasted markdown renders", (await ser()).includes("### Pasted\n\n- a\n- b"));
await page.keyboard.press("Control+s"); await waitSaved();

/* markdown diff */
await page.click("#diff-btn");
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .diff-commit-strip");
check("markdown diff shows additions", (await page.$$(".pane:not([hidden]) .view:not([hidden]) .diff-side.diff-add")).length > 3);

/* ---- code file ---- */
await page.click('#tree .tr.file[data-file="app.py"]');
await page.waitForSelector(".pane:not([hidden]) .codeview:not([hidden]) .cm-line");
const hasColour = () => page.evaluate(() => [...document.querySelectorAll(".pane:not([hidden]) .codeview .cm-line span")].some(x => getComputedStyle(x).color !== getComputedStyle(x.closest(".cm-line")).color));
check("code is highlighted", await hasColour());
check("clean file opens in source view", await page.$eval("#diff-btn", b => b.disabled));
await page.click(".pane:not([hidden]) .codeview:not([hidden]) .cm-line:nth-child(2)");
check("clicking a line sets the cursor line", (await page.textContent("#st-pos")) === "Ln 2");
check("code is editable without an edit mode", await page.evaluate(() => !S.active.cm.isReadOnly()));
await page.keyboard.press("Control+End");
await page.keyboard.type("def extra(x):");
await page.keyboard.press("Enter");
await page.keyboard.type("return x");
await page.waitForTimeout(400);
const edState = await page.evaluate(() => { const v = S.active.cm.view; return { value: v.state.doc.toString(), cur: v.state.doc.lineAt(v.state.selection.main.head).number, n: v.state.doc.lines, active: !!document.querySelector(".pane:not([hidden]) .cm-activeLine") }; });
check("auto-indent after a colon", edState.value.endsWith("def extra(x):\n    return x"), JSON.stringify(edState.value.slice(-40)));
check("current line is marked", edState.cur === edState.n && edState.active, edState.cur + " of " + edState.n);
await page.keyboard.press("Control+a"); await page.keyboard.press("Delete");
await page.keyboard.insertText(fs.readFileSync(`${root}/app.py`, "utf8").replace(/\n$/, ""));
await page.waitForTimeout(300);
check("select-all + retype replaces the text", (await page.evaluate(() => S.active.cm.getText())) === fs.readFileSync(`${root}/app.py`, "utf8").replace(/\n$/, ""));
await page.keyboard.press("Control+End"); await page.keyboard.press("Enter"); await page.keyboard.type("print('added')\n");
await page.keyboard.press("Control+s"); await waitSaved();
check("code edit saved", read("app.py").endsWith("print('added')\n"), JSON.stringify(read("app.py")));
/* switching tabs saves straight away */
await page.keyboard.type("# tab-switch\n");
await page.click('.tab:has-text("README.md")');
await page.waitForFunction(() => !S.tabs.find(t => t.path === "app.py").dirty, null, { timeout: 2000 }).catch(() => {});
check("switching tabs saves immediately", read("app.py").endsWith("# tab-switch\n"), JSON.stringify(read("app.py").slice(-30)));
await page.click('.tab:has-text("app.py")');
await page.waitForFunction(() => document.querySelector('#tree .tr.file[data-file="app.py"] .gs')?.textContent === "M");
check("tree marks the file modified", true);
await page.waitForFunction(() => document.querySelector(".pane:not([hidden]) .fc-git-add"), null, { timeout: 4000 }).catch(() => {});
check("git gutter marks the added line", !!(await page.$(".pane:not([hidden]) .fc-git-add")));
await page.keyboard.press("Control+d");
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .diff-side.diff-add");
check("split diff shows the added line", (await page.textContent(".pane:not([hidden]) .view:not([hidden]) .diff-side.diff-add")).includes("print('added')"));
await page.hover(".diff-seg"); await page.click('.diff-menu-item[data-layout="unified"]');
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .diff-row.diff-add");
check("unified diff layout", (await page.textContent(".pane:not([hidden]) .view:not([hidden]) .diff-row.diff-add")).includes("print('added')"));
await page.hover(".diff-seg"); await page.click('.diff-menu-item[data-layout="split"]');
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .diff-side");
await page.click('.pane:not([hidden]) .view:not([hidden]) [data-expand]');
await page.waitForFunction(() => /Collapse/.test(document.querySelector(".pane:not([hidden]) .view:not([hidden]) [data-expand]").textContent));
check("expand shows the whole file", (await page.$$(".pane:not([hidden]) .view:not([hidden]) .diff-row-pair")).length >= read("app.py").split("\n").length - 1);

/* ---- find, go to, palette ---- */
await page.click("#diff-source");
await page.waitForFunction(() => S.active.view === "source");
await page.keyboard.press("Control+f");
await page.keyboard.type("print");
await page.waitForTimeout(150);
check("find counts matches", /^1\/[2-9]/.test(await page.textContent("#find-count")), await page.textContent("#find-count"));
await page.keyboard.press("Escape");
await page.keyboard.press("Control+g"); await page.keyboard.type("3"); await page.keyboard.press("Enter");
await page.waitForTimeout(100);
check("go to line", (await page.textContent("#st-pos")) === "Ln 3");
await page.keyboard.press("Control+p"); await page.keyboard.type("nestdeep");
await page.waitForSelector(".pal-item");
await page.keyboard.press("Enter");
await page.waitForFunction(() => S.active && S.active.path === "src/nested/deep.ts");
check("Ctrl+P opens a nested file and reveals it", !!(await page.waitForSelector('#tree .tr.file.sel[data-file="src/nested/deep.ts"]', { timeout: 3000 }).catch(() => null)));
await page.waitForSelector(".pane:not([hidden]) .codeview .cm-line");
check("typescript highlighted", await hasColour());

/* ---- csv ---- */
await page.click('#tree .tr.file[data-file="data.csv"]');
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .csv-t");
await page.click(".pane:not([hidden]) .view:not([hidden]) .csv-t tbody tr:nth-child(2) td:nth-child(3)");
await page.keyboard.press("End"); await page.keyboard.type("3");
await page.keyboard.press("Control+s"); await waitSaved();
check("csv edit keeps quoting", read("data.csv") === 'name,qty\n"a, b",2\nc,33\n', JSON.stringify(read("data.csv")));

/* ---- delete to the Trash ---- */
fs.writeFileSync(`${root}/doomed.txt`, "bye\n");
fs.mkdirSync(`${root}/olddir/sub`, { recursive: true }); fs.writeFileSync(`${root}/olddir/sub/x.txt`, "x\n");
await page.click("#btn-refresh");
await page.waitForSelector('#tree .tr.file[data-file="doomed.txt"]');
await page.click('#tree .tr.file[data-file="doomed.txt"]');
await page.waitForFunction(() => S.active && S.active.path === "doomed.txt");
await page.keyboard.type("unsaved ");   // a pending autosave must not bring the file back
await page.click('#tree .tr.file[data-file="doomed.txt"]', { button: "right" });
await page.screenshot({ path: "ctx-menu.png" });
await page.click('#ctx button:has-text("Delete")');
await page.waitForFunction(() => !S.tabs.some(t => t.path === "doomed.txt"), null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(1500);
const trash = `${process.env.XDG_DATA_HOME}/Trash`;
check("right-click Delete moves the file to the Trash", !fs.existsSync(`${root}/doomed.txt`) && fs.existsSync(`${trash}/files/doomed.txt`) && fs.readFileSync(`${trash}/info/doomed.txt.trashinfo`, "utf8").includes(`Path=${root}/doomed.txt`));
check("its tab closes and it leaves the tree", !(await page.$('#tree .tr.file[data-file="doomed.txt"]')) && await page.evaluate(() => !S.tabs.some(t => t.path === "doomed.txt")));
confirmAnswer = false;
await page.click('#tree .tr.dir[data-dir="olddir"]', { button: "right" });
await page.click('#ctx button:has-text("Delete folder")');
await page.waitForTimeout(500);
check("cancelling keeps the folder", fs.existsSync(`${root}/olddir/sub/x.txt`));
confirmAnswer = true;
await page.click('#tree .tr.dir[data-dir="olddir"]');
await page.keyboard.press("Delete");
await page.waitForFunction(() => !document.querySelector('#tree .tr.dir[data-dir="olddir"]'), null, { timeout: 5000 }).catch(() => {});
check("Delete key removes the selected folder", !fs.existsSync(`${root}/olddir`) && fs.existsSync(`${trash}/files/olddir/sub/x.txt`));
const nErr = errors.length;
const bad = await page.evaluate(async () => (await postJSON("/api/delete", { path: "../etc" }, "")).status);
check("delete refuses paths outside the project", bad >= 400, bad);
await page.waitForTimeout(200); errors.splice(nErr);   // that refusal logs an expected 400

/* ---- changed-only tree, tabs, new file, autosave ---- */
await page.click("#btn-changed");
const changedRows = await page.$$eval("#tree .tr.file", r => r.map(x => x.dataset.file));
check("changed-only lists git changes", changedRows.includes("app.py") && changedRows.includes("README.md") && !changedRows.includes("src/nested/deep.ts"), changedRows.join(","));
await page.click("#btn-files");
const tabsBefore = await page.$$eval(".tab", t => t.length);
await page.keyboard.press("Alt+w");
check("Alt+W closes the tab", (await page.$$eval(".tab", t => t.length)) === tabsBefore - 1);
check("autosave is on by default", await page.evaluate(() => S.autosave));
await page.click("#btn-new-file");
await page.waitForFunction(() => S.active && S.active.path === "notes/new.md");
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) .md");
await page.click(".pane:not([hidden]) .view:not([hidden]) .md");
await page.keyboard.type("# Fresh note");
await page.waitForTimeout(1600);
const asState = await page.evaluate(() => JSON.stringify({ autosave: S.autosave, dirty: S.active.dirty, path: S.active.path, ser: S.active.views.preview.serialize(), st: document.querySelector("#st-save").textContent }));
check("autosave writes a new file", fs.existsSync(`${root}/notes/new.md`) && read("notes/new.md") === "# Fresh note\n", (fs.existsSync(`${root}/notes/new.md`) ? JSON.stringify(read("notes/new.md")) : "missing") + " " + asState);

/* ---- image, theme, wrap, session restore ---- */
await page.click('#tree .tr.dir[data-dir="img"]');
await page.click('#tree .tr.file[data-file="img/dot.png"]');
await page.waitForSelector(".pane:not([hidden]) .view:not([hidden]) img", { state: "attached" });
check("image opens in viewer", true);
const pickTheme = async name => { await page.click("#btn-theme"); await page.waitForSelector("#palette-list .pal-item"); await page.keyboard.type(name); await page.keyboard.press("Enter"); };
await pickTheme("Paper");
check("theme picker switches theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "light");
await pickTheme("GitHub Dark");
check("theme back to GitHub Dark", (await page.evaluate(() => document.documentElement.dataset.theme)) === "github-dark");
const tabsOpen = await page.$$eval(".tab", t => t.map(x => x.dataset.path));
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(n => document.querySelectorAll(".tab").length === n, tabsOpen.length, { timeout: 8000 }).catch(() => {});
check("tabs restored after reload", JSON.stringify(await page.$$eval(".tab", t => t.map(x => x.dataset.path))) === JSON.stringify(tabsOpen), (await page.$$eval(".tab", t => t.map(x => x.dataset.path))).join(","));

/* ---- PR view ---- */
await page.click('#mode-switch button[data-mode="pr"]');
await page.waitForSelector(".pr-file");
check("PR view picks develop as the base", (await page.$eval("#pr-base", s => s.dataset.value)) === "develop");
const prFiles = await page.$$eval(".pr-file", c => c.map(x => x.dataset.path));
check("PR lists only the branch's own commits", JSON.stringify(prFiles) === JSON.stringify(["lib/feature.py"]), prFiles.join(","));
check("PR shows the commit", (await page.textContent(".pr-commits summary")).startsWith("1 commit"));
await page.waitForSelector(".pr-file .diff-side.diff-add");
check("PR file diff is highlighted", (await page.innerHTML(".pr-file .diff-side.diff-add .diff-code")).includes('<i class="k">def</i>'));
check("PR notes uncommitted edits", (await page.textContent(".pr-head")).includes("uncommitted"));
await page.click(".pr-file .viewed input");
check("marking viewed collapses the file", await page.$eval(".pr-file", c => c.classList.contains("collapsed") && c.classList.contains("is-viewed")));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector(".pr-file");
check("PR mode and viewed state survive a reload", await page.$eval(".pr-file", c => c.classList.contains("is-viewed")));
const pick = async (sel, text) => { await page.click(sel); await page.waitForSelector("#brpop:not([hidden])"); await page.keyboard.type(text); await page.keyboard.press("Enter"); };
await page.click("#pr-base"); await page.waitForSelector("#brpop:not([hidden])");
check("branch picker lists local and remote groups", (await page.$$eval(".br-group", g => g.map(x => x.textContent))).join() === "Local,Remote");
await page.keyboard.type("orgdvlp");
check("fuzzy search finds origin/develop", (await page.textContent(".br-item.on")).replace(/remote$/, "") === "origin/develop", await page.textContent(".br-item.on"));
await page.keyboard.press("Escape");
check("Escape closes the picker", await page.$eval("#brpop", p => p.hidden));
await pick("#pr-base", "main");
await page.waitForFunction(() => { const m = document.querySelector(".pr-msg"); return m && !/Comparing/.test(m.textContent); });
check("comparing a branch with itself shows no changes", (await page.textContent(".pr-msg")).includes("No changes"));
await page.click("#pr-base"); await page.keyboard.type("hotfix");
check("unfetched branch is missing before fetch", (await page.textContent("#brpop-list")).includes("as the ref") && !(await page.textContent("#brpop-list")).includes("origin/hotfix"));
await page.keyboard.press("Escape");
check("fetch button visible in a repo", await page.isVisible("#btn-fetch"));
await page.click("#btn-fetch");
await page.waitForFunction(() => !document.querySelector("#btn-fetch").disabled && document.querySelector("#btn-fetch span").textContent === "Fetch", null, { timeout: 30000 });
check("fetch reports success", /^Fetched/.test(await page.textContent("#toast")), await page.textContent("#toast"));
await page.click("#pr-base"); await page.keyboard.type("hotfix");
check("fetched branch appears in the picker", (await page.textContent(".br-item.on")).startsWith("origin/hotfix"), await page.textContent("#brpop-list"));
await page.keyboard.press("Escape");
await pick("#pr-base", "develop");
await page.waitForSelector(".pr-file");
await page.click(".pr-file .pr-file-head");
await page.waitForSelector(".pr-file .diff-ln[data-ln]");
await page.click('.pr-file .diff-ln[data-ln="2"]');
await page.waitForFunction(() => S.mode === "code" && S.active && S.active.path === "lib/feature.py");
check("clicking a PR line opens the file at that line", (await page.textContent("#st-pos")) === "Ln 2");

/* ---- quick open and search in files on a changing project ---- */
await page.keyboard.press("Control+p"); await page.keyboard.type("deep");
await page.waitForSelector("#palette-list .pal-item");
const row = await page.$eval("#palette-list .pal-item", el => ({ name: el.children[0].textContent, nameHTML: el.children[0].innerHTML, dir: el.children[1].textContent }));
check("quick open shows name and folder with the matches in bold", row.name === "deep.ts" && row.dir === "src/nested" && row.nameHTML.startsWith("<b>d</b><b>e</b><b>e</b><b>p</b>"), JSON.stringify(row));
await page.keyboard.press("Escape");
fs.writeFileSync(`${root}/.gitignore`, "*.log\nbuildout/\n");
fs.writeFileSync(`${root}/debug.log`, "os.getcwd() in a log\n");
fs.mkdirSync(`${root}/buildout`, { recursive: true }); fs.writeFileSync(`${root}/buildout/gen.txt`, "getcwd\n");
fs.mkdirSync(`${root}/node_modules/pkg`, { recursive: true }); fs.writeFileSync(`${root}/node_modules/pkg/index.js`, "getcwd()\n");
fs.mkdirSync(`${root}/notes`, { recursive: true }); fs.writeFileSync(`${root}/notes/fresh-idea.md`, "# Fresh\n");
fs.mkdirSync(`${root}/many`, { recursive: true });
for (let i = 0; i < 60; i++) fs.writeFileSync(`${root}/many/f${String(i).padStart(2, "0")}.txt`, "x\n");
fs.writeFileSync(`${root}/many/needles.txt`, Array.from({ length: 500 }, (_, i) => `line ${i} has a NeedleX in it`).join("\n") + "\n");
fs.unlinkSync(`${root}/docs/img/dot.png`);
await page.click("#btn-refresh");
await page.waitForSelector('#tree .tr[data-dir="notes"], #tree .tr.dir', { timeout: 3000 }).catch(() => {});
await page.keyboard.press("Control+p"); await page.keyboard.type("freshidea");
await page.waitForFunction(() => { const r = document.querySelector("#palette-list .pal-item"); return r && r.textContent.includes("fresh-idea.md"); }, null, { timeout: 5000 }).catch(() => {});
check("quick open lists a new untracked file", (await page.textContent("#palette-list .pal-item").catch(() => "")).includes("fresh-idea.md"), await page.textContent("#palette-list"));
const listed = await page.evaluate(() => S.files);
check("quick open follows .gitignore and skips node_modules", !listed.includes("debug.log") && !listed.includes("buildout/gen.txt") && !listed.includes("node_modules/pkg/index.js") && listed.includes(".gitignore"), listed.join(" "));
check("quick open drops a deleted tracked file", !listed.includes("docs/img/dot.png") && listed.includes("img/dot.png"), listed.join(" "));
await page.fill("#palette-input", "many/f");
await page.waitForFunction(() => P.items.length === 60);
check("quick open draws the first rows only", (await page.$$("#palette-list .pal-item")).length === 40, (await page.$$("#palette-list .pal-item")).length);
await page.keyboard.press("ArrowUp");
const lastRow = await page.textContent("#palette-list .pal-item.on").catch(() => "");
check("arrowing past the drawn rows draws the rest", (await page.$$("#palette-list .pal-item")).length === 60 && lastRow.startsWith("f59.txt"), lastRow);
await page.keyboard.press("Enter");
await page.waitForFunction(() => S.active && S.active.path === "many/f59.txt", null, { timeout: 5000 }).catch(() => {});
check("Enter opens the selected far row", await page.evaluate(() => S.active && S.active.path) === "many/f59.txt");
await page.keyboard.press("Control+Shift+F");
await page.waitForSelector("#ps-input");
await page.keyboard.type("GETCWD");
await page.waitForFunction(() => /results/.test(document.querySelector("#ps-count").textContent), null, { timeout: 5000 }).catch(() => {});
check("search in files ignores case and skips ignored files", (await page.textContent("#ps-count")) === "1 results in 1 files", await page.textContent("#ps-count"));
const hit = await page.$eval("#ps-results .pp-item", el => ({ path: el.dataset.path, line: el.dataset.line, col: el.dataset.col, html: el.querySelector(".pp-msg").innerHTML }));
check("search hit has line, column and the match in bold", hit.path === "app.py" && hit.line === "6" && hit.col === "10" && hit.html.includes("<b>getcwd</b>"), JSON.stringify(hit));
await page.click("#ps-results .pp-item");
await page.waitForFunction(() => S.active && S.active.path === "app.py");
check("clicking a hit opens the file at the line", (await page.textContent("#st-pos")) === "Ln 6, Col 10" || (await page.textContent("#st-pos")) === "Ln 6", await page.textContent("#st-pos"));
await page.fill("#ps-input", "needlex");
await page.waitForFunction(() => document.querySelectorAll("#ps-results .pp-item").length === 500, null, { timeout: 5000 }).catch(() => {});
check("many hits all arrive", (await page.textContent("#ps-count")) === "500 results in 1 files" && (await page.$$("#ps-results .pp-item")).length === 500, await page.textContent("#ps-count"));
const engines = await page.evaluate(async () => { const out = []; for (const q of ["GETCWD", "needlex", "deep("]) { const a = await getJSON("/api/search", { q }), b = await getJSON("/api/search", { q, mode: "builtin" }); out.push([JSON.stringify(a), JSON.stringify(b)]); } return out; });
check("built-in search (no rg) finds the same hits", engines.every(([a, b]) => a === b), JSON.stringify(engines).slice(0, 600));
// typing on quickly: only the last query's results stay
await page.fill("#ps-input", "");
await page.click("#ps-input"); await page.keyboard.type("deep(x");
await page.waitForFunction(() => /results/.test(document.querySelector("#ps-count").textContent) && document.querySelector("#ps-results .pp-item"), null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);
check("fast typing keeps only the last query's results", (await page.textContent("#ps-count")) === "1 results in 1 files" && (await page.$eval("#ps-results .pp-item", el => el.dataset.path)) === "src/nested/deep.ts", await page.textContent("#ps-count"));

await page.screenshot({ path: "e2e-final.png" });
check("no page errors", errors.length === 0, errors.join("\n"));
await browser.close();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
