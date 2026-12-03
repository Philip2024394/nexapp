// HQ catalogue Cycle 4 + Cycle 5 UI interactions · BROWSER-TESTED
// evidence. Runs against the already-running dev server on :3008
// with NEX_DEV_IMPERSONATE_HANDLE=nex-90001 providing HQ admin.
//
// Scope (owner directive 2026-12-02 Cycle 6):
//   · S2 · Layout-selector click flips data-nex-hq-shop-grid-mode;
//          search filter + product-count line update together.
//   · S4 · Amazon/eBay/Shopee/Tokopedia search helpers render only
//          with data-nex-hq-competitor-search-helper · zero
//          data-nex-hq-competitor-view-listing elements exist while
//          no verified listings are stored.
//   · Edit research / Landed cost / Supplier chip controls are
//          discoverable and open their respective editors.
//
// NO writes to the DB. No supplier contact. No sample request. No
// publication. Reads-only interactions through the admin UI.

import { test, expect } from "@playwright/test";

// Cycle 7 · product cards moved from the shop overview to a dedicated
// products page. These interaction tests now target that page.
const SHOP_URL = "/nex-native/hq/shops/x-rated-tool-belts/products";

test.describe("HQ catalogue Cycle 4 + Cycle 5 browser interactions", () => {
  test("grid defaults to 4-across and layout selector flips mode", async ({ page }) => {
    await page.goto(SHOP_URL);
    // Grid container exists with grid-4 default
    const grid = page.locator("[data-nex-hq-shop-grid]");
    await expect(grid).toHaveAttribute("data-nex-hq-shop-grid-mode", "grid-4");

    // 42 product rows rendered
    const rows = page.locator("[data-nex-hq-shop-all-product-row]");
    await expect(rows).toHaveCount(42);

    // Click each layout option in turn and verify the grid-mode attr
    for (const mode of ["grid-3", "grid-2", "list", "grid-4"]) {
      await page.locator(`[data-nex-hq-shop-layout-option="${mode}"]`).click();
      await expect(grid).toHaveAttribute("data-nex-hq-shop-grid-mode", mode);
      const selectedCount = await page
        .locator('[data-nex-hq-shop-layout-selected="1"]')
        .count();
      expect(selectedCount).toBe(1);
    }
  });

  test("search filter updates visible rows and count line", async ({ page }) => {
    await page.goto(SHOP_URL);
    const search = page.locator("[data-nex-hq-shop-product-search]");
    const count = page.locator("[data-nex-hq-shop-product-count]");

    // Default count line mentions 42
    await expect(count).toContainText("42");

    // Filter for "pilot" (XRTB-P*) — expect exactly the 10 pilot rows
    await search.fill("XRTB-P");
    await expect(count).toContainText("of 42");
    const visible = page.locator("[data-nex-hq-shop-all-product-row]");
    await expect(visible).toHaveCount(10);

    // Clear filter · 42 rows return
    await search.fill("");
    await expect(visible).toHaveCount(42);
  });

  test("§7 integrity · no verified-listing CTA while nothing is saved", async ({
    page,
  }) => {
    await page.goto(SHOP_URL);
    // Owner rule § 7 · "Do not display an Amazon or eBay product-page
    // link unless the exact product listing has been found and
    // verified." Until Option A yields a verified listing, the
    // page MUST render zero of the verified-CTA element.
    await expect(page.locator("[data-nex-hq-competitor-view-listing]")).toHaveCount(
      0,
    );
    // Research-pending pills render exactly once per (product × channel)
    // Expect 42 products × 4 marketplaces = 168 pending pills.
    await expect(
      page.locator("[data-nex-hq-competitor-listing-pending]"),
    ).toHaveCount(168);
    // Search helpers — 168 of them, same shape
    await expect(
      page.locator("[data-nex-hq-competitor-search-helper]"),
    ).toHaveCount(168);
  });

  test("§7 · search helpers link ONLY to each marketplace's SEARCH page", async ({
    page,
  }) => {
    await page.goto(SHOP_URL);
    // Sample the first 20 search helpers · each href must look like a
    // SEARCH URL for its marketplace, never a product/item page.
    const helpers = page.locator("[data-nex-hq-competitor-search-helper]");
    const n = Math.min(20, await helpers.count());
    const seenBrands = new Set<string>();
    for (let i = 0; i < n; i++) {
      const el = helpers.nth(i);
      const href = (await el.getAttribute("href")) ?? "";
      const channel = (await el.getAttribute(
        "data-nex-hq-competitor-search-helper",
      )) ?? "";
      seenBrands.add(channel);
      // Allow common search-URL shapes per marketplace. Reject
      // product-page shapes outright. CompetitorChannel enum values
      // are "amazon" | "ebay" | "shopee_mall" | "tokopedia" (see
      // src/lib/nex-native/competitor-research/types.ts).
      const okSearch =
        /amazon\.co\.uk\/s\?/.test(href) ||
        /ebay\.co\.uk\/sch\//.test(href) ||
        /shopee\.co\.id\/mall\/search\?keyword=/.test(href) ||
        /tokopedia\.com\/search\?/.test(href);
      const looksLikeProduct =
        /amazon\.co\.uk\/.*\/dp\//.test(href) ||
        /ebay\.co\.uk\/itm\//.test(href) ||
        /shopee\.co\.id\/product\//.test(href) ||
        /tokopedia\.com\/[^\/?]+\/[^\/?]+$/.test(href);
      expect(
        okSearch && !looksLikeProduct,
        `search helper for channel=${channel} should be a search URL, got ${href}`,
      ).toBe(true);
    }
    // All four marketplaces must have been sampled.
    expect(seenBrands.has("amazon")).toBe(true);
    expect(seenBrands.has("ebay")).toBe(true);
    expect(seenBrands.has("shopee_mall")).toBe(true);
    expect(seenBrands.has("tokopedia")).toBe(true);
  });

  test("Edit product button opens the edit drawer", async ({ page }) => {
    await page.goto(SHOP_URL);
    // Pick the first product row's Edit product button
    const editBtns = page.locator("[data-nex-hq-product-edit-link]");
    await expect(editBtns.first()).toBeVisible();
    await editBtns.first().click();
    // The drawer is mounted by EditProductDrawer when productId is set.
    // Allow for drawer-specific selectors to settle; fall back to
    // waiting for ANY dialog/drawer surface.
    const drawer = page.locator(
      '[data-nex-hq-edit-product-drawer], [role="dialog"], [data-nex-edit-product-drawer]',
    );
    await expect(drawer.first()).toBeVisible({ timeout: 5_000 });
  });

  test("Landed cost toggle opens and closes without mutation", async ({ page }) => {
    await page.goto(SHOP_URL);
    const toggles = page.locator("[data-nex-hq-landed-cost-toggle]");
    await expect(toggles.first()).toBeVisible();
    await toggles.first().scrollIntoViewIfNeeded();
    const label0 = (await toggles.first().innerText()).trim();
    await toggles.first().click();
    const label1 = (await toggles.first().innerText()).trim();
    expect(label1).not.toBe(label0); // Edit landed cost → Close (or similar)
    await toggles.first().click();
    const label2 = (await toggles.first().innerText()).trim();
    expect(label2).toBe(label0); // Toggle back
  });
});
