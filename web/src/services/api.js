export async function request(path, { method = "GET", body } = {}) {
  const firebaseMode = sessionStorage.getItem("journeylink.mode") === "firebase";
  const authHeader = firebaseMode ? { Authorization: `Bearer ${await (await import("./firebase.js")).firebaseToken()}` } : {};
  let response;
  try {
    response = await fetch(`/api${firebaseMode ? "/firebase" : ""}${path}`, {
      method, credentials: "same-origin", cache: "no-store",
      headers: { ...authHeader, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("Không kết nối được máy chủ. Kiểm tra kết nối và thử lại.");
  }
  const result = await response.json().catch(() => ({ error: "Máy chủ chưa sẵn sàng. Hãy chạy npm run server." }));
  if (!response.ok) throw Object.assign(new Error(result.error || "Thao tác thất bại."), { status: response.status, code: result.code });
  return result;
}

// Translate existing UI edits into narrow commands. The server independently
// checks actor, ownership, scope, expiry and revision for every command.
export function commandsFor(previous, next, now = Date.now()) {
  const commands = [];
  const actor = previous.activeUserId;
  if (next.activeUserId !== actor) throw new Error("Không thể đổi sang tài khoản khác. Hãy đăng xuất để đăng nhập.");
  const before = previous.users.find((u) => u.id === actor);
  const after = next.users.find((u) => u.id === actor);
  if (before.name !== after.name || before.pauseLive !== after.pauseLive)
    commands.push({ type: "profile", ...(before.name !== after.name ? { name: after.name } : {}), ...(before.pauseLive !== after.pauseLive ? { pauseLive: after.pauseLive } : {}) });
  for (const grant of next.grants) {
    const old = previous.grants.find((g) => g.id === grant.id);
    if (!old) {
      const durationMinutes = Math.round((grant.expiresAt - now) / 60000);
      commands.push({ type: "invite", kind: grant.kind, viewerId: grant.viewerId, journeyIds: grant.journeyIds, live: grant.live, history: grant.history, liveJourneyIds: grant.liveJourneyIds, durationMinutes });
    } else {
      const patch = Object.fromEntries(["status", "live", "history", "liveJourneyIds"].filter((key) => JSON.stringify(old[key]) !== JSON.stringify(grant[key])).map((key) => [key, grant[key]]));
      if (Object.keys(patch).length) commands.push({ type: "grant", id: grant.id, patch });
    }
  }
  for (const notice of next.notifications) {
    const old = previous.notifications.find((n) => n.id === notice.id);
    if (!old && notice.type === "sos") commands.push({ type: "sos" });
    else if (old && (old.read !== notice.read || old.resolved !== notice.resolved))
      commands.push({ type: "notification", id: notice.id, read: notice.read, resolved: notice.resolved });
  }
  return commands;
}
