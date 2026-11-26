import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_ROOT = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(WEB_ROOT, "..");
export const FIREBASE_ROOT = resolve(PROJECT_ROOT, "firebase");
