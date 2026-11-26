import { createApp } from "../server/app.mjs";
const app = createApp({ allowedOrigins: ["http://127.0.0.1:5176"] });
app.server.listen(5177, "127.0.0.1");
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.server.close(() => { app.close(); process.exit(0); }));
