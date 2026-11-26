import { createContext, useContext, useEffect, useRef, useState } from "react";
import { repository, STORAGE_KEY, validState } from "../services/repository.js";
import { advanceJourneys } from "../services/lifecycle.js";
import { request, commandsFor } from "../services/api.js";
import Auth from "../components/Auth.jsx";

const Context = createContext(null);
export function Store({ children }) {
  const [mode, setMode] = useState(() => {
    const selected = new URLSearchParams(location.search).get("mode");
    if (selected === "firebase") sessionStorage.setItem("journeylink.mode", "firebase");
    return ["account", "firebase"].includes(sessionStorage.getItem("journeylink.mode")) ? sessionStorage.getItem("journeylink.mode") : "demo";
  });
  const [authEpoch, setAuthEpoch] = useState(0);
  const [data, setData] = useState(null), [error, setError] = useState("");
  const [loading, setLoading] = useState(true), [now, setNow] = useState(Date.now());
  const current = useRef(null), busy = useRef(false), generation = useRef(0), contacts = useRef(new Map()), poll = useRef(null);
  const accept = (next) => {
    const users = new Map([...contacts.current.values(), ...next.users].map((u) => [u.id, u]));
    next = { ...next, users: [...users.values()] };
    current.current = next; setData(next); setNow(Date.now());
  };
  const commitDemo = (next) => {
    try { repository.save(next); accept(next); setError(""); return true; }
    catch { setError("Không thể lưu thay đổi vào trình duyệt. Thay đổi chưa được áp dụng; hãy thử lại."); return false; }
  };
  useEffect(() => {
    const epoch = ++generation.current;
    current.current = null; contacts.current.clear(); busy.current = false;
    setData(null); setLoading(true); setError("");
    (mode === "demo" ? repository.load() : request("/state"))
      .then((s) => { if (generation.current === epoch) accept(s); })
      .catch((e) => { if (generation.current === epoch && !(mode !== "demo" && e.status === 401)) setError(e.message); })
      .finally(() => { if (generation.current === epoch) setLoading(false); });
    const id = setInterval(async () => {
      setNow(Date.now());
      if (!current.current || busy.current || poll.current || generation.current !== epoch) return;
      if (mode === "demo") {
        const next = advanceJourneys(current.current, Date.now());
        if (next !== current.current) commitDemo(next);
      } else {
        poll.current = request("/state");
        try {
          const next = await poll.current;
          if (generation.current === epoch) accept(next);
        } catch (e) {
          if (generation.current === epoch) {
            current.current = null; setData(null); contacts.current.clear(); setError(e.message);
          }
        } finally { poll.current = null; }
      }
    }, mode === "demo" ? 1000 : 2000);
    return () => { generation.current++; clearInterval(id); };
  }, [mode, authEpoch]);
  useEffect(() => {
    if (mode !== "demo") return;
    const receive = (event) => {
      if (event.key !== STORAGE_KEY || event.storageArea !== localStorage) return;
      try {
        const next = JSON.parse(event.newValue);
        if (!validState(next)) throw new Error();
        accept(next); setError("");
      } catch { setError("Dữ liệu thay đổi từ tab khác không hợp lệ. Hãy tải lại hoặc khôi phục dữ liệu mẫu."); }
    };
    window.addEventListener("storage", receive);
    return () => window.removeEventListener("storage", receive);
  }, [mode]);
  const runCommands = async (commands) => {
    const requestedGeneration = generation.current;
    if (poll.current) { try { await poll.current; } catch { return false; } }
    if (generation.current !== requestedGeneration) return false;
    if (!current.current) return false;
    if (busy.current) { setError("Đang đồng bộ dữ liệu. Hãy thử lại sau giây lát."); return false; }
    busy.current = true;
    const epoch = generation.current;
    try {
      let next;
      try {
        next = await request("/commands", { method: "POST", body: { revision: current.current.revision, commands } });
      } catch (e) {
        if (e.code !== "REVISION_CONFLICT") throw e;
        const latest = await request("/state");
        if (generation.current !== epoch) return false;
        accept(latest);
        next = await request("/commands", { method: "POST", body: { revision: latest.revision, commands } });
      }
      if (generation.current !== epoch) return false;
      accept(next); setError(""); return true;
    } catch (e) {
      if (generation.current !== epoch) return false;
      if (e.status === 409) {
        try { accept(await request("/state")); } catch { current.current = null; setData(null); }
      } else if (e.status === 401) { current.current = null; contacts.current.clear(); setData(null); }
      setError(e.message); return false;
    } finally { if (generation.current === epoch) busy.current = false; }
  };
  const update = async (fn) => {
    if (!current.current) return false;
    try {
      const previous = current.current;
      const next = fn(structuredClone(previous));
      if (mode === "demo") return commitDemo(next);
      const commands = commandsFor(previous, next);
      return commands.length ? runCommands(commands) : true;
    } catch (e) { setError(e.message); return false; }
  };
  const reset = () => {
    if (mode !== "demo") return false;
    try { accept(repository.reset()); setError(""); return true; }
    catch { setError("Trình duyệt không cho phép lưu dữ liệu."); return false; }
  };
  const changeMode = (next) => {
    generation.current++; current.current = null; setData(null); contacts.current.clear();
    const url = new URL(location.href); url.searchParams.delete("mode"); history.replaceState(null, "", url);
    sessionStorage.setItem("journeylink.mode", next); setMode(next); location.hash = "/overview";
  };
  const logout = async () => {
    if (busy.current) { setError("Đang đồng bộ. Hãy thử đăng xuất lại sau giây lát."); return; }
    busy.current = true;
    try {
      if (mode === "firebase") await (await import("../services/firebase.js")).firebaseLogout();
      else await request("/auth/logout", { method: "POST", body: {} });
      generation.current++; current.current = null; contacts.current.clear(); setData(null); setError("");
    } catch (e) { setError(e.message); }
    finally { busy.current = false; }
  };
  const findContact = async (email) => {
    const epoch = generation.current;
    const result = await request(`/contacts?email=${encodeURIComponent(email)}`);
    if (generation.current !== epoch) return null;
    if (result.user && current.current) { contacts.current.set(result.user.id, result.user); accept(current.current); }
    return result.user;
  };
  if (loading) return <div className="boot"><h1>JourneyLink</h1><p role="status">Đang mở không gian hành trình…</p></div>;
  if (mode !== "demo" && !data) return <Auth firebaseMode={mode === "firebase"} message={error} onDemo={() => changeMode("demo")} onAuth={() => setAuthEpoch((n) => n + 1)} />;
  if (!data) return <div className="boot"><h1>JourneyLink</h1><p role="alert">{error}</p><button className="btn primary" onClick={reset}>Khôi phục dữ liệu mẫu</button></div>;
  const user = data.users.find((u) => u.id === data.activeUserId);
  return <Context.Provider value={{ data, update, now, user, reset, mode, changeMode, logout, findContact, runCommands }}>
    {error && <div className="global-error" role="alert">{error}</div>}
    {children}
  </Context.Provider>;
}
export const useStore = () => useContext(Context);
