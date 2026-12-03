// tests/e2e-hq-catalogue-c6/hq-shop-products-dedicated-page.spec.ts
//
// Owner directive 2026-12-02 Cycle 7 · "the products cards on hq
// move to its own page with side menu on the left side and the
// traffic stats and products hits add to cart just show small count
// number on each product card."
//
// Browser evidence that the new dedicated products page renders and
// that the per-card stat badges are actually in the DOM.
//
// Assertions
//   1. GET /nex-native/hq/shops/x-rated-tool-belts/products returns
//      a 200 HTML document with the dedicated-page title + summary
//      strip.
//   2. The HQ sidebar renders a "Products" sub-item under the
//      "X-Rated Belts" section pointing at the new route.
//   3. Every product card renders a view-count badge AND a cart-add
//      badge. The cart-add badge carries the "pending" sentinel
//      (honest: counter migration is not applied).
//   4. Opening the shop overview page under the same slug still
//      renders products without the stat badges (prop is optional,
//      overview page does not pass counts).
//
// Doctrine
//   · Reuses the dev-impersonation HQ gate (NEX_DEV_IMPERSONATE_HANDLE
//     = nex-90001 at dev-server startup). No session mutation here.
//   · All checks read-only. No DB writes. No supplier contact.
import { test, expect } from "@playwright/test";

const SHOP_SLUG = "x-rated-tool-belts";
const OVERVIEW_URL = `/nex-native/hq/shops/${SHOP_SLUG}`;
const PRODUCTS_URL = `/nex-native/hq/shops/${SHOP_SLUG}/products`;

test.describe("HQ · X-Rated Belts · dedicated products page", () => {
  test("new /products route renders title + summary + nav child", async ({
    page,
  }) => {
    const res = await page.goto(PRODUCTS_URL);
    expect(res?.status()).toBe(200);
    await expect(
      page.locator("[data-nex-hq-shop-products-title]"),
    ).toContainText("Product catalogue");
    await expect(
      page.locator("[data-nex-hq-shop-products-summary]"),
    ).toBeVisible();
    // Sidebar: the "Products" sub-item exists and points at this page.
    const productsSubLink = page.locator(
      `a[href="${PRODUCTS_URL}"]`,
    );
    await expect(productsSubLink.first()).toBeVisible();
  });

  test("every card renders view-count and cart-add stat badges", async ({
    page,
  }) => {
    await page.goto(PRODUCTS_URL);

    const cards = page.locator("[data-nex-hq-shop-all-product-row]");
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(0);

    // Stat badge container is rendered once per card.
    const badgeContainers = page.locator(
      "[data-nex-hq-product-stat-badges]",
    );
    await expect(badgeContainers).toHaveCount(cardCount);

    // View-count badges all carry a numeric data-attribute.
    const viewBadges = page.locator(
      "[data-nex-hq-product-view-count-badge]",
    );
    await expect(viewBadges).toHaveCount(cardCount);
    const firstViewAttr = await viewBadges
      .first()
      .getAttribute("data-nex-hq-product-view-count");
    expect(firstViewAttr).not.toBeNull();
    expect(firstViewAttr).toMatch(/^\d+$/);

    // Cart-add badges all carry the "pending" sentinel until the
    // counter migration is applied — honest UI, no fabricated counts.
    const cartBadges = page.locator(
      "[data-nex-hq-product-cart-add-badge]",
    );
    await expect(cartBadges).toHaveCount(cardCount);
    const cartAttrs = await cartBadges.evaluateAll((els) =>
      els.map((e) => e.getAttribute("data-nex-hq-product-cart-add-count")),
    );
    for (const a of cartAttrs) {
      expect(a).toBe("pending");
    }
  });

  test("shop overview page no longer shows product cards · link-out only", async ({
    page,
  }) => {
    // Cycle 7 owner directive 2026-12-02 · product cards were being
    // crammed into one column of the overview's auto-fit grid. They
    // now live on the dedicated products page; the overview must show
    // a link-out panel instead of the cards themselves.
    const res = await page.goto(OVERVIEW_URL);
    expect(res?.status()).toBe(200);
    await expect(
      page.locator("[data-nex-hq-shop-all-product-row]"),
    ).toHaveCount(0);
    const openLink = page.locator("[data-nex-hq-shop-products-open]");
    await expect(openLink.first()).toBeVisible();
    await expect(openLink.first()).toHaveAttribute("href", PRODUCTS_URL);
  });
});
