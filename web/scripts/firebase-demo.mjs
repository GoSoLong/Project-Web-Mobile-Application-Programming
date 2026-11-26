import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { WEB_ROOT, PROJECT_ROOT, FIREBASE_ROOT } from "../paths.mjs";

const env = { ...process.env, DEBUG: "", FIREBASE_PROJECT_ID: "demo-journeylink", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8085" };
const children = [];
const run = (args, extra = {}) => {
  const child = spawn(process.execPath, args, { cwd: WEB_ROOT, stdio: ["ignore", "pipe", "pipe"], env, windowsHide: true, ...extra });
  child.stdout?.pipe(process.stdout);
  child.stderr?.pipe(process.stderr);
  children.push(child); return child;
};
let stopping = false;
let emulatorProcess;
let stopPromise;
const stop = () => {
  if (stopPromise) return stopPromise;
  stopping = true;
  stopPromise = (async () => {
  try {
    const hub = await fetch("http://127.0.0.1:4400/").then((r) => r.json());
    if (hub.pid !== emulatorProcess?.pid) throw new Error("Emulator Hub không thuộc phiên demo này.");
    const directory = `snapshot-${Date.now()}`;
    const response = await fetch("http://127.0.0.1:4400/_admin/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: resolve(FIREBASE_ROOT, "data", directory), initiatedBy: "journeylink-demo-shutdown" }), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await writeFile(resolve(FIREBASE_ROOT, "data/latest.json"), JSON.stringify({ directory }));
    console.log("Đã lưu Firebase Emulator vào firebase/data.");
  } catch (e) { console.error(`Không xuất được dữ liệu emulator trước khi dừng: ${e.message}`); }
  for (const child of [...children].reverse()) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    if (process.platform === "win32") {
      // Terminate only our own child's tree, including the Firestore Java child.
      const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      await new Promise((resolve) => { killer.once("exit", resolve); killer.once("error", resolve); });
    } else child.kill("SIGINT");
  }
  })();
  return stopPromise;
};
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { void stop(); });
await mkdir(resolve(FIREBASE_ROOT, "data"), { recursive: true });
let importDirectory;
try {
  const latest = JSON.parse(await readFile(resolve(FIREBASE_ROOT, "data/latest.json"), "utf8"));
  if (!/^snapshot-\d+$/.test(latest.directory)) throw new Error("Tên snapshot không hợp lệ.");
  importDirectory = resolve(FIREBASE_ROOT, "data", latest.directory);
  await access(resolve(importDirectory, "firebase-export-metadata.json"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  try { await access(resolve(FIREBASE_ROOT, "data/firebase-export-metadata.json")); importDirectory = resolve(FIREBASE_ROOT, "data"); } catch {}
}
const emulators = emulatorProcess = run([resolve(WEB_ROOT, "node_modules/firebase-tools/lib/bin/firebase.js"), "emulators:start", "--config", resolve(PROJECT_ROOT, "firebase.json"), "--only", "auth,firestore", "--project", "demo-journeylink", ...(importDirectory ? ["--import", importDirectory] : [])], { cwd: PROJECT_ROOT, detached: process.platform === "win32" });
emulators.on("exit", (code) => { if (!stopping) { stop(); process.exitCode = code || 1; } });
let ready = false;
for (let i = 0; i < 180; i++) {
  if (stopping) break;
  try {
    const [a, f] = await Promise.all([fetch("http://127.0.0.1:9099/").then(() => true), fetch("http://127.0.0.1:8085/").then(() => true)]);
    const hub = await fetch("http://127.0.0.1:4400/").then((r) => r.json());
    if (a && f && hub.pid === emulators.pid) { ready = true; break; }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
if (!ready) { await stop(); throw new Error("Firebase Emulator chưa khởi động. Kiểm tra Java 21+ và cổng 9099/8085."); }
const seeded = run(["scripts/seed-firebase.mjs"]);
const seedExit = await new Promise((resolve) => seeded.once("exit", resolve));
if (seedExit !== 0) { await stop(); throw new Error("Seed Firebase thất bại."); }
const api = run(["server/firebase-index.mjs"]);
api.on("exit", (code) => { if (!stopping) { stop(); process.exitCode = code || 1; } });
console.log("Web: http://127.0.0.1:3002/?mode=firebase");
for (const entries of Object.values(networkInterfaces())) for (const info of entries ?? []) if (info.family === "IPv4" && !info.internal) console.log(`Điện thoại cùng Wi-Fi: http://${info.address}:3002`);
