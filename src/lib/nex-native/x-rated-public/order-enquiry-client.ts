// src/lib/nex-native/x-rated-public/order-enquiry-client.ts
//
// Owner directive 2026-12-05 · Order-Enquiry Model + Navigation
// Doctrine. Small client-side wrapper over the existing nex_cart_v1
// localStorage key so /x-rated reuses the single cart store rather
// than creating a parallel system (owner rule: "keep the existing
// cart and storage · do not create a second storage system").
//
// Important semantic boundary:
// - We write + read lines in the existing NexCartItem shape so the
//   same localStorage entry survives alongside any main-app cart
//   lines a buyer may have accumulated.
// - We DO NOT invoke the nex-native peer-message send flow. The
//   /x-rated "Submit Order Enquiry" path opens a WhatsApp link
//   with a formatted enquiry payload and the customer's own
//   details · this is consistent with the X-Rated contact rail.
//   Submission creates an enquiry only · no stock reserve · no
//   price lock · no payment capture · no chat bubble.

"use client";

import {
  NEX_CART_STORAGE_KEY,
  type NexCartItem,
} from "@/lib/nex-native/cart-types";
import {
  XRATED_BUSINESS_ID,
  XRATED_BRAND_NAME,
} from "./config";

/** DOM event name the components dispatch on `window` so pages can
 *  subscribe to cart changes without a React context. We dispatch
 *  the same event name the main-app cart uses when possible, but
 *  listen to BOTH so this module stays independent. */
const EVT = "nex-xrated-order-enquiry-changed";

/** Separate localStorage key for the customer-details block so a
 *  buyer who's filled them in once doesn't have to retype. Plain
 *  JSON; no secrets. */
const CUSTOMER_KEY = "nex_xrated_enquiry_customer_v1";

export interface XRatedCustomerDetails {
  readonly name: string;
  readonly business: string;
  readonly email: string;
  readonly phone: string;
  readonly deliveryCountry: string;
  readonly deliveryAddress: string;
}

export const XRATED_CUSTOMER_EMPTY: XRatedCustomerDetails = {
  name: "",
  business: "",
  email: "",
  phone: "",
  deliveryCountry: "",
  deliveryAddress: "",
};

/** Safe JSON parse · returns fallback on error so a corrupt
 *  localStorage blob never breaks the page. */
function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Read every cart line from storage (every shop · not just X-Rated). */
function readAllLines(): NexCartItem[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(NEX_CART_STORAGE_KEY);
  const parsed = safeParse<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (x): x is NexCartItem =>
      !!x && typeof x === "object" && "shop_id" in x && "id" in x,
  );
}

/** Write every cart line back (every shop · not just X-Rated).
 *  Also dispatches a change event so any page listening can refresh. */
function writeAllLines(lines: ReadonlyArray<NexCartItem>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NEX_CART_STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Quota exceeded / disabled storage — nothing we can do here.
    // The UI will still reflect the previous state on next read.
    return;
  }
  window.dispatchEvent(new CustomEvent(EVT));
}

/** Read the X-Rated-only slice of the cart. */
export function readXRatedLines(): NexCartItem[] {
  return readAllLines().filter((l) => l.shop_id === XRATED_BUSINESS_ID);
}

/** Minimum product shape needed to add an enquiry line. Keeps the
 *  AddToEnquiry component decoupled from the server-side NexProductRow
 *  (the product page just destructures the fields it already has). */
export interface XRatedAddPayload {
  readonly id: string;
  readonly name: string;
  readonly price_pence: number;
  readonly currency: string;
  readonly image_url: string | null;
  /** Optional product description · stored on the cart line so the
   *  enquiry page can show a short blurb under the price without a
   *  server round-trip. Null/undefined → no blurb rendered. */
  readonly description?: string | null;
}

/** Add a new line, or if a line with the same product id already
 *  exists, increase its quantity. Returns the resulting line count
 *  for the X-Rated slice so the caller can show "Added · 3 items". */
export function addXRatedLine(p: XRatedAddPayload, quantity: number): number {
  const q = Math.max(1, Math.floor(quantity));
  const all = readAllLines();
  const idx = all.findIndex(
    (l) => l.shop_id === XRATED_BUSINESS_ID && l.id === p.id,
  );
  if (idx >= 0) {
    // Refresh the description on merge too · if the product page
    // description changed since the original add, the latest one
    // wins (still no server round-trip on the enquiry page).
    const next = {
      ...all[idx],
      quantity: all[idx].quantity + q,
      description: p.description ?? all[idx].description ?? null,
    };
    const copy = all.slice();
    copy[idx] = next;
    writeAllLines(copy);
  } else {
    const line: NexCartItem = {
      key: `xrated-${p.id}-${Date.now()}`,
      kind: "product",
      id: p.id,
      shop_id: XRATED_BUSINESS_ID,
      shop_slug: "x-rated",
      shop_owner_account_id: "",
      shop_display_name: XRATED_BRAND_NAME,
      name: p.name,
      price_pence: p.price_pence,
      currency: p.currency,
      image_url: p.image_url,
      quantity: q,
      variants: [],
      description: p.description ?? null,
      added_at: Date.now(),
    };
    writeAllLines([...all, line]);
  }
  return readXRatedLines().length;
}

/** Replace a line's quantity (removes the line if q ≤ 0). */
export function setXRatedLineQty(productId: string, quantity: number): void {
  const all = readAllLines();
  const next: NexCartItem[] = [];
  for (const l of all) {
    if (l.shop_id === XRATED_BUSINESS_ID && l.id === productId) {
      if (quantity > 0) {
        next.push({ ...l, quantity: Math.floor(quantity) });
      }
      // if quantity ≤ 0 · drop the line
    } else {
      next.push(l);
    }
  }
  writeAllLines(next);
}

/** Remove a single X-Rated line. */
export function removeXRatedLine(productId: string): void {
  const all = readAllLines();
  writeAllLines(
    all.filter((l) => !(l.shop_id === XRATED_BUSINESS_ID && l.id === productId)),
  );
}

/** Clear every X-Rated line (leaves other shops' cart lines alone). */
export function clearXRatedLines(): void {
  const all = readAllLines();
  writeAllLines(all.filter((l) => l.shop_id !== XRATED_BUSINESS_ID));
}

/** Subscribe to cart changes. Returns an unsubscribe function. */
export function subscribeXRatedCart(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  function handler(): void {
    onChange();
  }
  // Also listen to the native `storage` event so a change made in
  // another tab refreshes this one.
  window.addEventListener(EVT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** Read the persisted customer-details block (empty defaults
 *  when nothing is stored yet). */
export function readXRatedCustomerDetails(): XRatedCustomerDetails {
  if (typeof window === "undefined") return XRATED_CUSTOMER_EMPTY;
  const raw = window.localStorage.getItem(CUSTOMER_KEY);
  const parsed = safeParse<Partial<XRatedCustomerDetails>>(raw, {});
  return { ...XRATED_CUSTOMER_EMPTY, ...parsed };
}

/** Write customer details so the buyer doesn't retype on subsequent
 *  enquiries from the same browser. Plain localStorage · same
 *  trust/boundary as the cart lines themselves. */
export function writeXRatedCustomerDetails(d: XRatedCustomerDetails): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOMER_KEY, JSON.stringify(d));
  } catch {
    // ignore quota errors · non-fatal
  }
}

/** Remove the persisted customer-details block entirely. Important
 *  on shared devices so the next buyer doesn't see the previous
 *  buyer's name, address or phone. Does NOT touch cart lines — the
 *  Clear button for lines is a separate affordance in the UI. */
export function clearXRatedCustomerDetails(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CUSTOMER_KEY);
  } catch {
    // ignore storage-disabled errors · non-fatal
  }
}

/** Format the enquiry into a WhatsApp message body.
 *  Owner-sealed shape — lists products + quantities + customer
 *  details so the admin can review + confirm. Deliberately verbose
 *  because admins paste this into their records.
 *
 *  Line total renders as `qty × unit = total` per Single-Price
 *  doctrine (qty does NOT shift unit price).
 */
export function formatEnquiryMessage(
  lines: ReadonlyArray<NexCartItem>,
  customer: XRatedCustomerDetails,
): string {
  const currency = lines[0]?.currency ?? "GBP";
  const fmt = (pence: number): string => {
    try {
      return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
      }).format(pence / 100);
    } catch {
      return `${(pence / 100).toFixed(2)} ${currency}`;
    }
  };
  const header = "Order Enquiry — X-Rated Belts";
  const intro =
    "This is an enquiry only. Please review availability and lead time before confirming.";
  const products = lines
    .map((l, i) => {
      const subtotal = l.price_pence * l.quantity;
      return [
        `${i + 1}. ${l.name}`,
        `   Qty: ${l.quantity} × ${fmt(l.price_pence)} = ${fmt(subtotal)}`,
      ].join("\n");
    })
    .join("\n");
  const total = lines.reduce((s, l) => s + l.price_pence * l.quantity, 0);
  const totalLine = `Indicative total (unconfirmed): ${fmt(total)}`;
  const customerBlock = [
    "Customer details:",
    `  Name: ${customer.name || "—"}`,
    `  Business: ${customer.business || "—"}`,
    `  Email: ${customer.email || "—"}`,
    `  Phone: ${customer.phone || "—"}`,
    `  Delivery country: ${customer.deliveryCountry || "—"}`,
    `  Delivery address: ${customer.deliveryAddress || "—"}`,
  ].join("\n");
  return [header, "", intro, "", products, "", totalLine, "", customerBlock].join(
    "\n",
  );
}
