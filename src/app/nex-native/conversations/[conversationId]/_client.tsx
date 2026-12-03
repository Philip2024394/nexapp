"use client";

// src/app/nex-native/conversations/[conversationId]/_client.tsx
//
// Owner-sealed 2026-11-13 · client shell for the business-scoped shop
// conversation.
// -----------------------------------------------------------------------------
// Owns the composer, realtime subscription, encrypted send, and the
// 3-dot shop products drawer. Mounted beneath the server-rendered
// shop identity header (see page.tsx).

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import naclUtil from "tweetnacl-util";
import {
  sendEncryptedBusinessMessage,
} from "@/lib/nex-native/crypto/encrypted-business-send";
import {
  buildProductCardEnvelope,
} from "@/lib/nex-native/business-chat/product-card-envelope";
import {
  ensureDeviceKey,
} from "@/lib/nex-native/crypto/device-key";
import {
  getSharedSecret,
  openWithSharedSecret,
} from "@/lib/nex-native/crypto/shared-secret";
// Owner directive 2026-11-13 (iter 2) · reuses the sealed Bridge 73
// broadcast pattern already serving peer chat. The channel carries
// ROUTING METADATA ONLY (conversation_id + group_id + timestamp) ·
// zero plaintext + zero ciphertext travels over the broadcast · on
// arrival the client fetches new rows via /api/nex-native/chat/
// encrypted/since (participant-guarded, server-side) and appends to
// liveMessages locally. Reconnection handled by openNexChannel's
// built-in lifecycle + onSubscribed catch-up (same as peer chat).
import {
  openMessageEventsChannel,
  type MessageEventsChannel,
} from "@/lib/nex-native/realtime/message-events";
// Phase B.7 · NEX Universal Locale Foundation · the resolved
// viewer `lang` from I18nProvider (mounted in nex-native/layout.tsx
// with initialLang from resolveServerLocale) · used by the pending-
// product chip to format the price with the viewer's NEX locale on
// both SSR and CSR so hydration is deterministic. Closes the Cycle 10
// hydration-mismatch root cause without forcing en-US on Indonesian
// users.
import { useLang } from "@/lib/nex/i18n/I18nProvider";
// Owner directive 2026-12-02 · admin-only supplier button rendered
// inline next to product-attachment bubbles when the viewer is the
// merchant side of the conversation. The button component is already
// sealed for its MISSING / DEAD / UNKNOWN / VERIFIED states and
// enforces external-link safety (target=_blank, rel=noopener noreferrer
// nofollow) plus the two-step confirm pattern.
import { SupplierSourceButton } from "@/components/nex-native/hq/supplier-source-button";

const BIZ_CATEGORY_ICON: Record<string, string> = {
  "product-brand": "👜",
  ecommerce: "🛍️",
  "cafe": "☕",
  restaurant: "🍽️",
  bakery: "🥐",
  salon: "💇",
  beauty: "💄",
  fitness: "🏋️",
  consultant: "💼",
  "jewellery-watches": "⌚",
  creator: "🎨",
};

function categoryIcon(category: string | null | undefined): string {
  if (!category) return "🛍️";
  return BIZ_CATEGORY_ICON[category] ?? "🛍️";
}

interface Props {
  readonly conversationId: string;
  readonly selfAccountId: string;
  readonly peerAccountId: string | null;
  readonly businessId: string;
  readonly businessDisplayName: string;
  readonly businessCategory: string | null;
  // Owner directive 2026-11-13 (iter 8) · shop theme accent · drives
  // the gold/brand hex used in the products drawer (section label,
  // chevron tails, placeholder glyph, hover border). Resolved on the
  // server from business.shop_cover_tint_hex ?? themeRow.accent_hex
  // so the shop chat visually matches the shop surface.
  readonly accentHex: string;
  // Owner directive 2026-11-13 (iter 15) · owner-view only · the
  // customer's avatar + handle · used to render a tiny 28px avatar
  // beside the customer's bubbles (OWNER viewing) · tap routes to
  // /profile/<handle>. On the customer face these stay null · we do
  // NOT render the shop's avatar beside each shop bubble (the header
  // already carries the shop identity).
  readonly peerAvatarUrl: string | null;
  // Owner directive 2026-11-13 (iter 20) · fully resolved href for the
  // avatar tap · server decides whether to route to the shop slug
  // (customer face) or the /profile/<handle> page (owner face). null
  // means render a non-tappable avatar.
  readonly peerLinkHref: string | null;
  readonly peerDisplayName: string | null;
  readonly shopProducts: ReadonlyArray<{
    id: string;
    name: string;
    description: string | null;
    price_pence: number;
    currency: string;
    image_url: string | null;
    status: string;
  }>;
  readonly initialMessages: ReadonlyArray<{
    id: string;
    conversation_id: string;
    sender_account_id: string;
    body: string | null;
    created_at: string;
    encrypted: boolean;
    ciphertext: string | null;
    nonce: string | null;
    sender_public_key: string | null;
    sender_device_id: string | null;
    recipient_device_id: string | null;
    attachment_type: string | null;
    attachment_meta: unknown;
    message_group_id: string | null;
  }>;
  readonly viewerSide: "customer" | "business";
  // Stage 7 · item 4 · 2026-11-14 · universal chat-controls contract.
  // For the business-scoped conversation, scannedAccountId is
  // intentionally null (the subject is the SHOP, not a peer account).
  // viewerAccountId carries the signed-in viewer identity so universal
  // chrome (if ever mounted on this surface) can resolve POV without a
  // second server lookup.
  readonly scannedAccountId: string | null;
  readonly viewerAccountId: string | null;
  // Owner directive 2026-11-14 · optional "More Details" pending
  // product context · resolved server-side from `?product=<id>` on
  // the URL · shown as a pinned context chip above the composer so
  // the customer knows exactly which product the shop will reply
  // about. Null when no product id (direct FAB tap) or when the id
  // didn't belong to this shop (silently refused server-side).
  readonly pendingProduct: {
    id: string;
    name: string;
    price_pence: number;
    currency: string;
    image_url: string | null;
    description: string | null;
  } | null;
  // Stage 10 · item 18 · 2026-11-14 · true when the URL carried a
  // product id but server refused to resolve it (bad shape, deleted,
  // foreign shop). Client paints a soft explainer so the customer
  // knows the context card didn't materialise · they can still chat.
  readonly productResolutionFailed?: boolean;
  // Owner directive 2026-12-02 · supplier panel admin-only payload.
  // Server-side filled ONLY when viewerSide === "business" so the
  // buyer-side payload is always {}. Keyed by product id (not sku) ·
  // the client renders the supplier button inline next to each product
  // bubble whose id is present as a key here.
  readonly adminSupplierSourcesByProductId?: Record<
    string,
    {
      readonly sku: string;
      readonly productUuid: string | null;
      readonly supplierName: string | null;
      readonly supplierUrl: string | null;
      readonly evidenceStatus: "VERIFIED" | "MISSING" | "DEAD" | "UNKNOWN";
      readonly brandHint: string | null;
    }
  >;
}

type MessageRow = Props["initialMessages"][number];

export function BusinessConversationClient({
  conversationId,
  selfAccountId,
  peerAccountId,
  businessId: _businessId,
  businessDisplayName,
  businessCategory,
  accentHex,
  peerAvatarUrl,
  peerLinkHref,
  peerDisplayName,
  shopProducts,
  initialMessages,
  viewerSide,
  pendingProduct,
  productResolutionFailed = false,
  // Stage 7 · item 4 · 2026-11-14 · accepted so page.tsx can thread
  // universal props through · unused by the business-chat shell today
  // but reserved for universal chrome (search · profile scan · POV
  // chips) that may mount on this surface later.
  scannedAccountId: _scannedAccountId,
  viewerAccountId: _viewerAccountId,
  adminSupplierSourcesByProductId = {},
}: Props): React.JSX.Element {
  const router = useRouter();
  // Phase B.7 · NEX Universal Locale Foundation · the resolved
  // viewer `lang` (`"id"` | `"en"` | …). I18nProvider is mounted
  // on every nex-native route (layout.tsx:263) with initialLang
  // from resolveServerLocale({accountLocale, acceptLanguage}) so
  // the FIRST paint on server and client uses the SAME value.
  // Only an explicit URL `?lang=` or localStorage override can
  // flip it after mount (sealed Phase B.7 behaviour) · the chip's
  // initial render is therefore hydration-safe.
  const { lang } = useLang();
  const [draft, setDraft] = React.useState("");
  const [sendState, setSendState] = React.useState<
    "idle" | "sending" | "error"
  >("idle");
  const [sendError, setSendError] = React.useState<string | null>(null);
  const [productsDrawerOpen, setProductsDrawerOpen] = React.useState(false);
  const [plaintextById, setPlaintextById] = React.useState<
    Record<string, string>
  >({});
  // Owner directive 2026-11-13 (iter 2) · live messages array owned by
  // the client · seeded from server-rendered initialMessages, then
  // appended via Supabase Realtime INSERT events scoped to this
  // conversation_id. Dedup by id · no refresh needed.
  const [liveMessages, setLiveMessages] = React.useState<MessageRow[]>(
    () => [...initialMessages],
  );
  const seenIds = React.useRef<Set<string>>(new Set(initialMessages.map((m) => m.id)));

  const peerReady = !!peerAccountId;

  // Owner directive 2026-11-13 (iter 20) · track this device's id so
  // we can collapse fan-out duplicates. sendEncryptedBusinessMessage
  // emits one row per recipient device (peer devices + sender's own
  // other devices) · all sharing a message_group_id. Only ONE of
  // those rows is addressed to THIS device (recipient_device_id ===
  // selfDeviceId) · the others can't be decrypted here and render
  // as "⋯" fallbacks. The device id resolves asynchronously via
  // ensureDeviceKey() so we store it in state once known and filter
  // the message list on it.
  const [selfDeviceId, setSelfDeviceId] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const self = await ensureDeviceKey();
        if (!cancelled) setSelfDeviceId(self.deviceId);
      } catch {
        /* no key yet · list stays unfiltered until a key resolves */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Owner directive 2026-11-13 (iter 13) · product-share cooldown.
  // Once the viewer sends a product card, the "open products" trigger
  // stays LOCKED until the other side replies with ANY message. This
  // stops the user from spam-sharing the same product (or different
  // products) before the shop owner has had a chance to respond.
  //
  // Derivation (reactive · reads liveMessages):
  //   · find my most recent product-share timestamp
  //   · if no peer message has arrived after it → locked
  //   · if peer has replied (any message) after it → unlocked
  //   · never any self-product-share → unlocked
  const productShareLocked = React.useMemo(() => {
    let lastMineProductAt: string | null = null;
    for (const m of liveMessages) {
      if (
        m.sender_account_id === selfAccountId &&
        m.attachment_type === "product"
      ) {
        if (!lastMineProductAt || m.created_at > lastMineProductAt) {
          lastMineProductAt = m.created_at;
        }
      }
    }
    if (!lastMineProductAt) return false;
    for (const m of liveMessages) {
      if (
        m.sender_account_id !== selfAccountId &&
        m.created_at > lastMineProductAt
      ) {
        return false;
      }
    }
    return true;
  }, [liveMessages, selfAccountId]);

  // ── Helper · decrypt one row if addressed to this device ─────────
  const decryptRow = React.useCallback(
    async (m: MessageRow): Promise<string | null> => {
      if (!m.encrypted) return m.body;
      if (
        !m.ciphertext ||
        !m.nonce ||
        !m.sender_public_key ||
        !m.sender_device_id
      ) {
        return null;
      }
      try {
        const self = await ensureDeviceKey();
        if (m.recipient_device_id !== self.deviceId) return null;
        const secret = getSharedSecret(
          self.secretKey,
          m.sender_account_id,
          m.sender_device_id,
          m.sender_public_key,
        );
        const ct = naclUtil.decodeBase64(m.ciphertext);
        const nonce = naclUtil.decodeBase64(m.nonce);
        const pt = openWithSharedSecret(ct, nonce, secret);
        return pt ? naclUtil.encodeUTF8(pt) : null;
      } catch {
        return null;
      }
    },
    [],
  );

  // Owner directive 2026-11-13 (iter 23) · auto-resume the anonymous
  // visitor's stashed draft EXACTLY ONCE after they complete signup.
  //
  // Storage contract: same-origin sessionStorage keyed by
  // `nex-anon-chat-draft:${businessId}`. Written by the anon preview
  // on send-tap · read here on mount · cleared ONLY after confirmed
  // successful delivery. sessionStorage survives in-tab navigation
  // (including the signup roundtrip) but DOES NOT survive tab/browser
  // close · no recovery guarantee across tab close is implied.
  //
  // Reliability contract:
  //   · Wait for both selfDeviceId AND peerReady · encryption needs a
  //     published device key and a resolved peer participant.
  //   · Fire doSend once · autoSendFiredRef blocks re-entry across
  //     every re-render (StrictMode, prop/state changes).
  //   · AWAIT the {ok} outcome. On ok · clear sessionStorage + idle.
  //     On failure · KEEP sessionStorage so a reload / remount
  //     retries · populate the composer so the user can retry
  //     manually · show the sealed sendError banner.
  //   · "Sending your first message…" indicator visible while in
  //     flight so the customer knows auto-resume is happening.
  const autoSendFiredRef = React.useRef<boolean>(false);
  const [autoSending, setAutoSending] = React.useState<boolean>(false);
  const [autoSendFailed, setAutoSendFailed] = React.useState<boolean>(false);
  React.useEffect(() => {
    if (autoSendFiredRef.current) return;
    if (!selfDeviceId) return;
    if (!peerReady) return;
    if (typeof window === "undefined") return;

    let stashed: string | null = null;
    try {
      stashed = window.sessionStorage.getItem(
        `nex-anon-chat-draft:${_businessId}`,
      );
    } catch {
      stashed = null;
    }
    if (!stashed || !stashed.trim()) return;

    autoSendFiredRef.current = true;
    setAutoSending(true);
    setAutoSendFailed(false);

    void (async () => {
      const result = await doSend(stashed.trim());
      if (result.ok) {
        try {
          window.sessionStorage.removeItem(
            `nex-anon-chat-draft:${_businessId}`,
          );
        } catch {
          /* best-effort · successful send is still the source of truth */
        }
        setAutoSending(false);
      } else {
        // Keep sessionStorage so a refresh retries the auto-send.
        // Populate the composer so the user can also retry manually.
        setDraft(stashed);
        setAutoSending(false);
        setAutoSendFailed(true);
      }
    })();
    // intentional · we fire once · ref guard blocks re-entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfDeviceId, peerReady, _businessId]);

  // ── Decrypt INITIAL messages (first paint) ───────────────────────
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      for (const m of liveMessages) {
        const pt = await decryptRow(m);
        if (pt !== null) next[m.id] = pt;
      }
      if (!cancelled) setPlaintextById((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
    // initialMessages is captured on mount · live rows get decrypted
    // in the Realtime handler below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Live delivery · arrival nudge → /since fetch → append ────────
  const watermarkRef = React.useRef<string>(
    initialMessages.length > 0
      ? initialMessages[initialMessages.length - 1]!.created_at
      : new Date(0).toISOString(),
  );
  const inFlightFetchRef = React.useRef<boolean>(false);

  const fetchSince = React.useCallback(async () => {
    if (inFlightFetchRef.current) return;
    inFlightFetchRef.current = true;
    try {
      const resp = await fetch(
        `/api/nex-native/chat/encrypted/since?conversationId=${encodeURIComponent(
          conversationId,
        )}&since=${encodeURIComponent(watermarkRef.current)}`,
        { credentials: "include" },
      );
      if (!resp.ok) return;
      const json = (await resp.json()) as {
        ok: boolean;
        messages?: MessageRow[];
        watermark?: string;
      };
      if (!json.ok || !json.messages) return;
      const fresh = json.messages.filter((m) => !seenIds.current.has(m.id));
      if (fresh.length === 0) {
        if (json.watermark) watermarkRef.current = json.watermark;
        return;
      }
      for (const m of fresh) seenIds.current.add(m.id);
      setLiveMessages((prev) => [...prev, ...fresh]);
      if (json.watermark) watermarkRef.current = json.watermark;
      // Decrypt new rows locally.
      void (async () => {
        const next: Record<string, string> = {};
        for (const m of fresh) {
          const pt = await decryptRow(m);
          if (pt !== null) next[m.id] = pt;
        }
        if (Object.keys(next).length > 0) {
          setPlaintextById((p) => ({ ...p, ...next }));
        }
      })();
    } catch {
      /* fail-soft · next arrival nudge or visibility change retries */
    } finally {
      inFlightFetchRef.current = false;
    }
  }, [conversationId, decryptRow]);

  React.useEffect(() => {
    const channel: MessageEventsChannel = openMessageEventsChannel({
      conversationId,
      selfAccountId,
      onPeerMessageArrival: () => {
        void fetchSince();
      },
      // onSubscribed fires on initial subscribe + every reconnect ·
      // triggers a catch-up fetch so a tab that was asleep or lost
      // its WebSocket immediately reconciles.
      onSubscribed: () => {
        void fetchSince();
      },
    });
    const onVisibility = () => {
      if (document.visibilityState === "visible") void fetchSince();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void channel.close();
    };
  }, [conversationId, selfAccountId, fetchSince]);

  // ── Send encrypted message ────────────────────────────────────────
  // Owner directive 2026-11-13 (iter 23) · doSend returns an explicit
  // {ok} result so callers (specifically the auto-send effect for the
  // anon-signup draft stash) can make decisions ONLY after confirmed
  // delivery. Existing tap-send callers ignore the return value, so
  // their behaviour is unchanged.
  async function doSend(
    body: string,
    opts?: {
      attachmentType?: "product";
      attachmentMeta?: Record<string, unknown>;
    },
  ): Promise<{ ok: boolean }> {
    if (!peerAccountId) {
      setSendState("error");
      setSendError("No business participant resolved · cannot send");
      return { ok: false };
    }
    const trimmed = body.trim();
    if (!trimmed && !opts?.attachmentType) return { ok: false };
    setSendState("sending");
    setSendError(null);
    const outcome = await sendEncryptedBusinessMessage({
      conversationId,
      peerAccountId,
      selfAccountId,
      plaintext: trimmed,
      attachmentType: opts?.attachmentType ?? null,
      attachmentMeta: opts?.attachmentMeta ?? null,
    });
    if (outcome.ok) {
      setDraft("");
      setSendState("idle");
      // Owner directive 2026-11-13 (iter 24) · defect #6 fix · clear
      // the anon-signup draft stash + failure flag on ANY successful
      // send, not only on the auto-send-effect path. Without this, a
      // manual retry after an auto-send failure would succeed but
      // leave the sessionStorage key in place, and a later remount
      // in the same tab would replay the auto-send → duplicate
      // message in nex_message.
      try {
        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem(
            `nex-anon-chat-draft:${_businessId}`,
          );
        }
      } catch {
        /* best-effort · the successful DB row is still the source of truth */
      }
      setAutoSendFailed(false);
      // Owner directive 2026-11-13 (iter 2) · router.refresh() retired.
      // Realtime subscription above picks up the INSERTed row and
      // appends it to liveMessages · no reload needed.
      return { ok: true };
    }
    setSendState("error");
    setSendError(
      outcome.error === "no_peer_devices"
        ? "This shop hasn't set up encryption yet · they need to open NEX once"
        : outcome.error === "no_self_devices"
          ? "Your device hasn't published its key yet · retry in a moment"
          : (outcome.message ?? outcome.error),
    );
    return { ok: false };
  }

  const canSend = sendState !== "sending" && draft.trim().length > 0 && peerReady;

  // ── Stage 2 · 2026-11-14 · send the Stage 1 pending-product chip's
  // selection into the conversation as a real encrypted product-card
  // message. Reuses `doSend` (which routes through the sealed
  // sendEncryptedBusinessMessage → /api/nex-native/chat/encrypted
  // → nex_message pipeline) · no new endpoint. The envelope shape
  // is the same one the 3-dot shop-products drawer writes, so the
  // bubble renderer below paints an identical ProductCardBubble for
  // either entry path.
  //
  // Guardrails:
  //   · In-flight ref blocks double-tap / React-StrictMode re-entry.
  //   · productShareLocked keeps the cooldown rule honest (one
  //     product-share per peer-reply) · the Stage 1 chip respects
  //     the same lock the 3-dot drawer uses.
  //   · Failed send keeps the chip visible with an inline error so
  //     the customer can retry · the `?product=<id>` URL stays set,
  //     survives refresh, until a send is confirmed successful.
  //   · On confirmed success we rewrite the URL WITHOUT `?product=`
  //     so a reload doesn't re-offer the same prefilled chip. The
  //     product-card bubble itself persists in nex_message via the
  //     successful insert · no UI-only state.
  const [pendingProductSending, setPendingProductSending] =
    React.useState<boolean>(false);
  const [pendingProductError, setPendingProductError] =
    React.useState<string | null>(null);
  const pendingProductInflightRef = React.useRef<boolean>(false);
  const sendPendingProductCard = React.useCallback(async () => {
    if (!pendingProduct) return;
    if (pendingProductInflightRef.current) return;
    if (!peerAccountId) {
      setPendingProductError("Shop participant not resolved · cannot send");
      return;
    }
    pendingProductInflightRef.current = true;
    setPendingProductSending(true);
    setPendingProductError(null);
    const envelope = buildProductCardEnvelope({
      id: pendingProduct.id,
      name: pendingProduct.name,
      price_pence: pendingProduct.price_pence,
      currency: pendingProduct.currency,
      image_url: pendingProduct.image_url,
    });
    const result = await doSend(envelope.plaintext, {
      attachmentType: envelope.attachmentType,
      attachmentMeta: envelope.attachmentMeta,
    });
    pendingProductInflightRef.current = false;
    setPendingProductSending(false);
    if (result.ok) {
      // Clear the URL so the chip disappears and a refresh doesn't
      // re-offer the same send. The actual product bubble is now in
      // nex_message history · the realtime subscription + /since
      // catch-up append it to liveMessages within a tick.
      router.replace(`/nex-native/conversations/${conversationId}`);
      return;
    }
    // Keep the chip visible · the customer can tap again.
    setPendingProductError(
      sendError ?? "Couldn't send · tap to retry",
    );
  }, [
    pendingProduct,
    peerAccountId,
    doSend,
    router,
    conversationId,
    sendError,
  ]);

  return (
    <>
      {/* ── Message list ─────────────────────────────────────────── */}
      <div
        data-nex-business-conv-messages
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
        {/* Owner directive 2026-11-13 (iter 15) · welcome panel always
            at the TOP of the thread. System primer · client-rendered
            only · NEVER written to nex_message so we don't fake-sign
            a message from the shop. Muted panel style so it reads as
            onboarding, not a message. Visible even once the thread
            has real messages · stays as the thread's intro card. */}
        <WelcomeBubble
          businessDisplayName={businessDisplayName}
          businessCategory={businessCategory}
          accentHex={accentHex}
          viewerSide={viewerSide}
        />

        {(() => {
          // Owner directive 2026-11-13 (iter 20) · fan-out dedup.
          // Group rows by message_group_id · keep only the row
          // addressed to THIS device (recipient_device_id ===
          // selfDeviceId). Non-encrypted rows pass through as-is.
          // Groups that have no row for this device fall through
          // with their first row so the sender still sees the
          // message (plaintext is in local send state anyway for
          // mine, or the "⋯" fallback for peer-only rows).
          // Before selfDeviceId resolves we render unfiltered to
          // avoid a flash of empty content.
          const filtered: typeof liveMessages = [];
          if (!selfDeviceId) {
            filtered.push(...liveMessages);
          } else {
            const seenGroup = new Set<string>();
            for (const m of liveMessages) {
              if (!m.encrypted) {
                filtered.push(m);
                continue;
              }
              const gid = m.message_group_id;
              // If the row is addressed to this device · always keep.
              if (m.recipient_device_id === selfDeviceId) {
                if (gid) seenGroup.add(gid);
                filtered.push(m);
                continue;
              }
              // Else · only keep if no group-mate has already landed
              // (prevents the "⋯" copies). Groupless rows (gid null)
              // pass through so legacy data still renders.
              if (!gid) {
                filtered.push(m);
                continue;
              }
              if (seenGroup.has(gid)) continue;
              seenGroup.add(gid);
              filtered.push(m);
            }
          }
          return filtered.length === 0 ? null : filtered.map((m, i) => {
            const mine = m.sender_account_id === selfAccountId;
            const prev = i > 0 ? filtered[i - 1] : null;
            const firstInRun =
              !prev || prev.sender_account_id !== m.sender_account_id;
            // Owner directive 2026-11-13 (iter 20) · peer avatar shows
            // on BOTH views now · customer face sees the shop logo
            // beside shop bubbles · owner face sees the customer
            // avatar beside customer bubbles. Only on the first
            // bubble of a run to keep the rail clean.
            const showPeerAvatar =
              !mine && firstInRun && !!peerAvatarUrl;
            const decrypted = plaintextById[m.id] ?? (m.encrypted ? null : m.body);
            // Owner directive 2026-11-13 (iter 2) · product envelope
            // lives INSIDE the decrypted plaintext · only decoded on
            // this device after local decryption. attachment_type on
            // the row is the server-visible marker; the actual
            // product data (name/price/image) is private payload.
            let productEnvelope:
              | {
                  kind: "product";
                  product_id: string;
                  name?: string;
                  price_pence?: number;
                  currency?: string;
                  image_url?: string | null;
                }
              | null = null;
            let renderedText: string = "";
            if (m.attachment_type === "product" && decrypted) {
              try {
                const parsed = JSON.parse(decrypted);
                if (parsed && parsed.kind === "product" && typeof parsed.product_id === "string") {
                  productEnvelope = parsed;
                }
              } catch {
                // not a product envelope · fall through to plain text
                renderedText = decrypted;
              }
            } else {
              renderedText = decrypted ?? "⋯";
            }
            // Owner directive 2026-11-29 · when this device has no
            // usable payload (no product envelope AND the text slot
            // is either empty or the undecryptable "⋯" placeholder),
            // skip the bubble entirely. Previously the "Product
            // shared · open on this device to view" + "⋯" strings
            // leaked the fact that activity happened on another
            // device without showing anything the viewer can act on,
            // which read as noise on fresh first-visit conversations.
            const hasRealContent =
              !!productEnvelope ||
              (renderedText.length > 0 && renderedText !== "⋯");
            if (!hasRealContent) return null;
            const isProductCard = !!productEnvelope;
            // Owner directive 2026-11-13 (iter 20) · avatar lane
            // reserved on BOTH views now · the peer avatar lane sits
            // to the left of every "theirs" bubble (customer sees
            // shop logo, owner sees customer avatar). First-of-run
            // shows the avatar · subsequent in-run bubbles show a
            // 28px spacer so the column stays aligned.
            const reserveAvatarLane = !mine;
            return (
              <div
                key={m.id}
                data-nex-business-conv-row={m.id}
                style={{
                  alignSelf: mine ? "flex-end" : "flex-start",
                  maxWidth: "88%",
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "flex-end",
                  gap: 6,
                }}
              >
                {reserveAvatarLane ? (
                  showPeerAvatar && peerAvatarUrl && peerLinkHref ? (
                    <Link
                      href={peerLinkHref}
                      aria-label={`Open ${peerDisplayName ?? "peer"} profile`}
                      data-nex-business-conv-peer-avatar
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: "50%",
                        overflow: "hidden",
                        flexShrink: 0,
                        display: "block",
                        textDecoration: "none",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
                        border: `1.5px solid ${accentHex}`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={peerAvatarUrl}
                        alt={peerDisplayName ?? "customer"}
                        width={28}
                        height={28}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    </Link>
                  ) : (
                    <div aria-hidden style={{ width: 28, flexShrink: 0 }} />
                  )
                ) : null}
              <div
                data-nex-business-conv-bubble={m.id}
                data-nex-bubble-mine={mine ? "true" : "false"}
                style={{
                  padding: "10px 14px",
                  borderRadius: 14,
                  // Owner directive 2026-11-13 (iter 11) · chat bubbles
                  // tinted BLACK · mine is deeper opacity (owns the
                  // thread edge) · theirs slightly softer so the two
                  // sides remain distinguishable on the same wallpaper.
                  background: mine
                    ? "rgba(0, 0, 0, 0.78)"
                    : "rgba(0, 0, 0, 0.58)",
                  color: "#F2F5F8",
                  fontSize: 14,
                  lineHeight: 1.4,
                  boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
                  flex: "0 1 auto",
                  minWidth: 0,
                }}
              >
                {isProductCard && productEnvelope ? (
                  <>
                    <ProductCardBubble
                      name={productEnvelope.name ?? "Product"}
                      pricePence={productEnvelope.price_pence ?? 0}
                      currency={productEnvelope.currency ?? "IDR"}
                      imageUrl={productEnvelope.image_url ?? null}
                    />
                    {/* Owner directive 2026-12-02 · admin-only supplier
                        panel beneath the product bubble. Renders only
                        for the merchant/admin side of the conversation
                        AND only when a supplier record is present for
                        this product. Buyer-side never receives entries
                        (the server loader skips the map build when
                        viewerSide !== "business"). */}
                    {viewerSide === "business" &&
                    productEnvelope.product_id &&
                    adminSupplierSourcesByProductId[
                      productEnvelope.product_id
                    ] ? (
                      <AdminSupplierPanel
                        record={
                          adminSupplierSourcesByProductId[
                            productEnvelope.product_id
                          ]
                        }
                      />
                    ) : null}
                  </>
                ) : m.attachment_type === "product" ? (
                  // Encrypted product share · we can't decrypt the
                  // product envelope on this device · render a muted
                  // placeholder so the viewer knows "a product was
                  // shared" without exposing anything.
                  <div
                    style={{
                      padding: "6px 10px",
                      borderRadius: 8,
                      background: "rgba(0,0,0,0.12)",
                      fontSize: 12,
                      opacity: 0.7,
                      marginBottom: 4,
                    }}
                  >
                    🛍️ Product shared · open on this device to view
                  </div>
                ) : null}
                {renderedText ? (
                  <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {renderedText}
                  </div>
                ) : null}
                {/* Owner directive 2026-11-13 (iter 9) · product cards
                    get a full date + time stamp so the shop + buyer can
                    see exactly when the item was shared. Plain-text
                    bubbles stay time-only to avoid timeline noise. */}
                <div
                  style={{
                    marginTop: 4,
                    fontSize: 10,
                    opacity: 0.6,
                    textAlign: "right",
                  }}
                >
                  {/* Owner directive 2026-11-13 (iter 19) · locked
                      locale "en-US" · the default [] locale picked
                      the server's system locale (24-hour, dot
                      separator) while the browser used 12-hour, so
                      server + client disagreed and React threw a
                      hydration mismatch. Pinning "en-US" produces
                      the same "06:35 PM" string on both sides. */}
                  {isProductCard
                    ? new Date(m.created_at).toLocaleString("en-US", {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : new Date(m.created_at).toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                </div>
              </div>
              </div>
            );
          });
        })()}
      </div>

      {/* Owner directive 2026-11-14 · pending-product context chip ·
          mounts above the composer when the customer arrived with
          `?product=<id>` from the Product Detail Sheet's "More
          Details" button. Shows thumbnail + name + price so the
          customer knows exactly which product the shop will reply
          about. Stage 2 adds a "Send to shop" action that commits
          the selection as a real encrypted product-card message in
          nex_message (same envelope the 3-dot drawer writes) so the
          conversation history carries the context, not just the URL. */}
      {/* Stage 10 · item 18 · 2026-11-14 · soft banner when the URL
          carried `?product=<id>` but the server refused to resolve
          it (bad shape · deleted · foreign shop). Lets the customer
          know the context card won't appear · they can still chat. */}
      {productResolutionFailed && !pendingProduct && viewerSide === "customer" ? (
        <div
          data-nex-biz-conv-product-resolution-failed
          style={{
            marginLeft: 12,
            marginRight: 12,
            marginBottom: 8,
            padding: "8px 12px",
            borderRadius: 10,
            background: "rgba(198, 161, 91, 0.12)",
            border: "1px solid rgba(198, 161, 91, 0.35)",
            color: "#F2F5F8",
            fontSize: 12,
            lineHeight: 1.45,
          }}
        >
          Couldn&apos;t load the product card you selected · the shop may have
          taken it down or the link is out of date. You can still ask about
          it below.
        </div>
      ) : null}
      {pendingProduct && viewerSide === "customer" && (
        <div
          data-nex-biz-conv-pending-product={pendingProduct.id}
          data-nex-biz-conv-pending-product-sending={
            pendingProductSending ? "true" : "false"
          }
          data-nex-biz-conv-pending-product-locked={
            productShareLocked ? "true" : "false"
          }
          style={{
            position: "sticky",
            bottom: 60,
            marginLeft: 12,
            marginRight: 12,
            marginBottom: -6,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: 10,
            borderRadius: 14,
            background: "rgba(10, 21, 38, 0.92)",
            border: `1px solid ${accentHex}66`,
            boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            zIndex: 6,
          }}
        >
         <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            aria-hidden={!!pendingProduct.image_url}
            role={pendingProduct.image_url ? undefined : "img"}
            aria-label={
              pendingProduct.image_url ? undefined : "Product image placeholder"
            }
            style={{
              flexShrink: 0,
              width: 44,
              height: 44,
              borderRadius: 10,
              background: pendingProduct.image_url
                ? `#000 center / cover no-repeat url("${pendingProduct.image_url}")`
                : `linear-gradient(135deg, ${accentHex}44, rgba(0,0,0,0.4))`,
              border: `1px solid ${accentHex}33`,
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: accentHex,
              }}
            >
              You selected
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#F2F5F8",
                marginTop: 2,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {pendingProduct.name}
            </div>
            <div
              style={{
                fontSize: 11,
                color: "#B5C3D6",
                marginTop: 1,
              }}
            >
              {(() => {
                // Phase B.7 · NEX Universal Locale Foundation · 2026-11-25
                // (Cycle 10 · Founder-sealed deterministic locale strategy).
                //
                // Format the product price with the VIEWER's resolved
                // NEX `lang` (from I18nProvider → resolveServerLocale).
                // SSR and first-paint CSR use the same resolved value,
                // so the chip subtree hydrates identically on both sides.
                // Currency stays SELLER-sourced per the sealed commercial
                // doctrine (src/lib/nex/i18n/format.ts:19-22):
                //
                //   locale   ← viewer       (e.g. "id" for an Indonesian
                //                            buyer, "en" for an English
                //                            buyer)
                //   currency ← seller/product (IDR for a Yogyakarta
                //                              handbag shop, regardless
                //                              of the viewer's locale)
                //
                // Historical root cause (Cycle 10 trace): this call-site
                // previously passed `undefined`, which resolves to the
                // host locale per runtime (Node id-ID OS vs en-US Chrome
                // → "Rp 4.500" vs "IDR 4,500"). React 19 responded to
                // the text-level mismatch by regenerating the subtree
                // on the client · detaching the Send button's React
                // fiber so onClick never fired. A short-lived fix
                // pinned the formatter to "en-US", which closed the
                // mismatch but forced "IDR 4,500" on Indonesian users
                // in violation of the sealed locale doctrine. Threading
                // the viewer's resolved `lang` is the Founder-approved
                // permanent fix: hydration is deterministic AND
                // Indonesian viewers continue to see "Rp 4.500".
                try {
                  return new Intl.NumberFormat(lang, {
                    style: "currency",
                    currency: pendingProduct.currency,
                    maximumFractionDigits: 0,
                  }).format(pendingProduct.price_pence / 100);
                } catch {
                  return `${pendingProduct.currency} ${(pendingProduct.price_pence / 100).toFixed(0)}`;
                }
              })()}
              {" · ask your question below"}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss selected product"
            onClick={() => {
              router.replace(`/nex-native/conversations/${conversationId}`);
            }}
            style={{
              flexShrink: 0,
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: "rgba(0,0,0,0.42)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: "#F2F5F8",
              cursor: "pointer",
              fontSize: 16,
              lineHeight: 1,
              display: "grid",
              placeItems: "center",
            }}
          >
            ×
          </button>
         </div>
         {/* Owner directive 2026-11-14 · Stage 2 · "Send to shop" ·
             commits the selected product as a real encrypted product-
             card message in nex_message · identical envelope + bubble
             renderer as the 3-dot shop-products drawer path. Disabled
             while in-flight (double-tap guard) or while the cooldown
             (productShareLocked) is active. Successful send → URL
             param cleared → chip disappears. Failed send keeps the
             chip + shows an inline retry label. */}
         <button
           type="button"
           data-nex-biz-conv-pending-product-send
           aria-label={
             productShareLocked
               ? // Owner directive 2026-11-30 · wording changed from
                 // "Waiting for shop reply" to "Post your question
                 // below" so the locked state invites the customer to
                 // keep the conversation going instead of implying
                 // they must wait passively.
                 "Post your question below"
               : "Send this product as a message to the shop"
           }
           disabled={
             pendingProductSending || productShareLocked || !peerAccountId
           }
           onClick={() => {
             void sendPendingProductCard();
           }}
           style={{
             padding: "10px 14px",
             borderRadius: 10,
             border: "none",
             background: productShareLocked
               ? "rgba(255,255,255,0.12)"
               : accentHex,
             color: productShareLocked ? "#B5C3D6" : "#1A120A",
             fontSize: 12,
             fontWeight: 900,
             letterSpacing: "0.08em",
             textTransform: "uppercase",
             cursor:
               pendingProductSending || productShareLocked
                 ? "not-allowed"
                 : "pointer",
             width: "100%",
             fontFamily: "inherit",
           }}
         >
           {pendingProductSending
             ? "Sending…"
             : productShareLocked
               ? /* Owner directive 2026-11-30 · copy change · see
                    aria-label above for rationale. */
                 "Post your question below"
               : "Send to shop"}
         </button>
         {pendingProductError ? (
           <span
             data-nex-biz-conv-pending-product-error
             style={{
               fontSize: 11,
               color: "#FF9A9A",
               textAlign: "center",
             }}
           >
             {pendingProductError}
           </span>
         ) : null}
        </div>
      )}

      {/* Owner directive 2026-11-13 (iter 10) · composer layout:
            [ 3-dots button · ORANGE ]  [ text pill with embedded send ]
          The 3-dots lives outside the pill as a solid orange
          circle (overrides the shop accent so the trigger is always
          visible against any shop theme). The send button sits
          INSIDE the input pill, pinned to the right. */}
      <style>{`
        @keyframes nex-biz-dots-flash {
          0%   { opacity: 0.55; transform: scale(1); }
          50%  { opacity: 1;    transform: scale(1.08); }
          100% { opacity: 0.55; transform: scale(1); }
        }
      `}</style>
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
          aria-label={
            productShareLocked
              ? "Waiting for shop reply before sharing another product"
              : productsDrawerOpen
                ? "Close shop products"
                : "Open shop products"
          }
          aria-expanded={productsDrawerOpen}
          title={
            productShareLocked
              ? "Waiting for the shop to reply before you can share again"
              : undefined
          }
          disabled={productShareLocked}
          onClick={() => {
            if (productShareLocked) return;
            setProductsDrawerOpen((v) => !v);
          }}
          data-nex-business-conv-dots
          data-nex-business-conv-dots-locked={productShareLocked ? "true" : "false"}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            padding: 0,
            display: "grid",
            placeItems: "center",
            // Owner directive 2026-11-13 (iter 10 + iter 17) · ORANGE
            // override · overrides the shop accent so the products
            // trigger is always obvious + brand-consistent across
            // themes. iter 17 · circle stays SOLID orange in every
            // state · the cooldown lock still disables tap (handler
            // + `disabled` + aria-label), but the colour never dims.
            // The pulse animation is the only visible state tell ·
            // it stops when locked or the drawer is already open.
            background: "#F97316",
            border: "none",
            color: "#FFFFFF",
            cursor: productShareLocked ? "not-allowed" : "pointer",
            flexShrink: 0,
            boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
            animation:
              productShareLocked || productsDrawerOpen
                ? "none"
                : "nex-biz-dots-flash 1800ms ease-in-out infinite",
          }}
        >
          <svg width={22} height={22} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="2.6" />
            <circle cx="12" cy="12" r="2.6" />
            <circle cx="12" cy="19" r="2.6" />
          </svg>
        </button>
        {/* Composer pill · relative wrapper so the send button can sit
            absolutely INSIDE the input on the right. padding-right on
            the input reserves room for the embedded circle. */}
        <div
          style={{
            position: "relative",
            flex: 1,
            display: "flex",
            alignItems: "center",
          }}
        >
          <input
            type="text"
            // Owner directive 2026-11-13 (iter 18) · maximise mobile
            // keypad behaviour · inputMode + enterKeyHint help iOS +
            // Android pick the right layout and labelled Enter key.
            // autoComplete off so password managers don't hijack.
            inputMode="text"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
            spellCheck
            placeholder={peerReady ? "Message…" : "Loading…"}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && canSend) {
                e.preventDefault();
                void doSend(draft);
              }
            }}
            disabled={!peerReady}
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
            onClick={() => void doSend(draft)}
            disabled={!canSend}
            data-nex-business-conv-send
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
              // Owner directive 2026-11-13 (iter 14 + iter 17) · send
              // button is SOLID ORANGE with a play/arrow glyph ·
              // matches the orange 3-dots trigger so the composer
              // reads as one pair of branded controls. iter 17 ·
              // colour + opacity stay constant regardless of enabled
              // state · the `disabled` attribute still blocks tap
              // when the draft is empty · we never dim the fill.
              background: "#F97316",
              color: "#FFFFFF",
              cursor: canSend ? "pointer" : "default",
              padding: 0,
              display: "grid",
              placeItems: "center",
              boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
            }}
          >
            {/* play/arrow triangle · points right · reads as "send" */}
            <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M6 4l14 8-14 8V4z" />
            </svg>
          </button>
        </div>
      </div>

      {sendError ? (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 72,
            left: 16,
            right: 16,
            padding: "10px 14px",
            background: "rgba(127, 29, 29, 0.92)",
            border: "1px solid rgba(255,100,100,0.5)",
            borderRadius: 10,
            color: "#FFEAEA",
            fontSize: 12,
            textAlign: "center",
            zIndex: 20,
          }}
        >
          {sendError}
        </div>
      ) : null}

      {/* Owner directive 2026-11-13 (iter 23) · transient indicator for
          the anonymous-signup draft auto-resume. Shown ONLY while the
          first message is actually in flight · hidden on success or
          failure. On failure, sendError above carries the reason. */}
      {autoSending ? (
        <div
          role="status"
          data-nex-business-conv-auto-sending
          style={{
            position: "fixed",
            bottom: 72,
            left: 16,
            right: 16,
            padding: "10px 14px",
            background: "rgba(10, 21, 38, 0.92)",
            border: `1px solid ${accentHex}80`,
            borderRadius: 10,
            color: "#F2F5F8",
            fontSize: 12,
            textAlign: "center",
            zIndex: 20,
            boxShadow: "0 4px 14px rgba(0,0,0,0.4)",
          }}
        >
          Sending your first message…
        </div>
      ) : null}
      {autoSendFailed && !autoSending && !sendError ? (
        <div
          role="status"
          data-nex-business-conv-auto-send-failed
          style={{
            position: "fixed",
            bottom: 72,
            left: 16,
            right: 16,
            padding: "10px 14px",
            background: "rgba(127, 29, 29, 0.92)",
            border: "1px solid rgba(255,100,100,0.5)",
            borderRadius: 10,
            color: "#FFEAEA",
            fontSize: 12,
            textAlign: "center",
            zIndex: 20,
          }}
        >
          Couldn't auto-send your first message · tap send to try again.
        </div>
      ) : null}

      {/* ── Products drawer (left-side slide-in) ─────────────────── */}
      {productsDrawerOpen ? (
        <ShopProductsDrawer
          businessDisplayName={businessDisplayName}
          businessCategory={businessCategory}
          accentHex={accentHex}
          products={shopProducts}
          onClose={() => setProductsDrawerOpen(false)}
          onSelect={(product) => {
            setProductsDrawerOpen(false);
            // Owner directive 2026-11-13 (iter 2) · minimum public
            // product reference in attachment_meta (server-visible)
            // · full product snapshot lives ONLY inside the encrypted
            // plaintext body. On decrypt, the client parses the JSON
            // envelope and renders the product card. If a viewer
            // can't decrypt, they see the attachment_type='product'
            // marker + id (opaque reference) but NOT the product's
            // name/price/image unless they fetch it themselves from
            // the public shop catalogue.
            const productEnvelope = JSON.stringify({
              kind: "product",
              product_id: product.id,
              name: product.name,
              price_pence: product.price_pence,
              currency: product.currency,
              image_url: product.image_url ?? null,
            });
            void doSend(productEnvelope, {
              attachmentType: "product",
              attachmentMeta: {
                // Server sees ONLY the bare reference. Enough for
                // "look up this product in the public catalogue"
                // but not the private pricing snapshot at send-time.
                product_id: product.id,
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

// ─── Product card bubble (inline product share) ─────────────────────

function ProductCardBubble({
  name,
  pricePence,
  currency,
  imageUrl,
}: {
  name: string;
  pricePence: number;
  currency: string;
  imageUrl: string | null;
}): React.JSX.Element {
  // IDR is zero-decimal · the price_pence IS the whole-rupiah amount.
  // Everything else is minor-unit · divide by 100 for display.
  const zeroDecimal = currency === "IDR" || currency === "JPY";
  const displayPrice = zeroDecimal
    ? pricePence
    : (pricePence / 100).toFixed(2);
  return (
    <div
      data-nex-business-conv-product-card
      style={{
        display: "flex",
        gap: 10,
        alignItems: "center",
        marginBottom: 6,
        padding: 8,
        borderRadius: 10,
        background: "rgba(0,0,0,0.12)",
      }}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={name}
          width={48}
          height={48}
          style={{
            width: 48,
            height: 48,
            objectFit: "cover",
            borderRadius: 8,
            flexShrink: 0,
          }}
        />
      ) : (
        <div
          aria-hidden
          style={{
            width: 48,
            height: 48,
            borderRadius: 8,
            background: "rgba(255,255,255,0.08)",
            flexShrink: 0,
          }}
        />
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </div>
        <div style={{ fontSize: 12, opacity: 0.8 }}>
          {currency} {displayPrice}
        </div>
      </div>
    </div>
  );
}

// ─── Admin supplier panel (admin-only · beneath product bubble) ─────
//
// Owner directive 2026-12-02 · when a buyer enquires about a product
// through X-Rated Chat, the merchant/admin side of the conversation
// gets a one-click "Open supplier page" button inline with the product
// bubble. The server loader (page.tsx) populates
// `adminSupplierSourcesByProductId` ONLY when viewerSide === "business"
// so the buyer-side payload is always empty — no supplier info can
// reach the buyer. This component is mounted inside the message render
// loop gated on `viewerSide === "business"` plus a map hit.
//
// Reuses the sealed `SupplierSourceButton` client component so the
// MISSING / DEAD / UNKNOWN states render identically to the HQ shop
// card. Status text (supplier name + evidence state) is shown as a
// short caption above the button so the admin knows which source the
// link points at.
function AdminSupplierPanel({
  record,
}: {
  record: {
    readonly sku: string;
    readonly productUuid: string | null;
    readonly supplierName: string | null;
    readonly supplierUrl: string | null;
    readonly evidenceStatus: "VERIFIED" | "MISSING" | "DEAD" | "UNKNOWN";
    readonly brandHint: string | null;
  };
}): React.JSX.Element {
  // Caption line · admin sees supplier name (if any) + evidence status.
  // Never shown to a buyer because this component only renders for the
  // merchant side.
  const captionBits: string[] = [];
  if (record.supplierName) captionBits.push(record.supplierName);
  captionBits.push(record.evidenceStatus.toLowerCase());
  return (
    <div
      data-nex-admin-supplier-panel
      style={{
        marginTop: 4,
        marginBottom: 2,
        padding: "6px 8px",
        borderRadius: 8,
        background: "rgba(198,161,91,0.08)",
        border: "1px dashed rgba(198,161,91,0.5)",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        fontSize: 11,
      }}
    >
      <div
        style={{
          fontSize: 10,
          opacity: 0.85,
          letterSpacing: 0.3,
          textTransform: "uppercase",
          fontWeight: 700,
        }}
      >
        Admin only · supplier
      </div>
      <div style={{ opacity: 0.85 }}>
        {record.sku} · {captionBits.join(" · ")}
      </div>
      <div>
        <SupplierSourceButton sku={record.sku} record={record} compact />
      </div>
    </div>
  );
}

// ─── Shop products drawer (left-side slide-in) ──────────────────────

function ShopProductsDrawer({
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
  onSelect: (p: Props["shopProducts"][number]) => void;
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
      data-nex-shop-products-drawer
      role="dialog"
      aria-modal="true"
      aria-label={`${businessDisplayName} products`}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 40,
        display: "flex",
        // Owner directive 2026-11-13 (iter 8) · shop accent surfaced
        // as a CSS variable so the :hover rule in the style block
        // below can use it without inline-style gymnastics.
        ["--nex-biz-accent" as string]: accentHex,
      } as React.CSSProperties}
    >
      {/* Backdrop · tap to close */}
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
      {/* Drawer panel · slides from the left · owner directive
          2026-11-13 (iter 6) · palette now matches the sealed
          ContactsPlusDrawer: dark-green glass body, gold section
          label, gold-tinted hover left-border, softened subcopy ink. */}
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
                // Owner directive 2026-11-13 (iter 12) · drawer shop name
                // ORANGE · matches the orange 3-dots trigger that
                // opens this drawer · the two are a visual pair.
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
              // Owner directive 2026-11-13 (iter 12) · close (×) button
              // BLACK · solid black circle so it reads as a decisive
              // dismiss control against the green drawer.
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
          data-nex-shop-products-drawer-list
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "8px 0",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {products.length === 0 ? (
            <div
              style={{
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
                // Owner directive 2026-11-13 (iter 7) · each product
                // sits in its own WHITE card with BLACK name text ·
                // reads like a proper product card against the dark-
                // green drawer body. When image_url is null we paint
                // a cream placeholder tile with a shopping-bag glyph
                // so empty rows still read as "product".
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect(p)}
                  data-nex-shop-products-drawer-item={p.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: 8,
                    margin: "6px 12px",
                    width: "calc(100% - 24px)",
                    background: "#FFFFFF",
                    color: "#0A1526",
                    border: "1px solid rgba(0,0,0,0.08)",
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 700,
                    fontFamily: "inherit",
                    textAlign: "left",
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                    transition: "transform 120ms ease-out, box-shadow 120ms ease-out",
                  }}
                >
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image_url}
                      alt={p.name}
                      width={48}
                      height={48}
                      style={{
                        width: 48,
                        height: 48,
                        objectFit: "cover",
                        borderRadius: 8,
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      aria-hidden
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 8,
                        // Owner directive 2026-11-13 (iter 8) · placeholder
                        // tile tints toward the shop accent (semi-transparent)
                        // so even the missing-image fallback reads as part
                        // of the shop brand.
                        background: `${accentHex}22`,
                        display: "grid",
                        placeItems: "center",
                        color: accentHex,
                        flexShrink: 0,
                      }}
                    >
                      {/* shopping-bag glyph · stand-in product image */}
                      <svg width={26} height={26} viewBox="0 0 24 24" fill="none" aria-hidden>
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
                  <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span
                      style={{
                        color: "#000000",
                        fontSize: 14,
                        fontWeight: 700,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {p.name}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#5A6578",
                      }}
                    >
                      {p.currency} {price}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    style={{
                      fontSize: 16,
                      fontWeight: 800,
                      color: accentHex,
                    }}
                  >
                    ›
                  </span>
                </button>
              );
            })
          )}
        </nav>
        <style>{`
          [data-nex-shop-products-drawer-list] button:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
            border-color: var(--nex-biz-accent, #C6A15B) !important;
          }
          [data-nex-shop-products-drawer-list] button:active {
            transform: translateY(0);
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
          }
        `}</style>
      </aside>
    </div>
  );
}

// ─── Welcome / onboarding bubble ────────────────────────────────────
//
// Owner directive 2026-11-13 (iter 15) · system primer always at the
// top of the thread. Client-rendered only · NEVER persisted in
// nex_message so we never fake-sign a message from the shop. On the
// customer face the copy prompts the visitor to ask about any product
// AND reminds them that a free NEX account is what unlocks receiving
// replies. On the owner (business) face the primer tells the shop
// owner that the thread is encrypted and replies route back to the
// customer's chat.

function WelcomeBubble({
  businessDisplayName,
  businessCategory,
  accentHex,
  viewerSide,
}: {
  businessDisplayName: string;
  businessCategory: string | null;
  accentHex: string;
  viewerSide: "customer" | "business";
}): React.JSX.Element {
  const isCustomer = viewerSide === "customer";
  return (
    <div
      data-nex-business-conv-welcome
      style={{
        alignSelf: "center",
        maxWidth: "92%",
        padding: "14px 16px",
        borderRadius: 14,
        // Owner directive 2026-11-13 (iter 16) · welcome panel SOLID
        // BLACK · reads as a decisive onboarding card over any shop
        // wallpaper · accent border keeps the shop brand touch.
        background: "#000000",
        border: `1px solid ${accentHex}55`,
        color: "#F2F5F8",
        fontSize: 12.5,
        lineHeight: 1.5,
        textAlign: "center",
        marginBottom: 6,
        boxShadow: "0 3px 10px rgba(0,0,0,0.5)",
      }}
    >
      <div
        aria-hidden
        style={{ fontSize: 28, marginBottom: 6, lineHeight: 1 }}
      >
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
      {isCustomer ? (
        <>
          <div style={{ marginBottom: 6 }}>
            Ask about any product · the shop will reply right here.
          </div>
          <div style={{ fontSize: 11.5, opacity: 0.85 }}>
            Tip · create your free NEX account so you can receive replies
            and pick the conversation back up next time you visit. All
            messages are end-to-end encrypted.
          </div>
        </>
      ) : (
        <div style={{ fontSize: 12 }}>
          A customer is reaching out · reply here to answer their
          questions. Messages are end-to-end encrypted on both sides.
        </div>
      )}
    </div>
  );
}
