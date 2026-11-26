import { test, expect } from "@playwright/test";
const key = "journeylink.demo.v1";

test("history invitation never previews private trips while pending, expired or revoked", async ({ page }) => {
  await page.clock.install();
  await page.goto("/#/sharing");
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    s.activeUserId = "nam";
    s.grants.push({ id: "private-history", kind: "history", ownerId: "truong", viewerId: "nam", live: false, history: true, status: "pending", expiresAt: Date.now() + 600000 });
    localStorage.setItem(key, JSON.stringify(s));
  }, key);
  await page.reload();
  const row = page.locator('[data-share-id="private-history"]');
  await expect(row.locator("details")).toHaveCount(0);
  await expect(row).not.toContainText("Hành trình buổi sáng");
  await row.getByRole("button", { name: "Chấp nhận lịch sử" }).click();
  await expect(row.locator("details")).toHaveCount(1);
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    s.grants.find((g) => g.id === "private-history").expiresAt = Date.now() + 2000;
    localStorage.setItem(key, JSON.stringify(s));
  }, key);
  await page.reload();
  await row.locator("summary").click();
  await expect(row.locator(".shared-trip-preview a").first()).toBeVisible();
  await page.clock.fastForward(3000);
  await expect(row.locator("details")).toHaveCount(0);
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    Object.assign(s.grants.find((g) => g.id === "private-history"), { status: "revoked", expiresAt: Date.now() + 600000 });
    localStorage.setItem(key, JSON.stringify(s));
  }, key);
  await page.reload();
  await expect(row.locator("details")).toHaveCount(0);
});

test("live arrival moves into persisted history and notifies exactly once", async ({ page }) => {
  await page.clock.install();
  await page.goto("/#/live");
  await expect(page.locator(".person-card")).toHaveCount(3);
  await page.clock.fastForward(30 * 60000 + 1000);
  await expect(page.locator(".person-card")).toHaveCount(2);
  const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  expect(state.journeys.find((j) => j.id === "live-linh").status).toBe("completed");
  expect(state.notifications.filter((n) => n.id === "arrival:live-linh:truong")).toHaveLength(1);
  await page.goto("/#/history/live-linh");
  await expect(page.locator(".replay-panel")).toBeVisible();
  await page.reload();
  await page.clock.fastForward(2000);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).notifications.filter((n) => n.id === "arrival:live-linh:truong").length, key)).toBe(1);
});

test("GPS interruption freezes position and derives stale after five minutes, then recovers", async ({ page }) => {
  await page.clock.install();
  await page.goto("/#/settings");
  await page.getByLabel("Hồ sơ demo").selectOption("linh");
  await page.getByRole("switch", { name: "Ngắt cập nhật GPS mô phỏng" }).check();
  await page.goto("/#/live");
  const card = page.locator(".person-card").filter({ hasText: "Ngọc Linh" });
  await page.clock.fastForward(5 * 60000 + 1000);
  await expect(card).toContainText("Mất cập nhật");
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Ngắt cập nhật GPS mô phỏng" }).uncheck();
  await page.goto("/#/live");
  await expect(card).toContainText("Đang di chuyển");
});

test("storage failure does not commit profile or claim success, and retry saves", async ({ page }) => {
  await page.goto("/#/settings");
  await page.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.getByLabel("Tên hiển thị").fill("Unsaved name");
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByRole("alert")).toContainText("Không thể lưu");
  await expect(page.getByText("Đã lưu hồ sơ vào trình duyệt.", { exact: true })).toHaveCount(0);
  await expect(page.locator(".sidebar-account strong")).toHaveText("Minh Trường");
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu hồ sơ");
  await page.reload();
  await expect(page.getByLabel("Tên hiển thị")).toHaveValue("Unsaved name");
});
