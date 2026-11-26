import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { WEB_ROOT, PROJECT_ROOT } from "../paths.mjs";
const env = { ...process.env, DEBUG: "", FIREBASE_PROJECT_ID: "demo-journeylink-test", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9098", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8086" };
const child = spawn(process.execPath, [resolve(WEB_ROOT, "node_modules/firebase-tools/lib/bin/firebase.js"), "emulators:exec", "--config", resolve(PROJECT_ROOT, "firebase.test.json"), "--project", "demo-journeylink-test", "--only", "auth,firestore", "node --test tests/firebase.test.js"], { cwd: WEB_ROOT, env, stdio: "inherit", windowsHide: true });
child.on("exit", (code) => { process.exitCode = code ?? 1; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
