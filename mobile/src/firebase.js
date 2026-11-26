import { initializeApp, getApps, deleteApp } from "firebase/app";
import { initializeAuth, getAuth, getReactNativePersistence, connectAuthEmulator, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";

let connection;
export async function connect(baseURL) {
  if (connection && connection.baseURL !== baseURL) {
    if (connection.auth.currentUser) throw new Error("Hãy đồng bộ và đăng xuất trước khi đổi máy chủ.");
    await deleteApp(connection.auth.app);
    connection = null;
  }
  if (connection) return connection;
  let config;
  try {
    const response = await fetch(`${baseURL}/api/firebase/config`);
    config = await response.json();
    if (!response.ok) throw new Error(config.error || "Firebase chưa chạy.");
    await AsyncStorage.setItem(`journeylink.firebase-config.${baseURL}`, JSON.stringify(config));
  } catch (e) {
    const cached = await AsyncStorage.getItem(`journeylink.firebase-config.${baseURL}`);
    if (!cached) throw e;
    config = JSON.parse(cached);
  }
  const app = getApps().find((a) => a.name === "journeylink-mobile") ?? initializeApp(config.firebase, "journeylink-mobile");
  let auth;
  try { auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }); }
  catch (e) { if (e.code !== "auth/already-initialized") throw e; auth = getAuth(app); }
  if (config.emulator && !auth.emulatorConfig) connectAuthEmulator(auth, config.authEmulatorUrl, { disableWarnings: true });
  await auth.authStateReady();
  connection = { auth, config, baseURL };
  return connection;
}
export async function api(path, { method = "GET", body } = {}) {
  if (!connection?.auth.currentUser) throw new Error("Chưa đăng nhập Firebase.");
  const token = await connection.auth.currentUser.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let response;
  try { response = await fetch(`${connection.baseURL}/api/firebase${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: controller.signal,
  }); } finally { clearTimeout(timer); }
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || "Đồng bộ thất bại."), { status: response.status });
  return result;
}
export async function login(baseURL, email, password, name, register = false) {
  const { auth } = await connect(baseURL);
  if (register) await createUserWithEmailAndPassword(auth, email.trim(), password);
  else await signInWithEmailAndPassword(auth, email.trim(), password);
  return api("/profile", { method: "POST", body: register ? { name } : {} });
}
export const logout = () => signOut(connection.auth);
