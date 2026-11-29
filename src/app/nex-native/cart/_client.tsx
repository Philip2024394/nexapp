"use client";

// src/app/nex-native/cart/_client.tsx
//
// NEX Cart · buyer's multi-shop cart client.
// Owner-authorised 2026-11-06.
// -----------------------------------------------------------------------------
// Reads NEX_CART_STORAGE_KEY from localStorage · groups items by
// shop_id · one checkout button per shop · tap fires the sealed
// sendCartOrderAction with that shop's cart snapshot · the owner
// receives the whole order as a chat message (TradeAgreementCard
// primitive, already sealed).
//
// Per-shop state:
//   · items list with image + name + qty controls + per-item total
//   · running shop subtotal
//   · "Buyer details + Checkout →" button that opens the sealed
//     action with the current cart snapshot
//
// NEX never touches payments. Owner + buyer settle in chat using one
// of the shop's accepted methods (COD / QRIS / meetup / etc.).

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  NEX_CART_STORAGE_KEY,
  type NexCartItem,
} from "@/lib/nex-native/cart-types";
import { CheckoutSheet } from "./_checkout-sheet";

// Owner directive 2026-11-29 · cart page repainted light theme ·
// light-gray card container + orange buttons + dark ink text. Prior
// dark navy + gold palette retired. Token names preserved so the
// rest of the file's references don't need to move.
const ORANGE = "#FF7200";               // primary accent · chips, CTAs, prices
const GOLD = ORANGE;                    // legacy alias (chips, prices, CTAs)
const CREAM = "#0B0F1A";                // was cream-on-dark · now dark ink on light
const INK = "#0B0F1A";                  // primary dark text
const INK_DIM = "#3C4858";              // secondary gray text
const INK_MUTED = "#6B7280";            // muted gray meta
const SURFACE = "#EDEEF1";              // light gray card container
const BORDER = "rgba(255, 114, 0, 0.22)";
const BORDER_HI = "rgba(255, 114, 0, 0.55)";

interface ShopGroup {
  readonly shopId: string;
  readonly shopSlug: string;
  readonly shopDisplayName: string;
  readonly shopOwnerAccountId: string;
  readonly currency: string;
  readonly items: NexCartItem[];
  readonly subtotalPence: number;
}

function readCart(): NexCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NEX_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NexCartItem[]) : [];
  } catch {
    return [];
  }
}

function writeCart(items: NexCartItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      NEX_CART_STORAGE_KEY,
      JSON.stringify(items),
    );
    window.dispatchEvent(new CustomEvent("nex-cart-changed"));
  } catch {
    /* fail-soft */
  }
}

function groupByShop(items: ReadonlyArray<NexCartItem>): ShopGroup[] {
  const byShop = new Map<string, NexCartItem[]>();
  for (const it of items) {
    const list = byShop.get(it.shop_id) ?? [];
    list.push(it);
    byShop.set(it.shop_id, list);
  }
  return Array.from(byShop.entries()).map(([shopId, list]) => {
    const head = list[0]!;
    return {
      shopId,
      shopSlug: head.shop_slug,
      shopDisplayName: head.shop_display_name,
      shopOwnerAccountId: head.shop_owner_account_id,
      currency: head.currency,
      items: list,
      subtotalPence: list.reduce(
        (sum, l) => sum + l.price_pence * l.quantity,
        0,
      ),
    };
  });
}

function formatPrice(pence: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(pence / 100);
  } catch {
    return `${currency} ${(pence / 100).toFixed(2)}`;
  }
}

export function CartPageClient(): React.JSX.Element {
  const router = useRouter();
  const [items, setItems] = React.useState<NexCartItem[]>([]);
  const [hydrated, setHydrated] = React.useState(false);
  const [checkoutShopId, setCheckoutShopId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    setItems(readCart());
    setHydrated(true);
    const onChange = () => setItems(readCart());
    window.addEventListener("nex-cart-changed", onChange);
    const onStorage = (e: StorageEvent) => {
      if (e.key === NEX_CART_STORAGE_KEY) setItems(readCart());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("nex-cart-changed", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const groups = React.useMemo(() => groupByShop(items), [items]);

  function updateQty(key: string, delta: number) {
    const next = items
      .map((it) =>
        it.key === key
          ? { ...it, quantity: Math.max(0, it.quantity + delta) }
          : it,
      )
      .filter((it) => it.quantity > 0);
    setItems(next);
    writeCart(next);
  }

  function removeItem(key: string) {
    const next = items.filter((it) => it.key !== key);
    setItems(next);
    writeCart(next);
  }

  function clearShop(shopId: string) {
    const next = items.filter((it) => it.shop_id !== shopId);
    setItems(next);
    writeCart(next);
  }

  if (!hydrated) {
    return (
      <div
        style={{
          flex: 1,
          display: "grid",
          placeItems: "center",
          color: INK_MUTED,
          fontSize: 12,
        }}
      >
        Loading your cart…
      </div>
    );
  }

  if (groups.length === 0) {
    return <EmptyCart />;
  }

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        minHeight: 0,
        // Owner directive 2026-11-09 · scrollbar was bouncing on the
        // side when the cart was empty or just-under-viewport height.
        // `overflow-y: auto` is kept so a long multi-shop cart still
        // scrolls when needed · `overflow-x: hidden` + `scrollbarGutter:
        // stable both-edges` prevents the track from jumping when
        // content toggles between taller/shorter than the viewport.
        overflowY: "auto",
        overflowX: "hidden",
        scrollbarGutter: "stable",
      }}
    >
      <Header
        totalGroups={groups.length}
        backSlug={groups[0]?.shopSlug ?? null}
      />
      {groups.map((group) => (
        <ShopCartGroup
          key={group.shopId}
          group={group}
          onUpdateQty={updateQty}
          onRemoveItem={removeItem}
          onClearShop={clearShop}
          onCheckout={() => setCheckoutShopId(group.shopId)}
        />
      ))}
      <Footer />

      {/* Checkout sheet · opens when a shop's Checkout → button is
          tapped · collects buyer name / email / delivery address /
          optional phone + message · then client-side encrypts the
          order and delivers it as a single end-to-end-encrypted
          peer-message into the shop owner's NEX Chat. */}
      {checkoutShopId
        ? (() => {
            const group = groups.find((g) => g.shopId === checkoutShopId);
            if (!group) return null;
            return (
              <CheckoutSheet
                shopDisplayName={group.shopDisplayName}
                shopSlug={group.shopSlug}
                shopId={group.shopId}
                shopOwnerAccountId={group.shopOwnerAccountId}
                currency={group.currency}
                items={group.items.map((it) => ({
                  product_id: it.id,
                  kind: it.kind,
                  name: it.name,
                  price_pence: it.price_pence,
                  currency: it.currency,
                  quantity: it.quantity,
                  image_url: it.image_url,
                  variants: it.variants,
                }))}
                subtotalLabel={formatPrice(
                  group.subtotalPence,
                  group.currency,
                )}
                onDelivered={(peerAccountId) => {
                  // Clear this shop's items from the buyer's local
                  // cart so a reload doesn't resurrect them. Delivery
                  // address + phone are NOT persisted · they lived
                  // only inside the encrypted body.
                  const shopIdSent = group.shopId;
                  const remaining = items.filter(
                    (x) => x.shop_id !== shopIdSent,
                  );
                  writeCart(remaining);
                  setItems(remaining);
                  setCheckoutShopId(null);
                  router.push(
                    `/nex-native/chat/peer/${peerAccountId}?cart_sent=1`,
                  );
                }}
                onClose={() => setCheckoutShopId(null)}
              />
            );
          })()
        : null}
    </div>
  );
}

// ─── Header ──────────────────────────────────────────────────────────
//
// Owner directive 2026-11-29 · "when i select back from cart page it
// diverts wrong customer owner · this must be full scan · it can never
// happen". The prior hard link to `/nex-native/free-chat` always sent
// the buyer away from the shop they came from and into the generic
// free-chat surface · which on a different theme (hammerex-themed
// green chat) read as being handed over to the wrong seller. The fix
// here is local: Back now first tries router.back() (returning the
// buyer to wherever they tapped the cart icon from), with a safe
// fallback to the shop slug of the first cart group · never to a
// generic free-chat destination. A broader cross-surface scan for
// other hard-coded free-chat / hammerex diversions is run separately.
function Header({
  totalGroups,
  backSlug,
}: {
  totalGroups: number;
  backSlug: string | null;
}): React.JSX.Element {
  const router = useRouter();
  const onBack = React.useCallback(() => {
    // router.back() is a no-op when there's no history entry (fresh
    // tab / direct entry). We detect this by capturing the length
    // before the call and checking if we're still on /cart after a
    // tick · but Next's useRouter doesn't expose history length, so
    // we take the pragmatic route: ALWAYS fall back to the shop slug
    // if we know one, otherwise to /nex-native. Never /free-chat.
    if (backSlug) {
      router.push(`/${backSlug}`);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/nex-native");
  }, [router, backSlug]);

  return (
    <header
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        paddingBottom: 8,
        borderBottom: `1px solid ${BORDER}`,
      }}
    >
      <nav style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button
          type="button"
          onClick={onBack}
          data-nex-cart-back
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "4px 8px",
            fontSize: 11,
            fontWeight: 700,
            color: GOLD,
            background: "transparent",
            textDecoration: "none",
            border: `1px solid ${BORDER}`,
            borderRadius: 6,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          ← Back
        </button>
      </nav>
      <h1
        style={{
          margin: 0,
          fontSize: 22,
          fontWeight: 900,
          color: GOLD,
          letterSpacing: "-0.01em",
        }}
      >
        Your cart
      </h1>
      <p style={{ margin: 0, fontSize: 11.5, color: INK_DIM }}>
        {totalGroups === 1
          ? "One shop · one checkout"
          : `${totalGroups} shops · one checkout per shop`}
      </p>
    </header>
  );
}

// ─── Empty state ─────────────────────────────────────────────────────
//
// Owner directive 2026-11-09 · when the cart is empty the page shows a
// countdown and auto-navigates back · no tappable CTA. Users landing
// on an empty cart by accident don't have to make a choice · the page
// returns them where they came from. `router.back()` is preferred;
// when there's no history (direct entry · fresh tab) we fall back to
// /nex-native/free-chat.
// Owner directive 2026-11-29 · shortened from 5 to 3 seconds and the
// remaining count is rendered as a round badge · "3 · 2 · 1" rolling.
const EMPTY_AUTO_REDIRECT_SECONDS = 3;

function EmptyCart(): React.JSX.Element {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = React.useState(
    EMPTY_AUTO_REDIRECT_SECONDS,
  );

  React.useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          // Owner directive 2026-11-29 · cross-owner routing bleed ·
          // the empty-cart countdown previously fell back to
          // `/nex-native/free-chat` when the tab had no history. That
          // destination is the green-themed global chat surface and
          // it belongs to NO specific shop · landing there after a
          // buyer finishes with Shop A visually feels like a divert
          // to the wrong owner. Mirror the Back-button fallback:
          // history-back first, else the global `/nex-native` root ·
          // NEVER `/free-chat` from cart context.
          window.setTimeout(() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.replace("/nex-native");
            }
          }, 50);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [router]);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "0 24px",
      }}
    >
      <span aria-hidden style={{ fontSize: 42 }}>🛒</span>
      <div>
        <h1
          style={{
            margin: 0,
            fontSize: 20,
            fontWeight: 900,
            color: CREAM,
            letterSpacing: "-0.01em",
          }}
        >
          Your cart is empty
        </h1>
        <p
          style={{
            margin: "6px 0 0",
            fontSize: 12,
            color: INK_DIM,
            lineHeight: 1.5,
          }}
        >
          Tap any product on a NEX shop to add it here. Cart holds items
          from multiple shops at once — each shop is a separate checkout.
        </p>
      </div>
      {/* Owner directive 2026-11-29 · black badge with an orange rim
          that animates the depleting countdown. Uses an SVG ring with
          stroke-dashoffset keyframed over the full 3-second window ·
          the central digit still updates per-second via React state. */}
      <style>{`
        @keyframes nex-cart-empty-rim {
          from { stroke-dashoffset: 0; }
          to   { stroke-dashoffset: var(--nex-rim-circumference); }
        }
      `}</style>
      <div
        aria-live="polite"
        data-nex-cart-empty-countdown={secondsLeft}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          aria-hidden
          style={{
            position: "relative",
            width: 56,
            height: 56,
            display: "grid",
            placeItems: "center",
          }}
        >
          <svg
            width={56}
            height={56}
            viewBox="0 0 56 56"
            style={{
              position: "absolute",
              inset: 0,
              transform: "rotate(-90deg)",
            }}
            aria-hidden
          >
            {/* static black fill · gives the badge its body */}
            <circle cx="28" cy="28" r="24" fill="#000000" />
            {/* dim orange track so the "empty" portion still reads as a rim */}
            <circle
              cx="28"
              cy="28"
              r="24"
              fill="none"
              stroke="rgba(249, 115, 22, 0.22)"
              strokeWidth={4}
            />
            {/* animated orange rim · depletes over the full countdown */}
            <circle
              cx="28"
              cy="28"
              r="24"
              fill="none"
              stroke="#F97316"
              strokeWidth={4}
              strokeLinecap="round"
              style={{
                strokeDasharray: "150.796 150.796",
                strokeDashoffset: 0,
                // `--nex-rim-circumference` is read by the keyframes
                // above so the ring winds all the way down to empty
                // across the full EMPTY_AUTO_REDIRECT_SECONDS window.
                ["--nex-rim-circumference" as string]: "150.796",
                animation: `nex-cart-empty-rim ${EMPTY_AUTO_REDIRECT_SECONDS}s linear forwards`,
              } as React.CSSProperties}
            />
          </svg>
          <span
            style={{
              position: "relative",
              color: "#FFFFFF",
              fontSize: 22,
              fontWeight: 900,
              letterSpacing: "-0.02em",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1,
            }}
          >
            {secondsLeft}
          </span>
        </span>
        <span
          style={{
            fontSize: 11,
            color: INK_MUTED,
            letterSpacing: "0.02em",
          }}
        >
          Taking you back…
        </span>
      </div>
    </div>
  );
}

// ─── Per-shop group ───────────────────────────────────────────────────
function ShopCartGroup({
  group,
  onUpdateQty,
  onRemoveItem,
  onClearShop,
  onCheckout,
}: {
  group: ShopGroup;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearShop: (shopId: string) => void;
  onCheckout: () => void;
}): React.JSX.Element {
  return (
    <section
      aria-label={`Cart items from ${group.shopDisplayName}`}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: "14px",
        background: SURFACE,
        border: `1px solid ${BORDER}`,
        borderRadius: 14,
      }}
    >
      {/* Shop header · deep-link to the shop · clear-shop action */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Link
          href={`/${group.shopSlug}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 10px",
            borderRadius: 999,
            background: GOLD,
            color: "#FFFFFF",
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: "0.03em",
            textDecoration: "none",
            flexShrink: 0,
          }}
        >
          🏪 {group.shopDisplayName}
        </Link>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 10.5,
            fontWeight: 700,
            color: INK_MUTED,
          }}
        >
          {group.items.length} item{group.items.length === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          onClick={() => onClearShop(group.shopId)}
          aria-label={`Clear items from ${group.shopDisplayName}`}
          style={{
            width: 24,
            height: 24,
            borderRadius: 999,
            background: "transparent",
            border: `1px solid ${BORDER}`,
            color: INK_MUTED,
            fontSize: 13,
            lineHeight: 1,
            cursor: "pointer",
            padding: 0,
            fontFamily: "inherit",
          }}
        >
          ×
        </button>
      </div>

      {/* Line items · owner directive 2026-11-29 (second pass) · two-
          row layout · top row = [product image · name+price · ×] so
          the image reads at a usable size and the description column
          breathes · bottom row = [− qty +] right-aligned, sitting
          clear of the text above. Product image bumped from 56 to 80
          so the product is actually visible in the cart. */}
      {group.items.map((it) => (
        <div
          key={it.key}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: "10px 0",
            borderTop: `1px dashed ${BORDER}`,
          }}
        >
          {/* Top row: image + name/price + remove */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
            }}
          >
            {it.image_url ? (
              <img
                src={it.image_url}
                alt={it.name}
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 12,
                  objectFit: "cover",
                  objectPosition: "center",
                  border: `1px solid ${BORDER}`,
                  flexShrink: 0,
                  display: "block",
                  background: "#FFFFFF",
                }}
              />
            ) : (
              <div
                aria-hidden
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 12,
                  background:
                    "linear-gradient(135deg, rgba(255, 114, 0, 0.18), #E5E7EB)",
                  border: `1px solid ${BORDER}`,
                  flexShrink: 0,
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: CREAM,
                  letterSpacing: "-0.005em",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {it.name}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: GOLD,
                  fontWeight: 900,
                  marginTop: 4,
                }}
              >
                {formatPrice(it.price_pence * it.quantity, it.currency)}
                <span
                  style={{
                    color: INK_MUTED,
                    fontWeight: 600,
                    marginLeft: 6,
                    fontSize: 10,
                  }}
                >
                  {formatPrice(it.price_pence, it.currency)} × {it.quantity}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onRemoveItem(it.key)}
              aria-label={`Remove ${it.name}`}
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                background: "transparent",
                border: `1px solid ${BORDER}`,
                color: INK_MUTED,
                fontSize: 12,
                lineHeight: 1,
                cursor: "pointer",
                padding: 0,
                fontFamily: "inherit",
                flexShrink: 0,
                alignSelf: "flex-start",
              }}
            >
              ×
            </button>
          </div>
          {/* Bottom row: +/- qty cluster · right-aligned so it sits
              clearly below and away from the description text. */}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                borderRadius: 999,
                border: `1px solid #0B0F1A`,
                background: "#FFFFFF",
                overflow: "hidden",
              }}
            >
              <button
                type="button"
                onClick={() => onUpdateQty(it.key, -1)}
                aria-label="Decrease quantity"
                style={qtyBtnStyle}
              >
                −
              </button>
              <span
                style={{
                  minWidth: 32,
                  padding: "0 6px",
                  textAlign: "center",
                  fontSize: 13,
                  fontWeight: 900,
                  color: INK,
                }}
              >
                {it.quantity}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQty(it.key, +1)}
                aria-label="Increase quantity"
                style={qtyBtnStyle}
              >
                +
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Subtotal + checkout */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 8,
          borderTop: `1px solid ${BORDER}`,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 900,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: INK_MUTED,
            }}
          >
            Subtotal
          </div>
          <div
            style={{
              fontSize: 18,
              fontWeight: 900,
              color: GOLD,
            }}
          >
            {formatPrice(group.subtotalPence, group.currency)}
          </div>
        </div>
        <button
          type="button"
          onClick={onCheckout}
          style={{
            padding: "12px 20px",
            borderRadius: 999,
            background: GOLD,
            color: "#FFFFFF",
            fontSize: 12,
            fontWeight: 900,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
            boxShadow: "0 10px 24px rgba(255, 114, 0, 0.28)",
          }}
        >
          Checkout →
        </button>
      </div>
    </section>
  );
}

// ─── Footer ──────────────────────────────────────────────────────────
// Owner directive 2026-11-29 (second pass) · retired the "NEX never
// handles payments · the shop confirms + collects directly" line ·
// replaced with the X-Rated quote line so the footer reads as a
// delivery-cost promise rather than a payment-liability disclaimer.
function Footer(): React.JSX.Element {
  return (
    <footer
      style={{
        paddingTop: 10,
        fontSize: 10.5,
        color: INK_MUTED,
        lineHeight: 1.5,
        textAlign: "center",
      }}
    >
      Checkout sends your order into the shop&rsquo;s chat with you ·
      <br />
      Larger orders are quoted by xrated teams for best delivery cost
      and times.
    </footer>
  );
}

// Owner directive 2026-11-29 · "black buttons" · qty +/- controls
// render as solid black pills with white glyphs so they read as
// deliberate controls rather than merging into the cream card. Paired
// with the row-gap bump below so the +/- cluster sits clear of the
// product name + price column.
const qtyBtnStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  background: "#0B0F1A",
  color: "#FFFFFF",
  border: "none",
  fontSize: 15,
  fontWeight: 900,
  cursor: "pointer",
  fontFamily: "inherit",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
