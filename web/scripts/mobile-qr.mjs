import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { WEB_ROOT } from "../paths.mjs";

const url = process.argv[2];
if (!url?.startsWith("exp://")) throw new Error("Dùng: node scripts/mobile-qr.mjs exp://<IP>:8081");
const expoRequire = createRequire(new URL("../../mobile/node_modules/expo/bin/cli", import.meta.url));
const cliRequire = createRequire(expoRequire.resolve("@expo/cli"));
const { toQR } = cliRequire("toqr");
const cells = toQR(url), size = Math.sqrt(cells.length);
const rectangles = [...cells].map((value, i) => value ? `<rect x="${i % size + 4}" y="${Math.floor(i / size) + 4}" width="1" height="1"/>` : "").join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 ${size + 8} ${size + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><g fill="black">${rectangles}</g></svg>`;
const output = resolve(WEB_ROOT, "docs/screenshots");
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "mobile-expo-qr.svg"), svg);
await writeFile(resolve(output, "mobile-expo-qr.json"), JSON.stringify({ url, at: new Date().toISOString() }, null, 2));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  await page.screenshot({ path: resolve(output, "mobile-expo-qr.png") });
} finally { await browser.close(); }
console.log(`Expo Go QR: ${url} → ${resolve(output, "mobile-expo-qr.png")}`);
