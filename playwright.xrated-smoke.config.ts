// playwright.xrated-smoke.config.ts
//
// Dedicated harness for the 2026-11-28 X-Rated visual smoke suite.
// Does not start the dev server · assumes :3008 is already running.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /_xrated-visual-smoke-2026-11-28\.spec\.ts/,
  retries: 0,
  reporter: [["line"]],
  use: {
    baseURL: "http://localhost:3008",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
