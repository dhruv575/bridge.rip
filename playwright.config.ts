import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  use: { baseURL: "http://localhost:4312", browserName: "chromium" },
  webServer: {
    command: "npx tsx tests/browser-server.ts",
    url: "http://localhost:4312/api/health",
    reuseExistingServer: false,
  },
  reporter: "list",
});
