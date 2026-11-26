import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { createApp } from "../server/app.mjs";

const app = createApp();
await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
const baseURL = `http://127.0.0.1:${app.server.address().port}`;
const browser = await chromium.launch();
const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [], visited = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await mkdir("docs/screenshots", { recursive: true });
  for (const route of ["overview", "live", "history", "sharing", "analytics", "notifications", "settings"]) {
    const response = await page.goto(`/#/${route}`);
    if (response) expect(response.status()).toBe(200);
    await expect(page.locator("main h1")).toBeVisible();
    visited.push(`demo/${route}`);
  }
  await page.getByRole("button", { name: "Mở tài khoản thật", exact: true }).click();
  await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/production-auth.png", fullPage: true });
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByLabel("Tên hiển thị", { exact: true }).fill("Tài khoản kiểm thử");
  await page.getByLabel("Email", { exact: true }).fill("production-smoke@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("production test password 123");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.locator("main")).toBeVisible();
  for (const route of ["overview", "live", "history", "sharing", "analytics", "notifications", "settings"]) {
    await page.goto(`/#/${route}`);
    await expect(page.locator("main h1")).toBeVisible();
    visited.push(`account/${route}`);
  }
  await expect(page.getByLabel("Hồ sơ demo")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Đăng xuất", exact: true })).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/production-account.png", fullPage: true });
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
  expect((await page.request.get("/api/state")).status()).toBe(401);
  expect(errors).toEqual([]);
  const result = { status: "PASS", source: "dist served by Node backend; isolated in-memory SQLite", visited, pageErrors: errors, at: new Date().toISOString() };
  await writeFile("docs/production-accounts-smoke.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
  await new Promise((resolve) => app.server.close(resolve));
  app.close();
}
