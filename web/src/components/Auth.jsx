import { useState } from "react";
import { request } from "../services/api.js";

export default function Auth({ onAuth, onDemo, message, firebaseMode = false }) {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <div className="boot auth-screen">
    <h1>JourneyLink</h1>
    <p>{firebaseMode ? "Firebase · Dùng chung tài khoản với Mobile" : "Tài khoản thật · Dữ liệu được lưu trên máy chủ"}</p>
    <form className="panel padded" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try {
        const data = firebaseMode
          ? await (await import("../services/firebase.js")).firebaseLogin({ email, password, name, register })
          : await request(register ? "/auth/register" : "/auth/login", { method: "POST", body: { name, email, password } });
        setPassword(""); onAuth(data);
      } catch (e) { setError(e.message); }
      finally { setBusy(false); }
    }}>
      <h2>{register ? "Tạo tài khoản" : "Đăng nhập"}</h2>
      {register && <label>Tên hiển thị<input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
      <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Mật khẩu<input type="password" required minLength={10} maxLength={128} autoComplete={register ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <small>Mật khẩu từ 10 đến 128 ký tự.</small>
      {(error || message) && <p role="alert" className="field-error">{error || message}</p>}
      <button className="btn primary space-top" disabled={busy}>{busy ? "Đang xử lý…" : register ? "Đăng ký" : "Đăng nhập"}</button>
    </form>
    <button className="btn space-top" disabled={busy} onClick={() => { setRegister(!register); setError(""); }}>{register ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"}</button>
    <button className="btn space-top" disabled={busy} onClick={onDemo}>Trải nghiệm demo</button>
  </div>;
}
