// playwright.xrated-chat-checkout-guest-smoke.config.ts
//
// Dedicated harness for the X-Rated chat-checkout Step 1 end-to-end
// verification (owner brief 2026-11-29).
// Assumes the dev server is already running on :3008. Sandbox-only ·
// the spec itself calls `assertSandboxRef()` from the harness which
// hard-stops against the sealed prod Supabase ref.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /xrated-chat-checkout-guest-smoke\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3008",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
