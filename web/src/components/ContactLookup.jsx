import { useState } from "react";
import { useStore } from "../state/Store.jsx";

export default function ContactLookup() {
  const { mode, findContact } = useStore();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (mode === "demo") return null;
  return <div className="panel padded space-top">
    <h2>Kết nối bằng email</h2>
    <p>Nhập đúng email tài khoản người nhận để thêm vào danh sách chọn.</p>
    <label>Email người nhận<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    <button className="btn space-top" type="button" disabled={busy || !email.trim()} onClick={async () => {
      setBusy(true); setMessage("");
      try { const user = await findContact(email); setMessage(user ? `Đã tìm thấy ${user.name}. Bạn có thể chọn người này trong lời mời.` : "Không tìm thấy tài khoản với email này."); }
      catch (e) { setMessage(e.message); }
      finally { setBusy(false); }
    }}>{busy ? "Đang tìm…" : "Tìm người nhận"}</button>
    {message && <p role="status" className="space-top">{message}</p>}
  </div>;
}
