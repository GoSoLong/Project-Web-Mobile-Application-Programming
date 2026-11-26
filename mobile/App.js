import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import Constants from "expo-constants";
import * as Location from "expo-location";
import * as Crypto from "expo-crypto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import MapView, { Marker, Polyline } from "react-native-maps";
import { api, connect, login, logout } from "./src/firebase.js";
import { RecorderOutbox } from "./src/outbox.js";

const uuid = () => Crypto.randomUUID();
const day = (n) => new Date(n).toLocaleString("vi-VN");
const coordinate = (p) => ({ latitude: p.lat, longitude: p.lng });
const sample = (p) => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, timestamp: Math.floor(p.timestamp) });
const initialURL = () => `http://${(Constants.expoConfig?.hostUri ?? "127.0.0.1:8081").split(":")[0]}:3002`;
const emptyState = (user) => ({ activeUserId: user.uid, users: [{ id: user.uid, name: user.displayName || user.email?.split("@")[0] || "Bạn", email: user.email }], journeys: [], grants: [], notifications: [] });
const splitSegments = (points) => {
  const result = [];
  points.forEach((p, i) => { if (!i || (p.segment ?? 0) !== (points[i - 1].segment ?? 0)) result.push([]); result.at(-1).push(coordinate(p)); });
  return result;
};
function Button({ title, onPress, disabled, secondary = false, danger = false }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, danger && styles.danger, disabled && styles.disabled]}><Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text></Pressable>;
}
function Field({ label, ...props }) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} style={styles.input} placeholderTextColor="#8b9991" {...props} /></View>; }
function Card({ title, children }) { return <View style={styles.card}>{title && <Text style={styles.cardTitle}>{title}</Text>}{children}</View>; }

export default function App() {
  const [baseURL, setBaseURL] = useState(initialURL), [email, setEmail] = useState("person1@example.test"), [password, setPassword] = useState("");
  const [name, setName] = useState(""), [register, setRegister] = useState(false), [data, setData] = useState(null);
  const [busy, setBusy] = useState(false), [booting, setBooting] = useState(true), [notice, setNotice] = useState("");
  const [tab, setTab] = useState("record"), [title, setTitle] = useState("Hành trình của tôi"), [buffer, setBuffer] = useState(null);
  const [recipientEmail, setRecipientEmail] = useState("person2@example.test"), [recipient, setRecipient] = useState(null);
  const [duration, setDuration] = useState(60), [selectedTrip, setSelectedTrip] = useState(null);
  const [sharingTrip, setSharingTrip] = useState(true), [sharingHistory, setSharingHistory] = useState(false);
  const [now, setNow] = useState(Date.now());
  const recorder = useRef(null), subscription = useRef(null), syncing = useRef(false), mounted = useRef(true), map = useRef(null), session = useRef(0);
  const snapshot = useRef(null); snapshot.current = data;
  const stopGPS = () => { subscription.current?.remove(); subscription.current = null; };
  const accept = (s) => { if (mounted.current) { setData(s); snapshot.current = s; } };
  const commands = async (items, requestId = uuid()) => {
    const epoch = session.current;
    const result = await api("/commands", { method: "POST", body: { commands: items, requestId } });
    if (session.current !== epoch) throw new Error("Phiên đã thay đổi.");
    accept(result); return result;
  };
  const setup = async (authUser, initial, namespace) => {
    const epoch = ++session.current;
    const store = new RecorderOutbox({ storage: AsyncStorage, uid: authUser.uid, namespace, id: uuid, send: (items, id) => commands(items, id), onChange: (s) => { if (mounted.current && session.current === epoch) setBuffer(s); } });
    await store.load(); recorder.current = store;
    accept(initial || emptyState(authUser));
    const unfinished = initial?.journeys.find((j) => j.ownerId === authUser.uid && j.status !== "completed");
    if (unfinished && !store.state.tripId) { await store.attach(unfinished); await store.pause(); }
  };
  const sync = async (manual = false) => {
    if (syncing.current || !recorder.current) return;
    syncing.current = true;
    const epoch = session.current;
    try {
      await recorder.current.flush();
      const result = await api("/state");
      if (session.current !== epoch) return;
      accept(result);
      const own = result.journeys.find((j) => j.ownerId === result.activeUserId && j.status !== "completed");
      if (own && !recorder.current.state.tripId) { await recorder.current.attach(own); await recorder.current.pause(); }
      if (manual) setNotice("Đã đồng bộ với Firebase.");
    } catch (e) {
      if (session.current !== epoch) return;
      setNotice(`Chưa đồng bộ: ${e.message}. Điểm GPS chưa gửi vẫn được giữ trên máy.`);
      // Never keep other people's coordinates on screen when permissions cannot be refreshed.
      if (snapshot.current) accept({ ...snapshot.current, journeys: snapshot.current.journeys.filter((j) => j.ownerId === snapshot.current.activeUserId), notifications: [] });
    } finally { syncing.current = false; }
  };
  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem("journeylink.server");
        const url = saved || initialURL(); setBaseURL(url);
        const { auth, config } = await connect(url);
        if (auth.currentUser) {
          let state;
          try { state = await api("/state"); } catch { setNotice("Đang offline. Có thể khôi phục chuyến của bạn; dữ liệu chia sẻ sẽ tải khi có mạng."); }
          await setup(auth.currentUser, state, config.firebase.projectId);
        }
      } catch (e) { setNotice(`Chưa kết nối: ${e.message}`); }
      finally { if (mounted.current) setBooting(false); }
    })();
    const interval = setInterval(() => { setNow(Date.now()); sync(); }, 4000);
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        stopGPS();
        if (recorder.current?.state.phase === "recording") recorder.current.pause().then(() => setNotice("Đã tạm dừng ghi khi ứng dụng ra nền. Bấm Tiếp tục sau khi quay lại.")).catch((e) => setNotice(`Không lưu được trạng thái tạm dừng: ${e.message}`));
      } else sync();
    });
    return () => { mounted.current = false; clearInterval(interval); appState.remove(); stopGPS(); };
  }, []);
  const action = async (fn) => {
    if (busy) return;
    setBusy(true); setNotice("");
    try { await fn(); } catch (e) { setNotice(e.message); }
    finally { setBusy(false); }
  };
  const watchGPS = async () => {
    stopGPS();
    subscription.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 0 }, (position) => {
      recorder.current?.point(sample(position)).catch((e) => { stopGPS(); recorder.current?.pause().catch(() => {}); setNotice(`Đã dừng GPS để bảo vệ bộ đệm: ${e.message}`); });
    }, (message) => setNotice(`GPS tạm mất tín hiệu: ${message}`));
  };
  const start = () => action(async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") throw new Error("Bạn cần cho phép vị trí để ghi GPS. Có thể bật lại trong Cài đặt Android.");
    const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    if (recorder.current.state.phase === "paused") {
      await recorder.current.resume();
      await recorder.current.point(sample(first));
    } else {
      if (recorder.current.hasUnfinishedTrip()) throw new Error("Hãy đồng bộ chuyến hiện tại trước.");
      const state = await commands([{ type: "journey-start", title, point: sample(first) }]);
      const trip = state.journeys.find((j) => j.ownerId === state.activeUserId && j.status !== "completed");
      await recorder.current.attach(trip);
    }
    try { await watchGPS(); }
    catch (e) { await recorder.current.pause(); throw e; }
    setNotice("Đang ghi GPS khi ứng dụng mở. Điểm được lưu trên máy trước khi gửi."); sync();
  });
  const actor = data?.activeUserId;
  const me = data?.users.find((u) => u.id === actor);
  const ownActive = data?.journeys.find((j) => j.ownerId === actor && j.status !== "completed");
  const completed = data?.journeys.filter((j) => j.status === "completed").sort((a, b) => b.startedAt - a.startedAt) ?? [];
  const pendingCount = buffer?.events.reduce((n, e) => n + (e.command.points?.length ?? 0), 0) ?? 0;
  const last = buffer?.lastPoint || ownActive?.points.at(-1);
  const selected = data?.journeys.find((j) => j.id === selectedTrip);
  const readableLive = data?.journeys.filter((j) => j.status !== "completed" && (j.point || j.points.length)) ?? [];
  const queuedEvents = buffer?.events.length ?? 0;
  const liveMarker = (j) => j.point || j.points.at(-1);

  return <SafeAreaProvider><SafeAreaView style={styles.safe}><StatusBar style="dark" />
    <View style={styles.header}><View><Text style={styles.brand}>JourneyLink</Text><Text style={styles.muted}>{data ? `${me?.name || "Bạn"} · Mobile GPS` : "Kết nối từng hành trình"}</Text></View>{busy && <ActivityIndicator color="#116d5a" />}</View>
    {booting ? <View style={styles.center}><ActivityIndicator color="#116d5a" /><Text>Đang mở ứng dụng…</Text></View> : !data ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card title={register ? "Tạo tài khoản Firebase" : "Đăng nhập Firebase"}>
        <Text style={styles.muted}>Điện thoại và máy tính dùng cùng Wi-Fi. Chạy Firebase demo trên máy tính trước.</Text>
        <Field label="Địa chỉ máy chủ" value={baseURL} onChangeText={setBaseURL} autoCapitalize="none" keyboardType="url" placeholder="http://192.168.1.10:3002" />
        {register && <Field label="Tên hiển thị" value={name} onChangeText={setName} maxLength={80} />}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
        <Button disabled={busy} title={register ? "Đăng ký" : "Đăng nhập"} onPress={() => action(async () => {
          const url = baseURL.trim().replace(/\/$/, "");
          if (!/^https?:\/\//.test(url)) throw new Error("Địa chỉ cần bắt đầu bằng http:// hoặc https://.");
          if (password.length < 10) throw new Error("Mật khẩu cần ít nhất 10 ký tự.");
          if (register && !name.trim()) throw new Error("Nhập tên hiển thị.");
          const state = await login(url, email, password, name.trim(), register);
          await AsyncStorage.setItem("journeylink.server", url);
          const { auth, config } = await connect(url); await setup(auth.currentUser, state, config.firebase.projectId); setPassword("");
        })} />
        <Button secondary title={register ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"} onPress={() => setRegister(!register)} />
        <Text style={styles.hint}>Demo: person1@example.test hoặc person2@example.test · mật khẩu Person123456!</Text>
      </Card>
      {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
    </ScrollView> : <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={styles.tabContent}>
        {[["record", "Ghi GPS"], ["live", "Theo dõi"], ["history", "Lịch sử"], ["sharing", "Chia sẻ"], ["alerts", `Thông báo (${data.notifications.filter((n) => !n.read).length})`], ["settings", "Cài đặt"]].map(([id, label]) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === id }} key={id} onPress={() => { setTab(id); setSelectedTrip(null); }} style={[styles.tab, tab === id && styles.activeTab]}><Text style={tab === id ? styles.activeTabText : styles.tabText}>{label}</Text></Pressable>)}
      </ScrollView>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
        {tab === "record" && <>
          <Card title="Hành trình của bạn">
            <Text style={styles.phase}>{({ idle: "Sẵn sàng", recording: "Đang ghi GPS", paused: "Đang tạm dừng", ending: "Chờ đồng bộ kết thúc" })[buffer?.phase] || "Đang khôi phục"}</Text>
            <Text style={styles.muted}>{pendingCount} điểm GPS · {queuedEvents} thao tác chờ gửi</Text>
            {(!buffer?.tripId || buffer.phase === "idle") && <Field label="Tên hành trình" value={title} onChangeText={setTitle} maxLength={120} />}
            <Text style={styles.body}>{ownActive?.title || (buffer?.tripId ? "Chuyến đang lưu trên máy" : "Bấm bắt đầu khi sẵn sàng di chuyển.")}</Text>
            {buffer?.phase !== "recording" && buffer?.phase !== "ending" && <Button disabled={busy || !buffer} title={buffer?.phase === "paused" ? "Tiếp tục ghi" : "Bắt đầu ghi GPS"} onPress={start} />}
            {buffer?.phase === "recording" && <Button secondary disabled={busy} title="Tạm dừng ghi" onPress={() => action(async () => { stopGPS(); await recorder.current.pause(); sync(); })} />}
            {buffer?.tripId && buffer.phase !== "ending" && <Button secondary disabled={busy} title="Kết thúc hành trình" onPress={() => Alert.alert("Kết thúc hành trình?", "Điểm chưa gửi được giữ trên máy đến khi Firebase xác nhận.", [{ text: "Tiếp tục chuyến", style: "cancel" }, { text: "Kết thúc", onPress: () => action(async () => { await recorder.current.finish(); stopGPS(); await sync(true); }) }])} />}
            <Button secondary title="Đồng bộ lại" disabled={busy} onPress={() => action(() => sync(true))} />
            <Text style={styles.hint}>Bản Expo Go chỉ ghi khi app mở. Ra nền sẽ tạm dừng, quay lại bấm Tiếp tục. Không tự nối tuyến qua khoảng tạm dừng.</Text>
          </Card>
          <View style={styles.mapFrame}><MapView ref={map} style={styles.map} initialRegion={{ latitude: last?.lat ?? 21.0285, longitude: last?.lng ?? 105.8543, latitudeDelta: 0.025, longitudeDelta: 0.025 }}>
            {splitSegments(ownActive?.points ?? []).filter((s) => s.length > 1).map((coords, i) => <Polyline key={i} coordinates={coords} strokeWidth={4} strokeColor="#116d5a" />)}
            {last && <Marker coordinate={coordinate(last)} title="GPS cuối của bạn" description={`Sai số ±${Math.round(last.accuracy ?? 0)} m · ${day(last.timestamp)}`} />}
          </MapView></View>
          {last && <Button secondary title="Về vị trí GPS cuối" onPress={() => map.current?.animateToRegion({ ...coordinate(last), latitudeDelta: 0.01, longitudeDelta: 0.01 })} />}
        </>}
        {tab === "live" && <>
          <Card title="Những người đang chia sẻ"><Text style={styles.muted}>Chỉ xem khi có quyền; mất cập nhật sau 5 phút. Quyền vị trí không tự cấp quyền xem tuyến.</Text></Card>
          <View style={styles.mapFrame}><MapView style={styles.map} initialRegion={{ latitude: readableLive[0] ? liveMarker(readableLive[0]).lat : 21.0285, longitude: readableLive[0] ? liveMarker(readableLive[0]).lng : 105.8543, latitudeDelta: 0.04, longitudeDelta: 0.04 }}>
            {readableLive.map((j) => <Marker key={j.id} coordinate={coordinate(liveMarker(j))} title={data.users.find((u) => u.id === j.ownerId)?.name || "Người dùng"} />)}
            {readableLive.filter((j) => j.sharingJourney || j.ownerId === actor).flatMap((j) => splitSegments(j.trail || j.points).filter((s) => s.length > 1).map((coords, i) => <Polyline key={`${j.id}-${i}`} coordinates={coords} strokeColor="#116d5a" strokeWidth={3} />))}
          </MapView></View>
          {!readableLive.length && <Card><Text>Chưa có vị trí được chia sẻ với bạn.</Text></Card>}
          {readableLive.map((j) => <Card key={j.id} title={data.users.find((u) => u.id === j.ownerId)?.name || "Bạn"}><Text>{now - (j.updatedAt || j.lastReceivedAt || liveMarker(j).timestamp) >= 300000 ? "Mất cập nhật" : "Có cập nhật GPS"}</Text><Text style={styles.muted}>{j.sharingJourney || j.ownerId === actor ? j.title : "Chỉ vị trí hiện tại"}</Text></Card>)}
        </>}
        {tab === "history" && <>
          <Card title="Lịch sử được phép xem"><Text style={styles.muted}>Các chuyến đã hoàn thành của bạn và được chia sẻ với bạn.</Text></Card>
          {!completed.length && <Card><Text>Chưa có hành trình hoàn thành.</Text></Card>}
          {completed.map((j) => <Card key={j.id} title={j.title}><Text>{data.users.find((u) => u.id === j.ownerId)?.name} · {day(j.startedAt)}</Text><Text style={styles.muted}>{j.points.length} mẫu GPS</Text><Button secondary title="Xem chi tiết" onPress={() => setSelectedTrip(j.id)} />{j.ownerId === actor && <Button secondary title="Chia sẻ chuyến này" onPress={() => { setSelectedTrip(j.id); setTab("sharing"); }} />}</Card>)}
          {selected && <Card title={selected.title}><Text>{selected.from} → {selected.to}</Text><Text style={styles.muted}>{day(selected.startedAt)} — {day(selected.endedAt)}</Text><View style={styles.mapFrame}><MapView style={styles.map} initialRegion={{ latitude: selected.points[0]?.lat ?? 21.0285, longitude: selected.points[0]?.lng ?? 105.8543, latitudeDelta: 0.025, longitudeDelta: 0.025 }}>{splitSegments(selected.points).filter((s) => s.length > 1).map((coords, i) => <Polyline key={i} coordinates={coords} strokeColor="#116d5a" strokeWidth={4} />)}</MapView></View></Card>}
        </>}
        {tab === "sharing" && <>
          <Card title="Kết nối và chia sẻ">
            <Field label="Email người nhận" value={recipientEmail} onChangeText={(s) => { setRecipientEmail(s); setRecipient(null); }} autoCapitalize="none" keyboardType="email-address" />
            <Button secondary disabled={busy} title="Tìm người nhận" onPress={() => action(async () => { const result = await api(`/contacts?email=${encodeURIComponent(recipientEmail.trim())}`); setRecipient(result.user); setNotice(result.user ? `Đã tìm thấy ${result.user.name}` : "Không tìm thấy tài khoản."); })} />
            <Text style={styles.label}>Thời hạn chia sẻ</Text><View style={styles.row}>{[[15, "15 phút"], [60, "1 giờ"], [1440, "24 giờ"]].map(([value, label]) => <Button key={value} title={`${duration === value ? "✓ " : ""}${label}`} secondary onPress={() => setDuration(value)} />)}</View>
            <Button secondary title={`${sharingTrip ? "✓ " : ""}Chia sẻ thêm tuyến chuyến hiện tại`} onPress={() => setSharingTrip(!sharingTrip)} />
            <Button secondary title={`${sharingHistory ? "✓ " : ""}Cấp thêm toàn bộ lịch sử`} onPress={() => setSharingHistory(!sharingHistory)} />
            <Button title="Mời xem vị trí trực tiếp" disabled={!recipient || busy} onPress={() => action(async () => { await commands([{ type: "invite", viewerId: recipient.id, live: true, history: sharingHistory, liveJourneyIds: sharingTrip && ownActive ? [ownActive.id] : [], durationMinutes: duration }]); setNotice("Đã gửi lời mời. Người nhận cần chấp nhận trên Web hoặc Mobile."); })} />
            <Button secondary title={selectedTrip ? "Chia sẻ hành trình đã chọn" : "Chia sẻ toàn bộ lịch sử"} disabled={!recipient || busy || (selectedTrip && selected?.ownerId !== actor)} onPress={() => action(async () => { await commands([{ type: "invite", kind: "history", viewerId: recipient.id, journeyIds: selectedTrip ? [selectedTrip] : undefined, durationMinutes: duration }]); setNotice("Đã gửi lời mời lịch sử."); })} />
            <Text style={styles.hint}>Toàn bộ lịch sử bao gồm cả các chuyến hoàn thành sau này trong thời hạn quyền.</Text>
          </Card>
          {data.grants.map((g) => {
            const outgoing = g.ownerId === actor, person = data.users.find((u) => u.id === (outgoing ? g.viewerId : g.ownerId));
            const expired = g.expiresAt <= now;
            return <Card key={g.id} title={`${outgoing ? "Bạn chia sẻ với" : "Từ"} ${person?.name || "Người dùng"}`}><Text>{g.status === "revoked" ? "Đã thu hồi / từ chối" : expired ? "Hết hạn" : g.status === "pending" ? "Chờ chấp nhận" : "Đang có hiệu lực"}</Text><Text style={styles.muted}>{g.live ? "Vị trí " : ""}{g.history ? "Lịch sử " : ""}· Hết hạn {day(g.expiresAt)}</Text>{!outgoing && g.status === "pending" && !expired && <><Button disabled={busy} title="Chấp nhận" onPress={() => action(() => commands([{ type: "grant", id: g.id, patch: { status: "accepted" } }]))} /><Button secondary disabled={busy} title="Từ chối" onPress={() => action(() => commands([{ type: "grant", id: g.id, patch: { status: "revoked" } }]))} /></>}{outgoing && g.status !== "revoked" && <Button secondary disabled={busy} title="Thu hồi" onPress={() => action(() => commands([{ type: "grant", id: g.id, patch: { status: "revoked" } }]))} />}</Card>;
          })}
        </>}
        {tab === "alerts" && <>
          <Card title="SOS thử nghiệm"><Text style={styles.muted}>Gửi sự kiện tới người bạn đã chia sẻ và họ đã chấp nhận. Không gọi cứu hộ/SMS; người nhận xem thông báo trong ứng dụng.</Text>{data.grants.filter((g) => g.ownerId === actor && g.status === "accepted" && g.expiresAt > now && (g.live || g.history)).map((g) => <Button key={g.id} danger disabled={busy} title={`Gửi SOS tới ${data.users.find((u) => u.id === g.viewerId)?.name}`} onPress={() => Alert.alert("Gửi SOS thử nghiệm?", "Chỉ báo đã gửi sau khi máy chủ xác nhận lưu. Không khẳng định người nhận đã đọc.", [{ text: "Hủy", style: "cancel" }, { text: "Gửi", onPress: () => action(async () => { await commands([{ type: "sos", viewerId: g.viewerId, ...(last ? { location: { lat: last.lat, lng: last.lng, timestamp: last.timestamp } } : {}) }]); setNotice("Máy chủ đã lưu SOS cho người nhận. Chưa xác nhận người nhận đã đọc."); }) }])} />)}</Card>
          {data.notifications.map((n) => <Card key={n.id} title={n.title}><Text style={styles.body}>{n.body}</Text><Text style={styles.muted}>{day(n.createdAt)} · {n.read ? "Đã đọc" : "Chưa đọc"}{n.resolved ? " · Đã xử lý" : ""}</Text>{!n.read && <Button secondary title="Đánh dấu đã đọc" disabled={busy} onPress={() => action(() => commands([{ type: "notification", id: n.id, read: true, resolved: n.resolved }]))} />}{["sos", "stale"].includes(n.type) && !n.resolved && <Button secondary disabled={busy} title="Đã xử lý" onPress={() => action(() => commands([{ type: "notification", id: n.id, read: true, resolved: true }]))} />}</Card>)}
        </>}
        {tab === "settings" && <Card title="Tài khoản và quyền riêng tư"><Text>{me?.name}</Text><Text style={styles.muted}>{me?.email}</Text><Text style={styles.hint}>{baseURL}</Text><Button secondary disabled={busy} title={me?.pauseLive ? "Bật lại chia sẻ trực tiếp" : "Tạm dừng chia sẻ trực tiếp"} onPress={() => action(() => commands([{ type: "profile", pauseLive: !me?.pauseLive }]))} /><Text style={styles.hint}>Tạm dừng chia sẻ không dừng việc ghi GPS. Chỉ bạn xem dữ liệu của mình; người khác cần quyền còn hiệu lực.</Text><Button secondary disabled={busy} title="Đồng bộ ngay" onPress={() => action(() => sync(true))} /><Button secondary disabled={busy} title="Đăng xuất" onPress={() => action(async () => { if (recorder.current.hasUnfinishedTrip()) throw new Error("Hãy kết thúc và đồng bộ chuyến trước khi đăng xuất để giữ an toàn dữ liệu GPS."); stopGPS(); await logout(); session.current++; recorder.current = null; setBuffer(null); setData(null); setPassword(""); setRecipient(null); })} /></Card>}
      </ScrollView>
    </>}
  </SafeAreaView></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f5f6f2" }, header: { paddingHorizontal: 20, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "white", borderBottomWidth: 1, borderColor: "#e6eae3" },
  brand: { fontSize: 25, fontWeight: "800", color: "#116d5a" }, muted: { color: "#6b7d72", fontSize: 12, lineHeight: 19 }, content: { padding: 16, gap: 14, paddingBottom: 40 }, card: { padding: 18, borderRadius: 16, backgroundColor: "white", borderWidth: 1, borderColor: "#e6eae3", gap: 10 }, cardTitle: { fontSize: 18, fontWeight: "700", color: "#243b34" }, field: { marginTop: 8, gap: 7 }, label: { fontSize: 12, fontWeight: "600", color: "#526b5d" }, input: { borderWidth: 1, borderColor: "#dfe5dd", borderRadius: 10, padding: 12, fontSize: 15, color: "#243b34", backgroundColor: "#fff" }, button: { backgroundColor: "#116d5a", paddingVertical: 13, paddingHorizontal: 14, borderRadius: 10, alignItems: "center", marginTop: 4 }, buttonText: { color: "white", fontWeight: "700", fontSize: 13 }, secondary: { backgroundColor: "#edf3e7", borderColor: "#dce7ce", borderWidth: 1 }, secondaryText: { color: "#155344" }, danger: { backgroundColor: "#a54432" }, disabled: { opacity: 0.45 }, notice: { padding: 14, backgroundColor: "#fff3da", color: "#785b2f", fontSize: 12, lineHeight: 19, borderRadius: 12 }, hint: { color: "#788b7f", fontSize: 11, lineHeight: 18 }, body: { color: "#344c3e", fontSize: 13, lineHeight: 21 }, center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }, tabs: { maxHeight: 58, backgroundColor: "white" }, tabContent: { gap: 8, alignItems: "center", paddingHorizontal: 14 }, tab: { padding: 11, borderRadius: 9 }, activeTab: { backgroundColor: "#e5efdb" }, tabText: { color: "#718076", fontSize: 12 }, activeTabText: { color: "#116d5a", fontWeight: "700", fontSize: 12 }, phase: { fontSize: 24, fontWeight: "700", color: "#116d5a" }, row: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, mapFrame: { height: 290, borderRadius: 14, overflow: "hidden", backgroundColor: "#e1e8db" }, map: { flex: 1 },
});
