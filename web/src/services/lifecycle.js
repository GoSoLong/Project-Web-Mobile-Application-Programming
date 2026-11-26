import { hasAccess, liveSnapshot } from "../domain.js";

// Only the bundled simulator can infer arrival from its planned route.
// Device traces must be explicitly finished by their recording source.
export function advanceJourneys(state, now) {
  const completed = state.journeys.filter((j) =>
    j.source === "simulated" && j.status === "moving" &&
    liveSnapshot(j, now, state.seededAt)?.status === "arrived",
  );
  if (!completed.length) return state;
  const ids = new Set(completed.map((j) => j.id));
  const notices = [];
  const journeys = state.journeys.map((j) => {
    if (!ids.has(j.id)) return j;
    const duration = j.points.at(-1).timestamp - j.points[0].timestamp;
    // Align legacy fixtures with the same wall clock used by live playback.
    const startedAt = state.seededAt - duration * 0.25;
    const offset = startedAt - j.points[0].timestamp;
    const endedAt = startedAt + duration;
    const owner = state.users.find((u) => u.id === j.ownerId);
    const recipients = state.users.filter((u) =>
      u.id === j.ownerId ||
      (hasAccess(state, u.id, j.ownerId, "live", endedAt) &&
       hasAccess(state, u.id, j.ownerId, "live", now)),
    );
    for (const recipient of recipients) {
      const id = `arrival:${j.id}:${recipient.id}`;
      if (state.notifications.some((n) => n.id === id)) continue;
      notices.push({
        id, recipientId: recipient.id, ownerId: j.ownerId,
        type: "arrival", title: `${owner.name} đã hoàn thành hành trình`,
        // No destination/title is disclosed to location-only recipients.
        body: "Chuyến mô phỏng đã kết thúc. Lịch sử và phát lại chỉ khả dụng khi có quyền xem lịch sử.",
        createdAt: endedAt, read: false, resolved: false,
      });
    }
    return {
      ...j, status: "completed", startedAt, endedAt,
      points: j.points.map((p) => ({ ...p, timestamp: p.timestamp + offset })),
    };
  });
  return { ...state, journeys, notifications: [...notices, ...state.notifications] };
}
