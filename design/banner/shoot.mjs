// Скриншот страницы в Edge (headless) через CDP — для баннера и питча.
// node shoot.mjs <url> <out.png> [width=390] [height=844] [dpr=3] [localStorageJSON] [waitMs=4000]
// localStorageJSON: {"origin":"http://localhost:3000","items":{"key":"value"}}
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, out, w = "390", h = "844", dpr = "3", lsJson = "", waitMs = "4000"] = process.argv.slice(2);
if (!url || !out) { console.error("usage: node shoot.mjs <url> <out.png> [w] [h] [dpr] [ls] [wait]"); process.exit(2); }

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "sm-shoot-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error("Edge did not start");
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const cmd = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  pending.set(i, (m) => (m.error ? rej(new Error(method + ": " + m.error.message)) : res(m.result)));
  ws.send(JSON.stringify({ id: i, method, params }));
});

try {
  await cmd("Page.enable");
  await cmd("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +dpr, mobile: +w < 768 });
  if (lsJson && lsJson !== "-") {
    const ls = JSON.parse(lsJson.endsWith(".json") ? readFileSync(lsJson, "utf8").replace(/^﻿/, "") : lsJson);
    await cmd("Page.navigate", { url: ls.origin + "/favicon.ico" });
    await sleep(800);
    await cmd("Runtime.evaluate", { expression: `(${JSON.stringify(ls.items)}) && Object.entries(${JSON.stringify(ls.items)}).forEach(([k,v])=>localStorage.setItem(k,v))` });
  }
  await cmd("Page.navigate", { url });
  await sleep(+waitMs);
  // прячем индикатор dev-режима Next.js
  await cmd("Runtime.evaluate", { expression: "document.activeElement && document.activeElement.blur(); window.scrollTo(0,0); const s=document.createElement('style'); s.textContent='nextjs-portal{display:none!important}'; document.head.appendChild(s)" });
  await sleep(300);
  if (process.env.SHOOT_EVAL) {
    const r = await cmd("Runtime.evaluate", { expression: process.env.SHOOT_EVAL, returnByValue: true, awaitPromise: true });
    console.log(JSON.stringify(r.result.value ?? r.result.description));
  }
  const { data } = await cmd("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  writeFileSync(out, Buffer.from(data, "base64"));
  console.log("saved", out);
} finally {
  ws.close();
  edge.kill();
}
