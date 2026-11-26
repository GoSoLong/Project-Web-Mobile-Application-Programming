import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:5176",
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  reporter: [["list"], ["html", { open: "never" }]],
  webServer: [{
    command:
      "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5176 --strictPort",
    url: "http://127.0.0.1:5176",
    reuseExistingServer: false,
    env: { JOURNEYLINK_API_URL: "http://127.0.0.1:5177" },
  }, {
    command: "node tests/start-api.mjs",
    url: "http://127.0.0.1:5177/api/health",
    reuseExistingServer: false,
  }],
});
