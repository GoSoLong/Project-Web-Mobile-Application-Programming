import { createFirebaseService } from "../server/firebase.mjs";
const service = createFirebaseService();
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIREBASE_PROJECT_ID?.startsWith("demo-")) throw new Error("Seed chỉ chạy với emulator demo.");
for (const name of ["person1", "person2"]) {
  try { await service.auth.getUser(name); }
  catch (e) {
    if (e.code !== "auth/user-not-found") throw e;
    await service.auth.createUser({ uid: name, email: `${name}@example.test`, password: "Person123456!", displayName: name });
  }
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${name}@example.test`, password: "Person123456!", returnSecureToken: true }) });
  if (!response.ok) throw new Error("Không đăng nhập được tài khoản demo Firebase.");
  const { idToken } = await response.json();
  const token = await service.auth.verifyIdToken(idToken);
  const request = { headers: { authorization: `Bearer ${idToken}` }, method: "POST" };
  await service.handle(request, new URL("http://localhost/api/firebase/profile"), async () => ({ name }), (status) => { if (status !== 200) throw new Error("Không khởi tạo được hồ sơ."); });
  console.log(`Firebase emulator: ${name}@example.test / Person123456!`);
}
await service.db.terminate();
