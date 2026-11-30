"use client";

// src/app/nex-native/[businessSlug]/chat/_anon-preview.tsx
//
// Owner-sealed 2026-11-13 (iter 21) · anonymous chat preview shell.
// -----------------------------------------------------------------------------
// Renders the same visual chrome as the real /conversations/<id> page
// (header with ping-rimmed shop logo + flag + city + shop-glyph button,
// welcome bubble, orange 3-dots + products drawer, white pill composer
// with inline orange send). The ONLY difference is the composer send
// tap · instead of encrypting + posting, it opens the NEX sign-up /
// sign-in registration popup so the visitor completes auth before the
// first message leaves the device.
//
// Why a separate component: BusinessConversationClient owns the
// encrypted-send pipeline + realtime subscription + device-key resolve.
// Anonymous visitors have no device key AND no conversation row, so
// routing them through that client would require conditional branches
// in a dozen places. A dedicated shell is tiny and clearer.

import * as React from "react";
import Link from "next/link";
// Owner directive 2026-11-30 · supersedes the 2026-11-29 identity-
// before-send seal. Compose-first popup collects name/email/country-
// dial/phone/password INLINE and submits straight to
// createNexAccountAction. The draft the customer just typed is
// stashed in sessionStorage before the popup opens (see requestSignup
// below) and auto-delivered by /conversations/<id> on arrival.
import { ShopChatInlineRegistrationPopup } from "@/components/nex-native/business-chat/ShopChatInlineRegistrationPopup";
// Owner directive 2026-11-29 · activate the sealed NEX keypad for
// anonymous customers in every shop (including X-Rated Belts). The
// NexInput wrapper decides automatically via isNexKeypadSupported()
// so OS keyboards still fall through on desktop + non-Latin locales.
import { NexInput } from "@/lib/nex-native/nex-keyboard/nex-input";

interface Props {
  readonly businessSlug: string;
  readonly businessId: string;
  readonly businessDisplayName: string;
  readonly businessCategory: string | null;
  readonly businessCity: string | null;
  readonly businessLogoUrl: string | null;
  readonly wallpaperUrl: string | null;
  readonly accentHex: string;
  readonly flagEmoji: string;
  readonly flagIso: string | null;
  readonly shopProducts: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    // Owner directive 2026-11-29 · surfaced in the NEX-style product
    // card beneath the name (clamped to two lines). Nullable to match
    // nex_product.description.
    readonly description: string | null;
    readonly price_pence: number;
    readonly currency: string;
    readonly image_url: string | null;
  }>;
}

export function AnonymousChatPreview({
  businessSlug,
  businessId,
  businessDisplayName,
  businessCategory,
  businessCity,
  businessLogoUrl,
  wallpaperUrl,
  accentHex,
  flagEmoji,
  flagIso,
  shopProducts,
}: Props): React.JSX.Element {
  const [draft, setDraft] = React.useState("");
  const [popupOpen, setPopupOpen] = React.useState(false);
  const [productsDrawerOpen, setProductsDrawerOpen] = React.useState(false);
  // Owner directive 2026-11-29 · NEX-style product drawer · tapping
  // a product's Select button first opens a confirm-share dialog
  // ("Share <name> to chat?") · only after Confirm do we fire the
  // signup popup carrying the selected productId through to the
  // post-auth conversation chip. Cancel dismisses the dialog and
  // leaves the drawer open so the customer can pick a different one.
  const [pendingShareProductId, setPendingShareProductId] = React.useState<
    string | null
  >(null);
  const pendingShareProduct = React.useMemo(
    () =>
      pendingShareProductId
        ? shopProducts.find((p) => p.id === pendingShareProductId) ?? null
        : null,
    [pendingShareProductId, shopProducts],
  );

  function requestSignup(reason: "send" | "product"): void {
    // Owner directive 2026-11-13 (iter 23) · stash draft in SAME-ORIGIN
    // sessionStorage, not the URL. sessionStorage survives in-tab
    // navigation (including the signup roundtrip) but is wiped on
    // tab/browser close · recovery across tab close is NOT guaranteed
    // and must not be claimed. Keyed by businessId so one shop can
    // never read another shop's draft.
    if (reason === "send" && draft.trim().length > 0) {
      try {
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(
            `nex-anon-chat-draft:${businessId}`,
            draft,
          );
        }
      } catch {
        /* sessionStorage disabled (private mode quota, etc.) · fall
           through · the user will simply need to retype after signup */
      }
    }
    setPopupOpen(true);
    setProductsDrawerOpen(false);
  }

  // Owner directive 2026-11-29 · confirm-share dialog handlers · opens
  // the NEX sign-up popup carrying the product id so the post-auth
  // conversation lands with the chip pre-populated. Dialog state is
  // local to this component; the drawer stays mounted behind the
  // dialog so Cancel returns to the selection grid.
  function openConfirmShare(productId: string): void {
    setPendingShareProductId(productId);
  }
  function cancelShare(): void {
    setPendingShareProductId(null);
  }
  function confirmShare(): void {
    const chosen = pendingShareProductId;
    setPendingShareProductId(null);
    setProductsDrawerOpen(false);
    if (chosen) {
      // The signup popup reads productId and builds a next= URL that
      // lands post-auth on /conversations/<id>?product=<chosen>.
      setConfirmedProductId(chosen);
    }
    setPopupOpen(true);
  }
  const [confirmedProductId, setConfirmedProductId] = React.useState<
    string | null
  >(null);

  // Stage 7 · item 5 · 2026-11-14 · the sealed Stage-4 popup builds
  // its own `?next=` hrefs from the shop slug (and optional product
  // id) via `buildShopChatRegistrationHrefs`. The local signUpHref /
  // signInHref variables + returnPath are no longer needed · the
  // ShopChatRegistrationPopup mounted below reads businessSlug and
  // generates the same shape (just like the Product Detail Sheet
  // and the shop cover FAB).

  return (
    <main
      data-nex-anon-chat-preview
      data-nex-business-slug={businessSlug}
      style={{
        height: "100%",
        overflowY: "auto",
        overflowX: "hidden",
        WebkitOverflowScrolling: "touch",
        backgroundColor: "#0A1526",
        backgroundImage: wallpaperUrl ? `url(${wallpaperUrl})` : undefined,
        backgroundRepeat: "no-repeat",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "local",
        color: "#F2F5F8",
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        @keyframes nex-anon-ping {
          0%   { transform: scale(1);    opacity: 0.85; }
          70%  { transform: scale(1.35); opacity: 0;    }
          100% { transform: scale(1.35); opacity: 0;    }
        }
        @keyframes nex-anon-dots-flash {
          0%   { opacity: 0.55; transform: scale(1); }
          50%  { opacity: 1;    transform: scale(1.08); }
          100% { opacity: 0.55; transform: scale(1); }
        }
      `}</style>

      {/* Header · mirrors the signed-in conversation page */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 5,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "calc(env(safe-area-inset-top, 0px) + 12px) 16px 12px",
          background: "transparent",
          borderBottom: "none",
        }}
      >
        <Link
          href={`/${businessSlug}`}
          aria-label={`Open ${businessDisplayName} shop`}
          style={{
            position: "relative",
            width: 48,
            height: 48,
            flexShrink: 0,
            display: "block",
            textDecoration: "none",
          }}
        >
          <span
            aria-hidden
            style={{
              position: "absolute",
              inset: -2,
              borderRadius: "50%",
              // Owner directive 2026-11-30 · ping + rim switched from
              // online-green to orange so the header matches the shop's
              // accent instead of signalling "online" (anon preview has
              // no live presence signal to make honestly).
              border: "2px solid #F97316",
              opacity: 0.85,
              animation:
                "nex-anon-ping 1600ms cubic-bezier(0.22, 1, 0.36, 1) infinite",
              pointerEvents: "none",
            }}
          />
          {businessLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={businessLogoUrl}
              alt={businessDisplayName}
              width={48}
              height={48}
              style={{
                position: "relative",
                width: 48,
                height: 48,
                borderRadius: "50%",
                // Owner directive 2026-11-30 · logo rim orange to match
                // the ping colour change above (no live presence signal).
                border: "2.5px solid #F97316",
                objectFit: "cover",
                display: "block",
              }}
            />
          ) : (
            <div
              aria-hidden
              style={{
                position: "relative",
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.08)",
                // Owner directive 2026-11-30 · placeholder rim orange
                // to match the live logo path above.
                border: "2.5px solid #F97316",
              }}
            />
          )}
          {flagEmoji ? (
            <span
              aria-label={flagIso ?? undefined}
              title={flagIso ?? undefined}
              style={{
                position: "absolute",
                right: -2,
                bottom: -2,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "#FFFFFF",
                display: "grid",
                placeItems: "center",
                fontSize: 13,
                lineHeight: 1,
                boxShadow: "0 1px 3px rgba(0,0,0,0.5)",
                border: "1.5px solid rgba(0,0,0,0.15)",
                overflow: "hidden",
              }}
            >
              {flagEmoji}
            </span>
          ) : null}
        </Link>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.005em",
              whiteSpace: "normal",
              wordBreak: "normal",
              overflowWrap: "break-word",
              textShadow: "0 1px 3px rgba(0,0,0,0.6)",
            }}
          >
            {/* Owner directive 2026-11-30 · slug-gated header label.
                Owner asked the header for x-rated-tool-belts to read
                "Ratedbelts" while the welcome panel below still greets
                with the full display name. */}
            {businessSlug === "x-rated-tool-belts"
              ? "Ratedbelts"
              : businessDisplayName}
          </div>
          <div
            style={{
              marginTop: 3,
              fontSize: 12,
              fontWeight: 500,
              color: "#B5C3D6",
              letterSpacing: "0.02em",
              textShadow: "0 1px 2px rgba(0,0,0,0.5)",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <svg
              width={12}
              height={12}
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
              style={{ flexShrink: 0 }}
            >
              <path
                d="M12 22s-7-7.5-7-13a7 7 0 1 1 14 0c0 5.5-7 13-7 13z"
                fill="#EF4444"
                stroke="#000000"
                strokeWidth={1}
                strokeLinejoin="round"
              />
              <circle cx="12" cy="9" r="2.5" fill="#FFFFFF" />
            </svg>
            {(businessCity ?? "").trim() || "Shop"}
          </div>
        </div>

        <Link
          href={`/${businessSlug}`}
          aria-label={`Open ${businessDisplayName} shop page`}
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            background: "#000000",
            border: "1px solid rgba(255,255,255,0.12)",
            display: "grid",
            placeItems: "center",
            color: "#C6A15B",
            flexShrink: 0,
            textDecoration: "none",
            boxShadow: "0 2px 6px rgba(0,0,0,0.5)",
          }}
        >
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M4 9l1.2-4h13.6L20 9M4 9h16M4 9v10h6v-6h4v6h6V9"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      </header>

      {/* Message area · only the welcome bubble, no history */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          padding: "16px 16px 90px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div
          data-nex-anon-chat-welcome
          style={{
            alignSelf: "center",
            maxWidth: "92%",
            padding: "14px 16px",
            borderRadius: 14,
            // Owner directive 2026-11-29 · welcome container tinted
            // light gray (not black) so it reads as a neutral
            // informational panel rather than a shop bubble.
            background: "#E6EAEE",
            border: `1px solid ${accentHex}55`,
            color: "#0A1526",
            fontSize: 12.5,
            lineHeight: 1.5,
            textAlign: "center",
            marginBottom: 6,
            boxShadow: "0 3px 10px rgba(0,0,0,0.5)",
          }}
        >
          <div aria-hidden style={{ fontSize: 28, marginBottom: 6, lineHeight: 1 }}>
            {categoryIcon(businessCategory)}
          </div>
          <div
            style={{
              fontWeight: 800,
              color: accentHex,
              fontSize: 14,
              marginBottom: 4,
              letterSpacing: "0.01em",
            }}
          >
            Welcome to {businessDisplayName}
          </div>
          <div style={{ marginBottom: 6 }}>
            Ask about any product · the shop will reply right here.
          </div>
          <div style={{ fontSize: 11.5, color: "#3C4858" }}>
            {/* Owner directive 2026-11-30 · tip emphasises continuity
                (receive replies, pick the conversation back up next
                visit) rather than "send your message", since the
                anonymous-first flow now lets the question post before
                account capture. */}
            Tip · create your free NEX account so you can receive replies
            and pick the conversation back up next time you visit. All
            messages are end-to-end encrypted.
          </div>
        </div>
      </div>

      {/* Composer · solid white pill + orange 3-dots + inline orange send */}
      <div
        style={{
          position: "sticky",
          bottom: 0,
          width: "100%",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 12px calc(env(safe-area-inset-bottom, 0px) + 10px)",
          background: "transparent",
          borderTop: "none",
        }}
      >
        <button
          type="button"
          aria-label={productsDrawerOpen ? "Close shop products" : "Open shop products"}
          aria-expanded={productsDrawerOpen}
          onClick={() => setProductsDrawerOpen((v) => !v)}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            padding: 0,
            display: "grid",
            placeItems: "center",
            background: "#F97316",
            border: "none",
            color: "#FFFFFF",
            cursor: "pointer",
            flexShrink: 0,
            boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
            animation: productsDrawerOpen
              ? "none"
              : "nex-anon-dots-flash 1800ms ease-in-out infinite",
          }}
        >
          <svg width={22} height={22} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="2.6" />
            <circle cx="12" cy="12" r="2.6" />
            <circle cx="12" cy="19" r="2.6" />
          </svg>
        </button>

        <div
          style={{
            position: "relative",
            flex: 1,
            display: "flex",
            alignItems: "center",
          }}
        >
          <NexInput
            type="text"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
            spellCheck
            placeholder="Message…"
            value={draft}
            onChange={(next) => setDraft(next)}
            onEnter={() => {
              if (draft.trim().length > 0) requestSignup("send");
            }}
            accentColor={accentHex}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "10px 46px 10px 14px",
              borderRadius: 999,
              background: "#FFFFFF",
              border: "1px solid rgba(198,161,91,0.55)",
              color: "#0A1526",
              fontSize: 14,
              fontFamily: "inherit",
              outline: "none",
              boxShadow: "0 2px 6px rgba(0, 0, 0, 0.28)",
            }}
          />
          <button
            type="button"
            onClick={() => requestSignup("send")}
            aria-label="Send message"
            style={{
              position: "absolute",
              right: 4,
              top: "50%",
              transform: "translateY(-50%)",
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "none",
              background: "#F97316",
              color: "#FFFFFF",
              cursor: "pointer",
              padding: 0,
              display: "grid",
              placeItems: "center",
              boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
            }}
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M6 4l14 8-14 8V4z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Products drawer (left-slide) · owner directive 2026-11-29 ·
          card tap opens the confirm-share dialog (not the signup popup
          directly), so the customer explicitly confirms "share to
          chat" before signup fires with the chosen product id. */}
      {productsDrawerOpen ? (
        <AnonProductsDrawer
          businessDisplayName={businessDisplayName}
          businessCategory={businessCategory}
          accentHex={accentHex}
          products={shopProducts}
          onClose={() => setProductsDrawerOpen(false)}
          onSelect={(productId) => openConfirmShare(productId)}
        />
      ) : null}

      {pendingShareProduct ? (
        <ConfirmShareDialog
          product={pendingShareProduct}
          accentHex={accentHex}
          onConfirm={confirmShare}
          onCancel={cancelShare}
        />
      ) : null}

      {popupOpen ? (
        <ShopChatInlineRegistrationPopup
          shopName={businessDisplayName}
          shopSlug={businessSlug}
          productId={confirmedProductId}
          accent={accentHex}
          onDismiss={() => {
            setPopupOpen(false);
            setConfirmedProductId(null);
          }}
        />
      ) : null}
    </main>
  );
}

// ─── Minimal products drawer (anonymous · no encryption pipeline) ───

function AnonProductsDrawer({
  businessDisplayName,
  businessCategory,
  accentHex,
  products,
  onClose,
  onSelect,
}: {
  businessDisplayName: string;
  businessCategory: string | null;
  accentHex: string;
  products: Props["shopProducts"];
  onClose: () => void;
  // Owner directive 2026-11-29 · cards now carry the product id to the
  // host so the confirm-share dialog knows which product the customer
  // picked. Signature widened from `() => void` to `(id: string) => void`.
  onSelect: (productId: string) => void;
}): React.JSX.Element {
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      data-nex-anon-shop-products-drawer
      role="dialog"
      aria-modal="true"
      aria-label={`${businessDisplayName} products`}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 40,
        display: "flex",
        ["--nex-biz-accent" as string]: accentHex,
      } as React.CSSProperties}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.55)",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
        }}
      />
      <aside
        style={{
          position: "relative",
          width: "min(320px, 85%)",
          height: "100%",
          background: "var(--nex-world-drawer-bg, #123D2B)",
          borderRight: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "6px 0 32px rgba(0,0,0,0.6)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          color: "#F2F5F8",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            padding: "calc(env(safe-area-inset-top, 0) + 18px) 18px 14px",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
            <span aria-hidden style={{ fontSize: 22, lineHeight: 1 }}>
              {categoryIcon(businessCategory)}
            </span>
            <h2
              style={{
                margin: 0,
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: "0.03em",
                color: "#F97316",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {businessDisplayName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close products"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              background: "#000000",
              color: "#FFFFFF",
              border: "1px solid rgba(255,255,255,0.18)",
              fontSize: 16,
              fontWeight: 700,
              cursor: "pointer",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
              boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
            }}
          >
            ×
          </button>
        </header>
        <nav
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: 12,
            alignContent: "start",
          }}
        >
          {products.length === 0 ? (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "24px 16px",
                textAlign: "center",
                color: "var(--nex-world-primary-ink, #AFC5B5)",
                fontSize: 13,
              }}
            >
              This shop has no live products yet.
            </div>
          ) : (
            products.map((p) => {
              const zeroDecimal = p.currency === "IDR" || p.currency === "JPY";
              const price = zeroDecimal
                ? p.price_pence
                : (p.price_pence / 100).toFixed(2);
              return (
                <article
                  key={p.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    background: "#FFFFFF",
                    borderRadius: 12,
                    border: "1px solid rgba(0,0,0,0.08)",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                    overflow: "hidden",
                    color: "#0A1526",
                  }}
                >
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image_url}
                      alt={p.name}
                      style={{
                        width: "100%",
                        aspectRatio: "1 / 1",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    <div
                      aria-hidden
                      style={{
                        width: "100%",
                        aspectRatio: "1 / 1",
                        background: `${accentHex}22`,
                        display: "grid",
                        placeItems: "center",
                        color: accentHex,
                      }}
                    >
                      <svg width={48} height={48} viewBox="0 0 24 24" fill="none" aria-hidden>
                        <path
                          d="M6 7h12l-1 13H7L6 7z M9 7a3 3 0 1 1 6 0"
                          stroke="currentColor"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      padding: "10px 10px 12px",
                      flex: 1,
                    }}
                  >
                    <span
                      style={{
                        color: "#000000",
                        fontSize: 14,
                        fontWeight: 700,
                        lineHeight: 1.25,
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: 2,
                        overflow: "hidden",
                        minHeight: "calc(1.25em * 2)",
                      }}
                    >
                      {p.name}
                    </span>
                    <span
                      style={{
                        color: "#5A6578",
                        fontSize: 12,
                        fontWeight: 500,
                        lineHeight: 1.35,
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: 2,
                        overflow: "hidden",
                        minHeight: "calc(1.35em * 2)",
                      }}
                    >
                      {p.description ?? ""}
                    </span>
                    <span
                      style={{
                        marginTop: 2,
                        fontSize: 13,
                        fontWeight: 700,
                        color: accentHex,
                      }}
                    >
                      {p.currency} {price}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelect(p.id)}
                      style={{
                        marginTop: 6,
                        padding: "8px 10px",
                        borderRadius: 8,
                        border: "none",
                        background: accentHex,
                        color: "#FFFFFF",
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: "inherit",
                        cursor: "pointer",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
                      }}
                    >
                      Select
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </nav>
      </aside>
    </div>
  );
}

// ─── Confirm-share dialog ──────────────────────────────────────────
// Owner directive 2026-11-29 · modal that confirms the customer wants
// to share the selected product into the chat. Appears over the
// products drawer · Cancel returns to the drawer selection · Confirm
// closes the drawer and fires the signup popup carrying the product
// id so the post-auth conversation chip is pre-populated.

function ConfirmShareDialog({
  product,
  accentHex,
  onConfirm,
  onCancel,
}: {
  product: Props["shopProducts"][number];
  accentHex: string;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onCancel]);

  return (
    <div
      data-nex-anon-confirm-share-dialog
      role="dialog"
      aria-modal="true"
      aria-label="Confirm share product to chat"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 50,
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <div
        onClick={onCancel}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.65)",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
        }}
      />
      <div
        style={{
          position: "relative",
          width: "min(320px, 100%)",
          background: "#FFFFFF",
          color: "#0A1526",
          borderRadius: 14,
          padding: 18,
          boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          fontFamily: "inherit",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.3 }}>
          Confirm to share to chat window?
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: 10,
            borderRadius: 10,
            background: "#F4F6F9",
            border: "1px solid rgba(0,0,0,0.06)",
          }}
        >
          {product.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.name}
              width={44}
              height={44}
              style={{
                width: 44,
                height: 44,
                borderRadius: 8,
                objectFit: "cover",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              aria-hidden
              style={{
                width: 44,
                height: 44,
                borderRadius: 8,
                background: `${accentHex}22`,
                flexShrink: 0,
              }}
            />
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#0A1526",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {product.name}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              flex: 1,
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid rgba(0,0,0,0.12)",
              background: "#FFFFFF",
              color: "#0A1526",
              fontSize: 13,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              flex: 1,
              padding: "10px 12px",
              borderRadius: 10,
              border: "none",
              background: accentHex,
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: 800,
              fontFamily: "inherit",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
            }}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// Stage 7 · item 5 · 2026-11-14 · inline SignupPopup removed. The
// polished Stage-4 modal now lives at
// `@/components/nex-native/business-chat/ShopChatRegistrationPopup`
// and is imported at the top of this file. One shape across the
// Product Detail Sheet, the shop cover FAB, and this anon preview.

// Owner directive 2026-11-13 · category → glyph · drives the anon
// products-drawer header + the welcome-bubble icon. Preserved from
// the pre-Stage-7 file after the inline SignupPopup was deleted.
function categoryIcon(category: string | null): string {
  if (!category) return "🛍";
  const c = category.toLowerCase();
  if (c.includes("food") || c.includes("restaurant") || c.includes("cafe")) return "🍜";
  if (c.includes("accommodation") || c.includes("hotel") || c.includes("stay")) return "🛏";
  if (c.includes("property")) return "🏠";
  if (c.includes("fashion") || c.includes("clothing")) return "👗";
  if (c.includes("brand") || c.includes("product")) return "🛍";
  if (c.includes("service")) return "🔧";
  return "🛍";
}
