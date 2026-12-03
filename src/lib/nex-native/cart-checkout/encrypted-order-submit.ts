// src/lib/nex-native/cart-checkout/encrypted-order-submit.ts
//
// Universal Chat-Based Order Submission · client-side submit module.
// Owner directive 2026-11-30. Supersedes the X-Rated-specific plaintext
// cart-order server action.
//
// Delivery contract
// -----------------
// This module runs in the buyer's browser. It takes the typed-in order
// details from the checkout sheet and delivers them to the shop owner
// as a single end-to-end-encrypted peer-message bubble. Zero plaintext
// PII touches Supabase: the delivery address, phone number, buyer_notes
// and cart snapshot travel ONLY inside the ciphertext column on
// nex_peer_message. The server never sees any of those fields in
// cleartext · the `attachment_meta` cleartext column stays NULL.
//
// Body envelope
// -------------
// The decrypted body is the literal string:
//
//     NEX_ORDER_V1
//     {"order_id":"...", "shop":{...}, "items":[...], "delivery":{...}, ...}
//
// A single header line followed by a line break followed by a JSON
// object that the reader parses. The sentinel exists so the normal
// peer-chat reader can render the bubble as an order card instead of
// an opaque text message · see
// src/app/nex-native/chat/peer/[accountId]/_e2e-order-card-detector.tsx.
//
// Why a body sentinel instead of attachment_type='cart_order'
// -----------------------------------------------------------
// The sealed DB CHECK on nex_peer_message blocks attachment_type=
// 'cart_order' on encrypted rows (Migration 093 + 004 CHECK). The order
// data lives in the ciphertext body with attachment_type=NULL. No
// migration required.

"use client";

import { sendEncryptedPeerMessage } from "@/lib/nex-native/crypto/encrypted-send";
import {
  ensureCartConversationAction,
  provisionCartCheckoutAccountAction,
  upsertDeviceKeyAction,
} from "@/app/nex-native/_actions";
import {
  ensureDeviceKey,
  publicKeyBase64,
} from "@/lib/nex-native/crypto/device-key";
import { clearDeviceKeyCache } from "@/lib/nex-native/crypto/device-key-cache";

/** Shape of the order the sheet hands to this module. All PII-bearing
 *  fields live here and are destined for the encrypted body only. */
export interface EncryptedCartOrderInput {
  readonly shop: {
    readonly id: string;
    readonly slug: string;
    readonly display_name: string;
    readonly owner_account_id: string;
  };
  readonly currency: string;
  readonly items: ReadonlyArray<{
    readonly product_id: string;
    readonly kind: "product" | "menu_item";
    readonly name: string;
    readonly price_pence: number;
    readonly currency: string;
    readonly quantity: number;
    readonly image_url: string | null;
    readonly variants: ReadonlyArray<string>;
    /** Universal multi-buy snapshot (owner-sealed 2026-12-03). Frozen
     *  at add-to-cart time · verified server-side against the DB
     *  approved cost before the order is written. Optional so menu
     *  items and legacy flat-price products keep sending the same
     *  shape unchanged. */
    readonly multi_buy_tier_quantity?: 1 | 3 | 10;
    readonly multi_buy_markup_bps?: number;
    readonly multi_buy_unit_price_pence?: number;
    readonly multi_buy_total_price_pence?: number;
    readonly multi_buy_approved_at?: string;
    readonly multi_buy_status?: "READY" | "COST_PENDING";
  }>;
  /** Buyer identity · name + email are REQUIRED. */
  readonly buyer: {
    readonly name: string;
    readonly email: string;
    /** Optional · lives only in the encrypted body. */
    readonly phone: string | null;
  };
  /** Delivery details · free-form string. Lives only in the encrypted body. */
  readonly delivery_address: string;
  /** Optional free-form message from buyer to shop. */
  readonly message: string | null;
  /** Client-generated UUID. Reused across retries of the SAME submission
   *  so the partial-unique index on (sender_account_id, send_intent_id)
   *  dedupes a double-tap. */
  readonly send_intent_id: string;
}

export type EncryptedCartOrderOutcome =
  | {
      readonly ok: true;
      readonly peer_account_id: string;
      readonly conversation_id: string;
      readonly message_group_id: string;
    }
  | { readonly ok: false; readonly reason: "invalid_email" }
  | { readonly ok: false; readonly reason: "missing_name" }
  | { readonly ok: false; readonly reason: "missing_address" }
  | { readonly ok: false; readonly reason: "pre_existing_auth_user" }
  | { readonly ok: false; readonly reason: "unauthenticated" }
  | { readonly ok: false; readonly reason: "self_message_refused" }
  | { readonly ok: false; readonly reason: "recipient_contacts_only" }
  | { readonly ok: false; readonly reason: "no_peer_devices" }
  | { readonly ok: false; readonly reason: "no_self_devices" }
  | { readonly ok: false; readonly reason: "encrypt_failed"; readonly message?: string }
  | { readonly ok: false; readonly reason: "http_failed"; readonly message?: string }
  | { readonly ok: false; readonly reason: "server_error"; readonly message?: string };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Submit a cart order as a single end-to-end-encrypted peer-message.
 *  Minting the buyer's NEX account is included · the server action
 *  short-circuits if there is already a session. */
export async function sendEncryptedCartOrder(
  input: EncryptedCartOrderInput,
): Promise<EncryptedCartOrderOutcome> {
  // ---------------------------------------------------------------
  // 1. Client-side shape validation. The server validates again but
  //    we refuse to hit the network with obviously-broken input.
  // ---------------------------------------------------------------
  const name = input.buyer.name.trim();
  const email = input.buyer.email.trim().toLowerCase();
  const address = input.delivery_address.trim();
  if (!name || name.length > 80) return { ok: false, reason: "missing_name" };
  if (!email || !EMAIL_SHAPE.test(email) || email.length > 254) {
    return { ok: false, reason: "invalid_email" };
  }
  if (!address) return { ok: false, reason: "missing_address" };

  // ---------------------------------------------------------------
  // 2. Provision account + session. Short-circuits for returning
  //    customers who are already signed in. We don't send phone,
  //    delivery address, country, or any order-related field.
  // ---------------------------------------------------------------
  const provisionResult = await provisionCartCheckoutAccountAction({
    email,
    display_name: name,
  });
  if (!provisionResult.ok) {
    if (provisionResult.reason === "pre_existing_auth_user") {
      return { ok: false, reason: "pre_existing_auth_user" };
    }
    if (provisionResult.reason === "invalid_email") {
      return { ok: false, reason: "invalid_email" };
    }
    if (provisionResult.reason === "missing_name") {
      return { ok: false, reason: "missing_name" };
    }
    return {
      ok: false,
      reason: "server_error",
      message: provisionResult.message,
    };
  }

  // ---------------------------------------------------------------
  // 2b. Register this browser's Curve25519 device key on the server
  //    so `sendEncryptedPeerMessage` can enumerate at least one
  //    self-device at fan-out time. DeviceKeyHub only mounts on the
  //    peer chat page · a brand-new signup from the cart has not
  //    visited that page yet, so without this registration the send
  //    would refuse with `no_self_devices`. Idempotent · the existing
  //    IDB key is reused and the server upsert refreshes last_seen_at.
  // ---------------------------------------------------------------
  try {
    const dev = await ensureDeviceKey();
    const fd = new FormData();
    fd.set("device_id", dev.deviceId);
    fd.set("public_key", publicKeyBase64(dev.publicKey));
    const reg = await upsertDeviceKeyAction(fd);
    if (reg.ok) {
      clearDeviceKeyCache();
    }
    // A failed registration is NOT fatal here · the subsequent send
    // will surface the typed `no_self_devices` refusal if the server
    // really did not persist the key. We don't swallow that signal.
  } catch (err) {
    return {
      ok: false,
      reason: "encrypt_failed",
      message: (err as Error).message,
    };
  }

  // ---------------------------------------------------------------
  // 3. Ensure the shop-owner conversation exists and this buyer is
  //    permitted to send into it. The server enforces the recipient's
  //    who_can_message policy here · we surface the typed refusal.
  // ---------------------------------------------------------------
  const convResult = await ensureCartConversationAction(
    input.shop.owner_account_id,
  );
  if (!convResult.ok) {
    return { ok: false, reason: convResult.reason } as EncryptedCartOrderOutcome;
  }

  // ---------------------------------------------------------------
  // 4. Build the clear-text order payload. This is the plaintext the
  //    crypto layer encrypts in this browser · the server never sees it.
  // ---------------------------------------------------------------
  const orderId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `nxo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const subtotalPence = input.items.reduce(
    (s, it) => s + it.price_pence * it.quantity,
    0,
  );
  const itemCount = input.items.reduce((s, it) => s + it.quantity, 0);

  const order = {
    v: 1,
    order_id: orderId,
    created_at_iso: new Date().toISOString(),
    shop: {
      id: input.shop.id,
      slug: input.shop.slug,
      display_name: input.shop.display_name,
    },
    currency: input.currency,
    items: input.items.map((it) => ({
      product_id: it.product_id,
      kind: it.kind,
      name: it.name,
      price_pence: it.price_pence,
      currency: it.currency,
      quantity: it.quantity,
      image_url: it.image_url,
      variants: [...it.variants],
      // Universal multi-buy snapshot · owner-sealed 2026-12-03. The
      // encrypted plaintext IS the authoritative merchant record of
      // the order. Freezing the tier metadata here guarantees that
      // "changing a product's price later must not change an existing
      // customer's order" (owner directive). Server-side validation
      // in sendCartOrderAction rejects the whole submit before this
      // body is encrypted if the snapshot doesn't match the DB
      // approved cost, so the client cannot slip a tampered price
      // past the gate.
      ...(it.multi_buy_tier_quantity !== undefined
        ? {
            multi_buy_tier_quantity: it.multi_buy_tier_quantity,
            multi_buy_markup_bps: it.multi_buy_markup_bps ?? null,
            multi_buy_unit_price_pence:
              it.multi_buy_unit_price_pence ?? null,
            multi_buy_total_price_pence:
              it.multi_buy_total_price_pence ?? null,
            multi_buy_approved_at: it.multi_buy_approved_at ?? null,
            multi_buy_status: it.multi_buy_status ?? null,
          }
        : {}),
    })),
    subtotal_pence: subtotalPence,
    item_count: itemCount,
    buyer: {
      name,
      email,
      phone: input.buyer.phone?.trim() || null,
    },
    delivery_address: address,
    message: input.message?.trim() || null,
    send_intent_id: input.send_intent_id,
  };

  const plaintext = "NEX_ORDER_V1\n" + JSON.stringify(order);

  // ---------------------------------------------------------------
  // 5. Encrypt + POST. The plaintext never leaves this browser except
  //    as ciphertext fanned out to the shop owner's registered
  //    devices + this buyer's own devices (so the buyer can see their
  //    own order in chat afterwards).
  // ---------------------------------------------------------------
  const send = await sendEncryptedPeerMessage({
    conversationId: convResult.conversation_id,
    peerAccountId: input.shop.owner_account_id,
    selfAccountId: convResult.self_account_id,
    plaintext,
    attachmentType: null,
    attachmentMeta: null,
    attachmentUrl: null,
  });

  if (!send.ok) {
    return { ok: false, reason: send.error, message: send.message } as EncryptedCartOrderOutcome;
  }

  return {
    ok: true,
    peer_account_id: input.shop.owner_account_id,
    conversation_id: convResult.conversation_id,
    message_group_id: send.messageGroupId,
  };
}
