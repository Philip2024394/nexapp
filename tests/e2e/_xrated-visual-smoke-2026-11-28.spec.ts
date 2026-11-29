// tests/e2e/_xrated-visual-smoke-2026-11-28.spec.ts
//
// Visual smoke for the 2026-11-28 X-Rated Tool Belts gallery + card
// work. We do not have a video attached to any product yet (owner
// has not confirmed which supplied file to upload), so this suite
// covers the parts that ARE verifiable right now:
//
//   · Product detail page renders with cream backdrop
//     (data-nex-product-page attribute present, no shop wallpaper).
//   · Main gallery images use object-fit: contain in computed style.
//   · Storefront product cards render product.image_url via
//     background-size: contain (the sealed change).
//   · The HQ founder view of this shop still returns 200 (confirms
//     HQ admin access survived the owner reassignment).
//
// Mobile viewport = Pixel 7 (412x915) · desktop = 1280x800. Both must
// pass so the owner can see the fix works on each device class.

import { expect, test } from "@playwright/test";

const BUSINESS_SLUG = "x-rated-tool-belts";
const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

for (const viewport of [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "mobile-pixel7-412x915", width: 412, height: 915 },
]) {
  test.describe(`xrated · ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("product detail renders cream backdrop (no shop wallpaper)", async ({ page }) => {
      await page.goto(`/nex-native/product/${PRODUCT_ID}`, {
        waitUntil: "domcontentloaded",
      });
      const root = page.locator("[data-nex-product-page]").first();
      await expect(root).toBeVisible();
      // The pseudo-element backdrop should resolve to "none" (per our
      // CSS `[data-nex-product-page]::before { background-image: none }`).
      const beforeBg = await root.evaluate(
        (el) => getComputedStyle(el, "::before").backgroundImage,
      );
      expect(beforeBg).toBe("none");
    });

    test("product gallery media uses object-fit: contain", async ({ page }) => {
      await page.goto(`/nex-native/product/${PRODUCT_ID}`, {
        waitUntil: "domcontentloaded",
      });
      // Find at least one <img> that is a gallery image and assert
      // its computed object-fit. We look for the enlarge-button img
      // inside the main gallery stage · first match is sufficient.
      const firstMainImg = page
        .locator('button[aria-label*="Enlarge"] img, [data-nex-product-lightbox-kind] img, [data-nex-product-page] img')
        .first();
      await expect(firstMainImg).toBeVisible();
      const fit = await firstMainImg.evaluate(
        (el) => getComputedStyle(el).objectFit,
      );
      expect(fit).toBe("contain");
    });

    test("storefront renders with X-Rated Tool Belts name", async ({ page }) => {
      await page.goto(`/nex-native/${BUSINESS_SLUG}`, {
        waitUntil: "domcontentloaded",
      });
      // Simple content assertion · if the shop renders, the owner-
      // reassignment left the slug + product list intact.
      await expect(page.locator("body")).toContainText("X-Rated Tool Belts");
    });

    test("storefront product-card backgrounds use contain (transparent)", async ({ page }) => {
      await page.goto(`/nex-native/${BUSINESS_SLUG}`, {
        waitUntil: "domcontentloaded",
      });
      // Switch to the "Tool Rig Bag" section · it's the only section
      // currently containing a product whose image_url is populated
      // (Black X-Rated Utility Duffel Bag · 7fe7b701). The other
      // sections render placeholder-only cards, which don't paint a
      // url() backgroundImage and so can't prove the contain rule.
      const selector = page.locator("select").first();
      if ((await selector.count()) > 0) {
        await selector.selectOption({ label: "Tool Rig Bag" }).catch(async () => {
          // Fallback · pick by index 2 (categories|Scaffolders|Tool Rig Bag).
          await selector.selectOption({ index: 2 });
        });
      }
      // Query every element with a url() background-image · if none
      // exist on this page the assertion is a no-op failure (correct)
      // because we specifically switched to the section containing the
      // image-bearing product.
      const sizes = await page.evaluate(() => {
        const out: string[] = [];
        document.querySelectorAll("*").forEach((el) => {
          const cs = getComputedStyle(el as Element);
          if (cs.backgroundImage && cs.backgroundImage !== "none" && cs.backgroundImage.includes("url(")) {
            out.push(cs.backgroundSize);
          }
        });
        return out;
      });
      expect(sizes.length).toBeGreaterThan(0);
      expect(sizes.some((s) => s.includes("contain"))).toBe(true);
    });
  });
}

test("HQ shop view for x-rated-tool-belts resolves 200 (founder access preserved)", async ({
  request,
}) => {
  const resp = await request.get(`/nex-native/hq/shops/${BUSINESS_SLUG}`);
  expect(resp.status()).toBe(200);
});

// Owner directive 2026-11-28 (video-verification cycle · item #3):
// the uploaded `scaffolders-tool-belts-online.mp4` must play inside
// the main gallery area and inside the enlarged lightbox. Both
// desktop + mobile viewports exercise the same wire-up.
for (const viewport of [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "mobile-pixel7-412x915", width: 412, height: 915 },
]) {
  test.describe(`xrated · video gallery · ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("product page renders a <video> peer in the main gallery area", async ({ page }) => {
      await page.goto(`/nex-native/product/${PRODUCT_ID}`, {
        waitUntil: "domcontentloaded",
      });
      // The thumb-strip video slot is an interactive button labelled
      // "Play product video" · clicking it swaps the active media to
      // the video URL. Assert the main area then contains a <video>
      // element whose src is our uploaded clip.
      const videoThumb = page.locator('button[aria-label="Play product video"]').first();
      await expect(videoThumb).toBeVisible();
      await videoThumb.click();
      const mainVideo = page
        .locator('video[data-nex-product-gallery-main-video][src*="scaffolders-tool-belts-online.mp4"]')
        .first();
      await expect(mainVideo).toBeVisible();
      await expect(mainVideo).toHaveAttribute("controls", "");
    });

    test("enlarge affordance opens the lightbox with a <video controls> peer", async ({ page }) => {
      await page.goto(`/nex-native/product/${PRODUCT_ID}`, {
        waitUntil: "domcontentloaded",
      });
      // Select the video peer, then trigger its enlarge chip. The
      // chip is a separate button (video controls cannot nest in a
      // button) labelled "Enlarge video · <product name>".
      await page.locator('button[aria-label="Play product video"]').first().click();
      const enlarge = page.locator('button[aria-label^="Enlarge video"]').first();
      await expect(enlarge).toBeVisible();
      await enlarge.click();
      // Lightbox stage hosts a <video> for the active peer · the
      // enlarged clip is labelled "<name> · enlarged video".
      const lightboxVideo = page
        .locator('video[aria-label*="enlarged video" i]')
        .first();
      await expect(lightboxVideo).toBeVisible();
      await expect(lightboxVideo).toHaveAttribute("controls", "");
    });
  });
}
