import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { hasAccess } from "../src/domain.js";
import { applyCommand, projectState } from "./business.mjs";
import { WEB_ROOT } from "../paths.mjs";

const derive = promisify(scrypt);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const assert = (condition, message, status = 400) => { if (!condition) fail(status, message); };
const initialState = () => ({ version: 1, seededAt: Date.now(), revision: 0, users: [], journeys: [], grants: [], notifications: [], circles: [{ id: "contacts", name: "Kết nối", description: "Những người bạn chủ động kết nối" }] });
const safeUser = (u) => ({ ...u });

export function createApp({ database = ":memory:", secureCookies = false, allowedOrigins = [], staticRoot = resolve(WEB_ROOT, "dist"), clock = Date.now, firebaseService } = {}) {
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS application(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);`);
  db.prepare("INSERT OR IGNORE INTO application VALUES(1, ?)").run(JSON.stringify(initialState()));
  const load = () => JSON.parse(db.prepare("SELECT data FROM application WHERE id=1").get().data);
  const save = (state) => {
    state.revision++;
    db.prepare("UPDATE application SET data=? WHERE id=1").run(JSON.stringify(state));
  };
  const transaction = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try { const result = fn(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  };
  const session = (req) => {
    const token = req.headers.cookie?.split(";").map((s) => s.trim()).find((s) => s.startsWith("jl_session="))?.slice(11);
    return token && db.prepare("SELECT user_id FROM sessions WHERE token=? AND expires_at>?").get(hash(token), clock())?.user_id;
  };
  const cookie = (res, token, age = 604800) => res.setHeader("Set-Cookie", `jl_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secureCookies ? "; Secure" : ""}`);
  const login = (res, id) => {
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(clock());
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash(token), id, clock() + 604800000);
    cookie(res, token);
  };
  const project = (state, actor, now = clock()) => projectState(state, actor, now);
  const body = async (req) => {
    assert(req.headers["content-type"]?.startsWith("application/json"), "Yêu cầu phải dùng JSON.", 415);
    let size = 0, chunks = [];
    for await (const chunk of req) { size += chunk.length; assert(size <= 1024 * 1024, "Dữ liệu quá lớn.", 413); chunks.push(chunk); }
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      assert(parsed && typeof parsed === "object" && !Array.isArray(parsed), "Nội dung JSON phải là object.");
      return parsed;
    }
    catch { fail(400, "JSON không hợp lệ."); }
  };
  const attempts = new Map();
  const throttle = (req) => {
    const key = req.socket.remoteAddress;
    const time = clock();
    for (const [ip, entry] of attempts) if (time - entry.start > 600000) attempts.delete(ip);
    const entry = attempts.get(key) ?? { start: time, count: 0 };
    assert(entry.count++ < 30, "Quá nhiều lần thử. Hãy thử lại sau 10 phút.", 429);
    attempts.set(key, entry);
  };
  const apply = applyCommand;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (status, data) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); res.end(JSON.stringify(data)); };
    try {
      if (!url.pathname.startsWith("/api/")) {
        assert(req.method === "GET" || req.method === "HEAD", "Không hỗ trợ phương thức.", 405);
        const path = resolve(staticRoot, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
        assert(path.startsWith(staticRoot + sep), "Không tìm thấy.", 404);
        const data = await readFile(path).catch(() => fail(404, "Không tìm thấy. Hãy build giao diện trước."));
        const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
        res.writeHead(200, { "Content-Type": `${types[extname(path)] ?? "application/octet-stream"}; charset=utf-8`, "X-Content-Type-Options": "nosniff" });
        res.end(req.method === "HEAD" ? undefined : data); return;
      }
      if (!["GET", "HEAD"].includes(req.method)) {
        const origin = req.headers.origin;
        assert(!origin || origin === `${secureCookies ? "https" : "http"}://${req.headers.host}` || allowedOrigins.includes(origin), "Nguồn yêu cầu không được phép.", 403);
        assert(req.headers["sec-fetch-site"] !== "cross-site", "Yêu cầu khác site bị chặn.", 403);
      }
      if (req.method === "GET" && url.pathname === "/api/health") return send(200, { status: "ok" });
      if (url.pathname.startsWith("/api/firebase/")) {
        if (!firebaseService) return send(503, { error: "Firebase chưa chạy. Dùng npm run firebase:demo để chạy bản thử Web–Mobile." });
        return await firebaseService.handle(req, url, body, send);
      }
      if (req.method === "POST" && ["/api/auth/register", "/api/auth/login"].includes(url.pathname)) {
        throttle(req);
        const input = await body(req);
        const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
        assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254, "Email không hợp lệ.");
        assert(typeof input.password === "string" && input.password.length >= 10 && input.password.length <= 128, "Mật khẩu cần từ 10 đến 128 ký tự.");
        if (url.pathname.endsWith("register")) {
          assert(typeof input.name === "string" && input.name.trim().length > 0 && input.name.trim().length <= 80, "Tên không hợp lệ.");
          const salt = randomBytes(16).toString("hex");
          const password = (await derive(input.password, salt, 64)).toString("hex");
          const id = randomUUID();
          transaction(() => {
            assert(!db.prepare("SELECT id FROM accounts WHERE email=?").get(email), "Email đã có tài khoản.", 409);
            db.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(id, email, salt, password);
            const state = load();
            state.users.push({ id, email, name: input.name.trim(), initials: input.name.trim().split(/\s+/).slice(-2).map((s) => s[0]).join("").toUpperCase(), color: "#117864", circle: "contacts", pauseLive: false });
            save(state);
          });
          login(res, id); return send(201, project(load(), id));
        }
        const account = db.prepare("SELECT * FROM accounts WHERE email=?").get(email);
        const password = await derive(input.password, account?.salt ?? "invalid-account-salt", 64);
        assert(account && timingSafeEqual(password, Buffer.from(account.password, "hex")), "Email hoặc mật khẩu không đúng.", 401);
        login(res, account.id); return send(200, project(load(), account.id));
      }
      const actor = session(req);
      assert(actor, "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.", 401);
      if (req.method === "POST" && url.pathname === "/api/auth/logout") {
        const token = req.headers.cookie.split(";").map((s) => s.trim()).find((s) => s.startsWith("jl_session="))?.slice(11);
        db.prepare("DELETE FROM sessions WHERE token=?").run(hash(token)); cookie(res, "", 0); return send(200, { ok: true });
      }
      if (req.method === "GET" && url.pathname === "/api/state") return send(200, project(load(), actor));
      if (req.method === "GET" && /^\/api\/journeys\/[^/]+\/export$/.test(url.pathname)) {
        const state = load(), id = decodeURIComponent(url.pathname.split("/")[3]);
        const journey = state.journeys.find((j) => j.id === id && j.status === "completed");
        assert(journey && hasAccess(state, actor, journey.ownerId, "history", clock(), id), "Không có quyền xem hành trình.", 403);
        return send(200, { source: "JourneyLink device GPS", journey });
      }
      if (req.method === "GET" && url.pathname === "/api/contacts") {
        const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
        const user = load().users.find((u) => u.email === email && u.id !== actor);
        return send(200, { user: user ? safeUser(user) : null });
      }
      if (req.method === "POST" && url.pathname === "/api/commands") {
        const input = await body(req);
        const result = transaction(() => {
          const state = load();
          if (input.revision !== state.revision) throw Object.assign(new Error("Dữ liệu vừa thay đổi. Đã tải bản mới; hãy thực hiện lại thao tác."), { status: 409, code: "REVISION_CONFLICT" });
          assert(Array.isArray(input.commands) && input.commands.length > 0 && input.commands.length <= 100, "Danh sách thao tác không hợp lệ.");
          for (const command of input.commands) apply(state, actor, command, clock());
          save(state); return project(state, actor);
        });
        return send(200, result);
      }
      fail(404, "Không tìm thấy API.");
    } catch (error) {
      if (!error.status) console.error(error);
      send(error.status ?? 500, { error: error.status ? error.message : "Máy chủ gặp lỗi. Hãy thử lại.", ...(error.code === "REVISION_CONFLICT" ? { code: error.code } : {}) });
    }
  });
  return { server, close: () => db.close() };
}
