import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.mjs";

async function running(database, clock) {
  const app = createApp({ database, clock });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${app.server.address().port}`;
  return { app, url, stop: async () => { await new Promise((resolve) => app.server.close(resolve)); app.close(); } };
}
function client(url) {
  let cookie = "";
  return async (path, body, method = body === undefined ? "GET" : "POST", headers = {}) => {
    const response = await fetch(url + "/api" + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (response.headers.has("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
    return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie") };
  };
}
const register = async (call, name) => {
  const result = await call("/auth/register", { name, email: `${name}@example.test`, password: "a strong password 123" });
  assert.equal(result.status, 201);
  assert.match(result.cookie, /HttpOnly/); assert.match(result.cookie, /SameSite=Strict/);
  assert.ok(!JSON.stringify(result.data).includes("password"));
  return result.data.activeUserId;
};
async function command(call, commands) {
  const { data } = await call("/state");
  return call("/commands", { revision: data.revision, commands });
}
async function record(call, title = "Private trip") {
  let result = await command(call, [{ type: "journey-start", title }]);
  assert.equal(result.status, 200);
  const trip = result.data.journeys.find((j) => j.status !== "completed");
  result = await command(call, [{ type: "journey-points", id: trip.id, points: [
    { lat: 21, lng: 105, timestamp: trip.startedAt, accuracy: 10 },
    { lat: 21.0001, lng: 105.0001, timestamp: trip.startedAt + 1, accuracy: 10 },
  ] }]);
  assert.equal(result.status, 200);
  return trip.id;
}

test("server authenticates sessions, enforces directional scope, revocation and export", async () => {
  const server = await running();
  try {
    const owner = client(server.url), viewer = client(server.url), outsider = client(server.url);
    assert.equal((await owner("/state")).status, 401);
    const ownerId = await register(owner, "owner");
    const viewerId = await register(viewer, "viewer");
    await register(outsider, "outsider");
    const tripId = await record(owner);
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    assert.equal((await viewer(`/journeys/${tripId}/export`)).status, 403);
    let result = await command(owner, [{ type: "invite", viewerId, live: true, history: false, durationMinutes: 15 }]);
    assert.equal(result.status, 200);
    const grantId = result.data.grants[0].id;
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    assert.equal((await command(outsider, [{ type: "grant", id: grantId, patch: { status: "accepted" } }])).status, 403);
    assert.equal((await command(owner, [{ type: "grant", id: grantId, patch: { status: "accepted" } }])).status, 403);
    assert.equal((await command(viewer, [{ type: "grant", id: grantId, patch: { status: "accepted" } }])).status, 200);
    let location = (await viewer("/state")).data.journeys[0];
    assert.ok(location.point); assert.equal(location.sharingJourney, false);
    for (const key of ["title", "from", "to", "trail", "stops"]) assert.equal(location[key], undefined);
    assert.deepEqual(location.points, []);
    assert.equal((await command(viewer, [{ type: "grant", id: grantId, patch: { history: true } }])).status, 403);
    assert.equal((await command(owner, [{ type: "grant", id: grantId, patch: { liveJourneyIds: [tripId] } }])).status, 200);
    location = (await viewer("/state")).data.journeys[0];
    assert.equal(location.sharingJourney, true); assert.ok(location.trail.length);
    assert.equal((await command(owner, [{ type: "profile", name: "owner", pauseLive: true }])).status, 200);
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    await command(owner, [{ type: "profile", name: "owner", pauseLive: false }]);
    const last = (await owner("/state")).data.journeys[0].points.at(-1);
    const retry = await command(owner, [{ type: "journey-points", id: tripId, points: [last] }]);
    assert.equal(retry.status, 200, "resending an acknowledged GPS point is idempotent");
    assert.equal(retry.data.journeys[0].points.length, 2);
    assert.equal((await command(owner, [{ type: "journey-points", id: tripId, points: [{ ...last, lng: last.lng + 0.001 }] }])).status, 400);
    assert.equal((await command(owner, [{ type: "journey-points", id: tripId, points: [{ ...last, lat: 200 }] }])).status, 400);
    assert.equal((await command(viewer, [{ type: "journey-finish", id: tripId }])).status, 404);
    assert.equal((await command(owner, [{ type: "journey-finish", id: tripId }])).status, 200);
    assert.equal((await viewer("/state")).data.journeys.length, 0, "live grant does not grant history after finish");
    result = await command(owner, [{ type: "invite", kind: "history", viewerId, journeyIds: [tripId], durationMinutes: 60 }]);
    assert.equal(result.status, 200);
    const historyId = result.data.grants.find((g) => g.kind === "history").id;
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    await command(viewer, [{ type: "grant", id: historyId, patch: { status: "accepted" } }]);
    assert.equal((await viewer(`/journeys/${tripId}/export`)).status, 200);
    assert.equal((await outsider("/state")).data.journeys.length, 0);
    await command(owner, [{ type: "grant", id: historyId, patch: { status: "revoked" } }]);
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    assert.equal((await viewer(`/journeys/${tripId}/export`)).status, 403);
    // Even a malicious supplied actor cannot create a grant in somebody else's name.
    result = await command(viewer, [{ type: "invite", ownerId, viewerId: ownerId, live: true, history: false, durationMinutes: 15 }]);
    assert.equal(result.status, 200);
    assert.equal(result.data.grants.at(-1).ownerId, viewerId);
    const { data: snapshot } = await owner("/state");
    assert.equal((await owner("/commands", { revision: snapshot.revision - 1, commands: [{ type: "profile", name: "lost", pauseLive: false }] })).status, 409);
    assert.equal((await command(owner, [{ type: "profile", name: "rollback", pauseLive: false }, { type: "invalid" }])).status, 400);
    assert.equal((await owner("/state")).data.users.find((u) => u.id === ownerId).name, "owner");
    assert.equal((await owner("/commands", {}, "POST", { Origin: "https://evil.test" })).status, 403);
    await owner("/auth/logout", {});
    assert.equal((await owner("/state")).status, 401);
    assert.equal((await owner("/auth/login", { email: "owner@example.test", password: "wrong password" })).status, 401);
    assert.equal((await owner("/auth/login", { email: "owner@example.test", password: "a strong password 123" })).status, 200);
  } finally { await server.stop(); }
});

test("server expires grants on the boundary and rejects expired acceptance and sessions", async () => {
  let time = Date.now();
  const server = await running(undefined, () => time);
  try {
    const owner = client(server.url), viewer = client(server.url);
    await register(owner, "expiry-owner"); const viewerId = await register(viewer, "expiry-viewer");
    const id = await record(owner);
    await command(owner, [{ type: "journey-finish", id }]);
    let result = await command(owner, [{ type: "invite", kind: "history", viewerId, durationMinutes: 15 }]);
    const grant = result.data.grants[0];
    await command(viewer, [{ type: "grant", id: grant.id, patch: { status: "accepted" } }]);
    time = grant.expiresAt - 1;
    assert.equal((await viewer(`/journeys/${id}/export`)).status, 200);
    time++;
    assert.equal((await viewer(`/journeys/${id}/export`)).status, 403);
    assert.equal((await viewer("/state")).data.journeys.length, 0);
    result = await command(owner, [{ type: "invite", kind: "history", viewerId, durationMinutes: 15 }]);
    const pending = result.data.grants.at(-1);
    time = pending.expiresAt;
    assert.equal((await command(viewer, [{ type: "grant", id: pending.id, patch: { status: "accepted" } }])).status, 403);
    time += 604800001;
    assert.equal((await viewer("/state")).status, 401);
  } finally { await server.stop(); }
});

test("SQLite persists accounts and trips across server restarts and whole history includes new trips", async () => {
  const directory = await mkdtemp(join(tmpdir(), "journeylink-test-"));
  const database = join(directory, "test.sqlite");
  let server = await running(database);
  try {
    let owner = client(server.url), viewer = client(server.url);
    const ownerId = await register(owner, "alice"), viewerId = await register(viewer, "bob");
    let result = await command(owner, [{ type: "invite", kind: "history", viewerId, durationMinutes: 15 }]);
    assert.equal(result.status, 200);
    await command(viewer, [{ type: "grant", id: result.data.grants[0].id, patch: { status: "accepted" } }]);
    const id = await record(owner);
    await command(owner, [{ type: "journey-finish", id }]);
    assert.equal((await viewer("/state")).data.journeys[0].id, id);
    await server.stop(); server = await running(database);
    owner = client(server.url); viewer = client(server.url);
    assert.equal((await owner("/auth/login", { email: "alice@example.test", password: "a strong password 123" })).data.activeUserId, ownerId);
    await viewer("/auth/login", { email: "bob@example.test", password: "a strong password 123" });
    assert.equal((await viewer(`/journeys/${id}/export`)).status, 200);
  } finally { await server.stop(); await rm(directory, { recursive: true, force: true }); }
});
