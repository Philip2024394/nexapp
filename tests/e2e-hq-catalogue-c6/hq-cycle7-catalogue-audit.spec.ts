// Cycle 7 · full catalogue audit
//
// Walks every landscape card on
// /nex-native/hq/shops/x-rated-tool-belts/products and extracts
// per-product completion data to `tests/e2e-hq-catalogue-c6/.cycle7-audit.json`.
// Non-destructive · reads only · never persists.
//
// This spec is deliberately permissive — it does NOT fail on
// per-product completeness (that is the owner's report question,
// not an invariant). It only fails if the audit cannot be captured
// at all (page load error, zero cards).

import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

const HQ_PRODUCTS_URL =
  "/nex-native/hq/shops/x-rated-tool-belts/products";

interface ChannelAudit {
  readonly channel: string;
  readonly disabled: boolean;
  readonly priceText: string | null;
  readonly href: string | null;
  readonly freshnessState: string | null;
}

interface ProductAudit {
  readonly productId: string;
  readonly sku: string | null;
  readonly name: string | null;
  readonly status: string | null;
  readonly categoryDropdownSelected: string | null;
  readonly categoryDropdownOptionCount: number;
  readonly landed: string | null;
  readonly recommended: string | null;
  readonly markup: string | null;
  readonly margin: string | null;
  readonly profit: string | null;
  readonly decisionRecommendation: string | null;
  readonly decisionLabel: string | null;
  readonly decisionReason: string | null;
  readonly channels: readonly ChannelAudit[];
  readonly imageMode: "image" | "placeholder" | "unknown";
  readonly bulkTierChipText: string | null;
}

test.describe("Cycle 7 · catalogue audit", () => {
  test("extract per-product completion snapshot from live catalogue", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto(HQ_PRODUCTS_URL, { waitUntil: "domcontentloaded" });

    const cards = page.locator("[data-nex-hq-shop-all-product-row]");
    const total = await cards.count();
    expect(total).toBeGreaterThan(0);

    const audits: ProductAudit[] = [];

    for (let i = 0; i < total; i++) {
      const card = cards.nth(i);

      // Open Admin Details so category dropdown is in DOM.
      const toggle = card.locator("[data-nex-hq-landscape-admin-toggle]");
      if ((await toggle.count()) === 1) {
        const open = await toggle.getAttribute(
          "data-nex-hq-landscape-admin-open",
        );
        if (open === "false") {
          await toggle.click();
        }
      }

      const productId =
        (await card.getAttribute("data-nex-product-id")) ?? "";
      const sku = await card.getAttribute("data-nex-product-sku");
      const name = await card.getAttribute("data-nex-product-name");
      const statusPill = card.locator("[data-nex-product-status-pill]");
      const status =
        (await statusPill.count()) > 0
          ? await statusPill.first().getAttribute("data-nex-product-status-pill")
          : null;

      // Category dropdown
      const select = card.locator("[data-nex-hq-category-move-select]");
      let selected: string | null = null;
      let optionCount = 0;
      if ((await select.count()) === 1) {
        selected = await select.inputValue();
        optionCount = await select.locator("option").count();
      }

      // Commercial sub-block
      const grab = async (sel: string): Promise<string | null> => {
        const el = card.locator(sel);
        if ((await el.count()) === 0) return null;
        return (await el.first().textContent())?.trim() ?? null;
      };
      const landed = await grab("[data-nex-hq-landscape-landed]");
      const recommended = await grab("[data-nex-hq-landscape-recommended]");
      const markup = await grab("[data-nex-hq-landscape-markup]");
      const margin = await grab("[data-nex-hq-landscape-margin]");
      const profit = await grab("[data-nex-hq-landscape-profit]");

      // Decision ribbon
      const decision = card.locator("[data-nex-hq-landscape-decision]");
      let decRec: string | null = null;
      let decLabel: string | null = null;
      let decReason: string | null = null;
      if ((await decision.count()) === 1) {
        decRec = await decision.getAttribute(
          "data-nex-hq-landscape-decision-recommendation",
        );
        const labelEl = decision.locator(
          "[data-nex-hq-landscape-decision-label]",
        );
        if ((await labelEl.count()) > 0) {
          decLabel = (await labelEl.first().textContent())?.trim() ?? null;
        }
        const reasonEl = decision.locator(
          "[data-nex-hq-landscape-decision-reason]",
        );
        if ((await reasonEl.count()) > 0) {
          decReason = (await reasonEl.first().textContent())?.trim() ?? null;
        }
      }

      // Channels · amazon_uk, ebay_uk, shopee_mall, tokopedia
      const channelAudits: ChannelAudit[] = [];
      const channelKeys = [
        "amazon_uk",
        "ebay_uk",
        "shopee_mall",
        "tokopedia",
      ] as const;
      for (const ch of channelKeys) {
        const btn = card.locator(
          `[data-nex-hq-landscape-channel="${ch}"]`,
        );
        const exists = (await btn.count()) > 0;
        if (!exists) {
          channelAudits.push({
            channel: ch,
            disabled: true,
            priceText: null,
            href: null,
            freshnessState: null,
          });
          continue;
        }
        const first = btn.first();
        const disabledAttr = await first.getAttribute(
          "data-nex-hq-landscape-channel-disabled",
        );
        const href = (await first.getAttribute("href")) ?? null;
        const priceEl = first.locator(
          "[data-nex-hq-landscape-channel-price]",
        );
        const priceText =
          (await priceEl.count()) > 0
            ? ((await priceEl.first().textContent())?.trim() ?? null)
            : null;
        const freshEl = first.locator(
          "[data-nex-hq-landscape-channel-freshness]",
        );
        const freshState =
          (await freshEl.count()) > 0
            ? await freshEl
                .first()
                .getAttribute("data-nex-hq-landscape-channel-freshness")
            : null;
        channelAudits.push({
          channel: ch,
          disabled: disabledAttr === "true",
          priceText,
          href,
          freshnessState: freshState,
        });
      }

      // Image vs placeholder
      const imgArea = card.locator("[data-nex-hq-product-image-area]");
      let imageMode: "image" | "placeholder" | "unknown" = "unknown";
      if ((await imgArea.count()) > 0) {
        const placeholder = imgArea.locator(
          "[data-nex-hq-product-image-placeholder]",
        );
        const img = imgArea.locator("[data-nex-hq-product-image]");
        if ((await img.count()) > 0) imageMode = "image";
        else if ((await placeholder.count()) > 0) imageMode = "placeholder";
      }

      // Bulk tier chip
      const bulkChip = card.locator(
        "[data-nex-hq-landscape-bulk-tier-chip]",
      );
      const bulkText =
        (await bulkChip.count()) > 0
          ? ((await bulkChip.first().textContent())?.trim() ?? null)
          : null;

      audits.push({
        productId,
        sku,
        name,
        status,
        categoryDropdownSelected: selected,
        categoryDropdownOptionCount: optionCount,
        landed,
        recommended,
        markup,
        margin,
        profit,
        decisionRecommendation: decRec,
        decisionLabel: decLabel,
        decisionReason: decReason,
        channels: channelAudits,
        imageMode,
        bulkTierChipText: bulkText,
      });
    }

    const out = {
      capturedAt: new Date().toISOString(),
      url: HQ_PRODUCTS_URL,
      totalCards: total,
      products: audits,
    };
    const outPath = path.resolve(
      __dirname,
      ".cycle7-audit.json",
    );
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8");
    console.log(`\nCycle 7 audit written · ${outPath} · ${total} products`);
  });
});
