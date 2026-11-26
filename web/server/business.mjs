import { randomUUID } from "node:crypto";
import { hasAccess, liveView } from "../src/domain.js";
import { addHistoryShare } from "../src/services/historySharing.js";
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const assert = (condition, message, status = 400) => { if (!condition) fail(status, message); };
const safeUser = (u) => ({ ...u });

export function projectState(state, actor, now = Date.now()) {
    const related = state.grants.filter((g) => g.ownerId === actor || g.viewerId === actor);
    const contacts = new Set([actor, ...related.flatMap((g) => [g.ownerId, g.viewerId])]);
    const journeys = state.journeys.flatMap((j) => {
      if (j.status === "completed") return hasAccess(state, actor, j.ownerId, "history", now, j.id) ? [j] : [];
      if (j.ownerId === actor) return [j];
      const view = liveView(state, actor, j, now);
      if (!view) return [];
      // A location grant must never receive the recorded route or destination.
      const { points, ...snapshot } = view;
      return [{ ...snapshot, points: view.sharingJourney ? view.trail : [], serverSnapshot: true }];
    });
    return { ...state, activeUserId: actor, users: state.users.filter((u) => contacts.has(u.id)).map(safeUser), journeys, grants: related, notifications: state.notifications.filter((n) => n.recipientId === actor) };
  }

export function applyCommand(state, actor, command, now = Date.now()) {
    const me = state.users.find((u) => u.id === actor);
    assert(command && typeof command.type === "string", "Thao tác không hợp lệ.");
    if (command.type === "profile") {
      assert(command.name !== undefined || command.pauseLive !== undefined, "Chưa có thay đổi hồ sơ.");
      if (command.name !== undefined) {
        assert(typeof command.name === "string" && command.name.trim().length > 0 && command.name.trim().length <= 80, "Tên không hợp lệ.");
        me.name = command.name.trim();
      }
      if (command.pauseLive !== undefined) {
        assert(typeof command.pauseLive === "boolean", "Trạng thái chia sẻ không hợp lệ.");
        me.pauseLive = command.pauseLive;
      }
    } else if (command.type === "invite") {
      const { viewerId, durationMinutes, journeyIds, live, history, liveJourneyIds = [] } = command;
      assert(state.users.some((u) => u.id === viewerId) && viewerId !== actor, "Người nhận không hợp lệ.");
      if (command.kind === "history") {
        let next;
        try { next = addHistoryShare(state, actor, viewerId, journeyIds ?? null, durationMinutes, now, randomUUID(), randomUUID()); }
        catch (e) { fail(400, e.message); }
        state.grants = next.grants; state.notifications = next.notifications;
      } else {
        assert([15, 60, 1440].includes(durationMinutes), "Thời hạn không hợp lệ.");
        assert(typeof live === "boolean" && typeof history === "boolean" && (live || history), "Chọn ít nhất một quyền.");
        assert(Array.isArray(liveJourneyIds) && liveJourneyIds.length <= 1 && (live || !liveJourneyIds.length), "Phạm vi trực tiếp không hợp lệ.");
        assert(liveJourneyIds.every((id) => state.journeys.some((j) => j.id === id && j.ownerId === actor && j.status !== "completed")), "Chỉ chia sẻ chuyến đang diễn ra của bạn.");
        assert(!state.grants.some((g) => g.ownerId === actor && g.viewerId === viewerId && g.kind !== "history" && g.status !== "revoked" && g.expiresAt > now), "Đã có quyền hoặc lời mời còn hạn.", 409);
        state.grants.push({ id: randomUUID(), ownerId: actor, viewerId, live, history, liveJourneyIds, status: "pending", expiresAt: now + durationMinutes * 60000 });
        state.notifications.unshift({ id: randomUUID(), recipientId: viewerId, ownerId: actor, type: "sharing", title: `${me.name} mời bạn theo dõi`, body: "Mở Vòng kết nối để chấp nhận hoặc từ chối.", createdAt: now, read: false, resolved: false });
      }
    } else if (command.type === "grant") {
      const g = state.grants.find((g) => g.id === command.id);
      assert(g, "Không tìm thấy quyền.", 404);
      const patch = command.patch;
      assert(patch && Object.keys(patch).every((k) => ["status", "live", "history", "liveJourneyIds"].includes(k)), "Không được sửa trường quyền này.");
      if (actor === g.ownerId) {
        assert(g.status !== "revoked" && (g.expiresAt > now || (Object.keys(patch).length === 1 && patch.status === "revoked")), "Quyền không còn hiệu lực.", 409);
        assert(patch.status === undefined || patch.status === "revoked", "Chủ sở hữu không được tự chấp nhận.", 403);
        if (g.kind === "history" || g.journeyIds) assert(Object.keys(patch).every((k) => k === "status"), "Hãy tạo lời mời mới để đổi phạm vi lịch sử.");
        if (patch.live !== undefined) assert(typeof patch.live === "boolean", "Quyền live không hợp lệ.");
        if (patch.history !== undefined) assert(typeof patch.history === "boolean", "Quyền history không hợp lệ.");
        if (patch.liveJourneyIds !== undefined) {
          const ids = patch.liveJourneyIds;
          assert(Array.isArray(ids) && ids.length <= 1 && ids.every((id) => state.journeys.some((j) => j.id === id && j.ownerId === actor && j.status !== "completed")), "Phạm vi chuyến không hợp lệ.");
        }
        Object.assign(g, patch);
        if (!g.live) g.liveJourneyIds = [];
      } else {
        assert(actor === g.viewerId && g.status === "pending" && g.expiresAt > now, "Không có quyền thay đổi lời mời.", 403);
        assert(Object.keys(patch).length === 1 && ["accepted", "revoked"].includes(patch.status), "Người nhận chỉ được chấp nhận hoặc từ chối.", 403);
        g.status = patch.status;
      }
    } else if (command.type === "notification") {
      const n = state.notifications.find((n) => n.id === command.id && n.recipientId === actor);
      assert(n, "Không tìm thấy thông báo.", 404);
      assert(typeof command.read === "boolean" && typeof command.resolved === "boolean", "Trạng thái thông báo không hợp lệ.");
      n.read = command.read; n.resolved = command.resolved;
    } else if (command.type === "sos") {
      const recipients = [actor];
      if (command.viewerId) {
        assert(command.viewerId !== actor && state.grants.some((g) => g.ownerId === actor && g.viewerId === command.viewerId && g.status === "accepted" && g.expiresAt > now && (g.live || g.history)), "Chọn người nhận đã chấp nhận kết nối còn hiệu lực.");
        recipients.push(command.viewerId);
      }
      const location = command.location;
      if (location) assert(Number.isFinite(location.lat) && Math.abs(location.lat) <= 90 && Number.isFinite(location.lng) && Math.abs(location.lng) <= 180 && Number.isFinite(location.timestamp) && location.timestamp <= now + 30000, "Vị trí SOS không hợp lệ.");
      for (const recipientId of recipients) state.notifications.unshift({ id: randomUUID(), recipientId, ownerId: actor, type: "sos", title: `${me.name}: SOS thử nghiệm`, body: `Sự kiện thử nghiệm nội bộ; không gửi SMS hoặc gọi cứu hộ.${location ? ` GPS cuối: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)} (${new Date(location.timestamp).toISOString()}).` : " Chưa có vị trí GPS."}`, createdAt: now, read: false, resolved: false });
    } else if (command.type === "journey-start") {
      assert(!state.journeys.some((j) => j.ownerId === actor && j.status !== "completed"), "Bạn đang có chuyến chưa kết thúc.", 409);
      const title = typeof command.title === "string" ? command.title.trim() : "";
      assert(title.length > 0 && title.length <= 120, "Tên hành trình không hợp lệ.");
      const p = command.point;
      if (p !== undefined) assert(p && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 && Number.isFinite(p.timestamp) && p.timestamp >= now - 60000 && p.timestamp <= now + 30000 && Number.isFinite(p.accuracy) && p.accuracy >= 0 && p.accuracy <= 1000, "Mẫu GPS bắt đầu không hợp lệ.");
      state.journeys.push({ id: randomUUID(), ownerId: actor, title, from: "Vị trí bắt đầu", to: "Chưa kết thúc", startedAt: p?.timestamp ?? now, status: "stopped", source: "device", points: p ? [{ lat: p.lat, lng: p.lng, timestamp: p.timestamp, accuracy: p.accuracy }] : [], stops: [], ...(p ? { lastReceivedAt: now } : {}) });
    } else if (["journey-pause", "journey-resume"].includes(command.type)) {
      const j = state.journeys.find((j) => j.id === command.id && j.ownerId === actor);
      assert(j, "Không tìm thấy hành trình.", 404);
      assert(j.status !== "completed", "Hành trình đã kết thúc.", 409);
      if (command.type === "journey-pause") {
        j.recordingPaused = true; j.status = "stopped";
      } else if (j.recordingPaused) {
        j.recordingPaused = false; j.recordingSegment = (j.recordingSegment ?? 0) + 1;
      }
    } else if (command.type === "journey-points") {
      const j = state.journeys.find((j) => j.id === command.id && j.ownerId === actor);
      assert(j, "Không tìm thấy hành trình.", 404);
      assert(j.status !== "completed", "Hành trình đã kết thúc.", 409);
      assert(!j.recordingPaused, "Hành trình đang tạm dừng ghi.", 409);
      assert(Array.isArray(command.points) && command.points.length > 0 && command.points.length <= 500, "Batch GPS không hợp lệ.");
      let last = j.points.at(-1)?.timestamp ?? j.startedAt - 1;
      for (const p of command.points) {
        assert(p && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 && Number.isFinite(p.timestamp) && p.timestamp <= now + 30000 && p.timestamp >= j.startedAt && Number.isFinite(p.accuracy) && p.accuracy >= 0 && p.accuracy <= 1000, "Tọa độ, thời gian hoặc độ chính xác GPS không hợp lệ.");
        if (p.timestamp <= last) {
          assert(j.points.some((old) => old.timestamp === p.timestamp && old.lat === p.lat && old.lng === p.lng && old.accuracy === p.accuracy), "Mẫu GPS trùng thời gian nhưng khác dữ liệu.");
          continue;
        }
        j.points.push({ lat: p.lat, lng: p.lng, timestamp: p.timestamp, accuracy: p.accuracy, segment: j.recordingSegment ?? 0 }); last = p.timestamp;
      }
      j.lastReceivedAt = now;
      j.status = "moving";
    } else if (command.type === "journey-finish") {
      const j = state.journeys.find((j) => j.id === command.id && j.ownerId === actor);
      assert(j, "Không tìm thấy hành trình.", 404);
      assert(j.status !== "completed" && j.points.length >= 2, "Cần ít nhất hai mẫu GPS để kết thúc chuyến.", 409);
      j.status = "completed"; j.startedAt = j.points[0].timestamp; j.endedAt = j.points.at(-1).timestamp; j.to = "Vị trí kết thúc";
      const recipients = state.users.filter((u) => u.id === actor || hasAccess(state, u.id, actor, "live", now));
      for (const u of recipients) state.notifications.unshift({ id: `arrival:${j.id}:${u.id}`, recipientId: u.id, ownerId: actor, type: "arrival", title: `${me.name} đã hoàn thành hành trình`, body: "Chuyến đi đã kết thúc. Quyền lịch sử được kiểm tra riêng.", createdAt: now, read: false, resolved: false });
    } else fail(400, "Thao tác chưa được hỗ trợ.");
  }
