import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createApp } from "./app.mjs";
import { WEB_ROOT } from "../paths.mjs";

await mkdir(resolve(WEB_ROOT, "server/data"), { recursive: true });
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
const app = createApp({
  database: process.env.DATABASE_PATH ?? resolve(WEB_ROOT, "server/data/journeylink.sqlite"),
  secureCookies: process.env.SECURE_COOKIES === "true",
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5176").split(","),
});
app.server.listen(port, host, () => console.log(`JourneyLink: http://${host}:${port}`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.server.close(() => { app.close(); process.exit(0); }));
