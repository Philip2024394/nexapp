// playwright.hq-catalogue-c6.config.ts
//
// Owner directive 2026-12-02 Cycle 6 · BROWSER-TESTED evidence for
// the HQ product-catalogue UI redesign (Cycle 4 + Cycle 5).
//
// Targets the already-running dev server on :3008 with the
// NEX_DEV_IMPERSONATE_HANDLE=nex-90001 env already set (HQ admin
// impersonation sealed in dev-impersonation.ts).
//
// Desktop viewport · HQ is a desktop-only admin surface per
// CLAUDE.md Rule 11. Headless Chromium from the preinstalled
// chromium-1248 build — no new browser install.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e-hq-catalogue-c6",
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:3008",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: "hq-catalogue-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
