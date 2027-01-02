// Browser checks for the Agents view against a private tmux server (see agents-run.sh).
// Usage: node agents.mjs URL SOCKET ROOT CONFIG_DIR AGENT_BIN. Prints PASS/FAIL lines.
import { chromium } from "playwright";
import { execFileSync } from "child_process";
import { readFileSync, existsSync } from "fs";
const [url, sock, root, cfgDir, bin, serverPid] = process.argv.slice(2);
const tm = (...a) => { try { return execFileSync("tmux", ["-L", sock, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { return ""; } };
const sessions = () => tm("list-sessions", "-F", "#{session_name}").split("\n").filter(Boolean);
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1500, height: 900 } });
const errs = []; page.on("pageerror", e => errs.push(String(e)));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
let pass = 0, fail = 0;
const check = (name, ok, info) => { if (ok) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, info ?? ""); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(60); } return false; }
const names = () => page.$$eval("#ag-cards .ag-card .nm", els => els.map(e => e.textContent));
const card = name => page.locator("#ag-cards .ag-card", { has: page.locator(".nm", { hasText: new RegExp(`^${name}$`) }) });
const cardStatus = name => card(name).getAttribute("class").then(c => (c.match(/working|done/) || [""])[0]).catch(() => "");
// what the selected agent's xterm shows
const screen = () => page.evaluate(() => { const x = AG.terms.get(AG.sel); if (!x) return ""; const t = x.h.term, bf = t.buffer.active; let s = ""; for (let i = 0; i < t.rows; i++) { const l = bf.getLine(bf.viewportY + i); s += (l ? l.translateToString(true) : "") + "\n"; } return s; });
// fastcode's own tmux clients: `tmux -L <sock> attach-session ...` processes (the test's "user
// terminal" uses `attach`)
const ourClients = () => { try { return execFileSync("pgrep", ["-af", `tmux -L ${sock} attach-session`], { encoding: "utf8" }).split("\n").filter(Boolean); } catch (_) { return []; } };
// the xterm fills its panel: less than one cell of space left over, in both directions
const fills = () => page.evaluate(() => { const x = AG.terms.get(AG.sel); if (!x) return { ok: false }; const t = x.h.term, sc = x.h.screenSize(), W = x.pane.clientWidth, H = x.pane.clientHeight, cw = sc.w / t.cols, ch = sc.h / t.rows, dw = W - sc.w, dh = H - sc.h; return { ok: dw >= 0 && dh >= 0 && dw < cw + 1 && dh < ch + 1, cols: t.cols, rows: t.rows, W, H, dw: Math.round(dw), dh: Math.round(dh) }; });
const winOf = s => tm("display", "-p", "-t", s, "#{window_width}x#{window_height}").trim();
const flagsOf = s => tm("list-clients", "-F", "#{session_name} #{client_flags}").split("\n").filter(l => l.startsWith(s + " "));

await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.root && S.termPort);

/* the toggle */
check("Agents button is in the view switch, after Code and PR", (await page.$$eval("#mode-switch button", bs => bs.map(x => x.dataset.mode).join(","))) === "code,pr,agents");
await waitFor(async () => await page.$eval("#ag-badge", e => !e.hidden));
check("the button's badge counts working agents", (await page.$eval("#ag-badge", e => e.textContent)) !== "");
await page.keyboard.press("Control+Shift+A");
check("Ctrl+Shift+A opens the Agents view", await page.evaluate(() => S.mode === "agents" && document.body.classList.contains("agents")));
check("the file tree is hidden", await page.$eval("#side", e => getComputedStyle(e).display === "none"));
check("the project name is at the top", (await page.textContent("#agents-proj")).includes("agfix"));
await waitFor(async () => (await page.textContent("#ag-scope")) !== "");
check("the scope counts the repository's worktrees", (await page.textContent("#ag-scope")) === "this folder + 2 worktrees", await page.textContent("#ag-scope"));

/* listing */
await waitFor(async () => (await names()).length >= 3);
const listed = await names(); 
check("agents in the folder and its worktrees are listed", ["ag-main", "ag-one", "Docs writer"].every(n => listed.includes(n)), listed);
check("agents in other folders and plain shells are not", !listed.includes("ag-out") && !listed.includes("ag-shell"), listed);
check("@fastcode_name names the card", listed.includes("Docs writer") && !listed.includes("ag-two"));
const chips = async n => (await card(n).locator(".ag-chip").allTextContents()).join(" | ");
check("main checkout chip", (await chips("ag-main")) === "project root | main", await chips("ag-main"));
check("worktree and branch chips with commits ahead of main", (await chips("ag-one")) === "⎇ one | feat/one +2", await chips("ag-one"));
check("tool icons", (await card("ag-one").locator(".tl").getAttribute("title")) === "claude" && (await card("Docs writer").locator(".tl").getAttribute("title")) === "codex");
check("a busy agent is working", await waitFor(async () => (await cardStatus("ag-one")) === "working"));
check("a quiet agent at its prompt is done", await waitFor(async () => (await cardStatus("ag-main")) === "done"));
check("only two states exist: working and done", (await page.$$eval("#ag-cards .ag-card", cs => cs.every(c => /\b(working|done)\b/.test(c.className)))));
check("cards are in session creation order", JSON.stringify(await names()) === JSON.stringify(["ag-main", "ag-one", "Docs writer"]), await names());
const order0 = JSON.stringify(await names());
check("the card shows the pane's last line", (await card("ag-main").locator(".last").textContent()).includes("cwd "), await card("ag-main").locator(".last").textContent());

/* the live terminal */
let t0 = Date.now();
await card("ag-main").click();
check("clicking a card opens its live terminal", await waitFor(async () => (await screen()).includes("> ")), await screen());
const firstOpen = Date.now() - t0;
check("the header and footer describe the agent", (await page.textContent("#ag-hd-name")) === "ag-main" && (await page.textContent("#ag-ft")).includes("tmux ag-main") && (await page.textContent("#ag-ft")).includes("branch main"));
check("the tmux status bar is there (the real terminal)", await waitFor(async () => (await screen()).includes("[ag-main]")));
check("the terminal fills the centre panel", await waitFor(async () => (await fills()).ok), JSON.stringify(await fills()));
let f = await fills();
check("fastcode attaches as a normal client (no ignore-size)", flagsOf("ag-main").length === 2 && flagsOf("ag-main").every(l => !l.includes("ignore-size")), flagsOf("ag-main"));
check("the window follows fastcode while it is the active client", await waitFor(async () => winOf("ag-main") === `${f.cols}x${f.rows - 1}`), `${JSON.stringify(f)} vs ${winOf("ag-main")}`);
await page.setViewportSize({ width: 1200, height: 760 });
check("a resized page re-fits the terminal", await waitFor(async () => { const g = await fills(); return g.ok && g.cols < f.cols; }), JSON.stringify(await fills()));
f = await fills();
check("…and tmux follows", await waitFor(async () => winOf("ag-main") === `${f.cols}x${f.rows - 1}`), `${JSON.stringify(f)} vs ${winOf("ag-main")}`);
await page.setViewportSize({ width: 1500, height: 900 });
await waitFor(async () => (await fills()).cols > f.cols);
// typing reaches the agent
await page.keyboard.type("work 3"); await page.keyboard.press("Enter");
check("keystrokes reach the agent", await waitFor(async () => tm("capture-pane", "-p", "-t", "ag-main").includes("Working"), 5000));
check("status turns to working", await waitFor(async () => (await cardStatus("ag-main")) === "working", 6000));
check("…and back to done when it is finished", await waitFor(async () => (await cardStatus("ag-main")) === "done", 12000));
check("the order did not change with the status", JSON.stringify(await names()) === order0, await names());
check("the terminal shows the agent's answer", (await screen()).includes("finished the task: work 3"));
check("the card's last line follows", (await card("ag-main").locator(".last").textContent()).includes("Shall I continue"), await card("ag-main").locator(".last").textContent());

/* switching: a fresh attach, then a kept one */
t0 = Date.now();
await card("Docs writer").click();
check("switching opens the other agent", await waitFor(async () => (await screen()).includes("[ag-two]")));
const secondOpen = Date.now() - t0;
check("the other agent's terminal fills the panel too", await waitFor(async () => (await fills()).ok), JSON.stringify(await fills()));
const f2 = await fills();
check("…and its window takes that size", await waitFor(async () => winOf("ag-two") === `${f2.cols}x${f2.rows - 1}`), `${JSON.stringify(f2)} vs ${winOf("ag-two")}`);
t0 = Date.now();
await card("ag-main").click();
check("switching back shows the kept terminal", await waitFor(async () => (await screen()).includes("[ag-main]")));
check("…filling the panel", (await fills()).ok, JSON.stringify(await fills()));
const back = Date.now() - t0;
console.log(`switch times: first open ${firstOpen} ms, another agent ${secondOpen} ms, back to a kept one ${back} ms`);
check("switching back to a kept terminal is quick", back < 500, back);

/* two fastcode pages on the same session: the one in use takes the window size */
const page2 = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page2.goto(url, { waitUntil: "domcontentloaded" });
await page2.waitForFunction(() => S.root && S.termPort);
await page2.evaluate(() => setMode("agents"));
await page2.waitForFunction(() => document.querySelectorAll("#ag-cards .ag-card").length >= 3);
await page2.locator("#ag-cards .ag-card", { has: page2.locator(".nm", { hasText: /^ag-main$/ }) }).click();
const fills2 = () => page2.evaluate(() => { const x = AG.terms.get(AG.sel); if (!x) return { ok: false }; const t = x.h.term, sc = x.h.screenSize(), W = x.pane.clientWidth, H = x.pane.clientHeight; return { ok: W - sc.w >= 0 && H - sc.h >= 0 && W - sc.w < sc.w / t.cols + 1 && H - sc.h < sc.h / t.rows + 1, cols: t.cols, rows: t.rows }; });
await waitFor(async () => (await fills2()).ok);
const p2 = await fills2();
check("a second fastcode page on the same session takes the window", await waitFor(async () => winOf("ag-main") === `${p2.cols}x${p2.rows - 1}`), `${JSON.stringify(p2)} vs ${winOf("ag-main")}`);
await card("Docs writer").click(); await sleep(300);
await card("ag-main").click();
f = await fills();
check("switching back to it takes the window size back (no dotted area)", await waitFor(async () => winOf("ag-main") === `${f.cols}x${f.rows - 1}`), `${JSON.stringify(f)} vs ${winOf("ag-main")}`);
await page2.bringToFront();
await page2.mouse.click(300, 300);
check("clicking in the other page's terminal takes it over again", await waitFor(async () => winOf("ag-main") === `${p2.cols}x${p2.rows - 1}`), winOf("ag-main"));
await page.bringToFront();
await page.mouse.click(300, 300);
check("clicking a terminal that already has the focus takes it back", await waitFor(async () => winOf("ag-main") === `${f.cols}x${f.rows - 1}`), winOf("ag-main"));
await page2.bringToFront();
await page2.mouse.click(300, 300);
await waitFor(async () => winOf("ag-main") === `${p2.cols}x${p2.rows - 1}`);
await page.bringToFront();
await page.keyboard.type("x");
check("typing takes it back too", await waitFor(async () => winOf("ag-main") === `${f.cols}x${f.rows - 1}`), winOf("ag-main"));
await page.keyboard.press("Backspace");
await page2.close();
check("closing the second page leaves one fastcode client", await waitFor(async () => flagsOf("ag-main").length === 2), flagsOf("ag-main"));

/* the eye: mark completed, persistently, and back */
await card("Docs writer").hover();
await card("Docs writer").locator("[data-act=hide]").click();
check("the eye moves the agent to Completed", await waitFor(async () => !(await names()).includes("Docs writer") && (await page.textContent("#ag-done-cnt")) === "1"));
check("Completed is collapsed by default", await page.$eval("#ag-done-list", e => getComputedStyle(e).display === "none"));
const prefs = JSON.parse(readFileSync(`${cfgDir}/agents.json`, "utf8"));
check("it is stored in agents.json, keyed by session and creation time", prefs.hidden.length === 1 && /^ag-two@\d+$/.test(prefs.hidden[0]), JSON.stringify(prefs));
check("tmux is not touched", sessions().includes("ag-two"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.mode === "agents");
await waitFor(async () => (await names()).length >= 2);
check("the hidden state survives a reload", !(await names()).includes("Docs writer") && (await page.textContent("#ag-done-cnt")) === "1");
await page.click("#ag-done-hd");
check("Completed expands", await page.$eval("#ag-done-list", e => getComputedStyle(e).display !== "none") && (await page.textContent("#ag-done-list")).includes("Docs writer"));
await page.click("#ag-done-list [data-act=unhide]");
check("the eye in Completed brings it back", await waitFor(async () => (await names()).includes("Docs writer") && (await page.textContent("#ag-done-cnt")) === "0"));
check("…and agents.json forgets it", JSON.parse(readFileSync(`${cfgDir}/agents.json`, "utf8")).hidden.length === 0);

/* a new session with the same name shows up again */
await card("Docs writer").hover(); await card("Docs writer").locator("[data-act=hide]").click();
await waitFor(async () => !(await names()).includes("Docs writer"));
tm("kill-session", "-t", "=ag-two");
await sleep(1100);  // session_created has one-second resolution
tm("new-session", "-d", "-s", "ag-two", "-x", "120", "-y", "36", "-c", `${root}-wt/two`, `node ${bin}/codex`);
check("a new session with a hidden session's name is shown", await waitFor(async () => (await names()).includes("ag-two"), 8000), await names());

/* x: kill, with a confirm; an extra warning when someone is looking at the session */
await card("ag-main").hover();
await card("ag-main").locator("[data-act=kill]").click();
check("killing a session a terminal is showing warns", (await page.textContent("#ag-confirm")).includes("showing this session right now") && (await page.textContent("#ag-c-yes")) === "Kill anyway", await page.textContent("#ag-confirm"));
await page.click("#ag-c-no");
const unforced = await page.evaluate(async () => { const r = await fetch(api("/api/agents/kill", { q: "ag-main" }), { method: "POST" }); return r.json(); });
check("…and the server refuses it without the second confirmation", !unforced.ok && sessions().includes("ag-main"), JSON.stringify(unforced));

await card("ag-one").hover();
await card("ag-one").locator("[data-act=kill]").click();
check("x asks for confirmation, naming the session", await page.isVisible("#ag-confirm") && (await page.textContent("#ag-confirm-msg")).startsWith("Kill tmux session ag-one?") && (await page.textContent("#ag-confirm")).includes("worktree and branch are kept") && !(await page.textContent("#ag-confirm")).includes("⚠"), await page.textContent("#ag-confirm"));
await page.click("#ag-c-no");
check("cancel keeps the session", !(await page.isVisible("#ag-confirm")) && sessions().includes("ag-one"));
await card("ag-one").hover();
await card("ag-one").locator("[data-act=kill]").click();
await page.click("#ag-c-yes");
check("confirm kills the tmux session", await waitFor(async () => !sessions().includes("ag-one")));
check("its card disappears", await waitFor(async () => !(await names()).includes("ag-one")));
check("the worktree is kept", existsSync(`${root}-wt/one/one.txt`));
const kill = await page.evaluate(async () => { const r = await fetch(api("/api/agents/kill", { q: "ag-out" }), { method: "POST" }); return r.json(); });
check("sessions outside the project cannot be killed", !kill.ok && sessions().includes("ag-out"), JSON.stringify(kill));
const bad = await page.evaluate(async () => { const r = await fetch(api("/api/agents/kill", { q: "a;b" }), { method: "POST" }); return r.json(); });
check("bad session names are refused", !bad.ok);

/* the terminal URL only opens real sessions */
const probe = await page.evaluate(n => new Promise(res => {
  const ws = new WebSocket(`ws://${location.hostname}:${S.termPort}/term?t=${TOKEN}&tmux=${encodeURIComponent(n)}&cols=80&rows=24`);
  ws.binaryType = "arraybuffer"; let txt = "";
  ws.onmessage = e => { if (typeof e.data === "string") txt += "|" + e.data; else txt += new TextDecoder().decode(e.data); };
  ws.onclose = () => res(txt); setTimeout(() => { try { ws.close(); } catch (_) {} res(txt); }, 3000);
}), "no-such-session");
check("tmux=<unknown session> is refused", probe.includes("no tmux session") && probe.includes("|x-1"), probe);
const probe2 = await page.evaluate(() => new Promise(res => {
  const ws = new WebSocket(`ws://${location.hostname}:${S.termPort}/term?t=${TOKEN}&tmux=${encodeURIComponent("x;touch /tmp/fc-pwned")}&cols=80&rows=24`);
  let txt = ""; ws.onmessage = e => { if (typeof e.data === "string") txt += "|" + e.data; }; ws.onclose = () => res(txt); setTimeout(() => res(txt), 3000);
}));
check("tmux=<bad name> is refused", probe2.includes("|x-1") && !existsSync("/tmp/fc-pwned"), probe2);

/* agents report their own state: fastcode agent working|done [note] */
const type2 = (s, line) => { tm("send-keys", "-t", `=${s}:`, "-l", line); tm("send-keys", "-t", `=${s}:`, "Enter"); };
const note = n => card(n).locator(".last.note").textContent().catch(() => "");
const order1 = JSON.stringify(await names());
type2("ag-two", "report working Writing the docs");
check("`fastcode agent working NOTE` sets the pane options", await waitFor(async () => tm("show", "-p", "-t", "=ag-two:", "@fastcode_status").includes("working")), tm("show", "-p", "-t", "=ag-two:"));
check("…and the quiet agent's card shows working with the note", await waitFor(async () => (await cardStatus("ag-two")) === "working" && (await note("ag-two")) === "Writing the docs", 6000), `${await cardStatus("ag-two")} ${await note("ag-two")}`);
await sleep(4000);
check("…and stays working while the screen is quiet", (await cardStatus("ag-two")) === "working");
type2("ag-two", "report done Ready for review");
check("`fastcode agent done NOTE` shows done with the note", await waitFor(async () => (await cardStatus("ag-two")) === "done" && (await note("ag-two")) === "Ready for review", 6000), `${await cardStatus("ag-two")} ${await note("ag-two")}`);
await sleep(2100);
type2("ag-two", "work 4");
check("a busy marker after a reported done shows working (a stale done can't hide new work)", await waitFor(async () => (await cardStatus("ag-two")) === "working", 6000), await cardStatus("ag-two"));
check("…and done again when the marker is gone", await waitFor(async () => (await cardStatus("ag-two")) === "done", 12000), await cardStatus("ag-two"));
check("the order stays pinned through all of it", JSON.stringify(await names()) === order1, await names());
const outside = (() => { try { execFileSync(process.env.FASTCODE_BIN, ["agent", "done"], { env: { PATH: process.env.PATH }, stdio: "pipe" }); return "exit 0"; } catch (e) { return `exit ${e.status}: ${String(e.stderr)}`; } })();
check("outside tmux the command fails clearly", outside.startsWith("exit 1") && outside.includes("not inside tmux"), outside);

/* an agent whose session ends */
await card("ag-main").click();
await waitFor(async () => (await screen()).includes("[ag-main]"));
tm("send-keys", "-t", "=ag-main:", "quit", "Enter");
check("an agent whose session ends shows as done", await waitFor(async () => (await cardStatus("ag-main")) === "done" && (await card("ag-main").textContent()).includes("session ended"), 8000), await cardStatus("ag-main"));
await card("ag-main").hover(); await card("ag-main").locator("[data-act=kill]").click();
check("an ended card can be dismissed", await waitFor(async () => !(await names()).includes("ag-main")));

/* leaving the view detaches; nothing leaks */
const before = ourClients().length;
await page.keyboard.press("Control+Shift+A");
check("Ctrl+Shift+A goes back to Code", await page.evaluate(() => S.mode === "code") && await page.$eval("#side", e => getComputedStyle(e).display !== "none"));
check("leaving the view detaches fastcode's clients", await waitFor(async () => ourClients().length === 0), `${before} -> ${ourClients().join("; ")}`);
check("the agents keep running", sessions().includes("ag-two") && sessions().includes("ag-out"));
check("no fc-view sessions exist", !sessions().some(s => s.startsWith("fc-view")), sessions());
await page.keyboard.press("Control+Shift+A");
await waitFor(async () => (await names()).length >= 1);
await card("ag-two").click();
await waitFor(async () => ourClients().length === 1);
await page.close();
check("closing the page detaches too", await waitFor(async () => ourClients().length === 0), ourClients());
check("sessions are exactly the test's", JSON.stringify(sessions().sort()) === JSON.stringify(["ag-out", "ag-shell", "ag-two"]), sessions());

/* a page with an old token, and a stopped server, say so */
const stale = await b.newPage();
await stale.goto(url.replace(/t=[0-9a-f]+/, "t=0000"), { waitUntil: "domcontentloaded" });
check("a stale token shows 'session has ended'", await stale.waitForSelector("#gone:not([hidden])", { timeout: 5000 }).then(() => true, () => false) && (await stale.textContent("#gone")).includes("session has ended"));
await stale.close();
const live = await b.newPage();
await live.goto(url, { waitUntil: "domcontentloaded" });
await live.waitForFunction(() => S.root);
process.kill(+serverPid);
check("a stopped server shows 'fastcode stopped' instead of a stuck page", await live.waitForSelector("#gone:not([hidden])", { timeout: 9000 }).then(() => true, () => false) && (await live.textContent("#gone")).includes("fastcode stopped"));
await live.close();

check("no page errors", errs.length === 0, errs.join("\n"));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
