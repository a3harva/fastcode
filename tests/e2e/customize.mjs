// Browser checks for the config folder: user themes, settings.json, custom.css, live reload,
// error reporting, the theme picker, terminal colours and the terminal's FASTCODE_* variables.
// Usage: node customize.mjs URL CONFIG_DIR FASTCODE_BIN   (see customize-run.sh)
import { chromium } from "playwright";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const [url, cfg, bin] = process.argv.slice(2);
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, String(info).slice(0, 600)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const write = (rel, text) => fs.writeFileSync(`${cfg}/${rel}`, text);

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; page.on("pageerror", e => errs.push(String(e)));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.root && S.termPort);

const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
const cssVar = n => page.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), n);
const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const sideBg = () => page.evaluate(() => getComputedStyle(document.querySelector("#side")).backgroundColor);
async function waitFor(fn, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(100); } return false; }

/* the theme from settings.json is applied on first paint */
check("settings.json theme is applied on load", await theme() === "gruvbox-dark", await theme());
check("user theme colours reach the page", await bodyBg() === "rgb(40, 40, 40)" && await sideBg() === "rgb(29, 32, 33)", `${await bodyBg()} ${await sideBg()}`);
check("the server wrote AGENTS.md into the config folder", fs.readFileSync(`${cfg}/AGENTS.md`, "utf8").includes("fastcode theme set"));

/* the picker offers built-in and user themes */
await page.click("#btn-theme");
await page.waitForSelector("#palette-list .pal-item");
const labels = await page.$$eval("#palette-list .pal-item", els => els.map(e => e.textContent));
check("theme picker lists the user theme", labels.some(l => l.includes("Gruvbox Dark") && l.includes("yours")), labels.join(" | "));
check("theme picker lists built-in themes", labels.some(l => l.includes("Tokyo Night")) && labels.some(l => l.includes("Paper")), labels.join(" | "));
check("theme picker marks the current theme", await page.$eval("#palette-list .pal-item.cur", e => e.textContent).catch(() => "").then(t => t.includes("Gruvbox")));
await page.keyboard.type("paper"); await page.keyboard.press("Enter");
check("picking a theme applies it", await theme() === "light");
check("picking a theme saves it to settings.json", await waitFor(async () => JSON.parse(fs.readFileSync(`${cfg}/settings.json`, "utf8")).theme === "light"), fs.readFileSync(`${cfg}/settings.json`, "utf8"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => S.root);
check("a picked theme survives reload", await theme() === "light", await theme());

/* live reload: settings.json changes win again, with no page reload */
execFileSync(bin, ["theme", "set", "gruvbox-dark"], { env: { ...process.env, FASTCODE_CONFIG_DIR: cfg } });
check("`fastcode theme set` switches an open page live", await waitFor(async () => await theme() === "gruvbox-dark"), await theme());
const t = JSON.parse(fs.readFileSync(`${cfg}/themes/gruvbox-dark.json`, "utf8"));
t.colors.bg2 = "#000000"; write("themes/gruvbox-dark.json", JSON.stringify(t, null, 2));
check("editing a theme file recolours the open page", await waitFor(async () => await sideBg() === "rgb(0, 0, 0)"), await sideBg());

/* extends + terminal colours */
write("themes/darker.json", JSON.stringify({ name: "Darker", extends: "gruvbox-dark", colors: { bg: "#101010" }, terminal: { green: "#00ff00" } }));
write("settings.json", JSON.stringify({ theme: "darker", fontSize: 16 }));
check("a theme that extends another is applied", await waitFor(async () => await theme() === "darker" && await bodyBg() === "rgb(16, 16, 16)"), `${await theme()} ${await bodyBg()}`);
check("extends keeps the parent's other colours", await cssVar("--fg") === "#ebdbb2", await cssVar("--fg"));
check("fontSize setting sets the code font size", await cssVar("--fs") === "16px", await cssVar("--fs"));
const tt = await page.evaluate(() => termTheme());
check("terminal colours come from the theme chain", tt.green === "#00ff00" && tt.red === "#cc241d" && tt.background === "#101010", JSON.stringify(tt));

/* custom.css */
write("custom.css", "#status { border-top: 3px solid rgb(1, 2, 3); }");
check("custom.css is applied live", await waitFor(() => page.evaluate(() => getComputedStyle(document.querySelector("#status")).borderTopColor === "rgb(1, 2, 3)")));

/* problems are shown, and a broken theme is not offered */
write("themes/broken.json", '{"name": "Broken", "colors": {"bg": "#12"}}');
check("a broken theme shows a toast naming the file", await waitFor(() => page.evaluate(() => !document.querySelector("#toast").hidden && document.querySelector("#toast").textContent.includes("themes/broken.json"))), await page.textContent("#toast"));
check("a broken theme is not in the list", await page.evaluate(() => !themeList().some(t => t.id === "broken")));
let out = "", code = 0;
try { out = execFileSync(bin, ["theme", "check"], { env: { ...process.env, FASTCODE_CONFIG_DIR: cfg } }).toString(); } catch (e) { code = e.status; out = e.stdout.toString(); }
check("`fastcode theme check` reports it and exits 1", code === 1 && out.includes("themes/broken.json: colors.bg:"), out);
fs.unlinkSync(`${cfg}/themes/broken.json`);

/* the terminal tells agents where the config is */
await page.keyboard.press("Control+Backquote");
await page.waitForSelector("#term-body .xterm");
await sleep(800);
await page.keyboard.type("exec env PS1='$ ' bash --norc --noprofile\n", { delay: 5 }); await sleep(400);
await page.keyboard.type('printf "%s|%s|%s\\n" "$FASTCODE_CONFIG_DIR" "$FASTCODE_GUIDE" "$FASTCODE_BIN" > "$FASTCODE_CONFIG_DIR/env.txt"\n', { delay: 2 });
const envOk = await waitFor(() => fs.existsSync(`${cfg}/env.txt`) && fs.readFileSync(`${cfg}/env.txt`, "utf8").includes("|"));
const envLine = envOk ? fs.readFileSync(`${cfg}/env.txt`, "utf8").trim() : "";
const [eDir, eGuide, eBin] = envLine.split("|");
check("terminal shells get FASTCODE_CONFIG_DIR and FASTCODE_GUIDE", eDir === cfg && eGuide === `${cfg}/AGENTS.md`, envLine);
check("terminal shells get FASTCODE_BIN", !!eBin && fs.realpathSync(eBin) === fs.realpathSync(bin), envLine);
check("terminal follows theme changes", await page.evaluate(() => TERM.active.h.term.options.theme.background) === "#101010", await page.evaluate(() => TERM.active.h.term.options.theme.background));

check("no page errors", errs.length === 0, errs.join("\n"));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
