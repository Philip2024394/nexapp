"use client";

// src/app/nex-native/chat/peer/[accountId]/_e2e-order-card-detector.tsx
//
// Universal Chat-Based Order Submission · reader hydration.
// Owner directive 2026-11-30.
// ----------------------------------------------------------------
// Sibling to E2eDecryptor. After a bubble is decrypted (marked
// `data-nex-msg-decrypted="true"` by the decryptor), if its plaintext
// body starts with the literal sentinel "NEX_ORDER_V1\n" we parse the
// JSON payload that follows and replace the raw JSON text inside the
// bubble body with a human-readable order card: shop · items ·
// subtotal · buyer · delivery address · optional message.
//
// Why a sibling component (not a shell change)
// --------------------------------------------
// The shell (`_portrait-bloom-shell.tsx`) already has a cleartext
// cart-card branch keyed off `m.attachment_cart` · but that branch
// only fires when `attachment_meta.cart` is populated (cleartext
// column). The universal chat-based order submission flow deliberately
// keeps attachment_meta NULL so Supabase never sees PII · the order
// JSON lives inside the encrypted body and is only decryptable by
// the shop owner's + the buyer's own devices. Adding the renderer as
// a sibling keeps the shell untouched and matches the ChatTranslation
// Layer pattern (also a decryption-time renderer).
//
// Design notes
// ------------
//  · Reads the post-decrypt body from the DOM. Never mutates the
//    cached plaintext · the decryptor + IDB cache still hold the
//    full original string for history.
//  · No PII is logged or sent anywhere · all rendering is confined
//    to the bubble body element.
//  · Idempotent · marks processed bubbles with `data-nex-order-card`
//    (values: `rendered`, `no`, `parse-failed`, `unsupported-version`)
//    so MutationObserver re-fires don't double-render or re-parse.
//  · Non-invasive · if the body does not match the sentinel, the
//    bubble is left exactly as the decryptor produced it.

import * as React from "react";

const SENTINEL = "NEX_ORDER_V1\n";

interface OrderPayloadV1 {
  readonly v: 1;
  readonly order_id?: string;
  readonly created_at_iso?: string;
  readonly shop?: {
    readonly id?: string;
    readonly slug?: string;
    readonly display_name?: string;
  };
  readonly currency?: string;
  readonly items?: ReadonlyArray<{
    readonly product_id?: string;
    readonly kind?: string;
    readonly name?: string;
    readonly price_pence?: number;
    readonly currency?: string;
    readonly quantity?: number;
    readonly image_url?: string | null;
    readonly variants?: ReadonlyArray<string>;
  }>;
  readonly subtotal_pence?: number;
  readonly item_count?: number;
  readonly buyer?: {
    readonly name?: string;
    readonly email?: string;
    readonly phone?: string | null;
  };
  readonly delivery_address?: string;
  readonly message?: string | null;
  readonly send_intent_id?: string;
}

function formatMoney(
  pence: number | undefined,
  currency: string | undefined,
): string {
  if (typeof pence !== "number" || !Number.isFinite(pence)) return "";
  const amount = (pence / 100).toFixed(2);
  const c = (currency || "").toUpperCase();
  return c ? `${c} ${amount}` : amount;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderCard(order: OrderPayloadV1): string {
  const shop = escapeHtml(order.shop?.display_name ?? "shop");
  const itemCount =
    order.item_count ??
    (order.items?.reduce((s, it) => s + (it.quantity ?? 0), 0) ?? 0);
  const subtotal = formatMoney(order.subtotal_pence, order.currency);
  const buyerName = escapeHtml(order.buyer?.name ?? "");
  const buyerEmail = escapeHtml(order.buyer?.email ?? "");
  const buyerPhone = order.buyer?.phone ? escapeHtml(order.buyer.phone) : "";
  const deliveryAddress = escapeHtml(order.delivery_address ?? "");
  const note = order.message ? escapeHtml(order.message) : "";

  const itemRows = (order.items ?? [])
    .map((it) => {
      const name = escapeHtml(it.name ?? "");
      const qty = it.quantity ?? 0;
      const line = formatMoney(
        (it.price_pence ?? 0) * qty,
        it.currency ?? order.currency,
      );
      const vars = (it.variants ?? []).map(escapeHtml).join(" · ");
      return `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="min-width:0;">
          <div style="font-weight:500;">${qty} × ${name}</div>
          ${vars ? `<div style="font-size:11px;opacity:0.65;">${vars}</div>` : ""}
        </div>
        <div style="white-space:nowrap;font-variant-numeric:tabular-nums;">${escapeHtml(line)}</div>
      </div>`;
    })
    .join("");

  return `<div data-nex-order-card-root data-testid="nex-order-card" style="display:flex;flex-direction:column;gap:8px;padding:8px 0;min-width:240px;">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.7;">
      <span data-testid="nex-order-card-header">Order · ${shop}</span>
    </div>
    <div data-testid="nex-order-card-items">${itemRows || `<div style="opacity:0.6;font-style:italic;">(no items)</div>`}</div>
    <div style="display:flex;justify-content:space-between;gap:8px;font-weight:600;">
      <div>${itemCount} ${itemCount === 1 ? "item" : "items"} · subtotal</div>
      <div data-testid="nex-order-card-subtotal" style="font-variant-numeric:tabular-nums;">${escapeHtml(subtotal)}</div>
    </div>
    <div style="height:1px;background:rgba(255,255,255,0.12);margin:4px 0;"></div>
    <div style="display:flex;flex-direction:column;gap:3px;font-size:12px;">
      ${buyerName ? `<div data-testid="nex-order-card-buyer-name"><span style="opacity:0.6;">Buyer:</span> ${buyerName}</div>` : ""}
      ${buyerEmail ? `<div data-testid="nex-order-card-buyer-email"><span style="opacity:0.6;">Email:</span> ${buyerEmail}</div>` : ""}
      ${buyerPhone ? `<div data-testid="nex-order-card-buyer-phone"><span style="opacity:0.6;">Phone:</span> ${buyerPhone}</div>` : ""}
      ${deliveryAddress ? `<div data-testid="nex-order-card-delivery"><span style="opacity:0.6;">Deliver to:</span><br>${deliveryAddress.replace(/\n/g, "<br>")}</div>` : ""}
      ${note ? `<div data-testid="nex-order-card-note" style="margin-top:4px;padding:6px 8px;background:rgba(255,255,255,0.06);border-radius:8px;"><span style="opacity:0.6;">Note:</span> ${note}</div>` : ""}
    </div>
  </div>`;
}

export function E2eOrderCardDetector(): null {
  React.useEffect(() => {
    let cancelled = false;

    const scan = () => {
      if (cancelled) return;
      const decryptedNodes = document.querySelectorAll<HTMLElement>(
        '[data-nex-msg-decrypted="true"]:not([data-nex-order-card])',
      );
      for (const node of Array.from(decryptedNodes)) {
        const id = node.dataset.nexMsgId;
        if (!id) continue;
        const bodyEl = document.querySelector<HTMLElement>(
          `[data-nex-msg-body="${cssEscape(id)}"]`,
        );
        if (!bodyEl) continue;
        const text = bodyEl.textContent ?? "";
        if (!text.startsWith(SENTINEL)) {
          // Not an order bubble · leave alone forever.
          node.setAttribute("data-nex-order-card", "no");
          continue;
        }
        const jsonPart = text.slice(SENTINEL.length);
        let order: OrderPayloadV1 | null = null;
        try {
          order = JSON.parse(jsonPart) as OrderPayloadV1;
        } catch {
          node.setAttribute("data-nex-order-card", "parse-failed");
          continue;
        }
        if (!order || order.v !== 1) {
          node.setAttribute("data-nex-order-card", "unsupported-version");
          continue;
        }
        bodyEl.innerHTML = renderCard(order);
        node.setAttribute("data-nex-order-card", "rendered");
      }
    };

    scan();
    const obs = new MutationObserver(() => scan());
    obs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-nex-msg-decrypted"],
    });

    return () => {
      cancelled = true;
      obs.disconnect();
    };
  }, []);

  return null;
}

function cssEscape(s: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(s);
  }
  return s.replace(/["\\]/g, "\\$&");
}
