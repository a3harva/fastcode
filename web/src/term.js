// The integrated terminal: xterm.js on a WebSocket straight to the shell's pty (term.blood).
// Loaded on first use (global FCT), so the editor itself stays as small as before.
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebglAddon } from "@xterm/addon-webgl";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import css from "@xterm/xterm/css/xterm.css";

let styled = false;
const enc = new TextEncoder();
const ACK_EVERY = 65536;   // tell the server how much we've drawn, in steps this big

// opts: { url(sid, cols, rows), theme, fontFamily, fontSize, onTitle, onExit, onLink, onSid, onFocus }
export function create(parent, opts) {
  if (!styled) { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); styled = true; }
  const term = new Terminal({
    allowProposedApi: true, cursorBlink: true, scrollback: opts.scrollback ?? 10000, fontFamily: opts.fontFamily, fontSize: opts.fontSize || 13,
    lineHeight: 1.2, theme: opts.theme, macOptionIsMeta: true, drawBoldTextInBrightColors: false, minimumContrastRatio: 1,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const uni = new Unicode11Addon(); term.loadAddon(uni); term.unicode.activeVersion = "11";
  term.loadAddon(new WebLinksAddon((e, uri) => { if (opts.onLink) opts.onLink(uri, e); else window.open(uri, "_blank", "noopener"); }));
  term.open(parent);
  let gl = null;
  try { gl = new WebglAddon(); gl.onContextLoss(() => { gl.dispose(); gl = null; }); term.loadAddon(gl); } catch (_) { gl = null; }
  try { fit.fit(); } catch (_) {}

  const T = { term, ws: null, sid: 0, exited: false, drawn: 0, acked: 0, pendingIn: [], closed: false, lastOut: 0 };

  const sendIn = data => {
    if (T.exited) return;
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    if (T.ws && T.ws.readyState === 1) T.ws.send(bytes); else T.pendingIn.push(bytes);
  };
  term.onData(d => sendIn(d));
  term.onBinary(d => { const b = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) b[i] = d.charCodeAt(i) & 255; sendIn(b); });
  term.onTitleChange(t => opts.onTitle && opts.onTitle(t));
  term.onResize(({ cols, rows }) => { if (T.ws && T.ws.readyState === 1) T.ws.send(`r${cols}x${rows}`); });
  term.textarea && term.textarea.addEventListener("focus", () => opts.onFocus && opts.onFocus());

  function connect() {
    if (T.closed) return;
    T.cols0 = term.cols; T.rows0 = term.rows;
    const ws = new WebSocket(opts.url(T.sid, term.cols, term.rows));
    ws.binaryType = "arraybuffer";
    T.ws = ws; T.drawn = 0; T.acked = 0;
    let replaying = T.sid !== 0;
    ws.onopen = () => {
      // the size may have changed while connecting
      if (term.cols !== T.cols0 || term.rows !== T.rows0) ws.send(`r${term.cols}x${term.rows}`);
      for (const b of T.pendingIn.splice(0)) ws.send(b);
    };
    ws.onmessage = e => {
      if (typeof e.data === "string") {
        const c = e.data[0];
        if (c === "s") { const sid = +e.data.slice(1); if (replaying && sid === T.sid) term.reset(); replaying = false; T.sid = sid; opts.onSid && opts.onSid(sid); }
        else if (c === "x") { T.exited = true; const code = +e.data.slice(1); term.write(`\r\n\x1b[2m[process exited${code >= 0 ? " with code " + code : ""}]\x1b[0m\r\n`); opts.onExit && opts.onExit(code); }
        return;
      }
      const data = new Uint8Array(e.data);
      T.lastOut = performance.now();
      // ack once xterm has actually parsed it, so a flood can't run ahead of the screen
      term.write(data, () => {
        T.drawn += data.length;
        if (T.drawn - T.acked >= ACK_EVERY && ws.readyState === 1) { ws.send("a" + (T.drawn - T.acked)); T.acked = T.drawn; }
      });
    };
    ws.onclose = () => {
      if (T.closed || T.exited) return;
      // the server keeps the shell; reattach (after a reload, sleep, or server hiccup)
      setTimeout(connect, 300);
    };
  }
  connect();

  return {
    term, T,
    fit() { try { fit.fit(); } catch (_) {} },
    focus() { term.focus(); },
    write(s) { sendIn(s); },
    paste(s) { term.paste(s); },
    clear() { term.clear(); },
    get sid() { return T.sid; },
    get exited() { return T.exited; },
    setTheme(theme) { term.options.theme = theme; },
    setFontSize(n) { term.options.fontSize = n; try { fit.fit(); } catch (_) {} },
    // fixed-size terminals (the Agents view matches the user's own tmux client)
    setFont(family, size) { if (family) term.options.fontFamily = family; if (size) term.options.fontSize = size; },
    resize(cols, rows) { if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows); },
    proposed() { try { return fit.proposeDimensions() || null; } catch (_) { return null; } },
    screenSize() { const el = term.element && term.element.querySelector(".xterm-screen"); return el ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 0, h: 0 }; },
    ctl(msg) { if (T.ws && T.ws.readyState === 1 && !T.exited) T.ws.send(msg); },
    kill() { if (T.ws && T.ws.readyState === 1 && !T.exited) T.ws.send("k"); },
    dispose() { T.closed = true; try { if (T.ws) T.ws.close(); } catch (_) {} if (gl) gl.dispose(); term.dispose(); },
    detach() { T.closed = true; try { if (T.ws) T.ws.close(); } catch (_) {} },
    renderer: () => gl ? "webgl" : "dom",
  };
}
