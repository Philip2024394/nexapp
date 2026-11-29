// playwright.universal-chat-checkout-guest-smoke.config.ts
//
// Dedicated harness for the Universal Chat-Based Order Submission
// end-to-end verification (owner directive 2026-11-30).
// Assumes the dev server is already running on :3008. Sandbox-only ·
// the spec itself calls `assertSandboxRef()` from the harness which
// hard-stops against the sealed prod Supabase ref.
//
// Replaces playwright.xrated-chat-checkout-guest-smoke.config.ts for
// the universal flow · the X-Rated-specific harness is retained for
// history but all its tests are skipped at the describe level.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /universal-chat-checkout-guest-smoke\.spec\.ts/,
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
