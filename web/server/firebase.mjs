import { initializeApp, getApps, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { applyCommand, projectState } from "./business.mjs";
import { hasAccess } from "../src/domain.js";

const error = (status, message, code) => { throw Object.assign(new Error(message), { status, code }); };
const collections = ["users", "journeys", "grants", "notifications", "chunks"];
const blank = () => ({ version: 1, seededAt: Date.now(), revision: 0, users: [], journeys: [], grants: [], notifications: [], circles: [{ id: "contacts", name: "Kết nối", description: "Kết nối qua tài khoản Firebase" }] });
const clean = (value) => JSON.parse(JSON.stringify(value));
const chunkSize = 200;

export function createFirebaseService({ projectId = process.env.FIREBASE_PROJECT_ID, emulator = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST), apiKey = process.env.FIREBASE_API_KEY, appId = process.env.FIREBASE_APP_ID, authDomain = process.env.FIREBASE_AUTH_DOMAIN } = {}) {
  if (!projectId) throw new Error("Thiếu FIREBASE_PROJECT_ID.");
  if (!emulator && (!apiKey || !appId)) throw new Error("Cloud Firebase cần FIREBASE_API_KEY và FIREBASE_APP_ID của Web app.");
  if (emulator && !projectId.startsWith("demo-")) throw new Error("Emulator demo chỉ dùng projectId bắt đầu bằng demo-.");
  const name = `journeylink-${projectId}`;
  const app = getApps().find((a) => a.name === name) ?? initializeApp({ projectId, ...(!emulator ? { credential: applicationDefault() } : {}) }, name);
  const auth = getAuth(app), db = getFirestore(app);
  const root = db.collection("journeylink").doc("v1");
  async function read(tx) {
    const snapshots = await Promise.all([tx.get(root), ...collections.map((name) => tx.get(root.collection(name)))]);
    const state = { ...blank(), ...(snapshots[0].exists ? snapshots[0].data() : {}) };
    const flat = {};
    collections.forEach((name, i) => { flat[name] = snapshots[i + 1].docs.map((d) => d.data()); });
    for (const name of collections.slice(0, -1)) state[name] = flat[name];
    const chunks = new Map();
    for (const c of flat.chunks) {
      if (!chunks.has(c.journeyId)) chunks.set(c.journeyId, []);
      chunks.get(c.journeyId).push(c);
    }
    state.journeys = state.journeys.map((j) => ({ ...j, points: (chunks.get(j.id) ?? []).sort((a, b) => a.index - b.index).flatMap((c) => c.points) }));
    return state;
  }
  function write(tx, previous, next) {
    const encode = (s) => {
      const out = {};
      for (const name of collections) out[name] = new Map();
      for (const name of collections.slice(0, -1)) for (const item of s[name]) {
        if (name !== "journeys") out[name].set(item.id, clean(item));
        else {
          const { points, ...meta } = item;
          out.journeys.set(item.id, clean(meta));
          for (let index = 0; index * chunkSize < points.length; index++) out.chunks.set(`${item.id}_${index}`, { journeyId: item.id, index, points: clean(points.slice(index * chunkSize, (index + 1) * chunkSize)) });
        }
      }
      return out;
    };
    const before = encode(previous), after = encode(next);
    for (const name of collections) {
      for (const [id, item] of after[name]) if (JSON.stringify(item) !== JSON.stringify(before[name].get(id))) tx.set(root.collection(name).doc(id), item);
      for (const id of before[name].keys()) if (!after[name].has(id)) tx.delete(root.collection(name).doc(id));
    }
    next.revision = previous.revision + 1;
    tx.set(root, { version: 1, seededAt: next.seededAt, revision: next.revision, circles: next.circles });
  }
  async function ensureProfile(token, name) {
    if (!token.email) error(400, "Cần tài khoản Firebase Email/Password.");
    return db.runTransaction(async (tx) => {
      const state = await read(tx);
      if (state.users.some((u) => u.id === token.uid)) return projectState(state, token.uid);
      const displayName = typeof name === "string" && name.trim() ? name.trim() : token.name || token.email.split("@")[0];
      if (displayName.length > 80) error(400, "Tên tối đa 80 ký tự.");
      const next = structuredClone(state);
      next.users.push({ id: token.uid, name: displayName, email: token.email.toLowerCase(), initials: displayName.split(/\s+/).slice(-2).map((s) => s[0]).join("").toUpperCase(), color: "#117864", circle: "contacts", pauseLive: false });
      write(tx, state, next);
      return projectState(next, token.uid);
    });
  }
  async function authenticate(req) {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) error(401, "Hãy đăng nhập Firebase.");
    try { return await auth.verifyIdToken(header.slice(7), true); }
    catch { error(401, "Phiên Firebase không hợp lệ hoặc đã hết hạn."); }
  }
  async function commands(uid, input) {
    if (!Array.isArray(input.commands) || !input.commands.length || input.commands.length > 100) error(400, "Batch thao tác không hợp lệ.");
    if (input.requestId !== undefined && (typeof input.requestId !== "string" || !/^[a-zA-Z0-9_-]{8,100}$/.test(input.requestId))) error(400, "requestId không hợp lệ.");
    const digest = createHash("sha256").update(JSON.stringify(input.commands)).digest("hex");
    const receipt = input.requestId ? root.collection("receipts").doc(`${uid}_${input.requestId}`) : null;
    return db.runTransaction(async (tx) => {
      const state = await read(tx);
      const ack = receipt ? await tx.get(receipt) : null;
      if (ack?.exists) {
        if (ack.data().digest !== digest) error(409, "requestId đã dùng cho dữ liệu khác.");
        return projectState(state, uid);
      }
      if (!state.users.some((u) => u.id === uid)) error(409, "Hãy khởi tạo hồ sơ Firebase.");
      if (input.revision !== undefined && input.revision !== state.revision) error(409, "Dữ liệu đã thay đổi.", "REVISION_CONFLICT");
      const next = structuredClone(state);
      for (const command of input.commands) applyCommand(next, uid, command, Date.now());
      write(tx, state, next);
      if (receipt) tx.set(receipt, { uid, digest, createdAt: Date.now() });
      return projectState(next, uid);
    });
  }
  return {
    auth, db, app,
    config(hostname) {
      const authPort = process.env.FIREBASE_AUTH_EMULATOR_HOST?.split(":").at(-1) || "9099";
      return { firebase: { apiKey: apiKey || (emulator ? "demo-journeylink-key" : ""), projectId, appId: appId || (emulator ? "1:123456789:web:journeylink" : ""), authDomain: authDomain || `${projectId}.firebaseapp.com` }, emulator, ...(emulator ? { authEmulatorUrl: `http://${hostname}:${authPort}` } : {}) };
    },
    async handle(req, url, body, send) {
      if (req.method === "GET" && url.pathname === "/api/firebase/config") {
        const hostname = (req.headers.host ?? "127.0.0.1").split(":")[0];
        return send(200, this.config(hostname));
      }
      const token = await authenticate(req), uid = token.uid;
      if (req.method === "POST" && url.pathname === "/api/firebase/profile") return send(200, await ensureProfile(token, (await body(req)).name));
      if (req.method === "GET" && url.pathname === "/api/firebase/state") {
        const state = await db.runTransaction((tx) => read(tx));
        if (!state.users.some((u) => u.id === uid)) return send(200, await ensureProfile(token));
        return send(200, projectState(state, uid));
      }
      if (req.method === "GET" && url.pathname === "/api/firebase/contacts") {
        const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
        const state = await db.runTransaction((tx) => read(tx));
        return send(200, { user: state.users.find((u) => u.email === email && u.id !== uid) ?? null });
      }
      if (req.method === "POST" && url.pathname === "/api/firebase/commands") return send(200, await commands(uid, await body(req)));
      if (req.method === "GET" && /^\/api\/firebase\/journeys\/[^/]+\/export$/.test(url.pathname)) {
        const state = await db.runTransaction((tx) => read(tx));
        const id = decodeURIComponent(url.pathname.split("/")[4]);
        const journey = state.journeys.find((j) => j.id === id && j.status === "completed");
        if (!journey || !hasAccess(state, uid, journey.ownerId, "history", Date.now(), id)) error(403, "Không có quyền xem hành trình.");
        return send(200, { source: "JourneyLink Mobile GPS", journey });
      }
      error(404, "Không tìm thấy Firebase API.");
    },
  };
}
