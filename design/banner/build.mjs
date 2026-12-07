// Сборка баннера: node build.mjs  → banner.png (1800×4050) и banner-preview.png
// Тексты и ссылка для QR — в banner.config.json. Экраны — screen-*.png (снимаются shoot.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../../web/package.json"));
const QRCode = require("qrcode");

const cfg = JSON.parse(readFileSync(join(here, "banner.config.json"), "utf8"));
const qr = await QRCode.toString(cfg.qrUrl, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0a1630", light: "#ffffff" } });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const tpl = readFileSync(join(here, "banner.template.html"), "utf8")
  .replace("{{QR}}", qr)
  .replaceAll("{{CONTEST}}", esc(cfg.contest))
  .replaceAll("{{AUTHOR}}", esc(cfg.author))
  .replaceAll("{{TELEGRAM}}", esc(cfg.telegram))
  .replaceAll("{{URL}}", esc(cfg.qrUrl.replace(/^https?:\/\//, "")));
writeFileSync(join(here, "banner.html"), tpl);

const url = pathToFileURL(join(here, "banner.html")).href;
execFileSync("node", [join(here, "shoot.mjs"), url, join(here, "banner.png"), "600", "1350", "3", "", "6000"], { stdio: "inherit" });
execFileSync("node", [join(here, "shoot.mjs"), url, join(here, "banner-preview.png"), "600", "1350", "1", "", "6000"], { stdio: "inherit" });
