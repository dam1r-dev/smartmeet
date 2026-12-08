// PDF для печати: node pdf.mjs [ширина_см=80] [высота_см=180] → banner.pdf
// Берёт banner.html (собирается build.mjs) и масштабирует макет 600×1350 до размера баннера.
// Текст и QR остаются векторными, экраны приложения — растр.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [wcm = "80", hcm = "180"] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, "banner.html")).href;
const zoom = (+wcm / 2.54 * 96) / 600;

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "sm-pdf-"));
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
  await cmd("Page.navigate", { url });
  await sleep(6000);
  await cmd("Runtime.evaluate", { expression: `
    const s = document.createElement('style');
    s.textContent = '@page{size:${wcm}cm ${hcm}cm;margin:0} html{zoom:${zoom}} html,body{margin:0;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}';
    document.head.appendChild(s); document.fonts.ready` , awaitPromise: true });
  await sleep(1500);
  const { data } = await cmd("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
  writeFileSync(join(here, "banner.pdf"), Buffer.from(data, "base64"));
  console.log("saved banner.pdf", `${wcm}×${hcm} cm, zoom ${zoom.toFixed(4)}`);
} finally {
  ws.close();
  edge.kill();
}
