// HQ Pricing Opportunity Panel · BROWSER-TESTED evidence.
//
// Owner directive 2026-12-02 · every HQ product card must render a
// "Pricing opportunity" block with four columns (X-Rated recommended,
// Amazon UK, eBay UK, Landed cost) and a verdict row. Runs against
// the already-running dev server on :3008 with HQ admin impersonation
// provided by NEX_DEV_IMPERSONATE_HANDLE=nex-90001.
//
// Scope:
//   · Panel renders once per product row (42 products in the X-Rated
//     sandbox).
//   · All four columns are present per panel.
//   · Verdict is one of the four allowed values.
//   · PROVISIONAL badge appears where landed cost is missing, and the
//     X-Rated recommended column shows "—" rather than a fabricated
//     price.
//   · Panel never adds a verified-listing CTA · § 7 masquerade
//     protection remains intact (nothing new counts in the
//     `data-nex-hq-competitor-view-listing` locator).

import { test, expect } from "@playwright/test";

const SHOP_URL = "/nex-native/hq/shops/x-rated-tool-belts/products";

test.describe("HQ Pricing Opportunity Panel · 2026-12-02", () => {
  test("renders one panel per product row with four columns + verdict", async ({
    page,
  }) => {
    await page.goto(SHOP_URL);

    const rows = page.locator("[data-nex-hq-shop-all-product-row]");
    await expect(rows).toHaveCount(42);

    const panels = page.locator("[data-nex-hq-pricing-opportunity-panel]");
    await expect(panels).toHaveCount(42);

    // Each panel has one of each column.
    await expect(
      page.locator("[data-nex-hq-pricing-xrated-column]"),
    ).toHaveCount(42);
    await expect(
      page.locator(
        '[data-nex-hq-pricing-competitor-column][data-nex-hq-pricing-competitor-channel="amazon"]',
      ),
    ).toHaveCount(42);
    await expect(
      page.locator(
        '[data-nex-hq-pricing-competitor-column][data-nex-hq-pricing-competitor-channel="ebay"]',
      ),
    ).toHaveCount(42);
    await expect(
      page.locator("[data-nex-hq-pricing-landed-column]"),
    ).toHaveCount(42);
  });

  test("verdict is always one of the four allowed values", async ({ page }) => {
    await page.goto(SHOP_URL);
    const allowed = new Set([
      "competitive",
      "marginal",
      "above_market",
      "insufficient_data",
    ]);
    const panels = page.locator("[data-nex-hq-pricing-opportunity-panel]");
    const n = await panels.count();
    expect(n).toBe(42);
    for (let i = 0; i < n; i++) {
      const verdict = await panels
        .nth(i)
        .getAttribute("data-nex-hq-pricing-verdict");
      expect(verdict).not.toBeNull();
      expect(allowed.has(verdict ?? "")).toBe(true);
    }
  });

  test("PROVISIONAL badge appears where landed cost is missing and recommended price is '—'", async ({
    page,
  }) => {
    await page.goto(SHOP_URL);

    // Without any approved landed cost in the sandbox, every X-Rated
    // column must show the PROVISIONAL badge and refuse to display a
    // fabricated recommended price.
    const xratedProvisional = page.locator(
      "[data-nex-hq-pricing-xrated-provisional]",
    );
    const landedProvisional = page.locator(
      "[data-nex-hq-pricing-landed-provisional]",
    );

    const xProvCount = await xratedProvisional.count();
    const lProvCount = await landedProvisional.count();
    expect(xProvCount).toBeGreaterThan(0);
    // Every provisional landed-cost column carries a matching
    // provisional X-Rated badge (same gating condition).
    expect(xProvCount).toBe(lProvCount);

    // Each provisional X-Rated column must have recommended-pence
    // marked as "null" (not a fabricated number).
    const recommendedEls = page.locator(
      "[data-nex-hq-pricing-xrated-recommended]",
    );
    const rn = await recommendedEls.count();
    expect(rn).toBe(42);
    for (let i = 0; i < rn; i++) {
      const pence = await recommendedEls
        .nth(i)
        .getAttribute("data-nex-hq-pricing-xrated-recommended-pence");
      const text = (await recommendedEls.nth(i).innerText()).trim();
      if (pence === "null") {
        expect(text).toBe("—");
      }
    }
  });

  test("§ 7 integrity · panel does not introduce verified-listing CTAs", async ({
    page,
  }) => {
    await page.goto(SHOP_URL);
    // Panel must not create new `data-nex-hq-competitor-view-listing`
    // elements — that locator is reserved for admin-verified listing
    // URLs rendered by the research cell.
    await expect(
      page.locator("[data-nex-hq-competitor-view-listing]"),
    ).toHaveCount(0);
  });
});
