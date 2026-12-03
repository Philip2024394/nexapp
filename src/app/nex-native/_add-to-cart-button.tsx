"use client";

// src/app/nex-native/_add-to-cart-button.tsx
//
// Bridge 22 · Small "Add to cart" button that writes into
// localStorage. Reusable across the shop landing product cards,
// the product detail page, the menu page dish cards, and the
// menu-first shop landing.
//
// Deduplication: if an item with the same (shop_id, id, variants)
// already exists, we bump its quantity by qtyToAdd rather than
// creating a duplicate line.

import { useRef, useState } from "react";
import {
  NEX_CART_STORAGE_KEY,
  type NexCartItem,
} from "@/lib/nex-native/cart-types";
import {
  selectPublicTierForQuantity,
  type PublicMultiBuyQuote,
  type PublicMultiBuyTier,
} from "@/lib/nex-native/multi-buy/public";
import { MULTI_BUY_STATUS } from "@/lib/nex-native/multi-buy/types";

export interface AddToCartItemInit {
  kind: "product" | "menu_item";
  id: string;
  shop_id: string;
  shop_slug: string;
  shop_owner_account_id: string;
  shop_display_name: string;
  /** Bridge 25c · frozen at add-time so /cart can estimate bike
   *  delivery without re-fetching the seller row. */
  shop_lat?: number | null;
  shop_lng?: number | null;
  name: string;
  price_pence: number;
  currency: string;
  image_url: string | null;
  variants?: string[];
  /** Bridge 23c-3 · perk tokens attached to a menu-item line ·
   *  frozen on the cart-line so the seller sees the same chips the
   *  buyer saw at add-time even if the dish changes later. */
  perks?: string[];
  perks_note?: string | null;
  qty?: number;
  /** Universal multi-buy · owner-sealed 2026-12-03. When the product
   *  carries an approved landed cost, the server emits a public
   *  (cost-scrubbed) three-tier quote. The button re-selects the
   *  tier for the resulting line quantity (after dedupe bump) so a
   *  2-unit line topped up by 3 flips from Buy 1 to Buy 3 cleanly ·
   *  then freezes the matching unit price / total on the cart line.
   *  Non-X-Rated products omit this and keep the flat `price_pence`. */
  multi_buy_quote?: PublicMultiBuyQuote;
}

export function AddToCartButton({
  item,
  extras = [],
  label = "Add to cart",
  tone = "primary",
  compact = false,
}: {
  item: AddToCartItemInit;
  // Owner directive 2026-12-01 · optional extra cart lines written in
  // the same operation as `item` (one localStorage write, one dedupe
  // pass per entry). Powers the walkie-talkie / belt-pouch cross-sell
  // (Option 2) where ticking the "add matching pouch" checkbox on the
  // radio product page adds BOTH the radio pack AND the pouch to the
  // cart as separate line items in a single tap. Backward-compatible:
  // existing callers pass no `extras` and behave exactly as before.
  extras?: AddToCartItemInit[];
  label?: string;
  // Owner directive 2026-11-29 · added "white" tone for the product
  // detail page CTA · solid white body, dark ink, orange hairline
  // so the button reads as active (not the faint blue ghost tint
  // the prior "ghost" tone rendered as). Existing callers using
  // "primary" / "ghost" / "green" are untouched.
  tone?: "primary" | "ghost" | "green" | "white";
  compact?: boolean;
}) {
  const [added, setAdded] = useState(false);
  // C-0 fix 2026-10-30 · honest failure state. Previously a
  // localStorage write that threw was silently swallowed and the
  // button never changed, so the user had no idea whether the
  // product had actually been added. We now surface the failure
  // explicitly ("Not added · tap to retry") so the customer is
  // never told an action succeeded when it did not.
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  // Synchronous dedupe guard. `useState` lags by one render cycle,
  // so a fast double-tap could execute the write twice before React
  // flipped the pending state. A ref flips immediately, so the
  // second tap sees `busyRef.current === true` and bails out,
  // preventing a duplicate quantity bump.
  const busyRef = useRef(false);

  function onClick() {
    if (busyRef.current || added) return;
    busyRef.current = true;
    setPending(true);
    setFailed(false);

    let ok = false;
    try {
      // Pre-flight storage probe. Some browsers (iOS private mode,
      // storage-quota exceeded) throw on the first access rather
      // than at setItem time; we need an honest fail before the
      // write even begins.
      if (typeof window === "undefined" || !window.localStorage) {
        throw new Error("storage-unavailable");
      }
      const raw = window.localStorage.getItem(NEX_CART_STORAGE_KEY);
      // Defensive parse · earlier partial writes or a schema change
      // can leave a non-array / malformed value under the key. If we
      // let JSON.parse throw, the whole add aborts and the honest
      // failure state reads as if the button itself is broken. Treat
      // any unparseable or non-array value as an empty cart so the
      // new line still writes cleanly · the stale blob is overwritten
      // in the setItem below.
      let arr: NexCartItem[] = [];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            arr = parsed as NexCartItem[];
          } else {
            console.warn(
              "[nex-cart] stored value was not an array · resetting",
              parsed,
            );
          }
        } catch (parseErr) {
          console.warn(
            "[nex-cart] stored cart JSON was corrupt · resetting",
            parseErr,
          );
        }
      }
      // Owner directive 2026-12-01 · when `extras` is supplied the
      // button writes the primary `item` AND each extra as its own
      // line in a single localStorage update. Each entry goes through
      // the same dedupe pass so repeat taps bump the existing line
      // rather than creating duplicates. One write = one event dispatch
      // = the header cart pill updates once.
      const targets: AddToCartItemInit[] = [item, ...extras];
      for (const t of targets) {
        const tVariants = t.variants ?? [];
        const tQtyToAdd = t.qty ?? 1;
        const tDedupeKey = `${t.shop_id}::${t.id}::${tVariants
          .slice()
          .sort()
          .join("|")}`;
        const tExistingIdx = arr.findIndex(
          (x) => x && `${x.shop_id}::${x.id}::${(x.variants ?? [])
            .slice()
            .sort()
            .join("|")}` === tDedupeKey,
        );

        // Universal multi-buy snapshot resolver (owner-sealed 2026-12-03).
        // · When the caller passes a `multi_buy_quote`, re-derive the
        //   tier against the FINAL line quantity (after dedupe bump),
        //   then freeze the unit price + total matching that tier onto
        //   the cart line. `price_pence` is set to the tier unit price
        //   so the legacy `qty × price_pence` cart math continues to
        //   produce the correct per-line subtotal unchanged.
        // · When the quote is COST_PENDING, the add is REFUSED — we do
        //   NOT silently fall back to any invented price. This matches
        //   the HQ UI's "COST PENDING" chip and prevents a tampered /
        //   stale client from completing a purchase at the old flat
        //   price after an admin flipped the product to pending.
        const existingQty =
          tExistingIdx >= 0 ? arr[tExistingIdx]!.quantity || 1 : 0;
        const finalQty = existingQty + tQtyToAdd;

        let appliedTier: PublicMultiBuyTier | null = null;
        if (t.multi_buy_quote) {
          if (t.multi_buy_quote.status !== MULTI_BUY_STATUS.READY) {
            // Refuse the entire add · caller shows COST PENDING in-UI.
            throw new Error("MULTI_BUY_COST_PENDING");
          }
          appliedTier = selectPublicTierForQuantity(
            t.multi_buy_quote,
            finalQty,
          );
          if (appliedTier === null) {
            throw new Error("MULTI_BUY_NO_TIER_FOR_QUANTITY");
          }
        }

        const effectiveUnitPricePence =
          appliedTier !== null ? appliedTier.unitPricePence : t.price_pence;
        const effectiveTotalPricePence =
          appliedTier !== null
            ? appliedTier.unitPricePence * finalQty
            : effectiveUnitPricePence * finalQty;

        const multiBuySnapshot: Partial<NexCartItem> =
          appliedTier !== null && t.multi_buy_quote
            ? {
                multi_buy_tier_quantity: appliedTier.quantity,
                multi_buy_markup_bps: appliedTier.markupBps,
                multi_buy_unit_price_pence: appliedTier.unitPricePence,
                multi_buy_total_price_pence: effectiveTotalPricePence,
                multi_buy_approved_at: t.multi_buy_quote.computedAt,
                multi_buy_status: MULTI_BUY_STATUS.READY,
              }
            : {};

        if (tExistingIdx >= 0) {
          arr[tExistingIdx] = {
            ...arr[tExistingIdx]!,
            quantity: finalQty,
            // When a multi-buy tier applies, overwrite price_pence so
            // the cart subtotal math reflects the new tier. For legacy
            // flat-price lines we leave price_pence untouched · the
            // existing per-unit price from the first add remains.
            ...(appliedTier !== null
              ? { price_pence: effectiveUnitPricePence }
              : {}),
            ...multiBuySnapshot,
          };
        } else {
          arr.push({
            key:
              typeof crypto !== "undefined" && "randomUUID" in crypto
                ? crypto.randomUUID()
                : `${tDedupeKey}::${Date.now()}`,
            kind: t.kind,
            id: t.id,
            shop_id: t.shop_id,
            shop_slug: t.shop_slug,
            shop_owner_account_id: t.shop_owner_account_id,
            shop_display_name: t.shop_display_name,
            shop_lat: t.shop_lat ?? null,
            shop_lng: t.shop_lng ?? null,
            name: t.name,
            price_pence: effectiveUnitPricePence,
            currency: t.currency,
            image_url: t.image_url,
            quantity: tQtyToAdd,
            variants: tVariants,
            perks: t.perks ?? [],
            perks_note: t.perks_note ?? null,
            note: null,
            added_at: Date.now(),
            ...multiBuySnapshot,
          });
        }
      }
      // The write is the authoritative success boundary. If this
      // throws (quota exceeded, SecurityError, disk full) we fall
      // into the catch and `ok` stays `false`.
      window.localStorage.setItem(NEX_CART_STORAGE_KEY, JSON.stringify(arr));
      // Persistence confirmed · flip `ok` immediately. The event
      // dispatch is best-effort notification only and MUST NOT be
      // able to downgrade a successful write into a reported failure
      // (owner-authorised correction 2026-10-30 · a dispatch failure
      // following a successful setItem would otherwise cause the UI
      // to prompt a retry that double-adds the quantity).
      ok = true;
      try {
        window.dispatchEvent(new CustomEvent("nex-cart-changed"));
      } catch {
        /* Dispatch failure is extremely rare (document teardown).
           Persistence stands; downstream listeners catch up on the
           next storage event or page refresh. */
      }
    } catch (err) {
      // Owner directive 2026-11-29 · surface the actual exception so
      // "Not added · tap to retry" has a diagnostic trail in DevTools
      // instead of a silent swallow. Prior silent catch made it
      // impossible to tell quota-exceeded from a parse failure from
      // a SecurityError.
      console.error("[nex-cart] add-to-cart write failed", err);
      ok = false;
    }

    setPending(false);
    if (ok) {
      setAdded(true);
      setTimeout(() => {
        setAdded(false);
        busyRef.current = false;
      }, 1400);
    } else {
      setFailed(true);
      // Longer visible failure window than success so the user has
      // time to notice it and retry. Clears the busy flag so the
      // retry tap is accepted.
      setTimeout(() => {
        setFailed(false);
        busyRef.current = false;
      }, 2400);
    }
  }

  const isGreen = tone === "green" || added;
  const isRed = failed;
  const isPrimary = tone === "primary" && !added && !failed;
  const isWhite = tone === "white" && !added && !failed;
  const isGhost = tone === "ghost" && !added && !failed;
  void isGhost;

  const buttonLabel = failed
    ? "Not added · tap to retry"
    : pending
      ? "Adding…"
      : added
        ? "✓ Added"
        : label;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={buttonLabel}
      aria-live={failed || added ? "polite" : undefined}
      disabled={pending}
      style={{
        // Owner directive 2026-11-29 · "add to cart does not work" ·
        // when tone="white" (product detail page CTA) render at the
        // same prominence as the sibling "Ask Question" button: full
        // width, 52px minHeight, pill, 16pt font, so the button reads
        // as a primary call-to-action instead of a small chip under
        // the orange Ask Question row. Other tones (primary/ghost/
        // green) keep their original compact-friendly footprint.
        width: tone === "white" ? "100%" : undefined,
        minHeight: tone === "white" ? 52 : undefined,
        padding:
          tone === "white"
            ? "14px 18px"
            : compact
              ? "6px 12px"
              : "10px 14px",
        borderRadius: tone === "white" ? 999 : compact ? 999 : 12,
        background: isRed
          ? "linear-gradient(180deg, #FF4B5C 0%, #C8102E 100%)"
          : isGreen
            ? "linear-gradient(180deg, #22E37A 0%, #16D66B 100%)"
            : isPrimary
              ? "linear-gradient(180deg, #FF9033 0%, #FF7200 100%)"
              : isWhite
                ? "#FFFFFF"
                : "rgba(0,175,255,0.14)",
        border: isRed
          ? "1px solid rgba(200,16,46,0.65)"
          : isGreen
            ? "1px solid rgba(22,214,107,0.55)"
            : isPrimary
              ? "1px solid rgba(255,114,0,0.6)"
              : isWhite
                ? "1px solid rgba(255,114,0,0.75)"
                : "1px solid rgba(0,175,255,0.5)",
        color: isRed
          ? "#FFFFFF"
          : isGreen
            ? "#0B0F1A"
            : isPrimary
              ? "#0B0F1A"
              : isWhite
                ? "#0B0F1A"
                : "#F4F7FC",
        fontSize: tone === "white" ? 16 : compact ? 10 : 12,
        fontWeight: tone === "white" ? 900 : 800,
        letterSpacing: tone === "white" ? "0.01em" : "0.06em",
        textTransform: tone === "white" ? "none" : "uppercase",
        display: tone === "white" ? "inline-flex" : undefined,
        alignItems: tone === "white" ? "center" : undefined,
        justifyContent: tone === "white" ? "center" : undefined,
        gap: tone === "white" ? 8 : undefined,
        cursor: pending ? "wait" : "pointer",
        opacity: pending ? 0.75 : 1,
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        boxShadow: isRed
          ? "0 6px 14px rgba(200,16,46,0.4), inset 0 1px 0 rgba(255,255,255,0.28)"
          : isGreen
            ? "0 6px 14px rgba(22,214,107,0.35), inset 0 1px 0 rgba(255,255,255,0.28)"
            : isPrimary
              ? "0 6px 14px rgba(255,114,0,0.35), inset 0 1px 0 rgba(255,255,255,0.28)"
              : isWhite
                ? "0 4px 10px rgba(0,0,0,0.12)"
                : "none",
        transition: "background 160ms ease",
        // Keep the button under any full-card <a> overlays by making
        // it position: relative so it sits above via stacking.
        position: "relative",
        zIndex: 4,
      }}
    >
      {buttonLabel}
    </button>
  );
}
