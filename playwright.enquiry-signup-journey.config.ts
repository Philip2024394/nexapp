// playwright.enquiry-signup-journey.config.ts
//
// Dedicated harness for the X-Rated-style enquiry → signup → encrypted
// chat → merchant HQ inbox verification (owner directive 2026-11-29).
// Assumes the dev server is already running on :3008. Sandbox-only ·
// the spec itself calls `assertSandboxRef()` from the shared harness
// which hard-stops against the sealed prod Supabase ref.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /journey-enquiry-signup-to-merchant-inbox-2026-11-29\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3008",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
