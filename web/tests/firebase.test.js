import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { createApp } from "../server/app.mjs";
import { createFirebaseService } from "../server/firebase.mjs";
import { initializeTestEnvironment, assertFails } from "@firebase/rules-unit-testing";
import { getDoc, doc, setDoc } from "firebase/firestore";
import { metrics, pointAt } from "../src/domain.js";
import { FIREBASE_ROOT } from "../paths.mjs";
import { resolve } from "node:path";

test("Firebase Auth + Firestore: Mobile GPS reaches Web with grants, durable retries, pause gaps, SOS and revoke", async () => {
  const service = createFirebaseService();
  const app = createApp({ firebaseService: service });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const baseURL = `http://127.0.0.1:${app.server.address().port}`;
  const now = Date.now();
  const gps = (timestamp, lat = 21.0048) => ({ lat, lng: 105.8431, timestamp, accuracy: 10 });
  const call = async (token, path, data) => {
    const response = await fetch(`${baseURL}/api/firebase${path}`, { method: data ? "POST" : "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data ? { "Content-Type": "application/json" } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) });
    return { status: response.status, data: await response.json() };
  };
  const send = (token, commands, requestId) => call(token, "/commands", { commands, ...(requestId ? { requestId } : {}) });
  try {
    const tokens = [];
    for (const name of ["person1", "person2", "outsider"]) {
      await service.auth.createUser({ uid: name, email: `${name}@example.test`, password: "Person123456!" });
      const result = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${name}@example.test`, password: "Person123456!", returnSecureToken: true }) }).then((r) => r.json());
      assert.ok(result.idToken); tokens.push(result.idToken);
      assert.equal((await call(result.idToken, "/profile", { name })).status, 200);
    }
    const [owner, viewer, outsider] = tokens;
    assert.equal((await call(null, "/state")).status, 401);
    assert.equal((await call("not-a-token", "/state")).status, 401);
    let result = await send(owner, [{ type: "journey-start", title: "Mobile private route", point: gps(now) }], "start-request-1");
    assert.equal(result.status, 200);
    const tripId = result.data.journeys[0].id;
    const samples = [{ type: "journey-points", id: tripId, points: [gps(now + 1000, 21.0049)] }];
    assert.equal((await send(owner, samples, "points-request-1")).status, 200);
    result = await send(owner, samples, "points-request-1");
    assert.equal(result.status, 200); assert.equal(result.data.journeys[0].points.length, 2);
    assert.equal((await send(owner, [{ type: "profile", name: "altered" }], "points-request-1")).status, 409);
    assert.equal((await call(viewer, "/state")).data.journeys.length, 0);
    result = await send(owner, [{ type: "invite", viewerId: "person2", live: true, history: false, durationMinutes: 60 }]);
    const liveGrant = result.data.grants[0].id;
    await send(viewer, [{ type: "grant", id: liveGrant, patch: { status: "accepted" } }]);
    const location = (await call(viewer, "/state")).data.journeys[0];
    assert.ok(location.point); assert.deepEqual(location.points, []); assert.equal(location.title, undefined);
    assert.equal((await send(outsider, [{ type: "journey-points", id: tripId, points: [gps(now + 2000)] }])).status, 404);
    await send(owner, [{ type: "grant", id: liveGrant, patch: { liveJourneyIds: [tripId] } }]);
    assert.equal((await call(viewer, "/state")).data.journeys[0].sharingJourney, true);
    await send(owner, [{ type: "journey-pause", id: tripId }], "pause-request-1");
    assert.equal((await send(owner, [{ type: "journey-points", id: tripId, points: [gps(now + 2000)] }])).status, 409);
    await send(owner, [{ type: "journey-resume", id: tripId }], "resume-request-1");
    result = await send(owner, [{ type: "journey-points", id: tripId, points: [gps(now + 3000, 22), gps(now + 4000, 22.0001)] }], "points-request-2");
    assert.equal(result.status, 200);
    const trip = result.data.journeys[0];
    assert.equal(trip.points[2].segment, 1);
    assert.ok(metrics(trip.points).distance < 0.1, "do not draw or measure the unrecorded pause gap");
    assert.equal(pointAt(trip.points, now + 2000).lat, trip.points[1].lat);
    result = await send(owner, [{ type: "sos", viewerId: "person2", location: gps(now) }], "sos-request-1");
    assert.equal(result.status, 200);
    const notifications = (await call(viewer, "/state")).data.notifications;
    assert.ok(notifications.some((n) => n.type === "sos" && n.body.includes("21.00480")));
    assert.ok(!(await call(outsider, "/state")).data.notifications.some((n) => n.type === "sos"));
    await send(owner, [{ type: "journey-finish", id: tripId }], "finish-request-1");
    assert.equal((await call(viewer, "/state")).data.journeys.length, 0);
    result = await send(owner, [{ type: "invite", kind: "history", viewerId: "person2", journeyIds: [tripId], durationMinutes: 60 }]);
    const historyGrant = result.data.grants.find((g) => g.kind === "history").id;
    await send(viewer, [{ type: "grant", id: historyGrant, patch: { status: "accepted" } }]);
    assert.equal((await call(viewer, `/journeys/${tripId}/export`)).status, 200);
    await send(owner, [{ type: "grant", id: historyGrant, patch: { status: "revoked" } }]);
    assert.equal((await call(viewer, `/journeys/${tripId}/export`)).status, 403);
    assert.equal((await call(viewer, "/state")).data.journeys.length, 0);
    const chunks = await service.db.collection("journeylink/v1/chunks").get();
    assert.ok(chunks.docs.some((d) => d.data().journeyId === tripId));
    // Real Web build signs in through Firebase Auth and renders Mobile-supplied GPS.
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.goto(`${baseURL}/?mode=firebase#/live`);
      await page.getByLabel("Email", { exact: true }).fill("person2@example.test");
      await page.getByLabel("Mật khẩu", { exact: true }).fill("Person123456!");
      await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
      await expect(page.locator("main")).toBeVisible();
      const created = await send(owner, [{ type: "journey-start", title: "Mobile → Firebase → Web", point: gps(Date.now()) }], "start-request-web");
      assert.equal(created.status, 200);
      const liveTrip = created.data.journeys.find((j) => j.status !== "completed");
      await send(owner, [{ type: "grant", id: liveGrant, patch: { liveJourneyIds: [liveTrip.id] } }]);
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(1, { timeout: 10000 });
      await expect(page.locator(".journey-overlay")).toContainText("Mobile → Firebase → Web");
      await expect(page.locator(".journey-progress")).toHaveCount(0);
      await expect(page.locator(".journey-overlay")).toContainText("Tuyến GPS đã ghi");
      await expect(page.getByRole("button", { name: /ghi GPS|Kết thúc hành trình/ })).toHaveCount(0);
      await mkdir("docs/screenshots", { recursive: true });
      await page.screenshot({ path: "docs/screenshots/firebase-web-live.png", fullPage: true });
      await send(owner, [{ type: "grant", id: liveGrant, patch: { status: "revoked" } }]);
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(0, { timeout: 10000 });
      assert.deepEqual(pageErrors, []);
    } finally { await browser.close(); }
    // A client cannot bypass the API and read even its own GPS from Firestore.
    const rules = await readFile(resolve(FIREBASE_ROOT, "firestore.rules"), "utf8");
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
    const env = await initializeTestEnvironment({ projectId: process.env.FIREBASE_PROJECT_ID, firestore: { host, port: Number(port), rules } });
    try {
      const client = env.authenticatedContext("person2").firestore();
      await assertFails(getDoc(doc(client, `journeylink/v1/journeys/${tripId}`)));
      await assertFails(setDoc(doc(client, "journeylink/v1/users/person2"), { name: "tampered" }));
    } finally { await env.cleanup(); }
  } finally {
    await new Promise((resolve) => app.server.close(resolve)); app.close(); await service.db.terminate();
  }
});
