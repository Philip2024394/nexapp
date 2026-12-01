// tests/e2e/product-page-video-lightbox-close-2026-12-01.spec.ts
//
// Regression for the 2026-12-01 video-lightbox close defect.
//
// Defect: closing the enlarged-video lightbox unmounted the fixed
// overlay but left `activeImage` pointing at the video URL, so the
// main gallery branch kept rendering the inline <video> on top of
// the hero image. Customers reported "the video still covers the
// page and I can't see the product".
//
// This spec exercises the fix by driving the real X-Rated Tool Belts
// product whose gallery includes a video peer
// (`scaffolders-tool-belts-online.mp4` · product id below). The same
// id is used by `_xrated-visual-smoke-2026-11-28.spec.ts` so we know
// the video wiring is present.
//
// Assertions:
//   1. Opening the video lightbox renders the enlarged <video>.
//   2. Clicking the close button
//        · unmounts the lightbox overlay,
//        · hides the inline main-gallery <video>,
//        · re-renders the main product <img> (the hero).
//   3. Pressing Escape produces the same end-state as the close click.
//   4. Reopening the video thumbnail after close works (a fresh
//      <video> element mounts).
//   5. Image-lightbox close is UNCHANGED (requirement 8) · closing an
//      image lightbox does not reset `activeImage` and the main
//      <img> stays on the selected image.
//
// Pixel 7 viewport only · the defect is most painful on mobile but
// the fix is viewport-agnostic.

import { expect, test } from "@playwright/test";

const XRATED_PRODUCT_WITH_VIDEO = "7fe7b701-11b3-4949-a43a-47c7570998f7";

test.use({ viewport: { width: 412, height: 915 } });

test.describe("product-page · video lightbox close defect · 2026-12-01", () => {
  test("close button dismisses the entire video overlay and restores the hero image", async ({
    page,
  }) => {
    await page.goto(`/nex-native/product/${XRATED_PRODUCT_WITH_VIDEO}`, {
      waitUntil: "domcontentloaded",
    });

    // 1 · Activate the video thumb · main gallery swaps to inline video.
    const videoThumb = page
      .locator('button[aria-label="Play product video"]')
      .first();
    await expect(videoThumb).toBeVisible();
    await videoThumb.click();
    const inlineMainVideo = page
      .locator('video[data-nex-product-gallery-main-video]')
      .first();
    await expect(inlineMainVideo).toBeVisible();

    // 2 · Open the lightbox via the enlarge chip.
    const enlargeChip = page
      .locator('button[data-nex-product-gallery-video-enlarge]')
      .first();
    await expect(enlargeChip).toBeVisible();
    await enlargeChip.click();
    const lightbox = page.locator('[data-nex-product-lightbox]');
    await expect(lightbox).toBeVisible();
    const lightboxVideo = page.locator(
      'video[data-nex-product-lightbox-video]',
    );
    await expect(lightboxVideo).toBeVisible();

    // 3 · Close via the close button.
    const closeBtn = page.locator('[data-nex-product-lightbox-close]');
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();

    // 4a · Lightbox overlay unmounts.
    await expect(lightbox).toHaveCount(0);
    // 4b · Inline main-gallery <video> is also gone · activeImage was
    //      reset to the primary product image.
    await expect(
      page.locator('video[data-nex-product-gallery-main-video]'),
    ).toHaveCount(0);
    // 4c · The hero <img> is visible again (the "underlying product
    //      page" is restored). The hero sits inside the enlarge button
    //      from the sealed product-page client.
    const heroButton = page
      .locator('button[aria-label*="tap to enlarge image"]')
      .first();
    await expect(heroButton).toBeVisible();
    await expect(heroButton.locator("img").first()).toBeVisible();
  });

  test("Escape key produces the same closed state", async ({ page }) => {
    await page.goto(`/nex-native/product/${XRATED_PRODUCT_WITH_VIDEO}`, {
      waitUntil: "domcontentloaded",
    });
    await page.locator('button[aria-label="Play product video"]').first().click();
    await page
      .locator('button[data-nex-product-gallery-video-enlarge]')
      .first()
      .click();
    await expect(page.locator('[data-nex-product-lightbox]')).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(page.locator('[data-nex-product-lightbox]')).toHaveCount(0);
    await expect(
      page.locator('video[data-nex-product-gallery-main-video]'),
    ).toHaveCount(0);
    await expect(
      page.locator('button[aria-label*="tap to enlarge image"]').first(),
    ).toBeVisible();
  });

  test("reopening the video after close works", async ({ page }) => {
    await page.goto(`/nex-native/product/${XRATED_PRODUCT_WITH_VIDEO}`, {
      waitUntil: "domcontentloaded",
    });
    const thumb = page
      .locator('button[aria-label="Play product video"]')
      .first();
    // Open · enlarge · close.
    await thumb.click();
    await page
      .locator('button[data-nex-product-gallery-video-enlarge]')
      .first()
      .click();
    await page.locator('[data-nex-product-lightbox-close]').click();
    await expect(page.locator('[data-nex-product-lightbox]')).toHaveCount(0);

    // Reopen via the thumb · inline video must mount again.
    await thumb.click();
    await expect(
      page.locator('video[data-nex-product-gallery-main-video]'),
    ).toBeVisible();
  });

  test("image-lightbox close is unchanged · active image stays selected", async ({
    page,
  }) => {
    await page.goto(`/nex-native/product/${XRATED_PRODUCT_WITH_VIDEO}`, {
      waitUntil: "domcontentloaded",
    });
    // Open the image lightbox (tap the hero image).
    const heroButton = page
      .locator('button[aria-label*="tap to enlarge image"]')
      .first();
    await expect(heroButton).toBeVisible();
    await heroButton.click();
    const lightbox = page.locator('[data-nex-product-lightbox]');
    await expect(lightbox).toBeVisible();
    // Stage is image mode, not video.
    const stage = page.locator(
      '[data-nex-product-lightbox-stage][data-nex-product-lightbox-kind="image"]',
    );
    await expect(stage).toBeVisible();

    // Close.
    await page.locator('[data-nex-product-lightbox-close]').click();
    await expect(lightbox).toHaveCount(0);

    // Hero image is still visible after image-lightbox close (no reset).
    await expect(heroButton).toBeVisible();
    await expect(heroButton.locator("img").first()).toBeVisible();
    // And no video was ever shown · so no inline <video> in main area.
    await expect(
      page.locator('video[data-nex-product-gallery-main-video]'),
    ).toHaveCount(0);
  });
});
