import { test, expect } from "@playwright/test";

async function signup(page, email, name) {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Mở tài khoản thật", exact: true }).click();
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByLabel("Tên hiển thị", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("account test password 123");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.locator("main")).toBeVisible();
}
async function state(page) { return (await page.request.get("/api/state")).json(); }
async function mobileCommand(page, commands) {
  const snapshot = await state(page);
  const response = await page.request.post("/api/commands", { data: { revision: snapshot.revision, commands } });
  expect(response.status()).toBe(200);
  return response.json();
}

test("web monitors API-supplied journeys without recording GPS, shares, revokes and synchronizes accounts", async ({ browser }) => {
  test.setTimeout(90000);
  const ownerContext = await browser.newContext({ baseURL: "http://127.0.0.1:5176" });
  await ownerContext.addInitScript(() => {
    window.gpsRequests = 0;
    for (const method of ["getCurrentPosition", "watchPosition"]) navigator.geolocation[method] = () => { window.gpsRequests++; throw new Error("Web must not record GPS"); };
  });
  const viewerContext = await browser.newContext({ baseURL: "http://127.0.0.1:5176" });
  const secondDevice = await browser.newContext({ baseURL: "http://127.0.0.1:5176" });
  try {
    const owner = await ownerContext.newPage(), viewer = await viewerContext.newPage();
    const suffix = Date.now();
    const ownerEmail = `owner-${suffix}@example.test`, viewerEmail = `viewer-${suffix}@example.test`;
    await signup(owner, ownerEmail, "Chủ hành trình");
    await signup(viewer, viewerEmail, "Người nhận GPS");
    await owner.goto("/#/live");
    await expect(owner.getByRole("button", { name: /ghi GPS|Kết thúc hành trình/ })).toHaveCount(0);
    // Simulate the future Mobile producer through the same authenticated API.
    const created = await mobileCommand(owner, [{ type: "journey-start", title: "Chuyến GPS riêng tư" }]);
    const trip = created.journeys[0], tripId = trip.id;
    await mobileCommand(owner, [{ type: "journey-points", id: tripId, points: [
      { lat: 21.0048, lng: 105.8431, timestamp: trip.startedAt, accuracy: 10 },
      { lat: 21.005, lng: 105.844, timestamp: trip.startedAt + 1000, accuracy: 10 },
    ] }]);
    await expect(owner.locator(".leaflet-marker-icon")).toHaveCount(1);
    await owner.goto("/#/overview");
    await expect(owner.getByRole("button", { name: /ghi GPS|Kết thúc hành trình/ })).toHaveCount(0);
    expect(await owner.evaluate(() => window.gpsRequests)).toBe(0);
    await mobileCommand(owner, [{ type: "journey-finish", id: tripId }]);
    expect((await state(viewer)).journeys).toHaveLength(0);
    await owner.goto(`/#/history/${tripId}`);
    await owner.getByRole("button", { name: "Chia sẻ hành trình", exact: true }).click();
    await owner.getByLabel("Email người nhận", { exact: true }).fill(viewerEmail);
    await owner.getByRole("button", { name: "Tìm người nhận", exact: true }).click();
    await expect(owner.getByText(/Đã tìm thấy Người nhận GPS/)).toBeVisible();
    const viewerId = (await state(viewer)).activeUserId;
    await owner.getByLabel("Người nhận lịch sử").selectOption(viewerId);
    await owner.getByRole("button", { name: "Gửi lời mời chia sẻ", exact: true }).click();
    await expect(owner.locator(".history-share-form .feedback")).toContainText("Đã gửi lời mời");
    await viewer.goto("/#/sharing");
    const incoming = viewer.locator(".history-share-row");
    await expect(incoming.getByRole("button", { name: "Chấp nhận lịch sử" })).toBeVisible();
    await expect(incoming.locator("details")).toHaveCount(0);
    await incoming.getByRole("button", { name: "Chấp nhận lịch sử" }).click();
    await viewer.goto(`/#/history/${tripId}`);
    await expect(viewer.locator(".replay-panel")).toBeVisible();
    expect((await viewer.request.get(`/api/journeys/${tripId}/export`)).status()).toBe(200);
    await owner.goto("/#/sharing");
    await owner.getByRole("button", { name: "Thu hồi chia sẻ", exact: true }).click();
    await expect(viewer.getByRole("heading", { name: "Hành trình không khả dụng" })).toBeVisible({ timeout: 8000 });
    expect((await viewer.request.get(`/api/journeys/${tripId}/export`)).status()).toBe(403);
    const device = await secondDevice.newPage();
    await device.goto("/#/settings");
    await device.getByRole("button", { name: "Mở tài khoản thật", exact: true }).click();
    await device.getByLabel("Email", { exact: true }).fill(ownerEmail);
    await device.getByLabel("Mật khẩu", { exact: true }).fill("account test password 123");
    await device.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await device.goto(`/#/history/${tripId}`);
    await expect(device.locator(".replay-panel")).toBeVisible();
    await device.goto("/#/settings");
    await expect(device.getByLabel("Hồ sơ demo")).toHaveCount(0);
    await expect(device.getByRole("button", { name: "Đặt lại bản demo", exact: true })).toHaveCount(0);
    await device.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await expect(device.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    expect((await device.request.get("/api/state")).status()).toBe(401);
  } finally { await ownerContext.close(); await viewerContext.close(); await secondDevice.close(); }
});
