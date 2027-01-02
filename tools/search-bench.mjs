// Times quick open (Ctrl+P) and search in files (Ctrl+Shift+F) against a running fastcode.
// Usage: tools/search-bench.sh FOLDER [BINARY]  (see docs/search.md)
import { chromium } from "playwright";
const url = process.argv[2];
const u = new URL(url); const t = u.searchParams.get("t"); const base = u.origin;
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
async function http(path, n = 5) {
  const times = []; let size = 0, body;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now(); const r = await fetch(base + path + (path.includes("?") ? "&" : "?") + "t=" + t); body = await r.text(); times.push(performance.now() - t0); size = body.length;
  }
  return { first: times[0].toFixed(1), median: med(times).toFixed(1), kb: (size / 1024).toFixed(0), body };
}
const out = {};
const files = await http("/api/files");
const fj = JSON.parse(files.body);
out.files = { first_ms: files.first, median_ms: files.median, kb: files.kb, count: fj.files.length, truncated: fj.truncated };
console.log("files", out.files);
for (const q of ["main", "copyright", "static int", "zzqqxx"]) {
  const r = await http("/api/search?q=" + encodeURIComponent(q), 3);
  const j = JSON.parse(r.body);
  console.log(`search ${JSON.stringify(q)}: first ${r.first} ms, median ${r.median} ms, ${r.kb} KB, ${j.hits.length}${j.truncated ? "+" : ""} hits`);
}
for (const q of ["main", "copyright", "static int", "zzqqxx"]) {
  const r = await http("/api/search?mode=builtin&q=" + encodeURIComponent(q), 3);
  const j = JSON.parse(r.body);
  console.log(`built-in search (no rg) ${JSON.stringify(q)}: first ${r.first} ms, median ${r.median} ms, ${j.hits.length}${j.truncated ? "+" : ""} hits`);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
// quick open: time to the first list (as the page left it, then with no list cached), then
// per-keystroke filtering (input event -> DOM updated)
for (const cold of [false, true]) {
  const open = await page.evaluate(async cold => {
    if (cold) S.files = null;
    const t0 = performance.now(); await openPalette("files"); document.querySelector("#palette-list").offsetHeight;
    const ms = performance.now() - t0; closePalette(); return ms;
  }, cold);
  console.log(`quick open: first list ${cold ? "with no list cached" : "after the page settled"} ${open.toFixed(1)} ms`);
}
await page.evaluate(() => openPalette("files"));
for (const word of ["kconfig", "drivers/net/eth", "mainc", "xyzzyq"]) {
  const per = await page.evaluate(async word => {
    const inp = document.querySelector("#palette-input"); const times = [];
    for (let rep = 0; rep < 3; rep++) {
      inp.value = ""; inp.dispatchEvent(new Event("input")); await new Promise(r => setTimeout(r, 30));
      for (let i = 1; i <= word.length; i++) {
        inp.value = word.slice(0, i);
        const t0 = performance.now(); inp.dispatchEvent(new Event("input"));
        document.querySelector("#palette-list").offsetHeight;
        times.push(performance.now() - t0);
      }
    }
    times.sort((a, b) => a - b);
    return { median: times[Math.floor(times.length / 2)], max: times[times.length - 1], top: document.querySelector("#palette-list .pal-item")?.textContent || "" };
  }, word);
  console.log(`quick open ${JSON.stringify(word)}: keystroke median ${per.median.toFixed(1)} ms, max ${per.max.toFixed(1)} ms, top=${JSON.stringify(per.top.slice(0, 60))}`);
}
await page.keyboard.press("Escape");
// search in files through the panel (excludes the debounce)
await page.keyboard.press("Control+Shift+f");
await page.waitForSelector("#ps-input", { timeout: 5000 });
for (const q of ["main", "copyright", "static int", "zzqqxx"]) {
  const ms = await page.evaluate(async q => {
    const out = document.querySelector("#ps-results"); out.innerHTML = "";
    let first = 0; const t0 = performance.now();
    const mo = new MutationObserver(() => { if (!first) { out.offsetHeight; first = performance.now() - t0; } }); mo.observe(out, { childList: true });
    const i = document.querySelector("#ps-input"); i.value = q; await runSearch(); out.offsetHeight; mo.disconnect(); return [first, performance.now() - t0];
  }, q);
  console.log(`panel search ${JSON.stringify(q)}: first results ${ms[0].toFixed(1)} ms, all ${ms[1].toFixed(1)} ms, ${await page.textContent("#ps-count")}`);
}
await browser.close();
