import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  retries: 0,
  timeout: 55000,
  reporter: "list",
  use: {
    baseURL: process.env.APP_ORIGIN,
    channel: process.platform === "win32" ? "chrome" : undefined,
  },
  webServer: [
    {
      command: "node scripts/player.mjs",
      port: 3079,
      reuseExistingServer: false,
    },
    {
      command:
        "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3088",
      url: "http://127.0.0.1:3088/api/health",
      reuseExistingServer: false,
    },
  ],
});
