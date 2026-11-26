import { useEffect, useState } from "react";
import { RotateCcw, Save, ShieldCheck } from "lucide-react";
import { useStore } from "../state/Store.jsx";
import { Avatar, Info, PageHeading, SectionTitle } from "../components/UI.jsx";
export default function Settings() {
  const { data, user, update, reset, mode, changeMode, logout } = useStore();
  const [name, setName] = useState(user.name),
    [feedback, setFeedback] = useState(""),
    [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    setName(user.name);
  }, [user.id, user.name]);
  useEffect(() => {
    setFeedback("");
  }, [user.id]);
  return (
    <>
      <PageHeading
        eyebrow="PRIVACY & SETTINGS"
        title="Không gian riêng của bạn"
        description="Quản lý hồ sơ và chia sẻ theo nhu cầu của chính bạn."
      />
      <div className="settings-grid">
        <section className="panel padded">
          <SectionTitle
            title="Hồ sơ cá nhân"
            caption={mode === "demo" ? "Thông tin hiển thị trong bộ dữ liệu demo" : "Thông tin tài khoản của bạn"}
          />
          <div className="profile-preview">
            <Avatar user={user} size="large" />
            <div>
              <strong>{user.name}</strong>
              <p>{user.email}</p>
            </div>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) {
                setFeedback("Tên không được để trống.");
                return;
              }
              const saved = await update((s) => {
                s.users.find((u) => u.id === user.id).name = name.trim();
                return s;
              });
              setFeedback(saved ? (mode === "demo" ? "Đã lưu hồ sơ vào trình duyệt." : "Đã lưu hồ sơ trên máy chủ.") : "");
            }}
          >
            <label>
              Tên hiển thị
              <input
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button className="btn primary space-top" type="submit">
              <Save size={16} />
              Lưu thay đổi
            </button>
          </form>
          {feedback && (
            <p className="feedback" role="status">
              {feedback}
            </p>
          )}
        </section>
        <section className="panel padded">
          <SectionTitle
            title="Bạn luôn giữ quyền chủ động"
            caption="Tạm dừng cập nhật cho những người đang theo dõi bạn"
          />
          <label className="switch-row">
            <span>
              <strong>Tạm dừng chia sẻ trực tiếp</strong>
              <small>
                Khi bật, người khác không xem được vị trí trực tiếp của bạn.
                Quyền xem lịch sử vẫn giữ nguyên.
              </small>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Tạm dừng chia sẻ trực tiếp"
              checked={user.pauseLive}
              onChange={(e) =>
                update((s) => {
                  s.users.find((u) => u.id === user.id).pauseLive =
                    e.target.checked;
                  return s;
                })
              }
            />
          </label>
          <a className="btn space-top" href="#/sharing">
            <ShieldCheck size={16} />
            Quản lý quyền theo từng người
          </a>
        </section>
      </div>
      {data.journeys.some((j) => j.ownerId === user.id && j.source === "simulated" && j.status === "moving") && (
        <section className="panel padded space-top">
          <SectionTitle title="Nguồn GPS mô phỏng" caption="Ngắt cập nhật để kiểm tra độ mới của vị trí. Đây là điều khiển dữ liệu demo." />
          {data.journeys.filter((j) => j.ownerId === user.id && j.source === "simulated" && j.status === "moving").map((j) => (
            <label className="switch-row" key={j.id}>
              <span><strong>{j.title}</strong><small>Khi ngắt, vị trí cuối được giữ lại; sau 5 phút sẽ hiện mất cập nhật. Bật lại để nhận vị trí mới.</small></span>
              <input type="checkbox" role="switch" aria-label="Ngắt cập nhật GPS mô phỏng" checked={j.receptionPausedAt !== undefined}
                onChange={(e) => update((s) => {
                  const trip = s.journeys.find((item) => item.id === j.id);
                  if (e.target.checked) trip.receptionPausedAt = Date.now();
                  else delete trip.receptionPausedAt;
                  return s;
                })} />
            </label>
          ))}
        </section>
      )}
      {mode === "demo" ? <>
      <section className="panel padded space-top">
        <SectionTitle
          title="Không gian trình diễn"
          caption="Chuyển hồ sơ giúp kiểm chứng quyền xem từ phía người nhận; đây không phải đăng nhập."
        />
        <label className="demo-persona">
          Hồ sơ đang trải nghiệm
          <select
            aria-label="Hồ sơ demo"
            value={user.id}
            onChange={(e) =>
              update((s) => {
                s.activeUserId = e.target.value;
                return s;
              })
            }
          >
            {data.users.map((u) => (
              <option value={u.id} key={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <Info>
          Tất cả hồ sơ và quyền đều ở phía client. Khi tích hợp API thật, máy
          chủ phải xác thực và kiểm tra quyền trước khi trả về bất kỳ tọa độ
          nào.
        </Info>
      </section>
      <section className="panel padded space-top">
        <SectionTitle title="Tài khoản và nhiều thiết bị" caption="Đăng ký hoặc đăng nhập để lưu dữ liệu trên máy chủ. Dữ liệu demo được giữ riêng." />
        <button className="btn primary" onClick={() => changeMode("account")}>Mở tài khoản thật</button>
        <button className="btn space-top" onClick={() => changeMode("firebase")}>Kết nối Firebase / Mobile</button>
      </section>
      </> : <section className="panel padded space-top">
        <SectionTitle title="Phiên đăng nhập" caption="Bạn đang dùng dữ liệu tài khoản trên máy chủ. Mọi quyền truy cập được kiểm tra tại máy chủ." />
        <button className="btn" onClick={logout}>Đăng xuất</button>
      </section>}
      {mode === "demo" && <section className="panel padded space-top">
        <SectionTitle
          title="Khôi phục dữ liệu mẫu"
          caption="Xóa các thay đổi của bản demo JourneyLink trên trình duyệt này và tạo lại bộ mẫu. Không ảnh hưởng dữ liệu khác."
        />
        {!confirmReset ? (
          <button className="btn" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} />
            Đặt lại bản demo
          </button>
        ) : (
          <div className="reset-confirm">
            <p>Bạn muốn xóa thay đổi trong bản demo JourneyLink?</p>
            <button
              className="btn primary"
              onClick={() => {
                setFeedback("");
                if (!reset()) return;
                setConfirmReset(false);
                setFeedback("Đã khôi phục bộ dữ liệu mẫu.");
              }}
            >
              Xác nhận khôi phục
            </button>
            <button className="btn" onClick={() => setConfirmReset(false)}>
              Giữ lại dữ liệu
            </button>
          </div>
        )}
      </section>}
    </>
  );
}
