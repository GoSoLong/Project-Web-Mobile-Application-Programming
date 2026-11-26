import { test } from "node:test";
import assert from "node:assert/strict";
import { RecorderOutbox } from "../src/outbox.js";
const makeStorage = () => {
  const values = new Map();
  return { values, getItem: async (k) => values.get(k) ?? null, setItem: async (k, v) => { values.set(k, v); } };
};
const point = (timestamp) => ({ lat: 21 + timestamp / 1e8, lng: 105, timestamp, accuracy: 10 });
function create(storage, send, uid = "person1") {
  let i = 0;
  return new RecorderOutbox({ storage, send, uid, id: () => `request-${Date.now()}-${i++}` });
}
const trip = { id: "trip-1", points: [point(1000)] };

test("offline points, pause/resume and finish are persisted and replayed in order", async () => {
  const storage = makeStorage(), sent = []; let online = false;
  const box = create(storage, async (commands) => { if (!online) throw new Error("offline"); sent.push(commands[0]); });
  await box.load(); await box.attach(trip);
  await box.point(point(2000)); await box.pause();
  await box.point(point(3000)); // paused: never acquire a fake route segment
  await box.resume(); await box.point(point(4000)); await box.finish();
  await assert.rejects(box.flush(), /offline/);
  assert.equal(box.state.phase, "ending"); assert.equal(box.state.events.length, 5);
  assert.equal(JSON.parse(await storage.getItem(box.key)).events.length, 5);
  online = true; await box.flush();
  assert.deepEqual(sent.map((s) => s.type), ["journey-points", "journey-pause", "journey-resume", "journey-points", "journey-finish"]);
  assert.equal(sent[3].points[0].timestamp, 4000);
  assert.equal(box.state.phase, "idle"); assert.equal(box.state.tripId, null);
});

test("lost acknowledgement retries the exact sealed payload and requestId after restart", async () => {
  const storage = makeStorage(), attempts = [];
  const box = create(storage, async (commands, id) => { attempts.push({ commands, id }); throw new Error("response lost"); });
  await box.load(); await box.attach(trip); await box.point(point(2000));
  await assert.rejects(box.flush());
  const recovered = create(storage, async (commands, id) => { attempts.push({ commands, id }); });
  await recovered.load();
  assert.equal(recovered.state.phase, "paused");
  await recovered.resume(); await recovered.point(point(3000)); await recovered.flush();
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal(recovered.state.events.length, 0);
});

test("storage failure keeps the last committed recorder state", async () => {
  const storage = makeStorage(), box = create(storage, async () => {});
  await box.load(); await box.attach(trip);
  const original = storage.setItem;
  storage.setItem = async () => { throw new Error("storage full"); };
  await assert.rejects(box.point(point(2000)), /storage full/);
  assert.equal(box.state.lastTimestamp, 1000); assert.equal(box.state.events.length, 0);
  storage.setItem = original; await box.point(point(2000));
  assert.equal(box.state.lastTimestamp, 2000);
});

test("concurrent samples and an inflight send cannot overwrite or drop points", async () => {
  const storage = makeStorage(); let release, started;
  const sending = new Promise((resolve) => { started = resolve; });
  const wait = new Promise((resolve) => { release = resolve; });
  const sent = [];
  const box = create(storage, async (commands) => { sent.push(commands[0]); if (sent.length === 1) { started(); await wait; } });
  await box.load(); await box.attach(trip); await box.point(point(2000));
  const flush = box.flush(); await sending;
  await Promise.all(Array.from({ length: 30 }, (_, i) => box.point(point(3000 + i))));
  release(); await flush;
  assert.equal(sent.reduce((n, s) => n + s.points.length, 0), 31);
  assert.equal(box.state.events.length, 0);
});

test("account buffers are isolated and invalid or duplicate points are ignored", async () => {
  const storage = makeStorage(), first = create(storage, async () => {});
  await first.load(); await first.attach(trip);
  await first.point({ ...point(2000), lat: 200 }); await first.point(point(1000));
  assert.equal(first.state.events.length, 0);
  await assert.rejects(first.finish(), /hai mẫu/);
  const second = create(storage, async () => {}, "person2"); await second.load();
  assert.equal(second.state.tripId, null);
  await first.point(point(2000)); await first.flush();
  const restored = create(storage, async () => {}); await restored.load();
  assert.equal(restored.state.phase, "paused"); assert.equal(restored.state.events.at(-1).command.type, "journey-pause");
});
