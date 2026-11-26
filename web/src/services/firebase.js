let connection;
export async function firebaseConnection() {
  if (!connection) connection = (async () => {
    const response = await fetch("/api/firebase/config", { cache: "no-store" });
    const config = await response.json();
    if (!response.ok) throw new Error(config.error || "Firebase chưa sẵn sàng.");
    const [{ initializeApp, getApps }, sdk] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
    const app = getApps().find((a) => a.name === "journeylink-web") ?? initializeApp(config.firebase, "journeylink-web");
    const auth = sdk.getAuth(app);
    if (config.emulator && !auth.emulatorConfig) sdk.connectAuthEmulator(auth, config.authEmulatorUrl, { disableWarnings: true });
    await auth.authStateReady();
    return { auth, sdk, config };
  })().catch((e) => { connection = null; throw e; });
  return connection;
}
export async function firebaseToken() {
  const { auth } = await firebaseConnection();
  if (!auth.currentUser) throw Object.assign(new Error("Hãy đăng nhập Firebase."), { status: 401 });
  return auth.currentUser.getIdToken();
}
export async function firebaseLogin({ email, password, name, register }) {
  const { auth, sdk } = await firebaseConnection();
  const credential = register
    ? await sdk.createUserWithEmailAndPassword(auth, email.trim(), password)
    : await sdk.signInWithEmailAndPassword(auth, email.trim(), password);
  const response = await fetch("/api/firebase/profile", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await credential.user.getIdToken()}` }, body: JSON.stringify({ name: register ? name : undefined }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
export async function firebaseLogout() {
  const { auth, sdk } = await firebaseConnection();
  await sdk.signOut(auth);
}
