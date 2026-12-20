import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// End-to-end checks against a production build (`npm run build` first), in Verify.MN mock mode.
// The callback secret is random per run and lives only in this process's environment: it is never written to disk.
const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  globalTeardown: "./e2e/teardown.ts",
  use: { baseURL: `http://localhost:${PORT}`, locale: "mn-MN", timezoneId: "Asia/Ulaanbaatar", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /checkout\.spec/ },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: process.env.VERIFY_MN_CALLBACK_SECRET || randomBytes(32).toString("hex") },
  },
});
