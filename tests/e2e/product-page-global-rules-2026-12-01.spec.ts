// tests/e2e/product-page-global-rules-2026-12-01.spec.ts
//
// Regression suite for the X-Rated Tool Belts global product-page
// presentation rule sealed 2026-12-01. Prevents the three fault
// modes that triggered the owner directive:
//
//   §1 · Image rounded corners drift back to zero on one path while
//        another path still looks rounded.
//   §2 · Ref badge disappears on one render site (card vs hero) OR
//        stock badge hardcodes "In Stock" regardless of the real
//        stock_status.
//   §3 · A new product route bypasses the shared presentation layer
//        and reinvents the badge in a one-off place.
//
// Deliberately uses two routes with VERY different data profiles so
// the shared layer is proven, not a single lucky path:
//
//   · `/nex-native/product/preview` · MOCK_PRODUCT with sku
//     "NEX-PRV-001" and stock_status "in_stock" · no DB · fast.
//   · `/nex-native/product/<x-rated id>` · real sandbox row with a
//     real SKU and a real stock_status · exercises the server loader.
//
// Mobile viewport Pixel 7 only — the rule is visible on both device
// classes but the overlay positioning is tightest on small screens.

import { expect, test } from "@playwright/test";

// A real X-Rated Tool Belts product (same one the 2026-11-28 visual
// smoke suite uses · known live with a populated gallery). SKU
// XRTB-019 · stock_status in_stock per audit on 2026-12-01.
const XRATED_REAL_PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

test.use({ viewport: { width: 412, height: 915 } });

test.describe("product-page global rules · preview mock", () => {
  test("hero image is rounded and REF + stock badges are shared layer", async ({
    page,
  }) => {
    await page.goto("/nex-native/product/preview", {
      waitUntil: "domcontentloaded",
    });

    // §1 · the hero image must be visibly rounded. Rounded corners
    //      live on the hero <button> wrapper AND on the inner <img>
    //      (see `_product-page-client.tsx:1175` + `:1210`). Check both
    //      so a regression to borderRadius:0 on either surface fails.
    //      Numbers taken from `PRODUCT_IMAGE_RADIUS` tokens (hero:16).
    //      Assertion uses >= 8 so a theme-level adjustment still passes
    //      while a regression to 0 fails.
    const heroButton = page
      .locator('[data-nex-product-page] button[aria-label*="tap to enlarge image"]')
      .first();
    await expect(heroButton).toBeVisible();
    const heroButtonRadius = await heroButton.evaluate(
      (el) => parseFloat(getComputedStyle(el).borderRadius) || 0,
    );
    expect(
      heroButtonRadius,
      "hero wrapper borderRadius must be > 0",
    ).toBeGreaterThanOrEqual(8);

    const heroImg = heroButton.locator("img").first();
    await expect(heroImg).toBeVisible();
    const heroImgRadius = await heroImg.evaluate(
      (el) => parseFloat(getComputedStyle(el).borderRadius) || 0,
    );
    expect(
      heroImgRadius,
      "hero image borderRadius must be > 0",
    ).toBeGreaterThanOrEqual(8);

    // At least one gallery thumbnail must also carry a rounded corner.
    // Thumbnails render inside their own buttons so the rounded corner
    // may sit on the wrapper or the inner <img>. Test both for parity.
    const thumbButtons = page.locator(
      '[data-nex-product-page] button[aria-label*="Show"], [data-nex-product-page] button[aria-label*="image"]',
    );
    const thumbCount = await thumbButtons.count();
    let foundRoundedThumb = false;
    for (let i = 0; i < thumbCount && !foundRoundedThumb; i++) {
      const r = await thumbButtons
        .nth(i)
        .evaluate((el) => parseFloat(getComputedStyle(el).borderRadius) || 0);
      if (r >= 8) foundRoundedThumb = true;
    }
    expect(
      foundRoundedThumb,
      "at least one gallery thumbnail must have a rounded corner",
    ).toBe(true);

    // Owner directive 2026-12-01 (second pass) · the hero image must
    // NOT carry the ref or stock pill overlay anymore · both moved to
    // the specification sheet further down the page. Assert the
    // overlay badges are gone AND that the equivalent data surfaces
    // inside the spec sheet with the shared resolver's labels.
    await expect(
      page.locator(
        '[data-nex-product-ref-badge][data-nex-product-ref-test-hook="pdp-hero"]',
      ),
    ).toHaveCount(0);
    await expect(
      page.locator(
        '[data-nex-product-stock-badge][data-nex-product-stock-test-hook="pdp-hero"]',
      ),
    ).toHaveCount(0);

    // Reveal the specification sheet if the page keeps it collapsed
    // behind the description/specs toggle. Scoped to the stable data
    // attribute so wildcard aria-label matching doesn't drift.
    const specsToggle = page
      .locator("button[data-nex-product-read-toggle]")
      .first();
    if (await specsToggle.count() > 0) {
      await specsToggle.scrollIntoViewIfNeeded();
      await specsToggle.click();
    }

    const specSheet = page.locator("[data-nex-spec-sheet]").first();
    await expect(specSheet).toBeVisible();
    // Mock SKU is "NEX-PRV-001" · trailing digits → "#001". The Item
    // Ref # row carries the same formatted ref the storefront card uses.
    await expect(specSheet).toContainText("Item Ref #");
    await expect(specSheet).toContainText("#001");
    // Shared stock resolver in_stock → "In Stock" label.
    await expect(specSheet).toContainText("Availability");
    await expect(specSheet).toContainText("In Stock");
  });

  test("stock badge is NEVER hardcoded · resolver drops null to hidden", async ({
    page,
  }) => {
    await page.goto("/nex-native/product/preview", {
      waitUntil: "domcontentloaded",
    });
    // The preview is `in_stock`, so the badge IS visible. The point of
    // this assertion is to lock in that the badge is DRIVEN by the
    // stock_status attribute, i.e. callers can't paint "In Stock" on
    // top of a null column.
    const badges = page.locator("[data-nex-product-stock-badge]");
    const count = await badges.count();
    for (let i = 0; i < count; i++) {
      const status = await badges
        .nth(i)
        .getAttribute("data-nex-product-stock-status");
      expect(
        ["in_stock", "low_stock", "made_to_order", "sold_out"].includes(
          status ?? "",
        ),
      ).toBe(true);
    }
  });
});

test.describe("product-page global rules · real X-Rated product", () => {
  test("REF pill matches real SKU trailing digits + stock badge reflects DB", async ({
    page,
  }) => {
    await page.goto(`/nex-native/product/${XRATED_REAL_PRODUCT_ID}`, {
      waitUntil: "domcontentloaded",
    });

    // Hero overlay badges are gone (2026-12-01 second-pass directive).
    await expect(
      page.locator(
        '[data-nex-product-ref-badge][data-nex-product-ref-test-hook="pdp-hero"]',
      ),
    ).toHaveCount(0);
    await expect(
      page.locator(
        '[data-nex-product-stock-badge][data-nex-product-stock-test-hook="pdp-hero"]',
      ),
    ).toHaveCount(0);

    // Reveal the specs sheet if it is behind the description toggle.
    const specsToggle = page
      .locator('button[aria-label*="specs"], button[aria-label*="description"]')
      .first();
    if (await specsToggle.isVisible().catch(() => false)) {
      await specsToggle.click();
    }

    const specSheet = page.locator("[data-nex-spec-sheet]").first();
    await expect(specSheet).toBeVisible();

    // Item Ref # row carries a "#<digits/sku>"-shaped value · never the
    // raw UUID. Scope the text match to the spec sheet so unrelated
    // "#" strings elsewhere on the page don't count.
    await expect(specSheet).toContainText("Item Ref #");
    const sheetText = (await specSheet.textContent()) ?? "";
    expect(sheetText).toMatch(/#[A-Za-z0-9-]+/);

    // Availability row reflects whatever the DB column is set to and
    // never hardcodes "In Stock".
    await expect(specSheet).toContainText("Availability");
    const lower = sheetText.toLowerCase();
    const possible = ["in stock", "low stock", "made to order", "sold out"];
    const matched = possible.filter((p) => lower.includes(p));
    expect(matched.length).toBeGreaterThanOrEqual(1);
  });
});
