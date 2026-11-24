import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 2,
  testDir: "./tests/browser",
  use: { baseURL: "http://localhost:4312", browserName: "chromium" },
  webServer: {
    command: "node --import tsx tests/browser-server.ts",
    timeout: 180000,
    url: "http://localhost:4312/api/health",
    reuseExistingServer: false,
  },
  reporter: "list",
});
