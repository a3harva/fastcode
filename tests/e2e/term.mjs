// Browser checks for the integrated terminal: real programs in xterm.js over the WebSocket pty.
// Usage: node term.mjs URL ROOT   (see term-run.sh). Prints PASS/FAIL lines and latency numbers.
import { chromium } from "playwright";
import { execSync } from "child_process";
const [url, root] = process.argv.slice(2);
const has = c => { try { execSync(`command -v ${c}`, { stdio: "ignore", shell: "/bin/sh" }); return true; } catch (_) { return false; } };
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; page.on("pageerror", e => errs.push(String(e)));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
let pass = 0, fail = 0, skipped = 0;
const check = (name, ok, info) => { if (ok) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, info ?? ""); } };
const skip = (name, why) => { skipped++; console.log("SKIP", name, "-", why); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const screen = () => page.evaluate(() => { const t = TERM.active.h.term, b = t.buffer.active; let s = ""; for (let i = 0; i < t.rows; i++) { const l = b.getLine(b.viewportY + i); s += (l ? l.translateToString(true) : "") + "\n"; } return s; });
const all = () => page.evaluate(() => { const t = TERM.active.h.term, b = t.buffer.active; let s = ""; for (let i = 0; i < b.length; i++) s += b.getLine(i).translateToString(true) + "\n"; return s; });
const altScreen = () => page.evaluate(() => TERM.active.h.term.buffer.active.type === "alternate");
async function waitFor(fn, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; }
const type = s => page.keyboard.type(s, { delay: 5 });
const enter = () => page.keyboard.press("Enter");
async function run(cmd) { await type(cmd); await enter(); }
let mark = 0;
async function runAndWait(cmd, ms = 8000) { const tag = `MK${++mark}`; await run(`${cmd}; echo ${tag.slice(0, 2)}''${tag.slice(2)}`); return waitFor(async () => (await all()).includes(tag), ms); }

await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.root && S.termPort);

/* open, prompt, plain commands */
await page.keyboard.press("Control+Backquote");
await page.waitForSelector("#term-body .xterm");
check("Ctrl+` opens a terminal", await waitFor(async () => (await all()).trim().length > 0, 10000));
check("renderer is WebGL", await page.evaluate(() => TERM.active.h.renderer()) === "webgl", await page.evaluate(() => TERM.active.h.renderer()));
// a predictable shell for the checks below (the user's $SHELL and prompt vary)
await run("exec env PS1='$ ' bash --norc --noprofile"); await sleep(400);
check("shell runs a command", await runAndWait("echo sum-$((20+22))") && (await all()).includes("sum-42"));
check("starts in the project folder", await runAndWait("pwd") && (await all()).includes(root));
check("TERM is xterm-256color", await runAndWait("echo term=$TERM") && (await all()).includes("term=xterm-256color"));
await runAndWait("printf '\\033[31mRED\\033[0m \\033[38;2;10;200;30mTRUE\\033[0m\\n'");
const red = await page.evaluate(() => { const b = TERM.active.h.term.buffer.active; for (let i = b.length - 1; i >= 0; i--) { const l = b.getLine(i); const s = l.translateToString(true); const at = s.indexOf("RED"); if (at >= 0 && !s.includes("printf")) { const c = l.getCell(at); return { fg: c.getFgColor(), mode: c.isFgPalette() }; } } return null; });
check("ANSI colours are parsed", red && red.mode && red.fg === 1, JSON.stringify(red));
check("unicode and wide characters", await runAndWait("echo 'héllo ✓ 日本 🚀'") && (await all()).includes("héllo ✓ 日本 🚀"));

/* resize reaches the shell */
const cols1 = await page.evaluate(() => TERM.active.h.term.cols);
await runAndWait("stty size");
check("pty size matches the terminal", (await all()).includes(" " + cols1 + "\n"), cols1);
await page.click("#panel-max"); await sleep(400);
const rows2 = await page.evaluate(() => TERM.active.h.term.rows);
await runAndWait("stty size");
check("maximizing resizes the pty", (await all()).includes(rows2 + " " + cols1), rows2);
await page.click("#panel-max"); await sleep(300);

/* Ctrl+C */
await run("sleep 30"); await sleep(300);
const t0 = Date.now(); await page.keyboard.press("Control+c");
check("Ctrl+C interrupts a running command", await runAndWait("echo after-int", 3000), Date.now() - t0);

/* full-screen programs */
if (has("vim")) {
  await run("vim -u NONE -N /tmp/fastcode-term-vim.txt");
  check("vim opens on the alternate screen", await waitFor(altScreen));
  await type("ihello from vim"); await page.keyboard.press("Escape"); await type(":wq"); await enter();
  check("vim writes and quits", await waitFor(async () => !(await altScreen())) && (await runAndWait("cat /tmp/fastcode-term-vim.txt")) && (await all()).includes("hello from vim"));
} else skip("vim", "not installed");
if (has("less")) {
  await run("seq 1 500 | less");
  check("less pages output", await waitFor(async () => (await altScreen()) && /^1\n2\n3\n/.test(await screen())));
  await page.keyboard.press("Space");
  check("less scrolls a page", await waitFor(async () => !(await screen()).startsWith("1\n")));
  await type("q");
  check("less quits", await waitFor(async () => !(await altScreen())));
} else skip("less", "not installed");
if (has("top")) {
  await run("top -d 0.5");
  check("top draws and refreshes", await waitFor(async () => /load average|Tasks:/.test(await screen()), 6000));
  await type("q");
  check("top quits", await waitFor(async () => !(await altScreen()) && (await runAndWait("echo top-done", 3000))));
} else skip("top", "not installed");
if (has("tmux")) {
  await run("tmux -L fastcode-e2e -f /dev/null new-session");
  check("tmux starts", await waitFor(async () => /\[\d+\]|bash|0:/.test(await screen()), 6000));
  await run("echo inside-tmux-$((3*3))");
  check("tmux runs commands", await waitFor(async () => (await screen()).includes("inside-tmux-9")));
  await page.keyboard.press("Control+b"); await type("%"); await sleep(400);
  check("tmux splits a pane (Ctrl+B %)", await waitFor(async () => (await screen()).includes("│")));
  await run("tmux -L fastcode-e2e kill-server");
  check("tmux exits", await waitFor(async () => !(await altScreen()), 5000));
} else skip("tmux", "not installed");
if (has("python3")) {
  await run("python3 -q");
  check("python REPL prompt", await waitFor(async () => (await screen()).includes(">>> ")));
  await run("print(sum(range(10)))");
  check("python evaluates", await waitFor(async () => (await screen()).includes("\n45\n")));
  await run("exit()");
  check("python exits", await runAndWait("echo py-done", 4000));
} else skip("python", "not installed");

/* agent CLIs: start in the terminal, draw their UI, accept input, exit */
for (const [cmd, quit, look] of [["claude", "Control+c", /claude|Claude|>|Welcome|trust/i], ["pi", "Control+c", /pi|model|>|─/i]]) {
  if (!has(cmd)) { skip(cmd, "not installed"); continue; }
  const dir = "/tmp/fastcode-term-agent"; execSync(`mkdir -p ${dir}`);
  await run(`cd ${dir} && ${cmd}`);
  const drew = await waitFor(async () => look.test(await screen()) && (await screen()).trim().split("\n").length > 3, 25000);
  check(`${cmd} starts and draws its UI`, drew, (await screen()).slice(0, 300));
  await page.screenshot({ path: `term-${cmd}.png` });
  for (let i = 0; i < 4; i++) { await page.keyboard.press(quit); await sleep(500); }
  await page.keyboard.press("Enter"); await sleep(300);
  const back = await runAndWait(`cd ${root}`, 8000);
  check(`${cmd} exits back to the shell`, back, (await screen()).slice(-300));
  if (!back) { await page.keyboard.press("Control+d"); await sleep(500); }
}

/* heavy output: the page stays responsive and Ctrl+C is quick */
await run("clear");
const f0 = Date.now();
await run("seq 1 300000");
const sawEnd = await waitFor(async () => (await screen()).includes("300000"), 30000);
const floodMs = Date.now() - f0;
check("300k lines reach the screen", sawEnd, floodMs);
console.log("METRIC seq 300000 to screen (ms):", floodMs);
await run("yes flood-flood-flood-flood-flood-flood-flood-flood"); await sleep(1500);
const c0 = Date.now(); await page.keyboard.press("Control+c");
const stopped = await runAndWait("echo after-flood", 10000);
console.log("METRIC Ctrl+C during yes -> next prompt echo (ms):", Date.now() - c0);
check("Ctrl+C stops a flood", stopped);
const frame = await page.evaluate(() => new Promise(r => { const t = performance.now(); requestAnimationFrame(() => r(performance.now() - t)); }));
check("page still responsive after the flood", frame < 100, frame);

/* keystroke-to-screen latency in the real browser: key event -> glyph drawn by xterm */
await run("clear"); await run("cat"); await sleep(300);
const lat = await page.evaluate(async () => {
  const t = TERM.active.h.term, out = [];
  for (let i = 0; i < 200; i++) {
    const ch = "abcdefghij"[i % 10];
    const before = t.buffer.active.cursorX + t.buffer.active.cursorY * 10000;
    const t0 = performance.now();
    t.textarea.dispatchEvent(new KeyboardEvent("keydown", { key: ch, code: "Key" + ch.toUpperCase(), bubbles: true }));
    t.input(ch, true);
    await new Promise(r => { const d = t.onWriteParsed(() => { d.dispose(); r(); }); });
    await new Promise(r => requestAnimationFrame(() => r()));   // drawn on the next frame
    out.push(performance.now() - t0);
    if (i % 50 === 49) t.input("\r", true);
  }
  return out;
});
const pct = (a, p) => { const s = [...lat].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))].toFixed(2); };
console.log(`METRIC browser keystroke -> glyph on screen (ms): p50 ${pct(lat, 50)} p95 ${pct(lat, 95)} p99 ${pct(lat, 99)} (n=${lat.length})`);
const parse = await page.evaluate(async () => {
  const t = TERM.active.h.term, out = [];
  for (let i = 0; i < 200; i++) { const t0 = performance.now(); t.input("z", true); await new Promise(r => { const d = t.onWriteParsed(() => { d.dispose(); r(); }); }); out.push(performance.now() - t0); }
  return out;
});
const p2 = p => { const s = [...parse].sort((x, y) => x - y); return s[Math.floor(p / 100 * s.length)].toFixed(2); };
console.log(`METRIC browser keystroke -> echo parsed, before paint (ms): p50 ${p2(50)} p95 ${p2(95)} p99 ${p2(99)}`);
check("typing latency under a frame", +pct(lat, 95) < 20, pct(lat, 95));
await page.keyboard.press("Control+c");

/* reload keeps the shell and its scrollback */
await runAndWait("export KEEP=survived-reload");
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.root && S.termPort);
await page.keyboard.press("Control+Backquote");
await page.waitForSelector("#term-body .xterm");
check("reload reattaches with scrollback", await waitFor(async () => (await all()).includes("survived-reload"), 8000));
check("reattached shell keeps its state", await runAndWait("echo keep=$KEEP") && (await all()).includes("keep=survived-reload"));

/* several terminals */
await page.keyboard.press("Control+Shift+Backquote");
await page.waitForFunction(() => TERMS.length === 2);
await sleep(800);
check("Ctrl+Shift+` opens a second terminal", await page.evaluate(() => TERMS.length === 2 && TERM.active === TERMS[1]));
check("terminal list shows both", (await page.$$("#term-list button")).length === 2);
await page.click("#term-kill"); await sleep(300);
check("killing one keeps the other", await page.evaluate(() => TERMS.length === 1));
await run("exit");
check("exit ends the shell", await waitFor(async () => (await all()).includes("[process exited")));

await page.screenshot({ path: "term-final.png" });
check("no page errors", errs.length === 0, errs.join("\n"));
console.log(`${pass}/${pass + fail} passed${skipped ? `, ${skipped} skipped` : ""}`);
await b.close();
process.exit(fail ? 1 : 0);
