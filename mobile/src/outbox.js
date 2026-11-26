const clone = (value) => JSON.parse(JSON.stringify(value));

// Platform-independent durable recorder. Storage and network are injected so
// recovery, acknowledgements and offline ordering can be tested without GPS.
export class RecorderOutbox {
  constructor({ storage, uid, namespace = "default", send, id, onChange = () => {} }) {
    this.storage = storage; this.uid = uid; this.send = send; this.id = id;
    this.key = `journeylink.recorder.v1.${encodeURIComponent(namespace)}.${uid}`;
    this.onChange = onChange;
    this.state = { tripId: null, phase: "idle", lastTimestamp: 0, lastPoint: null, events: [], pointsSaved: 0 };
    this.chain = Promise.resolve(); this.flushing = false;
  }
  async load() {
    const raw = await this.storage.getItem(this.key);
    if (raw) {
      const s = JSON.parse(raw);
      if (!s || !["idle", "recording", "paused", "ending"].includes(s.phase) || !Array.isArray(s.events)) throw new Error("Bộ đệm hành trình không hợp lệ; không tự xóa điểm GPS.");
      this.state = s;
      // Never silently restart location acquisition after a process restart.
      if (s.phase === "recording") {
        await this.mutate((next) => {
          next.phase = "paused";
          next.events.push({ requestId: this.id(), command: { type: "journey-pause", id: next.tripId } });
        });
      }
    }
    this.emit(); return this.state;
  }
  emit() { this.onChange(clone(this.state)); }
  mutate(fn) {
    const task = this.chain.then(async () => {
      const next = clone(this.state);
      fn(next);
      await this.storage.setItem(this.key, JSON.stringify(next));
      this.state = next; this.emit(); return next;
    });
    this.chain = task.catch(() => {});
    return task;
  }
  async attach(trip) {
    return this.mutate((s) => {
      if (s.tripId && s.tripId !== trip.id) throw new Error("Còn hành trình chưa đồng bộ.");
      s.tripId = trip.id; s.phase = "recording";
      s.lastTimestamp = trip.points.at(-1)?.timestamp ?? 0;
      s.lastPoint = trip.points.at(-1) ?? null; s.pointsSaved = trip.points.length;
    });
  }
  async point(p) {
    return this.mutate((s) => {
      if (s.phase !== "recording" || p.timestamp <= s.lastTimestamp) return;
      if (![p.lat, p.lng, p.timestamp, p.accuracy].every(Number.isFinite) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180 || p.accuracy < 0 || p.accuracy > 1000) return;
      const queuedPoints = s.events.reduce((n, e) => n + (e.command.points?.length ?? 0), 0);
      if (queuedPoints >= 10000) throw new Error("Bộ đệm đã có 10.000 điểm. Tạm dừng và đồng bộ trước khi tiếp tục.");
      const tail = s.events.at(-1);
      // Never modify an event once it is being transmitted: retries must have
      // exactly the same requestId and payload, even if its response is lost.
      if (tail?.command.type === "journey-points" && !tail.sealed && tail.command.points.length < 100) tail.command.points.push(p);
      else s.events.push({ requestId: this.id(), command: { type: "journey-points", id: s.tripId, points: [p] } });
      s.lastTimestamp = p.timestamp; s.lastPoint = p;
    });
  }
  pause() { return this.mutate((s) => {
    if (s.phase !== "recording") return;
    s.phase = "paused"; s.events.push({ requestId: this.id(), command: { type: "journey-pause", id: s.tripId } });
  }); }
  resume() { return this.mutate((s) => {
    if (s.phase !== "paused") throw new Error("Chuyến không ở trạng thái tạm dừng.");
    s.phase = "recording"; s.events.push({ requestId: this.id(), command: { type: "journey-resume", id: s.tripId } });
  }); }
  finish() { return this.mutate((s) => {
    if (!["recording", "paused"].includes(s.phase)) return;
    const pending = s.events.reduce((n, e) => n + (e.command.points?.length ?? 0), 0);
    if (s.pointsSaved + pending < 2) throw new Error("Cần ít nhất hai mẫu GPS để kết thúc.");
    s.phase = "ending"; s.events.push({ requestId: this.id(), command: { type: "journey-finish", id: s.tripId } });
  }); }
  async flush() {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (true) {
        await this.chain;
        if (!this.state.events.length) break;
        await this.mutate((s) => { s.events[0].sealed = true; });
        const event = clone(this.state.events[0]);
        await this.send([event.command], event.requestId);
        await this.mutate((s) => {
          if (s.events[0]?.requestId !== event.requestId) throw new Error("Thứ tự hàng đợi thay đổi.");
          s.events.shift(); s.pointsSaved += event.command.points?.length ?? 0;
          if (event.command.type === "journey-finish") { s.tripId = null; s.phase = "idle"; }
        });
      }
    } finally { this.flushing = false; }
  }
  hasUnfinishedTrip() { return Boolean(this.state.tripId || this.state.events.length); }
}
