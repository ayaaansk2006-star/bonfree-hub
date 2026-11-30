// Minimal headless-Chrome driver over CDP (Node 22 WebSocket, no deps).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const SHELL = "/Users/admin/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-x64/chrome-headless-shell";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function browser(port = 9350) {
  const proc = spawn(SHELL, [`--remote-debugging-port=${port}`, "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
  let ws;
  for (let i = 0; i < 60; i++) {
    try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); break; } } catch {}
    await sleep(200);
  }
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const errors = []; const logs = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === "Runtime.consoleAPICalled") { const t = msg.params.args.map((a) => a.value ?? a.description).join(" "); if (msg.params.type === "error") errors.push(t); logs.push(t); }
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error" && !/favicon|ERR_ABORTED/.test(msg.params.entry.text)) errors.push("LOG " + msg.params.entry.text + " " + (msg.params.entry.url || ""));
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  const b = {
    errors, logs, send,
    async ev(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error("eval: " + expr.slice(0, 90) + " → " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
      return r.result?.result?.value;
    },
    async viewport(w, h, mobile = false, dpr = 1) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile, screenWidth: w, screenHeight: h });
      await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      if (mobile) await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" });
    },
    async go(url, wait = 900) {
      errors.length = 0;
      await send("Page.navigate", { url });
      for (let i = 0; i < 80; i++) { await sleep(120); try { if ((await b.ev("document.readyState")) === "complete") break; } catch {} }
      await sleep(wait);
    },
    async waitFor(expr, ms = 8000) {
      const t = Date.now();
      while (Date.now() - t < ms) { try { if (await b.ev(expr)) return true; } catch {} await sleep(150); }
      return false;
    },
    async shot(file, full = false) {
      let clip;
      if (full) {
        const m = await send("Page.getLayoutMetrics");
        const w = m.result.cssContentSize.width, h = Math.min(m.result.cssContentSize.height, 16000);
        clip = { x: 0, y: 0, width: w, height: h, scale: 1 };
      }
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip } : {}) });
      writeFileSync(file, Buffer.from(r.result.data, "base64"));
    },
    async type(sel, text) {
      await b.ev(`document.querySelector(${JSON.stringify(sel)}).focus()`);
      await send("Input.insertText", { text });
    },
    click: (sel) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("no " + ${JSON.stringify(sel)}); e.click(); return true; })()`),
    async clearStorage(origin) { await send("Storage.clearDataForOrigin", { origin, storageTypes: "all" }); },
    close() { try { ws.close(); } catch {} proc.kill(); }
  };
  return b;
}
