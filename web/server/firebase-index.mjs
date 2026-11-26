import { createApp } from "./app.mjs";
import { createFirebaseService } from "./firebase.mjs";
const firebaseService = createFirebaseService();
const app = createApp({ firebaseService, allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://127.0.0.1:5173,http://localhost:5173").split(",") });
const port = Number(process.env.PORT ?? 3002);
app.server.listen(port, process.env.HOST ?? "0.0.0.0", () => console.log(`Firebase Web/API: http://127.0.0.1:${port}/?mode=firebase`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.server.close(async () => { app.close(); await firebaseService.db.terminate(); process.exit(0); }));
