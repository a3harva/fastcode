#!/usr/bin/env node
// A stand-in AI agent for the Agents view tests. Started as `node .../pi` (a copy of this file
// named after the tool), so fastcode detects it the way it detects a real `node`-run agent.
//   start:   prints a banner and an input box, then waits ("waiting for input")
//   "work N" prints a `⠋ Working` spinner line for N seconds ("working"), then a result and a
//            question, and waits again
//   "report working|done [note]"  runs `fastcode agent working|done [note]` ($FASTCODE_BIN)
//   "quit"   exits
// `--work N` starts with N seconds of work.
const readline = require("node:readline");

const SPIN = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
const rule = () => "─".repeat(Math.max(10, Math.min(process.stdout.columns || 80, 200) - 1));
let busy = false;

function box() { process.stdout.write(`\n${rule()}\n> `); }
function work(secs, then) {
  busy = true;
  const end = Date.now() + secs * 1000;
  let i = 0;
  process.stdout.write("\n");
  const t = setInterval(() => {
    process.stdout.write(`\r\x1b[2K${SPIN[i++ % SPIN.length]} Working ${"─".repeat(20)} ${Math.ceil((end - Date.now()) / 1000)}s`);
    if (Date.now() >= end) {
      clearInterval(t);
      process.stdout.write("\r\x1b[2K");
      busy = false;
      then();
    }
  }, 150);
}

console.log("\x1b[1mfake agent\x1b[0m  (type `work 3`, or `quit`)");
console.log(`cwd ${process.cwd()}`);
const args = process.argv.slice(2);
const wi = args.indexOf("--work");
const rl = readline.createInterface({ input: process.stdin });
const answer = line => {
  const l = line.trim();
  if (busy) return;
  if (l === "quit") { console.log("bye"); process.exit(0); }
  // "report done Some note": what an agent does with `fastcode agent done "Some note"`
  const r = /^report\s+(\S+)\s*(.*)$/.exec(l);
  if (r) {
    const bin = process.env.FASTCODE_BIN || "fastcode";
    try { require("node:child_process").execFileSync(bin, ["agent", r[1], ...(r[2] ? [r[2]] : [])], { stdio: "inherit" }); console.log(`reported ${r[1]}`); }
    catch (e) { console.log(`report failed: ${e.message}`); }
    box();
    return;
  }
  const m = /^work\s+(\d+)/.exec(l);
  if (m) { work(+m[1], () => { console.log(`finished the task: ${l}`); console.log("? Shall I continue with the next step? (y/n)"); box(); }); return; }
  console.log(`you said: ${l}`);
  box();
};
rl.on("line", answer);
if (wi >= 0) work(+args[wi + 1] || 3, () => { console.log("finished the first task"); console.log("? Shall I continue? (y/n)"); box(); });
else box();
