"use server";

// src/app/nex-native/_actions.ts
//
// Server Actions for the NEX-native conversation workspace + merchant
// manage surface + customer orders.
//
// All authentication is Supabase Auth against the authoritative NEX
// Supabase project (ijvqdvsvwtwxzcqmoqit). No mock persistence. Every
// mutation goes through nex-native services.
//
// This file was reconstructed 2026-09-24 after a disk-full incident
// wiped the previous version. All actions below are proven end-to-end
// by the Reality Check scripts in scripts/nex-*-reality-check.mts.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { nexAppSsrServerClient } from "@/lib/nex-native/app/session";
// Owner directive 2026-11-13 URGENT · Rosa ↔ customer chat delivered
// zero messages · nex_peer_message empty despite conversation row
// present. Root cause: every server action in this file resolved the
// session via `resolveNexAppSessionFromContext` (legacy), which
// returns null for dev-impersonated callers (NEX_DEV_IMPERSONATE_HANDLE
// = nex-99901) · the sealed 2026-11-12 parity rule requires the
// dev-override resolver on BOTH page AND server actions · without it,
// every action redirects to /sign-in before writing. Aliasing the
// dev-override resolver to the legacy name preserves all 104 existing
// call-sites in this file unchanged · production sessions fall through
// to the real resolver automatically.
import { resolveSessionWithDevOverride as resolveNexAppSessionFromContext } from "@/lib/nex-native/app/dev-impersonation";
import * as conversationService from "@/lib/nex-native/conversation-service";
import * as peerConversationService from "@/lib/nex-native/peer-conversation-service";
import * as peerMessageService from "@/lib/nex-native/peer-message-service";
import {
  parsePrivateAttachmentFormFields,
  composePrivateAttachmentMeta,
} from "@/lib/nex-native/attachment/private-attachment-form";
// R1 · universal live-messaging arrival nudge · fire-and-forget after
// the canonical DB write succeeds. See
// src/lib/nex-native/realtime/message-arrival.ts for the strict
// payload contract (conversation_id, message_group_id, sent_at only).
import { emitMessageArrival } from "@/lib/nex-native/realtime/message-arrival";
import { dispatchPushNotification } from "@/lib/nex-native/notification-dispatch-service";
import {
  writePeerMessageNotification,
  writeProductInquiryNotification,
} from "@/lib/nex-native/notifications/nex-notification-writer";
import { resolveAccountLocale, t as tI18n } from "@/lib/nex/i18n/server";
import * as sellerResponsivenessService from "@/lib/nex-native/seller-responsiveness-service";
// PWA install-promotion engagement gate · owner-sealed 2026-11-24
// (Option A · B1-B4). Install promotion must only be eligible after
// the user has completed at least one meaningful interaction (first
// contact added OR first message sent, whichever happens first).
import { markInstallEligible } from "@/lib/nex-native/engagement/install-eligibility";
import { getThemeStickerBySlug } from "@/lib/nex-native/theme-sticker-service";
import {
  joinAffiliate,
  NEX_AFFILIATE_TERMS_VERSION,
} from "@/lib/nex-native/affiliate-service";
import * as chatThemeService from "@/lib/nex-native/chat-theme-service";
import * as businessService from "@/lib/nex-native/business-service";
// Lane F · F-A sealed §16.19.7 · 2026-11-19 · per-ring vs rate-card
// cart classification + server-side verification helpers. Imported
// statically so the classifier is part of the module graph the
// Slice 0 + G3-Server tests already mock with inert services.
import {
  classifyCartItemDelivery,
  classifyCartDeliveryShape,
  extractCartItemRadii,
  unionPerRingRadii,
  type CartItemDeliveryKind,
} from "@/lib/nex-native/delivery/cart-delivery-shape";
import {
  quoteLocalDelivery,
  isSubmittedLocalQuoteAuthentic,
} from "@/lib/nex-native/delivery/local-delivery-quote";
import type { LocalRadiusEntryT } from "@/lib/nex-native/catalogue/delivery-spec";
// Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
// server-side verification imports. The cart submission reader uses
// these to re-derive the authoritative tier against the product's
// approved landed cost and refuses to trust the client's claimed
// unit / total price. A tampered client that lowers the price is
// hard-rejected at the ITEM_VERIFY_ERROR boundary.
import { parseLandedCost } from "@/lib/nex-native/landed-cost/parse";
import { verifyMultiBuyLine } from "@/lib/nex-native/multi-buy/verify";
// 2026-10-27 · admin-tier action code at lines ~6934 / 6939 / 6977 /
// 7815 uses the NEX-native service-role client directly for auth
// listing + nex_account updates. The import had been dropped; four
// bare `nexSupabaseAdmin` references were failing to resolve.
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
// §16.13 / §16.27 atomicity fix · Item #5 caller wire · 2026-11-20. Behind
// the `NEX_CART_ORDER_TX=1` flag `sendCartOrderAction` routes the cart
// peer-message + representative-product `nex_order` insert through the
// SECURITY DEFINER `nex_create_cart_order_tx` RPC so they commit together
// or roll back together. The direct-write + fail-soft legacy path below
// remains in place and is used when the flag is OFF, when the session
// lacks a supabase user id, or when the RPC reports `rpc_unavailable`
// (DB does not yet carry migration 354) / any other error. See
// `nex-supabase/migrations/354_nex_cart_order_create_transactional.sql`
// (sandbox apply pending founder-handoff; prod sealed).
import { createCartOrderTransactionalCandidate } from "@/lib/nex-native/calls/send-cart-order.transactional-candidate";
// Owner directive 2026-11-08 · Item 4 · per-IP rate-limit on account
// creation (both signUpAction and createNexAccountAction). Imported
// via static import so TypeScript catches signature changes · the
// dynamic requireHqAdmin imports elsewhere in this file follow a
// different pattern (admin-only · rarely touched).
import {
  ipRateLimitKey,
  isSecurityRateLimitError,
  isSecurityUnavailableError,
  recordIfAllowed,
} from "@/lib/nex-native/security-rate-limit";
import { recordAuditEvent } from "@/lib/nex-native/security-audit-service";
import { headers as nextHeaders } from "next/headers";
import * as productService from "@/lib/nex-native/product-service";
import {
  guardGalleryUpdate,
  guardRestoreProduct,
} from "@/lib/nex-native/billing/shop-tier-guard";
import * as menuService from "@/lib/nex-native/menu-service";
import * as safeTradeConsentService from "@/lib/nex-native/safe-trade-consent-service";
import * as reportService from "@/lib/nex-native/report-service";
import * as likedProductService from "@/lib/nex-native/liked-product-service";
import * as orderService from "@/lib/nex-native/order-service";
import * as commerceService from "@/lib/nex-native/commerce-service";
import {
  getCheckoutDestinationForBusiness,
} from "@/lib/nex-native/payments/method-resolver-service";
import * as cartService from "@/lib/nex-native/cart-service";
// Phase 1 · Slice 1D · owner-authorised 2026-10-24 · marketing-layer
// signal writer. Fire-and-await after successful sendPeerMessage so
// the signal reflects a confirmed enquiry · never a request that
// failed validation. The writer is env-gated and swallows errors
// (see discovery-signal-service.ts) so a failed write cannot corrupt
// a successful enquiry.
import { recordDiscoverySignal } from "@/lib/nex-native/discovery/discovery-signal-service";
import {
  NEX_DELIVERY_ADDRESS_EMPTY,
  type NexCartItem,
  type NexDeliveryAddress,
} from "@/lib/nex-native/cart-types";
import * as accountService from "@/lib/nex-native/account-service";
import {
  validateChosenHandle,
  describeValidationReason,
} from "@/lib/nex-native/handle-normalise";
import { isReservedHandle } from "@/lib/nex-native/handle-reserved-names";
import * as accountProfileService from "@/lib/nex-native/account-profile-service";
import * as friendService from "@/lib/nex-native/friend-service";
import * as bannerService from "@/lib/nex-native/banner-service";
import * as relationshipService from "@/lib/nex-native/relationship-service";
import * as emailService from "@/lib/nex-native/email-service";
import * as siteService from "@/lib/nex-native/site-service";
import { DEFAULT_SITE_GEN_ADAPTER } from "@/lib/nex-native/site-gen-adapter";
import type { NexBannerPalette, NexBannerStatus } from "@/lib/nex-native/banner-service";
import { NEX_BANNER_PALETTES, NEX_BANNER_STATUSES } from "@/lib/nex-native/banner-service";
import * as liveService from "@/lib/nex-native/live-service";
import { NEX_ACCOUNT_KINDS, NEX_ACCOUNT_TIERS, NEX_CHAT_THEMES, NEX_PRODUCT_STOCK_STATUSES, type NexAccountKind, type NexAccountTier, type NexChatTheme, type NexDailyActivity, type NexProductStockStatus } from "@/lib/nex-native/types";
import { enqueueNexReply } from "@/lib/nex-native/intelligence/enqueue-nex-reply";
// 2026-11-19 · Prompt-7 round 2 · owner-stated access policy:
// when NEX_PRELAUNCH_MODE is on, the sign-in page is allowlisted so a
// signed-out founder can reach it, but anonymous signups must still be
// refused BEFORE they create an auth.users row. The guard fires at the
// top of createNexAccountAction below. Pure imports · no I/O, no
// supabase-admin dependency.
import {
  getFounderBypassUids,
  isFounderUid,
  isPrelaunchModeOn,
} from "@/lib/nex-native/prelaunch/feature-flag";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Redirect-with-banner helpers
// ---------------------------------------------------------------------------

function redirectToInboxWithError(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/conversations?${qs.toString()}`);
}

function redirectToCreateAccountWithError(
  code: string,
  message: string,
  preserve?: { email?: string },
): never {
  const qs = new URLSearchParams({ e: code, m: message });
  // 2026-10-15 · Preserve non-sensitive step-2 fields across the
  // round-trip so the user doesn't re-type their email. Password is
  // NEVER echoed back · it is dropped on failure by design.
  if (preserve?.email) qs.set("preserve_email", preserve.email);
  // Owner-sealed 2026-11-04 · /nex-native/create-account retired to
  // the Recycle Bin. Signup now lives on the same URL as sign-in via
  // the sealed Ireland auth model (one sign-in URL). Route error
  // bounces to the sign-in page with mode=signup so the UI opens
  // directly on the signup tab.
  qs.set("mode", "signup");
  redirect(`/nex-native/sign-in?${qs.toString()}`);
}

function redirectToSignInWithError(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/sign-in?${qs.toString()}`);
}

// -------------------------------------------------------------------------
// NEX create-account (reference-design) · sealed 2026-09-25.
// The new reference design has three fields only: full name / email /
// password. Phone stays optional per Founder direction (visual is
// authoritative · no extra fields). Uses the same Supabase auth backbone
// as signUpAction, just without the phone requirement.
// -------------------------------------------------------------------------
/** Derive a limiter IP from the current Server Action's request
 *  headers. Server Actions don't receive a NextRequest · we pull the
 *  same Vercel-set x-forwarded-for / x-real-ip trusted by the rest of
 *  the app. Unknown → "unknown" (hashed anyway in ipRateLimitKey). */
async function readActionClientIp(): Promise<string> {
  try {
    const h = await nextHeaders();
    const xff = h.get("x-forwarded-for") ?? "";
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
    const realIp = h.get("x-real-ip");
    if (realIp) return realIp.trim();
  } catch {
    /* RSC/action context not available · fall through */
  }
  return "unknown";
}

async function enforceAccountCreateRateLimit(
  redirectToOnThrottle: string,
): Promise<void> {
  const ip = await readActionClientIp();
  try {
    await recordIfAllowed(ipRateLimitKey(ip), "account_create");
  } catch (e) {
    // Owner directive 2026-11-08 · Part A · account_create escalates
    // to a 503 when the DB-backed limiter has repeatedly failed. The
    // redirect lands BEFORE any Supabase auth.admin.createUser call ·
    // the handler never half-creates a user during DB brown-outs.
    //
    // 2026-11-15 · Checkpoint 2 fix. The target URL now carries an
    // existing querystring (`/nex-native/sign-in?mode=signup`), so
    // naive `${target}?error=...` concatenation would mint a malformed
    // URL (`?mode=signup?error=...`). Use the correct separator based
    // on whether the target already has a query component.
    const sep = redirectToOnThrottle.includes("?") ? "&" : "?";
    if (isSecurityUnavailableError(e)) {
      void recordAuditEvent({
        event: "security.account.sign_up.denied",
        outcome: "denied",
        actorIdentity: ipRateLimitKey(ip),
        metadata: {
          reason: "service_unavailable",
          retry_after_seconds: e.retryAfterSeconds,
        },
      }).catch(() => undefined);
      redirect(
        `${redirectToOnThrottle}${sep}error=service_unavailable&retry_after=${e.retryAfterSeconds}`,
      );
    }
    if (isSecurityRateLimitError(e)) {
      void recordAuditEvent({
        event: "security.account.sign_up.denied",
        outcome: "denied",
        actorIdentity: ipRateLimitKey(ip),
        metadata: {
          reason: "rate_limited",
          retry_after_seconds: e.retryAfterSeconds,
        },
      }).catch(() => undefined);
      redirect(
        `${redirectToOnThrottle}${sep}error=rate_limited&retry_after=${e.retryAfterSeconds}`,
      );
    }
    throw e;
  }
}

export async function createNexAccountAction(formData: FormData): Promise<never> {
  // 2026-11-19 · Prompt-7 round 2 · prelaunch access guard. The owner's
  // access-policy decision allowlists /nex-native/sign-in so a signed-
  // OUT founder can reach the sign-in form during prelaunch (re-entry
  // path), but NEW signups must be refused for non-founders. This runs
  // BEFORE the rate limit so a flood of prelaunch-rejected attempts
  // does not pollute the account_create ring and cannot consume the
  // bot-flood budget intended for real signup spam. Founders currently
  // signed in on this device fall through normally (their account
  // already exists; the signup form is harmless for them). Anonymous
  // visitors and non-founder signed-in users are redirected to the
  // launching-soon surface. Typing an email in the form grants NO
  // access; authentication is the only path through.
  if (isPrelaunchModeOn()) {
    try {
      const session = await resolveNexAppSessionFromContext();
      const uid = session?.supabaseUserId ?? null;
      if (!isFounderUid(uid)) {
        redirect("/nexcorner");
      }
    } catch (e) {
      // Fail CLOSED on any auth read error during prelaunch. The redirect
      // thrown by `redirect()` in the inner try is a NEXT_REDIRECT marker
      // and must bubble, not be caught.
      if (
        typeof e === "object" &&
        e !== null &&
        "digest" in e &&
        typeof (e as { digest?: unknown }).digest === "string" &&
        (e as { digest: string }).digest.startsWith("NEXT_REDIRECT")
      ) {
        throw e;
      }
      redirect("/nexcorner");
    }
  }
  // Owner directive 2026-11-08 · Item 4 · per-IP throttle on account
  // creation (3 per hour per hashed IP) BEFORE any form parsing so
  // bot farms can't spin on bad input without cost.
  //
  // 2026-11-15 · Checkpoint 2 fix. Rate-limit throttle redirects now
  // land on the signup tab of the sealed one-URL sign-in surface
  // (owner directive 2026-11-04 · /nex-native/create-account retired).
  // The old target rendered the business-slug catch-all instead.
  await enforceAccountCreateRateLimit("/nex-native/sign-in?mode=signup");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const phoneCountryCodeRaw = String(formData.get("phone_country_code") ?? "").trim();
  const phoneNationalNumberRaw = String(formData.get("phone_national_number") ?? "").trim();
  // Owner directive 2026-11-05 iter 27 · commit 5 · optional
  // provisional-account id from the visitor cookie. When present AND
  // the row is still unclaimed, claimProvisionalAccount() upgrades
  // it in-place (preserves nex-id + any view history / likes
  // accumulated as a visitor). Falls through to the normal create
  // path on any mismatch.
  const claimAccountIdRaw = String(formData.get("claim_account_id") ?? "").trim();
  const claimAccountId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    claimAccountIdRaw,
  )
    ? claimAccountIdRaw
    : null;
  // Migration 204 · optional user-chosen NEX display name. Non-unique by
  // design. Empty submission is permitted (chosen_handle stays null).
  const nexNameRaw = String(formData.get("nex_name") ?? "");
  // Owner directive 2026-11-03 · "on the create account page they must
  // select a country of their address · for now we add users to that
  // country community". UUID of the nex_community_zone row the user
  // picked (26 Ireland counties). Optional at the server-action level
  // so a resumed signup without the field doesn't 500 · but the UI
  // marks the <select> required so new signups always pass it.
  const countyZoneIdRaw = String(formData.get("county_zone_id") ?? "").trim();
  const countyZoneId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    countyZoneIdRaw,
  )
    ? countyZoneIdRaw
    : null;

  if (!fullName) redirectToCreateAccountWithError("missing_name", "Enter your full name");
  if (!email) redirectToCreateAccountWithError("missing_email", "Enter your email");
  if (!password || password.length < 6) {
    redirectToCreateAccountWithError("short_password", "Password must be 6+ characters");
  }
  // Server-side authoritative validation. Client-side feedback in
  // _nex-name-field.tsx is UX only · never a security boundary.
  let nexName: string | null = null;
  if (nexNameRaw.length > 0) {
    const v = validateChosenHandle(nexNameRaw, isReservedHandle);
    if (!v.ok) {
      redirectToCreateAccountWithError(
        "invalid_nex_name",
        describeValidationReason(v.reason),
        { email },
      );
    }
    nexName = v.normalised;
  }
  // 2026-10-15 · Phone optional (two-step signup step 2) · migration
  // 024 keeps both columns nullable at DB level. Validate shape only
  // when provided. Both-or-neither: incomplete pair rejected.
  // Whitespace / dashes / parens stripped from the national number so
  // "+62 812-345-6789" resolves cleanly.
  const phoneNationalNumberNormalized = phoneNationalNumberRaw.replace(
    /[\s\-()]/g,
    "",
  );
  const hasPhoneCountryCode = phoneCountryCodeRaw.length > 0;
  const hasPhoneNationalNumber = phoneNationalNumberNormalized.length > 0;
  if (hasPhoneCountryCode !== hasPhoneNationalNumber) {
    redirectToCreateAccountWithError(
      "incomplete_phone",
      "Enter both country code and phone number, or leave both empty.",
      { email },
    );
  }
  if (
    hasPhoneCountryCode &&
    !/^\+[0-9]{1,4}$/.test(phoneCountryCodeRaw)
  ) {
    redirectToCreateAccountWithError(
      "invalid_phone_country_code",
      "Country code must be like +44 · digits only after the +",
      { email },
    );
  }
  if (
    hasPhoneNationalNumber &&
    !/^[0-9]{5,15}$/.test(phoneNationalNumberNormalized)
  ) {
    redirectToCreateAccountWithError(
      "invalid_phone_number",
      "Phone number must be digits only · 5-15 characters",
      { email },
    );
  }
  const phoneCountryCode: string | null = hasPhoneCountryCode
    ? phoneCountryCodeRaw
    : null;
  const phoneNationalNumber: string | null = hasPhoneNationalNumber
    ? phoneNationalNumberNormalized
    : null;

  // Bridge 82 (reworded 2026-09-29) · No explicit consent checkbox ·
  // Founder direction: NEX leads industry standards, doesn't ask
  // users to opt into risk. Legal terms in /nex-native/about/terms.
  // The zero_knowledge_ack_at column is still stamped below at
  // account creation to record the timestamp for provenance.

  const supabase = await nexAppSsrServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: fullName,
        phone_country_code: phoneCountryCode,
        phone_national_number: phoneNationalNumber,
      },
    },
  });
  if (error) {
    redirectToCreateAccountWithError("sign_up_failed", error.message, { email });
  }

  if (data.user?.id) {
    try {
      const existing = await accountService.getAccountBySupabaseUserId(data.user.id);
      let acc = existing;
      if (!existing) {
        // Owner directive 2026-11-05 iter 27 · commit 5 · try to
        // CLAIM the visitor's provisional row first. Falls through
        // to the normal createAccount() path if the row doesn't
        // exist / is already claimed / is a collision.
        if (claimAccountId) {
          const claimed = await accountService.claimProvisionalAccount({
            provisionalAccountId: claimAccountId,
            supabaseUserId: data.user.id,
            displayName: fullName,
            phoneCountryCode,
            phoneNationalNumber,
            chosenHandle: nexName,
          });
          if (claimed) {
            acc = claimed;
          }
        }
        if (!acc) {
          acc = await accountService.createAccount({
            supabase_user_id: data.user.id,
            display_name: fullName,
            phone_country_code: phoneCountryCode,
            phone_national_number: phoneNationalNumber,
            chosen_handle: nexName,
          });
        }
      } else if (
        nexName !== null &&
        existing.chosen_handle === null
      ) {
        // Resumed signup · existing account exists from an earlier
        // partial signup, but has no chosen_handle. Fill it in with
        // the submitted value. Never overwrite a non-null existing
        // chosen_handle · Settings is the authority for changes.
        await accountService.updateChosenHandle(existing.id, nexName);
        acc = { ...existing, chosen_handle: nexName };
      } else if (
        nexName !== null &&
        existing.chosen_handle !== null &&
        existing.chosen_handle !== nexName
      ) {
        // Resumed signup with a submitted chosen_handle that differs
        // from the existing one. Preserve the existing value · the
        // signup form is not an edit path. Log length only to avoid
        // leaking the chosen_handle to logs.
        console.warn(
          "[createNexAccountAction] chosen_handle submitted for account that already has one · preserving existing value",
          {
            accountId: existing.id,
            existingHandleLength: existing.chosen_handle.length,
          },
        );
      }
      // Bridge 82 · stamp the zero-knowledge acknowledgment so the
      // doctrine trail is legally clean · SQL-only column update
      // (account-service.createAccount doesn't take this field yet).
      if (acc?.id) {
        try {
          const { nexSupabaseAdmin } = await import("@/lib/nex-native/supabase-admin");
          await nexSupabaseAdmin
            .from("nex_account")
            .update({ zero_knowledge_ack_at: new Date().toISOString() })
            .eq("id", acc.id);
        } catch { /* non-fatal · signup already succeeded */ }
      }

      // Owner directive 2026-11-03 · "on the create account page they
      // must select a country of their address · for now we add users
      // to that country community". When the signup form submitted a
      // valid county_zone_id (26 Ireland counties sourced from
      // nex_community_zone), confirm their membership so the new user
      // is already in their county's Community Noticeboard when they
      // land in the app. Best-effort · a failure here does NOT block
      // signup · the user can still pick/confirm via /community/select.
      if (acc?.id && countyZoneId) {
        try {
          const { confirmMembership } = await import(
            "@/lib/nex-native/community/membership-service"
          );
          await confirmMembership({
            accountId: acc.id,
            hyperlocalZoneId: countyZoneId,
            // Sensible default · user can retune via /community/settings.
            notificationPreference: "urgent_only",
          });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(
            "[createNexAccountAction] community membership write failed · signup still succeeded · user can set via /community/select:",
            err,
          );
        }
      }
      // Bridge 62 · welcome message from NEX1 · sealed 2026-09-29.
      // Fires once per account · new signups land on /chat with NEX1
      // already sitting in their friends list AND a real message
      // waiting. Zero friction to reply for support. Best-effort:
      // any failure here doesn't block signup.
      if (acc?.id) {
        try {
          const { NEX_OFFICIAL_ACCOUNT_ID } = await import(
            "@/lib/nex-native/nex-official"
          );
          if (acc.id !== NEX_OFFICIAL_ACCOUNT_ID) {
            const conv =
              await peerConversationService.getOrCreatePeerConversation(
                NEX_OFFICIAL_ACCOUNT_ID,
                acc.id,
              );
            // P3-completion · 2026-11-23 · welcome message now ships
            // through the approved sendGenericNotice bypass with the
            // fixed `welcome` template. Direct sendPeerMessage calls are
            // refused by NEX_CHAT_PLAINTEXT_FREEZE. See
            // first-conversation/welcome-delivery.ts for the primary
            // delivery path · this Bridge-62 inline fallback is kept so
            // that synchronous signup still inserts the welcome before
            // the first page load, but the free-form first_name-
            // personalised body (renderNex1WelcomeBody) is retired here.
            await peerMessageService.sendGenericNotice({
              conversation_id: conv.id,
              sender_account_id: NEX_OFFICIAL_ACCOUNT_ID,
              template: { kind: "welcome" },
            });
            void fullName;
          }
        } catch (e) {
          console.warn(
            "[nex-signup] welcome message failed",
            e instanceof Error ? e.message : e,
          );
        }
      }
    } catch {
      /* non-fatal · resolveFromUser will create + backfill on first sign-in */
    }
  }

  if (!data.session) {
    redirectToCreateAccountWithError(
      "email_confirmation_required",
      "Check your email for a confirmation link, then sign in.",
      { email },
    );
  }
  // Account-wall continuation · if the user arrived at signup via a
  // guest-mode wall (e.g. "Use this theme"), carry their intended
  // action through the auth boundary.
  //
  // CYCLE 14 · GAP-C14-002 · 2026-11-25. Previously this branch
  // redirected to `/nex-native/post-signup-apply` (a Route Handler).
  // The Next.js 16 client router processed that as an RSC
  // navigation; the middleware rewrote the request to
  // `?_rsc=…` and the client-side router could not resolve the
  // route-handler response to an RSC payload, so the browser never
  // followed through to the themes viewer. Owner-approved Fix A
  // 2026-11-25: consume the pending action INLINE inside the
  // authenticated server-action flow and redirect directly to the
  // validated destination · exactly ONE place implements the apply
  // logic (`consumeAndApplyPendingAccountWall`) so this code path
  // and the retained Route Handler cannot drift. The Route Handler
  // stays for direct browser navigation (bookmark · stale-replay
  // CSRF probe · Sec-Fetch-Site defence).
  {
    const { consumeAndApplyPendingAccountWall } = await import(
      "@/lib/nex-native/account-wall/consume-and-apply"
    );
    if (data.user?.id) {
      const freshAcc = await accountService.getAccountBySupabaseUserId(
        data.user.id,
      );
      if (freshAcc?.id) {
        const result = await consumeAndApplyPendingAccountWall(freshAcc.id);
        if (result) {
          revalidatePath(result.redirectTo);
          redirect(result.redirectTo);
        }
      }
    }
  }
  // L-052 follow-up · 2026-11-27 · Option B cookie→DB migration on
  // signup. If the guest picked a free library wallpaper from the
  // first-visit three-category cards on /nex-native/free-chat
  // (sealed by owner directive 2026-11-27 "OWNER DECISION — OPTION B
  // APPROVED"), the ApplyPreviewModal wrote the bare asset id into
  // the first-party `nex-free-chat-wallpaper` cookie (JS-writable,
  // SameSite=Lax, 365-day max-age). The cookie survives registration
  // and keeps the free-chat canvas painting their pick; this block
  // closes the half-finished loop by migrating the pick to the DB
  // column `nex_account.chat_theme` so the signed-in Chat surface
  // also opens on their chosen theme. Best-effort, non-redirecting,
  // never blocks signup. Runs BEFORE the nex_selected_theme branch
  // so the viewer-return redirect (which exits the function) still
  // owns its control flow if both cookies happen to be set.
  {
    try {
      const jar = await cookies();
      const raw = jar.get("nex-free-chat-wallpaper")?.value ?? null;
      if (raw && data.user?.id) {
        const freshAcc = await accountService.getAccountBySupabaseUserId(
          data.user.id,
        );
        if (freshAcc?.id) {
          const { seedChatThemeFromFreeChatCookie } = await import(
            "@/lib/nex-native/chat-theme-service"
          );
          const seed = await seedChatThemeFromFreeChatCookie({
            accountId: freshAcc.id,
            bareWallpaperId: raw,
          });
          if (seed.ok) {
            // Clear the cookie · DB is now authoritative. Mirror the
            // sealed `jar.set(..., maxAge:0)` discipline from
            // selected-theme-cookie handling (jar.delete inside a
            // server action ending in redirect() was observed to
            // leave the cookie on the browser · regression caught
            // by journey-selected-theme-cookie-signup.spec.ts).
            jar.set("nex-free-chat-wallpaper", "", {
              path: "/",
              sameSite: "lax",
              maxAge: 0,
            });
          }
          // Failure modes (asset-not-found / tier-gated / upsert /
          // update) all degrade to pre-seed behaviour: cookie stays,
          // chat_theme remains the sealed theme-0 default, user
          // still sees their visual pick in free-chat.
        }
      }
    } catch {
      /* non-fatal · signup proceeds without seeding */
    }
  }
  // 2026-10-15 · Theme-return cookie · if the guest previewed a free
  // NEX-brand theme before signing up (nex-bubbles / nex-flat), take
  // them straight back to that exact theme viewer. Hard whitelist in
  // parseSelectedThemeId prevents arbitrary-redirect via a crafted
  // cookie. Consumed here on success so a later signup doesn't inherit
  // a stale selection.
  //
  // CYCLE 12 · G-4 · 2026-11-25. Persist the chosen theme as the new
  // account's active `chat_theme` BEFORE redirecting so the user does
  // not need to press "Use this theme" again on the viewer. The write
  // is best-effort · a failure degrades to the pre-G-4 behaviour (user
  // sees the viewer and taps Use once) rather than blocking signup.
  // The two whitelisted ids (`nex-bubbles`, `nex-flat`) are gratis
  // live-worlds · `updateChatTheme` accepts them via the live-world
  // branch, no catalogue row required. `?applied=1` on the destination
  // triggers the sealed toast in `themes/[id]/page.tsx:512–517` so the
  // user sees affirmation that the apply happened.
  {
    const { parseSelectedThemeId, SELECTED_THEME_COOKIE, selectedThemeHref } =
      await import("@/lib/nex-native/selected-theme-cookie");
    const jar = await cookies();
    const raw = jar.get(SELECTED_THEME_COOKIE)?.value ?? null;
    const chosen = parseSelectedThemeId(raw);
    if (chosen) {
      // CYCLE 14 · 2026-11-25 · use explicit `set(..., maxAge:0)` to
      // match the sealed one-shot doctrine in
      // `src/lib/nex-native/account-wall/pending-action.ts:148-154`.
      // `jar.delete()` inside a Next.js 16 server action that ends
      // with `redirect()` was observed to leave the cookie on the
      // browser (regression caught by
      // `tests/e2e/journey-selected-theme-cookie-signup.spec.ts`).
      // The explicit set-with-maxAge-0 pattern is the project-wide
      // defence against that footgun.
      jar.set(SELECTED_THEME_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      // G-4 persist. `data.user.id` is the just-authenticated supabase
      // user. We re-resolve the account because `acc` from the earlier
      // try block is out of scope here. Best-effort · caught errors
      // fall through to the plain-redirect path.
      try {
        if (data.user?.id) {
          const freshAcc = await accountService.getAccountBySupabaseUserId(
            data.user.id,
          );
          if (freshAcc?.id) {
            await accountService.updateChatTheme(freshAcc.id, chosen);
          }
        }
      } catch {
        /* non-fatal · redirect still carries the user back to the
         * viewer where they can tap Use once (pre-G-4 behaviour). */
      }
      const dest = `${selectedThemeHref(chosen)}?applied=1`;
      revalidatePath(dest);
      redirect(dest);
    }
  }
  // Stage 3 · 2026-11-14 · honour `next=` after signup so the anon
  // customer who tapped "More Details" on a product and was bumped
  // into sign-up returns to the SAME Shop Chat with the selected
  // product chip preserved. Mirrors the whitelist that
  // `signInAction` already applies (defence-in-depth: a hand-crafted
  // form post can't redirect outside /nex-native/ or sneak protocol
  // characters through). Runs BEFORE the welcome-intent cookie
  // branch so a specific continuation target wins over a generic
  // onboarding chain · the welcome intent still fires for direct
  // signups that did not carry a next= target.
  {
    const nextRaw = formData.get("next");
    if (
      typeof nextRaw === "string" &&
      nextRaw.length > 0 &&
      nextRaw.length <= 1024 &&
      nextRaw.startsWith("/nex-native/") &&
      !nextRaw.includes("//") &&
      !nextRaw.includes("\\")
    ) {
      revalidatePath(nextRaw);
      redirect(nextRaw);
    }
  }
  // 2026-10-27 · intent-aware post-signup routing.
  //
  // The 2026-10-22 (afternoon) sealed hard rule at
  // `src/app/nex-native/free-chat/page.tsx:110-128` makes /free-chat
  // guest-only · signed-in users bounce to /contacts. The previous
  // signup redirect to `/free-chat?show-themes=1` was therefore a
  // double-redirect (wasted hop) regardless of intent.
  //
  // The 2026-10-18 S3 sealed flow (`_onboarding-destinations.ts` +
  // `/create-account/pick-theme` + `/business-kind` + `/pick-cover`
  // + `/building`) IS intent-aware and signed-in-friendly: pick-theme
  // only bounces GUESTS to /sign-in, lets signed-in users through,
  // and reads the WELCOME_INTENT_COOKIE at line 76 to drive the
  // shop/themes/personalised chain. If an intent cookie is set from
  // the welcome landing (`rememberWelcomeIntentAction`), route the
  // fresh signup there so the sealed S1/S2/S3 flow actually
  // activates.
  //
  // Signups without an intent cookie (direct /create-account visit,
  // email-confirmation completion, QR-code deep link) continue to
  // /contacts · the pick-theme banner adds no value when the user
  // never tapped a welcome card.
  //
  // Cookie is HTTP-only and consumed by /pick-theme (which deletes
  // it inline). We only READ it here · we do NOT clear it so the
  // destination page retains its single source of truth.
  {
    const { WELCOME_INTENT_COOKIE, isWelcomeIntent } = await import(
      "@/lib/nex-native/welcome-intent"
    );
    const jar = await cookies();
    const rawIntent = jar.get(WELCOME_INTENT_COOKIE)?.value ?? null;
    if (isWelcomeIntent(rawIntent)) {
      // 2026-11-25 · Cycle-14 F2 · retired `/nex-native/create-account/
      // pick-theme` → sealed signup on `/nex-native/sign-in?mode=signup`
      // with `intent=pick-theme` so the post-signup handler can route
      // to the pick-theme flow.
      revalidatePath("/nex-native/sign-in");
      redirect("/nex-native/sign-in?mode=signup&intent=pick-theme");
    }
  }
  // No intent cookie · default post-signup landing is the Contacts
  // tab (post-auth home). Matches the sealed /home → /contacts
  // chain used by the signed-in-root redirect at /nex-native/page.tsx.
  revalidatePath("/nex-native/contacts");
  redirect("/nex-native/contacts");
}

function redirectToOnboardingWithError(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/onboarding?${qs.toString()}`);
}

function redirectToManageWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage?${qs.toString()}`);
}

function redirectToManageOrdersWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/orders?${qs.toString()}`);
}

// Friends-page equivalent · same pattern for /nex-native/friends.
function redirectToFriendsWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/friends?${qs.toString()}`);
}

// Banners-page equivalent · same pattern for /nex-native/manage/banners.
function redirectToManageBannersWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/banners?${qs.toString()}`);
}

// Live-page (merchant surface) equivalent · same pattern for /nex-native/manage/live.
function redirectToManageLiveWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/live?${qs.toString()}`);
}

// Contacts-page equivalent · Wave B Slice 3f-b.
function redirectToContactsWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/contacts?${qs.toString()}`);
}

// Site builder · Wave D Slice 16a
function redirectToSiteBuilderWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/site?${qs.toString()}`);
}

// Email lists · Wave C Slice 11b
function redirectToEmailListsWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/email?${qs.toString()}`);
}
function redirectToEmailListWithBanner(listId: string, code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/email/${listId}?${qs.toString()}`);
}

// Mirrors the DB CHECK on nex_business.slug (migration 002)
const NEX_SLUG_REGEX = /^[a-z0-9]([-a-z0-9]{0,62}[a-z0-9])?$/;

// ---------------------------------------------------------------------------
// Auth actions
// ---------------------------------------------------------------------------

// 2026-10-27 · return narrowed from `Promise<ActionResult>` to
// `Promise<void>`. Every code path in this function calls `redirect()`
// (next/navigation · typed as `never`), so the function cannot resolve
// to an ActionResult value at runtime. The declared ActionResult return
// also made the function fail to typecheck as a `<form action={…}>`
// prop (Next.js expects `(fd) => void | Promise<void>`), surfacing as
// TS2322 at sign-in/page.tsx:415 + conversations/page.tsx:84+113. Zero
// caller currently reads the return value · verified by grep. If a
// future caller wants a value back, add a separate wrapper that
// catches the redirect throw.
export async function signInAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    redirectToSignInWithError("missing_credentials", "email and password required");
  }
  const supabase = await nexAppSsrServerClient();

  // Owner directive 2026-11-27 · dev-founder typed-form bypass.
  // The visible "⚡ Dev Pass" button is retired; the founder's
  // localhost sign-in now flows through this normal form. If
  // (localhost build) + (email ∈ NEX_ADMIN_EMAILS) + (password ===
  // NEX_ADMIN_DEV_PASSWORD) and the first signInWithPassword fails
  // because the Supabase user does not yet exist, provision it
  // inline then re-attempt — mirrors the retired devPassAction
  // recovery. All three gates must be true; a production build
  // (NODE_ENV === "production") short-circuits to `false` and the
  // founder sees exactly the same credential prompt as any user.
  const isDevFounderBypass =
    process.env.NODE_ENV !== "production" &&
    password.length > 0 &&
    password === process.env.NEX_ADMIN_DEV_PASSWORD &&
    (process.env.NEX_ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim())
      .filter((e) => e.length > 0)
      .includes(email);

  let { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error && isDevFounderBypass) {
    const msg = error.message?.toLowerCase() ?? "";
    const looksLikeMissingUser =
      msg.includes("invalid") ||
      msg.includes("credential") ||
      msg.includes("not found");
    if (looksLikeMissingUser) {
      const signUp = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: email.split("@")[0] || "nex admin",
          },
        },
      });
      if (!signUp.error) {
        ({ error } = await supabase.auth.signInWithPassword({ email, password }));
      }
    }
  }

  if (error) {
    redirectToSignInWithError("sign_in_failed", error.message);
  }
  // Phase 4 (mig 348) · single-session enforcement.
  // After Supabase mints a fresh session (cookies now set), resolve it
  // so the sealed touchNexSession path upserts the nex_session row,
  // then claim the single-session slot · this atomically marks every
  // OTHER live session on the account as superseded. Failures are
  // logged + swallowed so sign-in never regresses on a transient DB
  // issue; the next authenticated request will also attempt the write.
  try {
    const { resolveNexAppSessionFromContext } = await import(
      "@/lib/nex-native/app/session"
    );
    const { claimSingleSession, sha256Hex } = await import(
      "@/lib/nex-native/app/single-session-service"
    );
    const resolved = await resolveNexAppSessionFromContext();
    if (resolved) {
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token ?? null;
      if (accessToken) {
        const sessionKey = sha256Hex(accessToken);
        const { data: sessRow } = await nexSupabaseAdmin
          .from("nex_session")
          .select("id")
          .eq("account_id", resolved.account.id)
          .eq("supabase_session_key", sessionKey)
          .maybeSingle();
        const nexSessionId = (sessRow as { id?: string } | null)?.id;
        if (nexSessionId) {
          await claimSingleSession({
            accountId: resolved.account.id,
            nexSessionId,
          });
        }
      }
    }
  } catch (claimErr) {
    console.warn(
      "[signInAction] single-session claim failed:",
      claimErr instanceof Error ? claimErr.message : claimErr,
    );
  }
  // Account-wall continuation · same hook as createNexAccountAction so
  // an existing user who clicks "Already have one? Sign in" inside a
  // guest-mode wall is routed back to their intended action.
  //
  // CYCLE 14 · GAP-C14-002 · 2026-11-25. Same Fix A rework applied
  // here as in createNexAccountAction · see that block for the full
  // rationale. Both authenticated entry points consume via the same
  // shared `consumeAndApplyPendingAccountWall` so the signup and
  // sign-in replay paths cannot drift from each other.
  {
    const { consumeAndApplyPendingAccountWall } = await import(
      "@/lib/nex-native/account-wall/consume-and-apply"
    );
    const { resolveNexAppSessionFromContext } = await import(
      "@/lib/nex-native/app/session"
    );
    const resolvedForWall = await resolveNexAppSessionFromContext();
    if (resolvedForWall?.account?.id) {
      const result = await consumeAndApplyPendingAccountWall(
        resolvedForWall.account.id,
      );
      if (result) {
        revalidatePath(result.redirectTo);
        redirect(result.redirectTo);
      }
    }
  }
  // Phase 3 · deep-link return. If the sign-in form carried a `next`
  // hidden input (set by the sign-in page from `?next=…` after a
  // whitelist pass), prefer it over the default /home landing. We
  // re-validate it here as defence-in-depth so a hand-crafted form
  // post can't redirect anywhere outside the app's own routes.
  const nextRaw = formData.get("next");
  if (typeof nextRaw === "string" && nextRaw.length > 0 && nextRaw.length <= 1024) {
    if (
      nextRaw.startsWith("/nex-native/") &&
      !nextRaw.includes("//") &&
      !nextRaw.includes("\\")
    ) {
      revalidatePath(nextRaw);
      redirect(nextRaw);
    }
  }
  // Owner directive 2026-10-22 (afternoon) · post-sign-in default
  // landing is /nex-native/contacts · the signed-in user re-entering
  // the app arrives on the authenticated contacts page. Deep-link
  // `next` branch above still takes precedence for returnable intents.
  revalidatePath("/nex-native/contacts");
  redirect("/nex-native/contacts");
}

// Owner directive 2026-10-22 (afternoon · reinstated) · one-click
// Dev Pass server action. Only ever reachable from the Dev Pass
// button on /sign-in, which itself only renders when the three
// guards (NODE_ENV !== production, NEX_ADMIN_EMAILS set,
// NEX_ADMIN_DEV_PASSWORD set) hold. The action re-asserts those
// guards server-side as defence in depth: a production deploy that
// somehow kept the env vars still won't let anyone sign in via this
// path because the NODE_ENV check short-circuits first.
//
// Behaviour · "like a brand new user who just created an account":
//   1. Try signInWithPassword
//   2. If that fails with "Invalid login credentials" or the auth
//      user doesn't exist yet, call signUp inline (same path as
//      createNexAccountAction's Supabase side · nex_account row is
//      backfilled by resolveFromUser on first touch)
//   3. Redirect to /free-chat?show-themes=1 so the owner lands on
//      the picker + setup container the same way a real new signup
//      does
//
// If "Confirm email" is ON in the Supabase project, signUp returns
// a user with no session · the redirect still fires but the user
// won't be fully signed in until they click the confirmation link.
// For dev that toggle should be OFF (Auth → Providers → Email).
export async function devPassAction(formData: FormData): Promise<never> {
  if (process.env.NODE_ENV === "production") {
    redirect(
      "/nex-native/sign-in?e=dev_pass_disabled&m=Dev+Pass+is+disabled+in+production",
    );
  }
  // Cycle 8 2026-11-24 · buyer-intent preservation. Honour the
  // `next` form field so the Dev Pass path matches the sealed
  // signInAction contract: a signed-out buyer who taps Add to Cart
  // → auth-gate → Sign in → Dev Pass must land back on the
  // originally intended product URL, not /free-chat. The validation
  // is the same shape as safeNext in sign-in/page.tsx (prefix
  // `/nex-native/`, no `//` / `\`, length ≤ 1024). Defence-in-depth
  // on the server because the hidden input is user-controlled.
  const nextRaw =
    typeof formData.get("next") === "string"
      ? String(formData.get("next"))
      : "";
  const nextParam =
    nextRaw.length > 0 &&
    nextRaw.startsWith("/nex-native/") &&
    !nextRaw.includes("//") &&
    !nextRaw.includes("\\") &&
    nextRaw.length <= 1024
      ? nextRaw
      : null;
  const emailList = (process.env.NEX_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e.length > 0);
  const email = emailList[0];
  const password = process.env.NEX_ADMIN_DEV_PASSWORD;
  if (!email || !password) {
    redirect(
      "/nex-native/sign-in?e=dev_pass_misconfigured&m=NEX_ADMIN_EMAILS+or+NEX_ADMIN_DEV_PASSWORD+not+set+in+.env.local",
    );
  }

  const supabase = await nexAppSsrServerClient();
  // Attempt 1 · existing account
  const signInResult = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (!signInResult.error) {
    revalidatePath("/nex-native/free-chat");
    redirect(nextParam ?? "/nex-native/free-chat?show-themes=1");
  }

  // Attempt 2 · create account inline when the error reads as
  // "invalid credentials" (user doesn't exist). Any OTHER sign-in
  // error (e.g. network, rate limit) is surfaced as-is.
  const msg = signInResult.error.message?.toLowerCase() ?? "";
  const looksLikeMissingUser =
    msg.includes("invalid") || msg.includes("credential") || msg.includes("not found");
  if (!looksLikeMissingUser) {
    redirect(
      `/nex-native/sign-in?e=dev_pass_signin_failed&m=${encodeURIComponent(signInResult.error.message)}`,
    );
  }

  const signUpResult = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: email.split("@")[0] || "nex admin",
      },
    },
  });
  if (signUpResult.error) {
    redirect(
      `/nex-native/sign-in?e=dev_pass_signup_failed&m=${encodeURIComponent(signUpResult.error.message)}`,
    );
  }
  // nex_account is auto-provisioned by resolveFromUser on the first
  // signed-in request · no explicit insert needed here.
  revalidatePath("/nex-native/free-chat");
  // Cycle 8 2026-11-24 · same intent-preservation as the sign-in
  // branch above · also honour `next` on the inline-signup path.
  redirect(nextParam ?? "/nex-native/free-chat?show-themes=1");
}

// `signInAsDevAdminAction` removed · owner directive 2026-10-16. The
// one-click dev-admin sign-in surface is gone from /nex-native/sign-in
// and /nex-native/conversations. Dev-admin accounts can still be
// provisioned via `scripts/nex-provision-dev-admin.mts` and sign in
// through the standard email+password form.

// 2026-10-27 · same narrowing as signInAction above · every path
// calls redirect(), so Promise<ActionResult> was a lie. Changing to
// Promise<void> makes this valid as a `<form action>` prop.
export async function signUpAction(formData: FormData): Promise<void> {
  // Owner directive 2026-11-08 · Item 4 · per-IP throttle on account
  // creation. Same limit the alternate createNexAccountAction path uses
  // so neither entry point is a bypass.
  await enforceAccountCreateRateLimit("/nex-native/sign-up");

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const passwordConfirm = String(formData.get("password_confirm") ?? "");
  const phoneCountryCodeRaw = String(formData.get("phone_country_code") ?? "").trim();
  const phoneNationalNumberRaw = String(formData.get("phone_national_number") ?? "").trim();

  if (!email || !password) {
    redirectToInboxWithError("missing_credentials", "email and password required");
  }
  if (password.length < 6) {
    redirectToInboxWithError("short_password", "password must be 6+ chars");
  }
  if (password !== passwordConfirm) {
    redirectToInboxWithError("password_mismatch", "passwords do not match · type the same password twice");
  }
  // Normalise phone inputs · strip common separators from national number
  const phoneCountryCode = phoneCountryCodeRaw;
  const phoneNationalNumber = phoneNationalNumberRaw.replace(/[\s\-()]/g, "");
  if (!phoneCountryCode || !/^\+[0-9]{1,4}$/.test(phoneCountryCode)) {
    redirectToInboxWithError(
      "invalid_phone_country_code",
      "country code required · format like +44 · digits only after the +",
    );
  }
  if (!phoneNationalNumber || !/^[0-9]{5,15}$/.test(phoneNationalNumber)) {
    redirectToInboxWithError(
      "invalid_phone_number",
      "phone number required · digits only · 5-15 characters (no spaces or dashes)",
    );
  }

  const supabase = await nexAppSsrServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        phone_country_code: phoneCountryCode,
        phone_national_number: phoneNationalNumber,
      },
    },
  });
  if (error) {
    redirectToInboxWithError("sign_up_failed", error.message);
  }

  // Immediately create the nex_account row with the phone attributes so
  // the values are persisted regardless of when the user confirms email.
  // Idempotent: if resolveFromUser later finds the row it reuses it.
  if (data.user?.id) {
    try {
      const existing = await accountService.getAccountBySupabaseUserId(data.user.id);
      if (!existing) {
        await accountService.createAccount({
          supabase_user_id: data.user.id,
          display_name: email.split("@")[0] || email,
          phone_country_code: phoneCountryCode,
          phone_national_number: phoneNationalNumber,
        });
      }
    } catch {
      /* non-fatal · resolveFromUser will create + backfill on first sign-in */
    }
  }

  if (!data.session) {
    redirectToInboxWithError(
      "email_confirmation_required",
      "check your email for a confirmation link before signing in"
    );
  }
  revalidatePath("/nex-native/home");
  redirect("/nex-native/home");
}

export async function signOutAction(): Promise<never> {
  const supabase = await nexAppSsrServerClient();
  await supabase.auth.signOut();
  revalidatePath("/nex-native/sign-in");
  redirect("/nex-native/sign-in");
}

// ---------------------------------------------------------------------------
// Google OAuth · "Continue with Google"
// Authored 2026-11-19 · Prompt-7 round 3. Owner-authorised local
// implementation. Provider enablement + client-id/secret +
// authorised-redirect-URL configuration remain BLOCKED and must be
// set by the operator on the Supabase project BEFORE any live
// journey works. The server action below is still safe to ship — it
// simply fails with a user-visible banner if the provider is not
// enabled on the project.
// ---------------------------------------------------------------------------

export async function continueWithGoogleAction(formData: FormData): Promise<never> {
  const { sanitiseOAuthReturnPath, buildGoogleOAuthRedirectUrl } = await import(
    "@/lib/nex-native/auth/google-oauth"
  );

  // Pre-gate: during prelaunch, non-founder OAuth sign-ins are
  // ultimately refused by the callback. We ALSO short-circuit here if
  // we can cheaply detect "already-signed-in non-founder" to avoid a
  // round-trip through Google. A genuinely signed-OUT visitor still
  // runs the full Google flow and hits the callback gate — that path
  // IS the public gate for Google.
  const existing = await resolveNexAppSessionFromContext();
  if (isPrelaunchModeOn()) {
    const existingUid = existing?.supabaseUserId ?? null;
    if (existing && !isFounderUid(existingUid)) {
      // Already signed in as a non-founder somehow: bounce them out.
      redirect("/nexcorner");
    }
  }

  const rawNext = formData.get("next");
  const nextSafe = sanitiseOAuthReturnPath(
    typeof rawNext === "string" ? rawNext : null,
  );

  const h = await nextHeaders();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3008";
  const origin = `${proto}://${host}`;
  const redirectTo = buildGoogleOAuthRedirectUrl(origin, nextSafe);

  const supabase = await nexAppSsrServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      // skipBrowserRedirect: the Supabase JS client in the server
      // context does NOT perform a browser redirect — we handle it
      // via Next's redirect() below.
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    // Provider not enabled, misconfigured client-id, Supabase outage,
    // etc. Surface honestly as a recoverable sign-in banner — NEVER
    // claim success.
    const message = error?.message || "Google sign-in is currently unavailable.";
    const qs = new URLSearchParams({
      e: "oauth_unavailable",
      m: message,
    });
    redirect(`/nex-native/sign-in?${qs.toString()}`);
  }

  // Hand off to Google's consent page.
  redirect(data.url);
}

// ---------------------------------------------------------------------------
// Conversation · post a message · enqueues a NEX reply
// ---------------------------------------------------------------------------

export async function postMessageAction(
  conversationId: string,
  formData: FormData
): Promise<never> {
  const body = String(formData.get("body") ?? "").trim();
  if (!body) {
    redirect(`/nex-native/conversations/${conversationId}`);
  }

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to send messages");
  }

  const participation = await conversationService.getParticipation(
    conversationId,
    session.account.id
  );
  if (!participation) {
    redirect(`/nex-native/conversations/${conversationId}`);
  }

  await conversationService.postMessage({
    conversation_id: conversationId,
    sender_account_id: session.account.id,
    body,
  });

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Legacy customer↔business conversation message
  // also counts as a first interaction for engagement purposes.
  await markInstallEligible();

  // Enqueue an NEX reply through the queue (Wave 10). Best-effort · never
  // fabricates a reply, never blocks the send on generation.
  try {
    // 2026-10-27 · field names repaired to match EnqueueNexReplyInput
    // at `src/lib/nex-native/intelligence/enqueue-nex-reply.ts:44-52`.
    // Previous names (conversationId / requestedByAccountId / side) did
    // NOT match the type · at runtime every field read as `undefined`
    // and the enqueue would reject, so NEX Assistant replies silently
    // never fired for peer-chat sends. The try/catch above swallowed
    // the throw ("non-fatal") so no error surfaced to users or logs.
    await enqueueNexReply({
      conversation_id: conversationId,
      requester_account_id: session.account.id,
      requester_side: participation.side,
    });
  } catch {
    /* non-fatal · reply arrives when engine drains, or not at all */
  }

  revalidatePath(`/nex-native/conversations/${conversationId}`);
  redirect(`/nex-native/conversations/${conversationId}`);
}

// ---------------------------------------------------------------------------
// Bridge 3 · peer-to-peer chat
// ---------------------------------------------------------------------------

/** Send a message on a peer (friend↔friend) conversation. The action
 *  takes the *peer's* account id (not conversation id) so callers don't
 *  need to know the conversation exists · it's created lazily on the
 *  first send. Redirects back to the same peer chat surface after send. */
export async function sendPeerMessageAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const body = String(formData.get("body") ?? "").trim();
  // Bridge 8+9 · optional attachment carried on the form. When set,
  // an empty body is allowed (image/video/voice-only/document-only
  // messages). Stage A · owner-authorised 2026-11-03 · 'document'
  // joins the accepted kinds and document metadata (filename / size /
  // mime) rides on three extra form fields when the composer hands
  // off a paperclip/Document-tile upload.
  const attachmentUrl =
    String(formData.get("attachment_url") ?? "").trim() || null;
  const attachmentTypeRaw =
    String(formData.get("attachment_type") ?? "").trim() || null;
  const attachmentType: "image" | "video" | "audio" | "document" | null =
    attachmentTypeRaw === "image" ||
    attachmentTypeRaw === "video" ||
    attachmentTypeRaw === "audio" ||
    attachmentTypeRaw === "document"
      ? attachmentTypeRaw
      : null;
  // Document meta · only consulted when attachmentType === "document".
  // Server-side revalidation of the client-visible bounds (filename
  // capped at 256 chars per NexPeerAttachmentMeta.filename, size
  // bounded by the sealed 25 MB bucket cap + 1 KB envelope slack to
  // match the encrypted route, mime capped at 128 chars to match the
  // bucket's reasonable MIME length).
  const attachmentDocFilenameRaw = String(formData.get("attachment_filename") ?? "").trim();
  const attachmentDocSizeRaw = String(formData.get("attachment_size") ?? "").trim();
  const attachmentDocMimeRaw = String(formData.get("attachment_mime") ?? "").trim();
  const attachmentDocFilename =
    attachmentType === "document" && attachmentDocFilenameRaw.length > 0
      ? attachmentDocFilenameRaw.slice(0, 256)
      : null;
  const attachmentDocSize = (() => {
    if (attachmentType !== "document" || !attachmentDocSizeRaw) return null;
    const n = Number.parseInt(attachmentDocSizeRaw, 10);
    if (!Number.isFinite(n) || n < 0 || n > 25 * 1024 * 1024 + 1024) return null;
    return n;
  })();
  const attachmentDocMime =
    attachmentType === "document" && attachmentDocMimeRaw.length > 0
      ? attachmentDocMimeRaw.slice(0, 128)
      : null;
  const attachmentMetaBase =
    attachmentType === "document" &&
    (attachmentDocFilename || attachmentDocSize || attachmentDocMime)
      ? ({
          filename: attachmentDocFilename ?? undefined,
          size_bytes: attachmentDocSize ?? undefined,
          mime: attachmentDocMime ?? undefined,
        } as Record<string, unknown>)
      : null;

  // P1.T07 · 2026-11-13 · owner-authorised. The explicit "Send as
  // standard" private-bucket uploader surfaces its storage_path +
  // mime + size + filename on hidden form fields. When present we
  // persist them on the message row as attachment_meta.private_attachment
  // and INTENTIONALLY leave attachment_url null so no public URL is
  // ever written for the new standard-send flow. Parse + compose are
  // delegated to pure helpers so the logic is unit-testable without
  // mocking the whole send-action surface.
  const { hasPrivateAttachment, block: attachmentPrivateBlock } =
    parsePrivateAttachmentFormFields(formData, attachmentType);
  const attachmentMeta: Record<string, unknown> | null =
    composePrivateAttachmentMeta(attachmentMetaBase, attachmentPrivateBlock);

  if (!body && !attachmentUrl && !hasPrivateAttachment) {
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }
  // Optional reply target · when set, the message quotes the referenced
  // message id · service validates it belongs to the same conversation.
  const replyToRaw = String(formData.get("reply_to_id") ?? "").trim();
  const replyToId = replyToRaw && replyToRaw.length >= 32 ? replyToRaw : null;

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirect(`/nex-native/sign-in`);
  }
  if (peerAccountId === session.account.id) {
    // Self-chat is not supported · bounce back.
    redirect(`/nex-native/chat`);
  }

  // Owner-authorised 2026-11-17 R3 · fail-closed privacy boundary.
  // sendPeerMessageAction is the plaintext server action backing the
  // composer `<form action={...}>`. Per the sealed 2026-11-09
  // device-only E2E chat doctrine, peer-to-peer private chat bodies
  // MUST NOT be persisted as plaintext. The authenticated encrypted
  // path (`/api/nex-native/peer-message/encrypted` via the Bridge 76
  // capture-phase submit interceptor) is the only legitimate transport
  // for private peer-chat text. If the client-side interceptor is
  // orphaned, detached, or bypassed (direct POST to the server action,
  // re-render race, form replacement) a plaintext body would otherwise
  // land here. Refuse at the server boundary regardless of client state.
  //
  // Exceptions preserved intentionally:
  //   · NEX1 support chat (NEX_OFFICIAL_ACCOUNT_ID) is the official
  //     plaintext support path · Bridge 76 is already disabled for
  //     this peer by design (E2eComposerIntercept `disabled` prop).
  //   · Attachment-only sends (image/video/audio/document) carry no
  //     plaintext body · their encryption/public-URL contract is
  //     handled by the dedicated attachment pipelines.
  //
  // Scope note: this check lives in sendPeerMessageAction only. Other
  // callers of peerMessageService.sendPeerMessage (cart order emission,
  // product inquiry, system messages) are separate server actions with
  // their own semantics and are unaffected.
  if (body) {
    const { isNexOfficialAccount } = await import(
      "@/lib/nex-native/nex-official"
    );
    if (!isNexOfficialAccount(peerAccountId)) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?message_error=e2e_required`,
      );
    }
  }

  // Slice 0.9 · Owner-approved 2026-10-18 · sender-aware conversation
  // creation so a recipient's who_can_message = 'contacts' preference
  // is enforced when the pair has no prior conversation. Existing
  // conversations retain NEX gate-bypass policy.
  //
  // Fail-closed · recipient_contacts_only AND unexpected errors both
  // skip the send. Honest copy via query param · the chat page may
  // choose to surface a buyer-visible message.
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation = await peerConversationService.getOrCreatePeerConversationAsSender(
      session.account.id,
      peerAccountId,
    );
  } catch (e) {
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    const errMsg = e instanceof Error ? e.message : String(e);
    if (errMsg.includes("recipient_contacts_only")) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?message_error=contacts_only`,
      );
    }
    console.warn(
      "[peer-message] conversation creation failed",
      e instanceof Error ? e.message : e,
    );
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?message_error=send_failed`,
    );
  }

  // P3-completion Phase 2 · 2026-11-23 · explicit PlaintextFrozenError
  // handling. If the freeze is active (fail-closed in every non-test
  // environment) this call throws before touching the DB. Translate the
  // typed refusal into a user-visible banner via query-param so the UI
  // can show "Plaintext send unavailable · use the encrypted send path"
  // rather than a generic server-action failure. Other errors propagate.
  let insertedRow: Awaited<
    ReturnType<typeof peerMessageService.sendPeerMessage>
  >;
  try {
    insertedRow = await peerMessageService.sendPeerMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body,
      reply_to_id: replyToId,
      attachment_url: attachmentUrl,
      attachment_type: attachmentType,
      // Stage A · owner-authorised 2026-11-03 · attachment_meta
      // populated only for 'document' kinds so recipients see the
      // chip with filename + size + MIME. image/video/audio continue
      // to omit meta (sealed shape preserved).
      attachment_meta: attachmentMeta,
    });
  } catch (e) {
    if (e instanceof peerMessageService.PlaintextFrozenError) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?message_error=plaintext_frozen`,
      );
    }
    throw e;
  }

  // R1 · universal live-messaging arrival nudge. Plaintext send has no
  // Bridge 76 fan-out · the message_group_id for dedup purposes is
  // the row's own id. Fire-and-forget · a broadcast failure MUST NOT
  // flip this successful send into a failed send.
  void emitMessageArrival({
    conversationId: conversation.id,
    messageGroupId: insertedRow.id,
    sentAtIso: insertedRow.sent_at,
  });

  // Durable in-app row · owner directive 2026-11-23b. Persist a
  // recipient-scoped nex_notification row independently of push
  // outcome. Grouped by conversation (source_ref='msg:<conv_id>') so
  // the drawer shows one row per thread · new activity flips it back
  // to unread via UPSERT ON CONFLICT. Fire-and-forget · a durable-
  // write failure MUST NOT flip a successful send into a failed send.
  // E2E doctrine: no message body is passed through · only generic
  // "Sent you a message" / "Sent you an attachment" copy.
  void writePeerMessageNotification({
    recipient_account_id: peerAccountId,
    conversation_id: conversation.id,
    sender_account_id: session.account.id,
    sender_display_name: session.account.display_name || "Someone",
    has_attachment: attachmentType !== null,
  }).catch(() => {
    /* non-fatal · writer already logs */
  });

  // R8 Stage 3b · fan a push notification to the recipient's registered
  // devices. Non-blocking fire-and-forget · a dispatch failure MUST NOT
  // flip this successful send into a failed send. Vault boundary + saved
  // category prefs are enforced server-side inside dispatchPushNotification
  // (sealed 2026-10-15); the body preview below is deliberately generic
  // and MUST NOT carry decrypted conversation content. The body is
  // localised in the RECIPIENT's saved nex_account.locale so an
  // Indonesian user receives Bahasa Indonesia on their lock screen even
  // when the sender's locale is English (and vice versa).
  const senderDisplayName = session.account.display_name || "Someone";
  void (async () => {
    try {
      const recipient = await accountService.getAccountById(peerAccountId);
      const recipientLocale = resolveAccountLocale(recipient?.locale);
      const previewKey =
        attachmentType === "image"
          ? "push.body.sentYouAPhoto"
          : attachmentType === "video"
            ? "push.body.sentYouAVideo"
            : attachmentType === "audio"
              ? "push.body.sentYouAVoiceNote"
              : "push.body.sentYouAMessage";
      const previewBody = tI18n(previewKey, recipientLocale);
      // Owner directive 2026-10-16 · compute the recipient's post-send
      // total unread count so the SW can call `navigator.setAppBadge`
      // and update the home-screen icon badge. Failure here must NOT
      // block the push · we fall back to omitting the field, in which
      // case the SW simply doesn't touch the badge (silent degrade).
      let appBadgeCount: number | null = null;
      try {
        appBadgeCount = await peerMessageService.countTotalUnreadPeerMessages(peerAccountId);
      } catch {
        /* fall back · badge stays unchanged on the recipient device */
      }
      await dispatchPushNotification(peerAccountId, "message", {
        kind: "conversation",
        conversationId: conversation.id,
        title: senderDisplayName,
        body: previewBody,
        data: {
          type: "peer_message",
          conversationId: conversation.id,
          messageId: insertedRow.id,
          senderAccountId: session.account.id,
          // Opt-in badge update field · SW reads this and calls
          // navigator.setAppBadge where supported. Absent on
          // platforms we don't update (e.g. degraded count path).
          ...(appBadgeCount !== null ? { appBadgeCount } : {}),
        },
      });
    } catch {
      /* fire-and-forget · errors are swallowed by design */
    }
  })();

  // Bridge 13 · every send bumps the sender's shop activity so the
  // green pulse on their landing stays honest. Best-effort · a
  // signal failure never blocks the send.
  await sellerResponsivenessService
    .markBusinessOwnerActive(session.account.id)
    .catch(() => {});

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. First successfully sent peer message qualifies the
  // user to see the install promotion (set-once, idempotent).
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

/** Join the NEX Affiliate Network · founder-sealed 2026-10-01. The
 *  user must have an authenticated session and must have accepted the
 *  current affiliate terms (checkbox on the join page posts
 *  `terms_accepted=1`). Optional referred_by comes from a visited
 *  affiliate link (not implemented in Phase 1 · field reserved).
 *
 *  Idempotent: calling twice returns the existing membership without
 *  touching the referrer or terms version (anti-fraud · stop a user
 *  re-joining to steal a different referral attribution). */
export async function joinAffiliateAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const termsAccepted =
    String(formData.get("terms_accepted") ?? "").trim() === "1";
  if (!termsAccepted) {
    redirect("/nex-native/affiliate/join?error=terms_required");
  }

  await joinAffiliate({
    accountId: session.account.id,
    termsVersion: NEX_AFFILIATE_TERMS_VERSION,
    // referredByAccountId · reserved · will be set from a signed
    // affiliate attribution cookie in a subsequent bridge.
    referredByAccountId: null,
  });

  revalidatePath("/nex-native/affiliate");
  redirect("/nex-native/affiliate?joined=1");
}

/** Affiliate Marketplace · promote a seller.
 *  Called from the Marketplace page's "Promote this seller" button.
 *  Idempotent · tapping twice doesn't duplicate (unique partial index
 *  on nex_affiliate_promotion). Requires the viewer to be a joined
 *  affiliate; redirects to /affiliate/join if not. Sealed 2026-10-01. */
export async function promoteSellerAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const businessId = String(formData.get("business_id") ?? "").trim();
  if (!businessId) {
    redirect("/nex-native/affiliate/marketplace?e=missing_business");
  }

  const { isAffiliateAccount } = await import(
    "@/lib/nex-native/affiliate-service"
  );
  const amAffiliate = await isAffiliateAccount(session.account.id);
  if (!amAffiliate) {
    redirect("/nex-native/affiliate/join?from=marketplace");
  }

  const { startPromotion } = await import(
    "@/lib/nex-native/affiliate-marketplace-service"
  );
  try {
    await startPromotion(session.account.id, businessId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirect(
      `/nex-native/affiliate/marketplace?e=promote_failed&m=${encodeURIComponent(msg)}`,
    );
  }

  revalidatePath("/nex-native/affiliate/marketplace");
  revalidatePath("/nex-native/affiliate");
  redirect("/nex-native/affiliate/marketplace?e=promoted&m=1");
}

/** Affiliate Marketplace · cancel a currently-active promotion.
 *  Soft-delete via dropped_at so the attribution-ledger history
 *  survives. Sealed 2026-10-01. */
export async function cancelPromotionAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const businessId = String(formData.get("business_id") ?? "").trim();
  if (!businessId) {
    redirect("/nex-native/affiliate/marketplace?e=missing_business");
  }

  const { cancelPromotion } = await import(
    "@/lib/nex-native/affiliate-marketplace-service"
  );
  try {
    await cancelPromotion(session.account.id, businessId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirect(
      `/nex-native/affiliate/marketplace?e=cancel_failed&m=${encodeURIComponent(msg)}`,
    );
  }

  revalidatePath("/nex-native/affiliate/marketplace");
  revalidatePath("/nex-native/affiliate");
  redirect("/nex-native/affiliate/marketplace?e=cancelled&m=1");
}

/** Owner directive 2026-10-22 · Ask-Seller slice 3 · composer-send
 *  dispatcher. When the peer composer submits a form that carries a
 *  non-empty product_id (i.e. the pending-product chip was still
 *  attached at send time) the message routes through the sealed
 *  shareProductToContactAction so the owner receives a rich product
 *  snapshot in their inbox · the buyer's typed text is carried as the
 *  custom body. When no product_id is present the dispatcher
 *  delegates to the existing sendPeerMessageAction verbatim · zero
 *  behaviour change for any send that doesn't go through the chip.
 *
 *  Signature matches sendPeerMessageAction so peer page.tsx can swap
 *  the bound action in-place without any other composer changes. */
export async function sendPeerMessageOrShareProductAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  if (productId) {
    return shareProductToContactAction(peerAccountId, formData);
  }
  return sendPeerMessageAction(peerAccountId, formData);
}

/** Bridge ThemeSticker · sealed 2026-10-01 · live peer-chat sticker
 *  send. SECURITY-SENSITIVE boundary · the browser is NOT trusted for
 *  any sticker metadata.
 *
 *  Contract: the client supplies ONLY the sticker slug. The server
 *  then:
 *
 *    1. Requires an authenticated sender (session cookie).
 *    2. Rejects self-chat.
 *    3. Validates the slug shape before any DB lookup.
 *    4. Resolves the sender's chat_theme (per the sealed theme-
 *       ownership doctrine · a seller can only send stickers from
 *       their own set).
 *    5. Looks up the sticker in nex_theme_sticker scoped to that
 *       theme · a slug from another theme returns null.
 *    6. Rejects animated stickers at the action layer in Phase 1 so
 *       no admin seed can accidentally ship a type the renderer
 *       doesn't yet handle.
 *    7. Uses the DB-resolved image_url, label, sticker_type, and
 *       aspect_ratio to build the snapshot. Nothing the browser
 *       posted — URL, label, type, or aspect — ever reaches the
 *       nex_peer_message row.
 *    8. Opens / reuses the peer conversation and inserts the row
 *       via the same peerMessageService.sendPeerMessage used by
 *       every other attachment type · snapshot is frozen at send
 *       time so later edits to the sticker row don't retro-change
 *       delivered messages. */
export async function sendPeerStickerAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  // ONLY the slug is trusted from the browser.
  const slugRaw = String(formData.get("theme_sticker_slug") ?? "").trim();
  if (!slugRaw) redirect(`/nex-native/chat/peer/${peerAccountId}`);
  // Shape check before DB lookup · stops arbitrary input early.
  if (!/^[a-z0-9][a-z0-9_-]{0,60}$/.test(slugRaw)) {
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (peerAccountId === session.account.id) redirect(`/nex-native/chat`);

  // Theme ownership · sealed doctrine: "every friend sees YOUR theme
  // when they open your chat." The emoji + sticker surface is driven
  // by the PEER's chat_theme because that's the appearance the viewer
  // is interacting with. Consistent with how peerThemeEmojis is
  // loaded on the peer-chat page.
  const peerAccount = await accountService.getAccountById(peerAccountId);
  const peerTheme = peerAccount?.chat_theme ?? "default";

  const sticker = await getThemeStickerBySlug({
    themeId: peerTheme,
    slug: slugRaw,
  });
  if (!sticker) {
    // Slug missing, wrong theme, or shape-invalid · silent bounce
    // with no leak about which case failed.
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }

  // Phase 1 ships 'static' only · reject other types at the action
  // layer so a future admin seed can't accidentally light up a
  // renderer path that isn't finished.
  if (sticker.sticker_type !== "static") {
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }

  // Slice 0.9 · Owner-approved 2026-10-18 · sender-aware (see
  // sendPeerMessageAction above for the sealed reasoning).
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation = await peerConversationService.getOrCreatePeerConversationAsSender(
      session.account.id,
      peerAccountId,
    );
  } catch (e) {
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    const errMsg = e instanceof Error ? e.message : String(e);
    if (errMsg.includes("recipient_contacts_only")) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?sticker_error=contacts_only`,
      );
    }
    console.warn(
      "[peer-sticker] conversation creation failed",
      e instanceof Error ? e.message : e,
    );
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?sticker_error=send_failed`,
    );
  }

  // P3-completion Phase 2 · 2026-11-23 · explicit PlaintextFrozenError
  // handling. Sticker sends go through sendPeerMessage because they are
  // attachment-only writes with body="" · the freeze refuses them too
  // (see peer-message-service.sendPeerMessage body-length check runs
  //  AFTER the freeze guard). Owner directive: stickers are NOT bypass-
  // eligible (no user-content exception). Translate refusal to the
  // existing sticker_error banner contract.
  try {
    await peerMessageService.sendPeerMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body: "",
      attachment_url: sticker.image_url,
      attachment_type: "sticker",
      attachment_meta: {
        sticker: {
          theme_id: sticker.theme_id,
          slug: sticker.slug,
          label: sticker.label,
          sticker_type: sticker.sticker_type,
          aspect_ratio: sticker.aspect_ratio,
        },
      },
    });
  } catch (e) {
    if (e instanceof peerMessageService.PlaintextFrozenError) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?sticker_error=plaintext_frozen`,
      );
    }
    throw e;
  }

  // Bridge 13 · bump sender's shop activity like every other send.
  await sellerResponsivenessService
    .markBusinessOwnerActive(session.account.id)
    .catch(() => {});

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Sticker send also qualifies as a meaningful first
  // interaction.
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

/** Bridge 8+9 · upload a file (photo, video, or voice note) to the
 *  peer-chat attachments bucket, then redirect back to the peer chat
 *  surface with `?attachment_url=...&attachment_type=...` on the URL.
 *  The composer reads those query params, shows a preview thumbnail,
 *  and includes them in the next send form. This split (upload →
 *  compose → send) means the user can add text to accompany the
 *  attachment before committing the message. */
export async function uploadPeerAttachmentAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (peerAccountId === session.account.id) {
    redirect(`/nex-native/chat`);
  }

  const file = formData.get("attachment_file");
  if (!(file instanceof File) || file.size === 0) {
    // Nothing to upload · bounce back without state.
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }

  let successUrl: {
    url: string;
    kind: string;
    filename?: string;
    sizeBytes?: number;
    mime?: string;
  } | null = null;
  let failureRaw: string | null = null;
  try {
    const { url, kind, meta } = await peerMessageService.uploadPeerAttachment(
      session.account.id,
      file,
    );
    successUrl = {
      url,
      kind,
      filename: meta.filename,
      sizeBytes: meta.size_bytes,
      mime: meta.mime,
    };
  } catch (e) {
    failureRaw = e instanceof Error ? e.message : String(e);
    console.warn("[peer-message] uploadPeerAttachment failed", failureRaw);
  }

  // Redirects live outside the try/catch so Next's internal
  // NEXT_REDIRECT throw always bubbles cleanly.
  if (successUrl) {
    const qs = new URLSearchParams({
      attachment_url: successUrl.url,
      attachment_type: successUrl.kind,
    });
    // Stage A · owner-authorised 2026-11-03 · forward the document
    // metadata on the query string so the composer can project it
    // into attachment_meta at send time (recipient's chip reads
    // filename + size + mime). image/video/audio continue without
    // these fields · they're sealed to omit filename metadata.
    if (successUrl.kind === "document") {
      if (successUrl.filename) {
        qs.set("attachment_filename", successUrl.filename);
      }
      if (typeof successUrl.sizeBytes === "number") {
        qs.set("attachment_size", String(successUrl.sizeBytes));
      }
      if (successUrl.mime) {
        qs.set("attachment_mime", successUrl.mime);
      }
    }
    redirect(`/nex-native/chat/peer/${peerAccountId}?${qs.toString()}`);
  }
  // Classify to a safe enum before carrying through the URL · raw
  // Error.message would leak internals · the server log captures the
  // underlying reason above for diagnostics.
  let code: "too_large" | "unsupported_type" | "failed" = "failed";
  if (failureRaw) {
    const m = failureRaw.toLowerCase();
    if (m.includes("too large") || m.includes("size")) code = "too_large";
    else if (m.includes("mime") || m.includes("type") || m.includes("unsupported"))
      code = "unsupported_type";
  }
  const qs = new URLSearchParams({ upload_error: code });
  redirect(`/nex-native/chat/peer/${peerAccountId}?${qs.toString()}`);
}

/** Bridge 13b · turn shop Away mode on. Owner-only · reads
 *  away_until (YYYY-MM-DD) + optional away_message from the form.
 *  Redirects back to /manage/shop with a banner. */
export async function setBusinessAwayModeAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=away_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const awayUntilRaw = String(formData.get("away_until") ?? "").trim();
  const awayMessage =
    String(formData.get("away_message") ?? "").trim() || null;
  // Client sends YYYY-MM-DD from <input type="date"> · normalise to
  // an ISO timestamp at end-of-day so "back on the 5th" behaves as
  // expected (i.e. away through the whole 4th).
  const awayUntil = awayUntilRaw
    ? new Date(awayUntilRaw + "T23:59:59Z").toISOString()
    : null;

  try {
    await sellerResponsivenessService.setAwayMode(businessId, {
      awayUntil,
      awayMessage,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=away_failed&m=" + encodeURIComponent(msg),
    );
  }
  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=away_on&m=" +
      encodeURIComponent(
        awayUntil
          ? `Away mode on · back on ${new Date(awayUntil).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`
          : "Away mode on",
      ),
  );
}

/** Bridge 13b · end shop Away mode · owner-only. */
export async function endBusinessAwayModeAction(
  businessId: string,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=away_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  try {
    await sellerResponsivenessService.endAwayMode(businessId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=away_failed&m=" + encodeURIComponent(msg),
    );
  }
  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=away_off&m=" +
      encodeURIComponent("Away mode off · shop is active"),
  );
}

/** Bridge 13b · update a single product's stock_status · owner-only.
 *  Called by the pill toggles on /manage/shop. */
export async function updateProductStockStatusAction(
  productId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const stockStatusRaw = String(
    formData.get("stock_status") ?? "",
  ).trim();
  const allowed = new Set([
    "in_stock",
    "low_stock",
    "made_to_order",
    "sold_out",
  ]);
  if (!allowed.has(stockStatusRaw)) {
    redirect(
      "/nex-native/manage/shop?e=stock_failed&m=" +
        encodeURIComponent("Unknown stock status"),
    );
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      "/nex-native/manage/shop?e=stock_failed&m=" +
        encodeURIComponent("Product not found"),
    );
  }
  const business = await businessService.getBusinessById(product.business_id);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=stock_forbidden&m=" +
        encodeURIComponent("You don't own this product"),
    );
  }

  try {
    await productService.updateProductStockStatus(
      productId,
      stockStatusRaw as "in_stock" | "low_stock" | "made_to_order" | "sold_out",
    );
    // Any product edit counts as seller activity · keeps the shop's
    // green pulse honest even when the seller isn't chatting.
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=stock_failed&m=" + encodeURIComponent(msg),
    );
  }
  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath(`/nex-native/${business.slug}/${productId}`);
  redirect(
    "/nex-native/manage/shop?e=stock_ok&m=" +
      encodeURIComponent(`${product.name} · ${stockStatusRaw.replace("_", " ")}`),
  );
}

/** Bridge 14 · update a business's category + search keywords ·
 *  owner-only. Keywords come in as a comma-separated string from
 *  the /manage/shop form. */
export async function updateBusinessCategoryAndKeywordsAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=category_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const categoryRaw = String(formData.get("business_category") ?? "").trim();
  const keywordsRaw = String(formData.get("search_keywords") ?? "");
  const keywords = keywordsRaw
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  try {
    await businessService.updateBusinessCategoryAndKeywords(businessId, {
      category: categoryRaw || null,
      keywords: keywords.length > 0 ? keywords : null,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=category_failed&m=" + encodeURIComponent(msg),
    );
  }
  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath("/nex-native/search");
  redirect(
    "/nex-native/manage/shop?e=category_ok&m=" +
      encodeURIComponent("Category and keywords updated"),
  );
}

/** Bridge 16d · file a report against another user (scam,
 *  harassment, prohibited goods, etc.). Snapshots the peer
 *  conversation into chat_snapshot so evidence survives even if
 *  the reported party later deletes messages. Called by the
 *  report modal in the peer chat 3-dot menu. */
export async function reportUserAction(
  reportedAccountId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (reportedAccountId === session.account.id) {
    redirect(
      "/nex-native/support?topic=report&report_error=" +
        encodeURIComponent("You cannot report yourself"),
    );
  }

  const reasonRaw = String(formData.get("reason") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const backHref =
    String(formData.get("back") ?? "").trim() ||
    `/nex-native/chat/peer/${reportedAccountId}`;
  const isBackSafe =
    backHref.startsWith("/nex-native/") && !backHref.includes("?e=");
  const safeBack = isBackSafe
    ? backHref
    : `/nex-native/chat/peer/${reportedAccountId}`;

  if (
    !(reportService.NEX_REPORT_REASONS as readonly string[]).includes(
      reasonRaw,
    )
  ) {
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "report_error=" +
        encodeURIComponent("Please choose a reason"),
    );
  }

  try {
    await reportService.createReport({
      reporterAccountId: session.account.id,
      reportedAccountId,
      reason: reasonRaw as reportService.NexReportReason,
      note: note || null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "report_error=" +
        encodeURIComponent(msg),
    );
  }

  redirect(
    safeBack +
      (safeBack.includes("?") ? "&" : "?") +
      "report_ok=1",
  );
}

/** Bridge 16d · update the signed-in user's locale preference.
 *  Called from Settings and from an inline language toggle on
 *  legal-facing pages. Falls back to the /settings surface after
 *  write. */
export async function updateAccountLocaleAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const localeRaw = String(formData.get("locale") ?? "").trim();
  const nextHref = String(formData.get("next") ?? "").trim();
  const safeNext =
    nextHref.startsWith("/nex-native/") && !nextHref.includes("?e=")
      ? nextHref
      : "/nex-native/settings/language";

  const locale: "id" | "en" | null =
    localeRaw === "id" || localeRaw === "en" ? localeRaw : null;

  try {
    await accountService.updateAccountLocale(session.account.id, locale);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      safeNext +
        (safeNext.includes("?") ? "&" : "?") +
        "locale_error=" +
        encodeURIComponent(msg),
    );
  }

  revalidatePath(safeNext);
  redirect(safeNext);
}

/** Bridge 17d · flip the seller's safe-trade commitment flag.
 *  Called by a toggle on /manage/shop. */
export async function setBusinessSafeTradeActivatedAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=safe_trade_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const activated = String(formData.get("activated") ?? "").trim() === "true";

  try {
    await businessService.setSafeTradeActivated(businessId, activated);
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=safe_trade_failed&m=" +
        encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=safe_trade_ok&m=" +
      encodeURIComponent(
        activated ? "Safe trade activated" : "Safe trade deactivated",
      ),
  );
}

/** Bridge 16e · update the seller's city + free-text opening
 *  hours. Called by the "About page" section on /manage/shop. */
export async function updateBusinessCityAndHoursAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=about_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const cityInput = String(formData.get("city") ?? "").trim();
  const hoursDisplayInput = String(formData.get("hours_display") ?? "").trim();

  try {
    await businessService.updateBusinessCityAndHours(businessId, {
      city: cityInput.length > 0 ? cityInput : null,
      hoursDisplay:
        hoursDisplayInput.length > 0 ? hoursDisplayInput : null,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=about_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=about_ok&m=" +
      encodeURIComponent("About page updated"),
  );
}

/** Bridge 25d · Save the seller's pickup lat/lng for the /cart bike-
 *  delivery estimator. Reads latitude + longitude off the form ·
 *  passing empty strings clears both. */
export async function updateBusinessLocationAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=location_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const latRaw = String(formData.get("location_lat") ?? "").trim();
  const lngRaw = String(formData.get("location_lng") ?? "").trim();
  const lat = latRaw.length > 0 ? Number.parseFloat(latRaw) : null;
  const lng = lngRaw.length > 0 ? Number.parseFloat(lngRaw) : null;

  try {
    await businessService.updateBusinessLocation(business.id, { lat, lng });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=location_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=location_ok&m=" +
      encodeURIComponent("Pickup location saved"),
  );
}

/** Bridge 23b · update the seller's events profile jsonb. Every
 *  checkbox / number / text field arrives on formData and the service
 *  normalises + clamps before writing. Called from /manage/venue.
 *  Non-venue businesses can still call this; the About surface just
 *  won't render the section when nothing is set. */
export async function updateBusinessEventsProfileAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/venue?e=events_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const seatCapacityRaw = String(formData.get("seat_capacity") ?? "").trim();
  const seatCapacity = seatCapacityRaw.length
    ? Number.parseInt(seatCapacityRaw, 10)
    : null;

  try {
    await businessService.updateBusinessEventsProfile(businessId, {
      hosts_parties: formData.get("hosts_parties") === "on",
      seat_capacity:
        seatCapacity !== null && Number.isFinite(seatCapacity)
          ? seatCapacity
          : null,
      outside_catering: formData.get("outside_catering") === "on",
      has_live_music_or_dj: formData.get("has_live_music_or_dj") === "on",
      can_book_private_party: formData.get("can_book_private_party") === "on",
      has_sound_system_pa: formData.get("has_sound_system_pa") === "on",
      other_event_info:
        String(formData.get("other_event_info") ?? "").trim() || null,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/venue?e=events_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/venue");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/venue?e=events_ok&m=" +
      encodeURIComponent("Event profile updated"),
  );
}

/** Bridge 23c-1 · Upload a single venue photo from a phone / laptop
 *  file picker. Owner-only. Returns the public URL as JSON so the
 *  client can put it into the next empty gallery slot without a page
 *  reload. Rejects non-image files. */
/** Seller Central onboarding · logo upload action. Called from the
 *  wizard's step 2 file-picker · returns the public URL that the
 *  wizard holds in client state until the final submit sends it to
 *  createBusinessAction as `logo_url`. Sealed 2026-10-01. */
export async function uploadOnboardingLogoAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "no_file" };
  }

  try {
    const { url } = await businessService.uploadOnboardingLogo(
      session.account.id,
      file,
    );
    return { ok: true, url };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "upload_failed",
    };
  }
}

export async function uploadVenuePhotoAction(
  businessId: string,
  formData: FormData,
): Promise<
  { ok: true; url: string } | { ok: false; error: string }
> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    return { ok: false, error: "not_owner" };
  }

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "no_file" };
  }

  try {
    const { url } = await businessService.uploadVenuePhoto(business.id, file);
    return { ok: true, url };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "upload_failed",
    };
  }
}

/** Bridge 23b · replace the seller's venue_gallery text[] with the
 *  ordered set of URLs the client just uploaded. Client owns the
 *  upload flow (Bridge 8+9 attachments bucket already exists) · this
 *  action just persists the final URL list. */
export async function updateBusinessVenueGalleryAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/venue?e=gallery_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const urlsRaw = String(formData.get("urls") ?? "").trim();
  let urls: string[] = [];
  try {
    if (urlsRaw) {
      const parsed = JSON.parse(urlsRaw);
      if (Array.isArray(parsed)) urls = parsed.map((x) => String(x));
    }
  } catch {
    redirect(
      "/nex-native/manage/venue?e=gallery_failed&m=" +
        encodeURIComponent("Invalid gallery payload"),
    );
  }

  try {
    await businessService.updateBusinessVenueGallery(businessId, urls);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/venue?e=gallery_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/venue");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/venue?e=gallery_ok&m=" +
      encodeURIComponent("Gallery updated"),
  );
}

/** Bridge 16b · record the buyer's/seller's acknowledgement of the
 *  NEX safe-trade doctrine + terms. Called by the JIT modal on
 *  first commerce chat entry. Stamps
 *  nex_account.safe_trade_consent_at + version. */
export async function acknowledgeSafeTradeAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const nextHref = String(formData.get("next") ?? "").trim();
  const safeNext =
    nextHref.startsWith("/nex-native/") && !nextHref.includes("?e=")
      ? nextHref
      : "/nex-native/chat";

  try {
    await safeTradeConsentService.recordSafeTradeConsent(session.account.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      safeNext +
        (safeNext.includes("?") ? "&" : "?") +
        "consent_error=" +
        encodeURIComponent(msg),
    );
  }

  revalidatePath(safeNext);
  redirect(safeNext);
}

/** Bridge 16a · update the seller's accepted payment methods.
 *  Enforces the safe-trade chip vocabulary at the service layer ·
 *  action just marshals FormData.getAll and passes through. */
export async function updateBusinessPaymentMethodsAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=payments_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const methods = formData
    .getAll("payment_methods")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);

  try {
    await businessService.updateBusinessPaymentMethods(businessId, methods);
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=payments_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=payments_ok&m=" +
      encodeURIComponent("Payment methods updated"),
  );
}

/** Bridge 13c · update a single product's dispatch_time +
 *  sample_request_time · owner-only. Called by the two text
 *  inputs on /manage/shop under each product row. */
export async function updateProductTurnaroundAction(
  productId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const dispatchTime = String(formData.get("dispatch_time") ?? "");
  const sampleTime = String(formData.get("sample_request_time") ?? "");

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      "/nex-native/manage/shop?e=turnaround_failed&m=" +
        encodeURIComponent("Product not found"),
    );
  }
  const business = await businessService.getBusinessById(product.business_id);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=turnaround_forbidden&m=" +
        encodeURIComponent("You don't own this product"),
    );
  }

  try {
    await productService.updateProductTurnaround(productId, {
      dispatchTime,
      sampleRequestTime: sampleTime,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=turnaround_failed&m=" +
        encodeURIComponent(msg),
    );
  }
  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath(`/nex-native/${business.slug}/${productId}`);
  redirect(
    "/nex-native/manage/shop?e=turnaround_ok&m=" +
      encodeURIComponent(`${product.name} · turnaround updated`),
  );
}

/** Bridge 6 · retract a peer message ("delete for everyone").
 *  Sender-only within a 1-hour window · service enforces both. */
/** Bridge 11 · send a product inquiry from the peer's shop into the
 *  chat. Called when the user taps "Ask about this" or "I want this"
 *  in the product detail sheet. Fetches the product, snapshots it into
 *  attachment_meta, then sends via peerMessageService with
 *  attachment_type='product'. The default body is derived from intent
 *  but the client may override via the `custom_body` field. */
export async function sendProductInquiryAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (peerAccountId === session.account.id) redirect("/nex-native/chat");

  const productId = String(formData.get("product_id") ?? "").trim();
  const intentRaw = String(formData.get("intent") ?? "").trim();
  const intent: "ask" | "want" =
    intentRaw === "want" ? "want" : "ask";
  const customBody = String(formData.get("body") ?? "").trim();
  // Phase 1 · Slice 1A · owner-authorised 2026-10-24 · send-intent-id
  // idempotency, mirroring sendCartOrderAction's existing pattern
  // (Migration 102 Part C partial-unique index on nex_peer_message).
  // Audit 1 (2026-10-24) flagged this action as missing the guard;
  // a double-tap on "Order Now" / "Chat about X" could create two
  // messages. Shape-validated UUID is accepted; malformed drops to
  // undefined so the pre-slice behaviour (no idempotency) is the
  // fallback instead of throwing.
  const sendIntentRaw = String(formData.get("send_intent_id") ?? "").trim();
  const UUID_SHAPE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const sendIntentId =
    sendIntentRaw.length > 0 && UUID_SHAPE.test(sendIntentRaw)
      ? sendIntentRaw
      : undefined;
  // Bridge 19 · quantity from the +/- picker on product detail.
  const qtyRaw = String(formData.get("quantity") ?? "").trim();
  const qtyParsed = Number.parseInt(qtyRaw, 10);
  const quantity =
    Number.isFinite(qtyParsed) && qtyParsed >= 1 && qtyParsed <= 999
      ? qtyParsed
      : 1;

  if (!productId) redirect(`/nex-native/chat/peer/${peerAccountId}`);

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?product_error=not_found`,
    );
  }
  // Sanity: product must belong to the peer's business · we don't want
  // users injecting arbitrary product ids into someone else's chat.
  const businesses = await businessService.listBusinessesByOwner(
    peerAccountId,
  );
  const ownedByPeer = businesses.some((b) => b.id === product.business_id);
  if (!ownedByPeer) {
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?product_error=not_from_peer`,
    );
  }
  const business = businesses.find((b) => b.id === product.business_id)!;

  const snapshot: peerMessageService.NexPeerProductSnapshot = {
    product_id: product.id,
    business_id: business.id,
    business_slug: business.slug ?? null,
    name: product.name,
    price_pence: product.price_pence,
    currency: product.currency,
    image_url: product.image_url ?? null,
    short_description:
      product.description?.split(/[.··]/)[0]?.trim().slice(0, 140) ?? null,
  };

  const qtyPrefix = quantity > 1 ? `${quantity}× ` : "";
  const defaultBody =
    intent === "want"
      ? `I'd like to buy ${qtyPrefix}${product.name} · what's next?`
      : `Is the ${product.name} still available?`;
  const body = customBody || defaultBody;

  // Slice 0.8 · Owner-approved 2026-10-18 · sender-aware conversation
  // creation so a shop owner's who_can_message = 'contacts' preference
  // is enforced when the buyer has no prior conversation. Existing
  // conversations retain NEX policy (gate bypass) · a buyer who has
  // already chatted with this shop can still send inquiries.
  //
  // Fail-closed · any error (recipient_contacts_only · unexpected
  // service error) rejects the send without creating a message.
  // Honest buyer-facing copy · adding a contact requires the shop
  // owner to accept, which the buyer cannot force · we direct them
  // to reach the shop another way.
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation =
      await peerConversationService.getOrCreatePeerConversationAsSender(
        session.account.id,
        peerAccountId,
      );
  } catch (e) {
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("recipient_contacts_only")) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?product_error=contacts_only`,
      );
    }
    console.warn(
      "[product-inquiry] conversation creation failed",
      e instanceof Error ? e.message : e,
    );
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?product_error=send_failed`,
    );
  }

  // Product inquiry write · sealed 2026-11-16 · follow the same D2
  // pattern (sealed 2026-11-15 for cart orders): the product rides
  // ENTIRELY inside attachment_meta.product · attachment_type stays
  // NULL so the sealed DB CHECK (mig 306 · owner comment: "Other
  // product/menu/cart/sticker/etc attachment types are NOT in this
  // CHECK · they ride different tables + columns per their sealed
  // migrations") never trips. The image_url inside the snapshot is
  // what the bubble renderer reads · attachment_url is unused for
  // product bubbles (same way cart bubbles hydrate from
  // attachment_meta.cart.items[].image_url). Readers detect product
  // via attachment_meta.product presence · not via attachment_type.
  // P3-completion Phase 2 · 2026-11-23 · typed refusal → product_error banner.
  try {
    await peerMessageService.sendPeerMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body,
      attachment_url: null,
      attachment_type: null,
      attachment_meta: { product: snapshot },
      send_intent_id: sendIntentId,
    });
  } catch (e) {
    if (e instanceof peerMessageService.PlaintextFrozenError) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?product_error=plaintext_frozen`,
      );
    }
    throw e;
  }

  // Durable in-app row · owner directive 2026-11-23b. Writer is keyed
  // on (seller, product, buyer) so repeated inquiries about the same
  // product from the same buyer collapse to one row and flip read_at
  // back to NULL via UPSERT ON CONFLICT. Deep-link opens the seller's
  // peer chat with the buyer · the actionable surface is the chat
  // itself. Fire-and-forget · never blocks the send.
  void writeProductInquiryNotification({
    seller_account_id: peerAccountId,
    product_id: product.id,
    product_name: product.name,
    buyer_account_id: session.account.id,
    buyer_display_name: session.account.display_name || "A buyer",
  }).catch(() => {
    /* non-fatal · writer already logs */
  });

  // Phase 1 · Slice 1D · owner-authorised 2026-10-24 · fire the
  // enquiry_initiated marketing signal AFTER the peer-message insert
  // resolves successfully, so the signal reflects a confirmed send.
  // The writer is env-gated (NEX_DISCOVERY_SIGNAL_ENABLED !== "1" →
  // no DB access) and swallows errors (returns an outcome object ·
  // never throws · see discovery-signal-service.ts). Defence-in-
  // depth try/catch guards against any uncaught import-time surprise.
  //
  // Idempotency honesty: nex.discovery_signal has NO unique
  // constraint today. A double-submit emits two signals even though
  // sendPeerMessage dedups the message via send_intent_id. We ship
  // the send_intent_id into metadata so a FUTURE slice can add a
  // partial unique index · exactly-once is NOT yet guaranteed.
  //
  // Privacy posture: no message body, no customBody value, no PII
  // beyond identifiers. The product name / price are already visible
  // to the seller via the message snapshot · they are not analytics.
  try {
    await recordDiscoverySignal({
      accountId: session.account.id,
      signalType: "enquiry_initiated",
      businessId: business.id,
      metadata: {
        source: "product_inquiry",
        product_id: product.id,
        conversation_id: conversation.id,
        intent,
        attachment_shape: "meta_product",
        send_intent_id: sendIntentId ?? null,
        has_live_context: false,
      },
    });
  } catch {
    // Fail-open · a signal failure must NEVER corrupt a successful
    // enquiry. The writer should not throw · this catch is pure
    // defence-in-depth.
  }

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Product inquiry message is a meaningful first
  // interaction (first peer message carrying a product snapshot).
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

/** Bridge 15c · send a dish inquiry from a restaurant/cafe menu into
 *  the peer chat. Mirrors sendProductInquiryAction · snapshots the
 *  dish (with spice, dietary, portion) into attachment_meta so the
 *  bubble renders an inline menu-item card. Called by "Chat about X"
 *  on /nex-native/[slug]/menu and the dish detail sheet. */
export async function sendMenuItemInquiryAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (peerAccountId === session.account.id) redirect("/nex-native/chat");

  const menuItemId = String(formData.get("menu_item_id") ?? "").trim();
  const intentRaw = String(formData.get("intent") ?? "").trim();
  const intent: "ask" | "order" = intentRaw === "order" ? "order" : "ask";
  const customBody = String(formData.get("body") ?? "").trim();
  // Phase 1 · Slice 1A · owner-authorised 2026-10-24 · send-intent-id
  // idempotency; same pattern as sendProductInquiryAction. Double-tap
  // on "Order the Nasi Goreng · what's next?" / "Is X available?"
  // must not produce two messages.
  const sendIntentRaw = String(formData.get("send_intent_id") ?? "").trim();
  const UUID_SHAPE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const sendIntentId =
    sendIntentRaw.length > 0 && UUID_SHAPE.test(sendIntentRaw)
      ? sendIntentRaw
      : undefined;

  if (!menuItemId) redirect(`/nex-native/chat/peer/${peerAccountId}`);

  const item = await menuService.getMenuItemById(menuItemId);
  if (!item) {
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?menu_error=not_found`,
    );
  }
  // Sanity: dish must belong to the peer's business.
  const businesses = await businessService.listBusinessesByOwner(
    peerAccountId,
  );
  const ownedByPeer = businesses.some((b) => b.id === item.business_id);
  if (!ownedByPeer) {
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?menu_error=not_from_peer`,
    );
  }
  const business = businesses.find((b) => b.id === item.business_id)!;

  // Resolve section name for the snapshot · nice-to-have context.
  let sectionName: string | null = null;
  if (item.section_id) {
    const sections = await menuService.listSectionsByBusiness(business.id);
    sectionName = sections.find((s) => s.id === item.section_id)?.name ?? null;
  }

  const snapshot: peerMessageService.NexPeerMenuItemSnapshot = {
    menu_item_id: item.id,
    business_id: business.id,
    business_slug: business.slug ?? null,
    section_name: sectionName,
    name: item.name,
    price_pence: item.price_pence,
    currency: item.currency,
    image_url: item.image_url ?? null,
    short_description:
      item.description?.split(/[.··]/)[0]?.trim().slice(0, 140) ?? null,
    spice_level: item.spice_level,
    dietary_tags: item.dietary_tags,
    portion_note: item.portion_note,
    perks: item.perks ?? [],
    perks_note: item.perks_note ?? null,
  };

  const defaultBody =
    intent === "order"
      ? `I'd like to order the ${item.name} · what's next?`
      : `Is the ${item.name} available?`;
  const body = customBody || defaultBody;

  // Slice 0.8 · Owner-approved 2026-10-18 · sender-aware (see
  // sendProductInquiryAction above for the sealed reasoning).
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation =
      await peerConversationService.getOrCreatePeerConversationAsSender(
        session.account.id,
        peerAccountId,
      );
  } catch (e) {
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("recipient_contacts_only")) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?menu_error=contacts_only`,
      );
    }
    console.warn(
      "[menu-item-inquiry] conversation creation failed",
      e instanceof Error ? e.message : e,
    );
    redirect(
      `/nex-native/chat/peer/${peerAccountId}?menu_error=send_failed`,
    );
  }

  const hasImage = !!item.image_url;
  // P3-completion Phase 2 · 2026-11-23 · typed refusal → menu_error banner.
  try {
    await peerMessageService.sendPeerMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body,
      attachment_url: hasImage ? item.image_url : null,
      attachment_type: hasImage ? "menu_item" : null,
      attachment_meta: hasImage ? { menu_item: snapshot } : null,
      send_intent_id: sendIntentId,
    });
  } catch (e) {
    if (e instanceof peerMessageService.PlaintextFrozenError) {
      redirect(
        `/nex-native/chat/peer/${peerAccountId}?menu_error=plaintext_frozen`,
      );
    }
    throw e;
  }

  // Phase 1 · Slice 1D · emit enquiry_initiated for menu-item path.
  // Same posture as sendProductInquiryAction above · fire-and-await ·
  // fail-open · no PII in metadata. See the inline doc there for the
  // idempotency / env-gate reasoning.
  try {
    await recordDiscoverySignal({
      accountId: session.account.id,
      signalType: "enquiry_initiated",
      businessId: business.id,
      metadata: {
        source: "menu_item_inquiry",
        menu_item_id: item.id,
        conversation_id: conversation.id,
        intent,
        attachment_type: hasImage ? "menu_item" : null,
        send_intent_id: sendIntentId ?? null,
        has_live_context: false,
      },
    });
  } catch {
    // Fail-open · signal failure must not corrupt a successful enquiry.
  }

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Menu-item inquiry is a meaningful first interaction.
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

/** Bridge 22 · post a cart order to the seller's peer chat.
 *  Called by the /nex-native/cart page's "Send order to <shop>"
 *  button. The client serialises the whole cart (for this shop
 *  only) into a JSON payload; the server validates + snapshots
 *  into attachment_meta.cart · buyers see it as a rich card and
 *  sellers see exactly what was ordered. */
export async function sendCartOrderAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in?next=/nex-native/cart");

  // Track C · owner-authorised 2026-10-20 · server-side cart-order
  // idempotency. The client cart generates one UUID per cart render
  // and submits it as `send_intent_id`. The sendPeerMessage service
  // layer uses it as the Bridge-99 idempotency key, enforced by the
  // partial-unique index UNIQUE (sender_account_id, send_intent_id)
  // WHERE send_intent_id IS NOT NULL on nex_peer_message (Migration
  // 102 Part C · already applied). Double-tap, back-button re-send,
  // and concurrent-request retries all converge on the SAME inserted
  // message instead of creating duplicates.
  //
  // Shape validation: a stable per-submission UUID is accepted; any
  // malformed value is dropped (undefined) so the current behaviour
  // (no idempotency) remains the fallback instead of throwing.
  const sendIntentRaw = String(formData.get("send_intent_id") ?? "").trim();
  const UUID_SHAPE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const sendIntentId =
    sendIntentRaw.length > 0 && UUID_SHAPE.test(sendIntentRaw)
      ? sendIntentRaw
      : undefined;

  const payloadRaw = String(formData.get("cart_payload") ?? "").trim();
  if (!payloadRaw) redirect("/nex-native/cart");

  let parsed: unknown;
  try {
    parsed = JSON.parse(payloadRaw);
  } catch {
    redirect("/nex-native/cart?send_error=" + encodeURIComponent("Invalid cart payload"));
  }
  if (!parsed || typeof parsed !== "object") {
    redirect("/nex-native/cart?send_error=" + encodeURIComponent("Empty cart payload"));
  }
  const p = parsed as Record<string, unknown>;

  // 2026-11-18 · R4 retail refusal · wholesale carts MUST go through
  // `initiateWholesaleOrderAction` (server-persisted discriminator via
  // `nex_wholesale_quote` row existence). A retail cart carrying a
  // `wholesale_quote_id` indicator at top-level or on any item is
  // either a tampered client or wholesale UI mis-plumbed into the
  // retail path · either way refuse hard so it never reaches order
  // persistence. No new DB column required for this guard · we only
  // read the incoming payload.
  const carriesWholesaleIndicator =
    (typeof p.wholesale_quote_id === "string" &&
      p.wholesale_quote_id.trim().length > 0) ||
    (Array.isArray(p.items) &&
      p.items.some(
        (it) =>
          it !== null &&
          typeof it === "object" &&
          typeof (it as Record<string, unknown>).wholesale_quote_id ===
            "string" &&
          (
            (it as Record<string, unknown>).wholesale_quote_id as string
          ).trim().length > 0,
      ));
  if (carriesWholesaleIndicator) {
    redirect(
      "/nex-native/cart?send_error=" +
        encodeURIComponent(
          "Wholesale orders use a separate flow · retail checkout refused",
        ),
    );
  }

  const peerAccountId = String(p.peer_account_id ?? "").trim();
  const shopId = String(p.shop_id ?? "").trim();
  const shopSlug = String(p.shop_slug ?? "").trim() || null;
  const shopDisplayName = String(p.shop_display_name ?? "").trim();
  const currency = String(p.currency ?? "IDR").trim();
  const buyerNotesRaw = String(p.buyer_notes ?? "").trim();
  const buyerNotes =
    buyerNotesRaw.length > 0 ? buyerNotesRaw.slice(0, 2000) : null;
  const itemsRaw = Array.isArray(p.items) ? p.items : [];

  // Bridge 22c-2 · structured delivery address. Clip each field so a
  // bad client can't blow up the JSONB column · never trust client
  // length limits alone.
  const addressRaw =
    p.delivery_address && typeof p.delivery_address === "object"
      ? (p.delivery_address as Record<string, unknown>)
      : null;
  // G3-Server · 2026-11-18 · OPTIONAL buyer-destination coordinate
  // parse. Strict discipline matches the delivery_quote parse below:
  // typeof === "number" AND Number.isFinite AND within valid earth
  // ranges. ANY present-but-invalid value is a HARD REJECT (never
  // silently dropped — a tampered client that sends a nonfinite lat
  // alongside a honest distance is suspicious and must not be let
  // through). If BOTH keys are absent the address path stays legacy
  // and the downstream G4 fare-vs-claimed-km fallback preserves
  // backward compatibility.
  const rawLat = addressRaw ? addressRaw.lat : undefined;
  const rawLng = addressRaw ? addressRaw.lng : undefined;
  const latPresent = rawLat !== undefined && rawLat !== null;
  const lngPresent = rawLng !== undefined && rawLng !== null;
  let parsedBuyerLat: number | null = null;
  let parsedBuyerLng: number | null = null;
  if (latPresent || lngPresent) {
    // Partial coords (only one of the two) is treated as malformed.
    if (!latPresent || !lngPresent) {
      redirect(
        "/nex-native/cart?send_error=" +
          encodeURIComponent(
            "Delivery destination is incomplete · please re-pin your address",
          ),
      );
    }
    if (
      typeof rawLat !== "number" ||
      !Number.isFinite(rawLat) ||
      rawLat < -90 ||
      rawLat > 90
    ) {
      redirect(
        "/nex-native/cart?send_error=" +
          encodeURIComponent(
            "Delivery destination is invalid · please re-pin your address",
          ),
      );
    }
    if (
      typeof rawLng !== "number" ||
      !Number.isFinite(rawLng) ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      redirect(
        "/nex-native/cart?send_error=" +
          encodeURIComponent(
            "Delivery destination is invalid · please re-pin your address",
          ),
      );
    }
    parsedBuyerLat = rawLat as number;
    parsedBuyerLng = rawLng as number;
  }

  const deliveryAddress: import("@/lib/nex-native/peer-message-service").NexPeerCartOrderDeliveryAddress | null =
    addressRaw
      ? {
          recipient_name: String(addressRaw.recipient_name ?? "")
            .trim()
            .slice(0, 200),
          phone: String(addressRaw.phone ?? "").trim().slice(0, 40),
          street: String(addressRaw.street ?? "").trim().slice(0, 300),
          street_2: String(addressRaw.street_2 ?? "").trim().slice(0, 300),
          city: String(addressRaw.city ?? "").trim().slice(0, 120),
          region: String(addressRaw.region ?? "").trim().slice(0, 120),
          postal_code: String(addressRaw.postal_code ?? "").trim().slice(0, 24),
          country: String(addressRaw.country ?? "").trim().slice(0, 80),
          notes: String(addressRaw.notes ?? "").trim().slice(0, 500),
          lat: parsedBuyerLat,
          lng: parsedBuyerLng,
        }
      : null;
  const addressComplete = !!(
    deliveryAddress &&
    deliveryAddress.recipient_name &&
    deliveryAddress.phone &&
    deliveryAddress.street &&
    deliveryAddress.city
  );

  // Bridge 25c · bike-delivery quote from the estimator · one of
  // free/estimate/unknown. Coerce every field so a bad client can't
  // stuff junk into the snapshot.
  let deliveryQuote:
    | {
        kind: "free" | "estimate" | "unknown";
        distance_km?: number;
        fare_pence?: number;
        currency?: "IDR";
        eta_minutes?: number;
        free_reason?: string | null;
      }
    | null = null;
  if (p.delivery_quote && typeof p.delivery_quote === "object") {
    const dq = p.delivery_quote as Record<string, unknown>;
    const kindRaw = String(dq.kind ?? "unknown");
    const kind: "free" | "estimate" | "unknown" =
      kindRaw === "free" || kindRaw === "estimate" ? kindRaw : "unknown";
    deliveryQuote = { kind };
    if (kind === "estimate") {
      // Slice 0.6b Fix A · Owner-approved 2026-10-18 · strict typed
      // validation per quote kind. Reject `null`, missing, string, and
      // non-finite values · do NOT coerce. For `kind === "estimate"`,
      // require positive distance / fare / ETA · zero values are
      // nonsensical for an advertised estimate. (Zero fare is only
      // meaningful under `kind === "free"`, which is handled below
      // and never propagates `fare_pence`.)
      const dRaw = dq.distance_km;
      const fRaw = dq.fare_pence;
      const eRaw = dq.eta_minutes;
      if (typeof dRaw === "number" && Number.isFinite(dRaw) && dRaw > 0) {
        deliveryQuote.distance_km = dRaw;
      }
      if (typeof fRaw === "number" && Number.isFinite(fRaw) && fRaw > 0) {
        deliveryQuote.fare_pence = fRaw;
      }
      if (typeof eRaw === "number" && Number.isFinite(eRaw) && eRaw > 0) {
        deliveryQuote.eta_minutes = eRaw;
      }
      deliveryQuote.currency = "IDR";
    }
    if (kind === "free") {
      const reason = String(dq.free_reason ?? "").trim();
      deliveryQuote.free_reason = reason.length > 0 ? reason.slice(0, 200) : null;
    }
  }

  // 2026-11-18 · R4 · G3-Server + G4 combined fare-authentication
  // guard has MOVED down to after the targetBusiness lookup — the
  // G3-Server branch needs the seller's `location_lat`/`location_lng`
  // from the resolved `nex_business` row to recompute authoritative
  // straight-line distance. Keeping it here (before business lookup)
  // would force a second DB round-trip just for coords. See the
  // "G3-Server + G4" block immediately after the ownership check.

  if (!peerAccountId || peerAccountId === session.account.id || !shopId) {
    redirect("/nex-native/cart?send_error=" + encodeURIComponent("Bad shop or peer"));
  }
  if (itemsRaw.length === 0) {
    redirect("/nex-native/cart?send_error=" + encodeURIComponent("Cart is empty"));
  }

  // Slice 0 · Owner-approved 2026-10-18 · server-side ownership
  // verification BEFORE any cart line is processed.
  //
  // Rules:
  //  (a) peerAccountId must identify a real nex_account row · otherwise
  //      peerConversationService would silently create a conversation
  //      with a dangling peer
  //  (b) shop_id must identify a real nex_business row AND that
  //      business must be owned by peerAccountId · prevents a malicious
  //      client from aiming a cart at a shop belonging to a different
  //      owner (ownership mismatch is a hard reject · NOT a silent drop)
  //
  // Honesty · a single neutral buyer-facing message for all failure
  // paths · we never disclose which identifier (peer or shop) failed
  // verification. Detailed diagnostics stay in server-side console
  // output for ops only.
  const SHOP_VERIFY_ERROR = encodeURIComponent(
    "This shop could not be verified. Please return to the shop and try again.",
  );
  let peerAccount: Awaited<ReturnType<typeof accountService.getAccountById>> | null = null;
  let targetBusiness: Awaited<ReturnType<typeof businessService.getBusinessById>> | null = null;
  try {
    peerAccount = await accountService.getAccountById(peerAccountId);
  } catch (e) {
    console.warn(
      "[cart-order] peer-account lookup failed",
      e instanceof Error ? e.message : e,
    );
    redirect("/nex-native/cart?send_error=" + SHOP_VERIFY_ERROR);
  }
  if (!peerAccount) {
    redirect("/nex-native/cart?send_error=" + SHOP_VERIFY_ERROR);
  }
  try {
    targetBusiness = await businessService.getBusinessById(shopId);
  } catch (e) {
    console.warn(
      "[cart-order] shop lookup failed",
      e instanceof Error ? e.message : e,
    );
    redirect("/nex-native/cart?send_error=" + SHOP_VERIFY_ERROR);
  }
  if (!targetBusiness || targetBusiness.owner_account_id !== peerAccountId) {
    redirect("/nex-native/cart?send_error=" + SHOP_VERIFY_ERROR);
  }

  // Lane F · Decision F-A sealed §16.19.7 · 2026-11-19 · the former
  // R4/R5 "G3-Server + G4 combined delivery distance + fare
  // authentication" block was single-model (rate-card only); the F-A
  // directive routes through `quoteLocalDelivery` when the cart is
  // per-ring and `estimateBikeFare` only when the cart is rate-card.
  // Classification needs the per-item `product.spec.__delivery.local.
  // radii`, which is only known after the item-verification loop has
  // fetched each product row. The validation is therefore DISPATCHED
  // AFTER the loop (search for "Lane F · per-cart delivery-quote
  // verification" below). Pre-loop we still parse + sanitise the
  // quote shape (done above); we also still refuse buyer coords that
  // are present but malformed (done above) so a hard-reject on
  // nonfinite lat/lng happens before we spend a DB roundtrip.

  // Slice 0 · Owner-approved 2026-10-18 · fail-closed server-side
  // price + ownership verification for EVERY item line, both product
  // AND menu_item kinds.
  //
  // Owner directive · if ANY line fails existence · ownership · or
  // authoritative price refresh, the ENTIRE cart submission is
  // rejected · never a partial-send with silent drops. The buyer sees
  // a single neutral actionable message · diagnostics stay server-side.
  //
  // Previously, products re-fetched price but fell open to the
  // client-supplied value on service error · menu_items trusted the
  // client payload entirely with no DB check. Both paths are now
  // fail-closed and reject the whole cart on failure.
  const ITEM_VERIFY_ERROR = encodeURIComponent(
    "Some items could not be verified. Please review your shop items and try again.",
  );
  const items: import("@/lib/nex-native/peer-message-service").NexPeerCartOrderItem[] = [];
  // Lane F · F-A · collect per-item delivery kind + radii in step with
  // `items` so the post-loop delivery-quote dispatch can classify the
  // cart shape without a second product fetch. `itemDeliveryKinds[i]`
  // pairs 1:1 with `items[i]`.
  const itemDeliveryKinds: CartItemDeliveryKind[] = [];
  const perItemRadii: (readonly LocalRadiusEntryT[])[] = [];
  let subtotal = 0;
  let firstImage: string | null = null;
  for (const raw of itemsRaw) {
    if (!raw || typeof raw !== "object") {
      // Malformed line in the client payload · not recoverable · reject.
      redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
    }
    const it = raw as Record<string, unknown>;
    const kind = String(it.kind ?? "product");
    // Compat 2026-11-15 · the sealed cart UI (_checkout-sheet.tsx) serialises
    // each item line with field `product_id`, but the fail-closed validator +
    // unit tests in __tests__/send-cart-order-slice-0.test.ts both key by
    // `id`. Historically this mismatch sent every real checkout down the
    // ITEM_VERIFY_ERROR branch with the honest "Some items could not be
    // verified" message. Accept BOTH names here so the reader is tolerant
    // to the field the UI writes AND the field the tests write · the
    // authoritative price lookup below still runs against the DB row.
    const id = String(it.id ?? it.product_id ?? "").trim();
    const name = String(it.name ?? "").trim().slice(0, 200);
    const quantity = Math.max(
      1,
      Math.min(999, Math.floor(Number(it.quantity ?? 1))),
    );
    if (!id || !name) {
      redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
    }

    // Price always starts at 0 · the authoritative lookup below sets
    // it · we never read it.price_pence from the client payload.
    let price = 0;
    // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
    // frozen tier snapshot hoisted to the loop body so it is readable
    // when we build the `items.push` record below. Stays null for menu
    // items and for products with no claimed / approved multi-buy tier.
    let frozenMultiBuy: {
      readonly tierQuantity: 1 | 3 | 10;
      readonly markupBps: number;
      readonly unitPricePence: number;
      readonly totalPricePence: number;
      readonly approvedAt: string;
    } | null = null;
    if (kind === "product") {
      let product;
      try {
        product = await productService.getProductById(id);
      } catch (e) {
        console.warn(
          "[cart-order] product lookup failed",
          id.slice(0, 8),
          e instanceof Error ? e.message : e,
        );
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      if (!product) {
        // Product no longer exists · unverifiable · reject.
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      if (product.business_id !== shopId) {
        // Cross-shop item · ownership mismatch · reject.
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      price = product.price_pence;

      // Lane F · F-A · classify this product's delivery kind from the
      // (continued below after the multi-buy verification block so the
      //  delivery classifier still runs when a multi-buy tier applies.)
      // ------------------------------------------------------------
      // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine
      // ------------------------------------------------------------
      // When the product has an APPROVED landed cost AND the client
      // sent a multi-buy claim, re-derive the authoritative tier
      // against that cost and:
      //   (a) REFUSE the submit if the claim mismatches the server-
      //       derived tier (TIER_MISMATCH · UNIT_PRICE_MISMATCH ·
      //       TOTAL_PRICE_MISMATCH · MARKUP_MISMATCH) · tampering
      //       detection is hard-reject at ITEM_VERIFY_ERROR.
      //   (b) OVERRIDE `price` with the verifier's authoritative
      //       unit price so the subtotal below and the order-line
      //       snapshot that leaves this loop both carry the agreed
      //       tier price · NOT the product's base `price_pence`.
      //   (c) Carry the FROZEN tier fields onto the item so the
      //       encrypted order plaintext preserves the agreed price.
      //
      // When landed cost is PROVISIONAL / absent AND the client
      // claimed a multi-buy tier we hard-reject · a client must not
      // be able to invent a tier price for a product whose cost the
      // owner has not sealed yet.
      //
      // When neither side mentions multi-buy (menu items + legacy
      // flat-price products) this block is a NO-OP · the loop falls
      // through unchanged.
      const claimsMultiBuy =
        it.multi_buy_tier_quantity !== undefined ||
        it.multi_buy_unit_price_pence !== undefined ||
        it.multi_buy_total_price_pence !== undefined ||
        it.multi_buy_markup_bps !== undefined ||
        it.multi_buy_status !== undefined;
      if (claimsMultiBuy) {
        const landed = parseLandedCost(product.spec ?? null);
        const approvedUnitCostPence =
          landed.isProvisional === false &&
          typeof landed.landedUnitCostPence === "number" &&
          landed.landedUnitCostPence > 0
            ? landed.landedUnitCostPence
            : null;
        const narrowPositiveInt = (x: unknown): number | undefined => {
          if (typeof x !== "number") return undefined;
          if (!Number.isFinite(x)) return undefined;
          if (!Number.isInteger(x)) return undefined;
          if (x <= 0) return undefined;
          return x;
        };
        const narrowTierQuantity = (
          x: unknown,
        ): 1 | 3 | 10 | undefined => {
          if (x === 1 || x === 3 || x === 10) return x;
          return undefined;
        };
        const verified = verifyMultiBuyLine(
          approvedUnitCostPence,
          {
            quantity,
            tierQuantity: narrowTierQuantity(it.multi_buy_tier_quantity),
            markupBps: narrowPositiveInt(it.multi_buy_markup_bps),
            unitPricePence: narrowPositiveInt(it.multi_buy_unit_price_pence),
            totalPricePence: narrowPositiveInt(
              it.multi_buy_total_price_pence,
            ),
          },
          new Date(),
        );
        if (!verified.ok) {
          // Any failure (COST_PENDING · INVALID_QUANTITY · TIER_MISMATCH
          // · *_MISMATCH · NO_TIER_FOR_QUANTITY) refuses the submit.
          // A COST_PENDING refusal for a client that claimed a tier
          // price without the owner having sealed the cost is the
          // intended defence · prevents a tampered client inventing
          // a Buy-N price before the owner approved the cost.
          console.warn(
            "[cart-order] multi-buy verification failed",
            id.slice(0, 8),
            verified.reason,
          );
          redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
        }
        // Verifier returned authoritative tier · use its numbers.
        // `approvedAt` is captured HERE (server submit time) rather
        // than the compute-time timestamp on the quote · this is the
        // instant the owner's shop locked the agreed price for THIS
        // order, which is what the order record needs for audit.
        price = verified.unitPricePence;
        frozenMultiBuy = {
          tierQuantity: verified.authoritativeTier.quantity,
          markupBps: verified.authoritativeTier.markupBps,
          unitPricePence: verified.unitPricePence,
          totalPricePence: verified.totalPricePence,
          approvedAt: new Date().toISOString(),
        };
      }

      // Lane F · F-A · classify this product's delivery kind from the
      // sealed `spec.__delivery.local.radii` shape. Non-empty radii →
      // per_ring; empty/absent/malformed → rate_card (same posture as
      // the editor and `quoteLocalDelivery`'s own schema validation).
      itemDeliveryKinds.push(classifyCartItemDelivery("product", product.spec));
      perItemRadii.push(extractCartItemRadii("product", product.spec));

      // 2026-11-18 · R4 G7 · export-destination multi-unit refusal.
      //
      // The sealed `delivery.export` row shape has no per-item rule
      // (one price per destination country · no quantity multiplier).
      // The pure library `isExportQuoteValidForQuantity` returns false
      // for quantity ≥ 2 · the honest behaviour is to refuse at the
      // cart boundary and ask the buyer to request a quote. This
      // defence is server-side only · the buyer-side UI guard is a
      // separate follow-up (noted in delivery handback §15 G7).
      if (
        quantity >= 2 &&
        deliveryAddress &&
        deliveryAddress.country.trim().length > 0
      ) {
        const { extractDelivery } = await import(
          "@/lib/nex-native/catalogue/delivery-spec"
        );
        const d = extractDelivery(product.spec);
        if (d && Array.isArray(d.export) && d.export.length > 0) {
          const destIso = deliveryAddress.country.trim().toUpperCase();
          const exportsIso = new Set(
            d.export
              .map((e) => e.iso.trim().toUpperCase())
              .filter((iso) => /^[A-Z]{2}$/.test(iso)),
          );
          const isTwoLetter = /^[A-Z]{2}$/.test(destIso);
          if (isTwoLetter && exportsIso.has(destIso)) {
            redirect(
              "/nex-native/cart?send_error=" +
                encodeURIComponent(
                  "International shipping is one unit at a time · message the seller to request a quote for larger orders",
                ),
            );
          }
        }
      }
    } else if (kind === "menu_item") {
      let menuItem;
      try {
        menuItem = await menuService.getMenuItemById(id);
      } catch (e) {
        console.warn(
          "[cart-order] menu_item lookup failed",
          id.slice(0, 8),
          e instanceof Error ? e.message : e,
        );
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      if (!menuItem) {
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      if (menuItem.business_id !== shopId) {
        redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
      }
      price = menuItem.price_pence;

      // Lane F · F-A · menu items have no per-item per-ring config in
      // the schema → always rate_card. A cart that mixes a per-ring
      // product with a menu_item resolves to "mixed" and is rejected
      // at the post-loop dispatch.
      itemDeliveryKinds.push("rate_card");
      perItemRadii.push([]);
    } else {
      // Unknown kind · future cross-category kinds (service ·
      // accommodation) land in Slice 6+ · for Slice 0 we reject any
      // kind we don't yet authoritatively re-price.
      redirect("/nex-native/cart?send_error=" + ITEM_VERIFY_ERROR);
    }

    const variantsRaw = Array.isArray(it.variants) ? it.variants : [];
    const variants = variantsRaw
      .map((v) => String(v).trim())
      .filter((v) => v.length > 0)
      .slice(0, 6);
    // Bridge 23c-3 · perks flow onto the cart-line snapshot · known
    // tokens only (bogo · free_drink · free_rice · free_fries ·
    // free_delivery · other) · unknown values dropped for safety.
    const allowedPerks = new Set([
      "bogo",
      "free_drink",
      "free_rice",
      "free_fries",
      "free_delivery",
      "other",
    ]);
    const perksRaw = Array.isArray(it.perks) ? it.perks : [];
    const perks = perksRaw
      .map((v) => String(v).trim().toLowerCase())
      .filter((v) => allowedPerks.has(v))
      .slice(0, 6);
    const perksNoteRaw = String(it.perks_note ?? "").trim();
    const perksNote =
      perksNoteRaw.length > 0 ? perksNoteRaw.slice(0, 200) : null;
    const noteRaw = String(it.note ?? "").trim();
    const note = noteRaw.length > 0 ? noteRaw.slice(0, 400) : null;
    const imageUrl =
      typeof it.image_url === "string" && it.image_url.length > 0
        ? it.image_url
        : null;
    if (!firstImage && imageUrl) firstImage = imageUrl;

    items.push({
      kind: kind === "menu_item" ? "menu_item" : "product",
      id,
      name,
      price_pence: price,
      currency,
      quantity,
      variants,
      perks,
      perks_note: perksNote,
      note,
      image_url: imageUrl,
      // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine
      // · thread the SERVER-VERIFIED tier snapshot through to the
      // order record. Values came from `verifyMultiBuyLine` above ·
      // never from the client's claim. Spread-only when a tier was
      // resolved · menu items + flat-price products leave these
      // fields absent so the legacy shape is preserved.
      ...(frozenMultiBuy
        ? {
            multi_buy_tier_quantity: frozenMultiBuy.tierQuantity,
            multi_buy_markup_bps: frozenMultiBuy.markupBps,
            multi_buy_unit_price_pence: frozenMultiBuy.unitPricePence,
            multi_buy_total_price_pence: frozenMultiBuy.totalPricePence,
            multi_buy_approved_at: frozenMultiBuy.approvedAt,
            multi_buy_status: "READY" as const,
          }
        : {}),
    });
    subtotal += price * quantity;
  }
  if (items.length === 0) {
    redirect("/nex-native/cart?send_error=" + encodeURIComponent("No valid items"));
  }

  // Lane F · per-cart delivery-quote verification · Decision F-A
  // sealed §16.19.7 (2026-11-18) · wired 2026-11-19.
  //
  //   per_ring cart  → quoteLocalDelivery + isSubmittedLocalQuoteAuthentic
  //                    against the UNIONED radii across items (tightest
  //                    price per ring, max of per-item largest rings).
  //                    Seller coords and buyer coords are BOTH required.
  //                    Missing seller coords → "Delivery is not
  //                    configured for this shop". Missing buyer coords →
  //                    "pin your address".
  //   rate_card cart → the pre-F-A estimateBikeFare (R4/R5 G3-Server +
  //                    G4) authentication, now relocated here so it
  //                    runs after per-item verification. Buyer coords
  //                    absent → refuse safely per owner R5 directive.
  //   mixed cart     → reject at the boundary. Owner-exact §16.19.7:
  //                    "Do not guess missing delivery data, change
  //                    pricing policy silently or conflate retail with
  //                    wholesale".
  //   empty cart     → unreachable (upstream "No valid items" guard).
  //
  // Distance: STRAIGHT-LINE haversine · NOT road-measured · browser-
  // reported buyer coords are NOT independently verified by a trusted
  // geocoder. No new coordinate acquisition happens here; the server
  // never contacts an external geocoder or map provider.
  //
  // Free + unknown quote kinds pass through untouched. Pickup (no
  // `delivery_quote` object at all) is unaffected because the branch
  // only runs when `deliveryQuote.kind === "estimate"`.
  if (deliveryQuote && deliveryQuote.kind === "estimate") {
    const claimedKm = deliveryQuote.distance_km;
    const claimedFare = deliveryQuote.fare_pence;
    // Both fields must be finite numbers after the pre-loop sanitise,
    // otherwise the estimate had nothing to authenticate (fare was
    // dropped at parse time) and we leave the snapshot as-is.
    if (typeof claimedKm === "number" && typeof claimedFare === "number") {
      const cartShape = classifyCartDeliveryShape(itemDeliveryKinds);
      if (cartShape === "mixed") {
        redirect(
          "/nex-native/cart?send_error=" +
            encodeURIComponent(
              "Delivery mix not supported · split order or switch to pickup",
            ),
        );
      }

      // Seller coords are required for BOTH paths (straight-line
      // haversine needs them). Refuse fail-closed when they're absent
      // instead of silently trusting the client's km.
      const sellerLat = targetBusiness.location_lat;
      const sellerLng = targetBusiness.location_lng;
      if (
        sellerLat === null ||
        sellerLng === null ||
        typeof sellerLat !== "number" ||
        typeof sellerLng !== "number" ||
        !Number.isFinite(sellerLat) ||
        !Number.isFinite(sellerLng)
      ) {
        redirect(
          "/nex-native/cart?send_error=" +
            encodeURIComponent(
              "Delivery is not configured for this shop · please try pickup or contact the seller",
            ),
        );
      }

      // Buyer coords are required for BOTH paths after the R5 owner
      // directive. Legacy carts that never pinned a destination see
      // the honest refusal rather than a silent, unverifiable trust
      // path. No geocoder is contacted.
      if (parsedBuyerLat === null || parsedBuyerLng === null) {
        redirect(
          "/nex-native/cart?send_error=" +
            encodeURIComponent(
              "Delivery distance can't be verified without a pinned destination · please pin your address on the map or choose pickup",
            ),
        );
      }

      if (cartShape === "per_ring") {
        // Per-ring branch · F-A primary. Union the radii across items,
        // keep the tightest price per ring, then run the pure resolver.
        const unionedRadii = unionPerRingRadii(perItemRadii);
        if (unionedRadii.length === 0) {
          // Defensive: classifier said per_ring but union collapsed to
          // empty (malformed rows across items). Refuse rather than
          // fall back to rate-card silently — that would be the
          // "silently change pricing policy" posture the owner banned.
          redirect(
            "/nex-native/cart?send_error=" +
              encodeURIComponent(
                "Delivery is not configured for this shop · please try pickup or contact the seller",
              ),
          );
        }

        const authoritative = quoteLocalDelivery({
          radii: unionedRadii,
          origin: { lat: sellerLat as number, lng: sellerLng as number },
          destination: {
            lat: parsedBuyerLat as number,
            lng: parsedBuyerLng as number,
          },
        });

        if (!authoritative.ok) {
          // The resolver has three structured refusal reasons at this
          // point: out_of_range, missing_origin, missing_destination,
          // no_rings_configured. origin + destination + rings were
          // validated above, so in practice only out_of_range can
          // reach this branch — but we refuse honestly for each.
          if (authoritative.reason === "out_of_range") {
            redirect(
              "/nex-native/cart?send_error=" +
                encodeURIComponent(
                  "Delivery address is outside the shop's delivery range · please choose pickup or a nearer address",
                ),
            );
          }
          redirect(
            "/nex-native/cart?send_error=" +
              encodeURIComponent(
                "Delivery is not configured for this shop · please try pickup or contact the seller",
              ),
          );
        }

        // Compare submitted fare + distance against the authoritative
        // resolver output. `isSubmittedLocalQuoteAuthentic` enforces
        // currency + fare match + integer-km truncation match.
        const submittedOk = isSubmittedLocalQuoteAuthentic(
          {
            fareMinor: claimedFare,
            currency:
              typeof deliveryQuote.currency === "string"
                ? deliveryQuote.currency
                : "IDR",
            distanceKm: claimedKm,
          },
          authoritative,
        );
        if (!submittedOk) {
          redirect(
            "/nex-native/cart?send_error=" +
              encodeURIComponent(
                "Delivery fare does not match this shop's rate card · please refresh the quote",
              ),
          );
        }
      } else {
        // Rate-card branch · relocated from the pre-loop block so the
        // classifier can run first. Logic unchanged: haversine against
        // seller+buyer coords within ±0.6 km, then estimateBikeFare on
        // the authoritative km must equal the claimed fare.
        const { estimateBikeFare, haversineKm } = await import(
          "@/lib/nex-native/bike-delivery-service"
        );
        const authoritativeKm = haversineKm(
          sellerLat as number,
          sellerLng as number,
          parsedBuyerLat as number,
          parsedBuyerLng as number,
        );
        const G3_TOLERANCE_KM = 0.6;
        if (Math.abs(authoritativeKm - claimedKm) > G3_TOLERANCE_KM) {
          redirect(
            "/nex-native/cart?send_error=" +
              encodeURIComponent(
                "Delivery distance disputed · please refresh the quote",
              ),
          );
        }
        const authoritativeFare = estimateBikeFare(authoritativeKm);
        if (authoritativeFare.fare_pence !== claimedFare) {
          redirect(
            "/nex-native/cart?send_error=" +
              encodeURIComponent(
                "Delivery fare does not match rate card · please refresh",
              ),
          );
        }
      }
    }
  }

  // Bridge 49b-final · NEX Direct Price · resolve buyer's tier +
  // best-applicable share grant + max cap · write result into the
  // cart snapshot so the seller sees the exact discount the buyer
  // saw at send time. Non-fatal · discount resolution failure
  // never blocks the send.
  const ladderSvc = await import("@/lib/nex-native/ladder-service");
  let directPrice: NonNullable<
    import("@/lib/nex-native/peer-message-service").NexPeerCartOrderSnapshot["direct_price"]
  > | null = null;
  let grantIdToConsume: string | null = null;
  try {
    const applied = await ladderSvc.resolveAppliedDiscountForBuyer(
      session.account.id,
      shopId,
    );
    if (applied.appliedPct > 0) {
      const savingPence = Math.round((subtotal * applied.appliedPct) / 100);
      directPrice = {
        tier_pct: applied.tierPct,
        share_pct: applied.sharePct,
        applied_pct: applied.appliedPct,
        capped_at_max: applied.cappedAtMax,
        saving_pence: savingPence,
        total_after_discount_pence: subtotal - savingPence,
      };
      grantIdToConsume = applied.grantIdConsumed;
    }
  } catch (e) {
    console.warn(
      "[nex-direct-price] cart discount resolution failed for shop",
      shopId.slice(0, 8),
      e instanceof Error ? e.message : e,
    );
  }

  // #14 deterministic link · sealed 2026-11-15 · owner-authorised
  // existing-JSON-metadata approach. Mint the ORDER identifier UPSTREAM
  // of the peer-message insert so a future createOrder() call can carry
  // the exact same UUID through. The reader in
  // manage/orders/[orderId]/page.tsx uses this as Tier 0 (exact match)
  // and only falls back to the heuristic tiers for legacy messages
  // without `attachment_meta.cart.order_id`.
  //
  // Scope: this UUID lives INSIDE the already-authorised cart JSON.
  // No schema change. No DDL. No historical backfill.
  //
  // Lane E · prompt-7 round 11 · 2026-11-19 · cross-retry linkage fix.
  // Previously `crypto.randomUUID()` minted a fresh UUID per request.
  // If request X minted A and succeeded on sendPeerMessage but failed
  // on createOrder, then buyer retry Y minted B, sendPeerMessage
  // dedup via `send_intent_id` would return X's message (with
  // attachment_meta.cart.order_id = A), while Y's createOrder would
  // succeed with id = B → the cart snapshot references nonexistent
  // order id A while the actual order row has id B. Deriving
  // futureOrderId from sendIntentId when the client supplied a valid
  // UUID makes the id deterministic across retries: both X and Y now
  // mint the SAME id, so attachment_meta.cart.order_id always points
  // at the canonical order row (or the id that createOrder's
  // idempotency_key path converges on). sendIntentId already passed
  // the UUID_SHAPE validation at this action's entry, so it is a
  // valid UUID when non-null. Legacy clients that never send
  // send_intent_id still get a fresh random UUID (pre-fix behaviour).
  const futureOrderId: string = sendIntentId ?? crypto.randomUUID();
  const snapshot: import("@/lib/nex-native/peer-message-service").NexPeerCartOrderSnapshot = {
    shop_id: shopId,
    shop_slug: shopSlug,
    shop_display_name: shopDisplayName || "shop",
    items,
    buyer_notes: buyerNotes,
    subtotal_pence: subtotal,
    currency,
    item_count: items.reduce((n, it) => n + it.quantity, 0),
    delivery_address: addressComplete ? deliveryAddress : null,
    delivery_quote: deliveryQuote,
    direct_price: directPrice,
    order_id: futureOrderId,
  };

  // Body renders in plain-text clients that don't know cart_order.
  const bodyLines: string[] = [
    `🛒 New order · ${shopDisplayName}`,
    ...items.map((it) => {
      const perkLabels: Record<string, string> = {
        bogo: "🎁 BOGO",
        free_drink: "🥤 Free drink",
        free_rice: "🍚 Free rice",
        free_fries: "🍟 Free fries",
        free_delivery: "🚚 Free delivery",
        other: "✨ Perk",
      };
      const perkText = (it.perks ?? [])
        .map((p) =>
          p === "other" && it.perks_note ? `✨ ${it.perks_note}` : perkLabels[p] ?? p,
        )
        .join(" · ");
      return `· ${it.quantity}× ${it.name}${
        it.variants.length > 0 ? ` (${it.variants.join(" · ")})` : ""
      }${perkText ? ` [${perkText}]` : ""}${it.note ? ` — ${it.note}` : ""}`;
    }),
  ];
  if (buyerNotes) {
    bodyLines.push("");
    bodyLines.push(`Note from buyer: ${buyerNotes}`);
  }
  if (addressComplete && deliveryAddress) {
    bodyLines.push("");
    bodyLines.push("📦 Deliver to:");
    bodyLines.push(deliveryAddress.recipient_name);
    if (deliveryAddress.phone) bodyLines.push(`☎ ${deliveryAddress.phone}`);
    bodyLines.push(deliveryAddress.street);
    if (deliveryAddress.street_2) bodyLines.push(deliveryAddress.street_2);
    const cityLine = [
      deliveryAddress.city,
      deliveryAddress.region,
      deliveryAddress.postal_code,
    ]
      .filter(Boolean)
      .join(", ");
    if (cityLine) bodyLines.push(cityLine);
    if (deliveryAddress.country) bodyLines.push(deliveryAddress.country);
    if (deliveryAddress.notes) {
      bodyLines.push(`Delivery note: ${deliveryAddress.notes}`);
    }
  }
  if (deliveryQuote) {
    bodyLines.push("");
    if (deliveryQuote.kind === "free") {
      // Slice 0.6b Fix B · Owner-approved 2026-10-18 · honest copy ·
      // the free-delivery claim is buyer-supplied and NOT verified
      // against any shop-side offer record. Present it as a
      // buyer-claim with "confirm in chat" guidance, never as a
      // shop-verified FREE badge.
      bodyLines.push(
        `🚚 Buyer says delivery is free${
          deliveryQuote.free_reason
            ? ` (${deliveryQuote.free_reason})`
            : ""
        } · confirm in chat`,
      );
    } else if (
      deliveryQuote.kind === "estimate" &&
      typeof deliveryQuote.fare_pence === "number"
    ) {
      bodyLines.push(
        `🚚 Bike-delivery estimate · ${formatCartPrice(
          deliveryQuote.fare_pence,
          "IDR",
        )}${
          typeof deliveryQuote.distance_km === "number"
            ? ` · ${deliveryQuote.distance_km.toFixed(1)} km`
            : ""
        }${
          typeof deliveryQuote.eta_minutes === "number"
            ? ` · ~${deliveryQuote.eta_minutes} min`
            : ""
        }`,
      );
    } else {
      bodyLines.push("🚚 Delivery · confirm in chat");
    }
  }
  bodyLines.push("");
  bodyLines.push(
    `Subtotal · ${formatCartPrice(subtotal, currency)} · ${snapshot.item_count} item${
      snapshot.item_count === 1 ? "" : "s"
    }`,
  );
  // Bridge 49b-final · surface the applied Direct Price so the
  // seller sees exactly what discount was granted to this buyer.
  if (directPrice) {
    const parts: string[] = [];
    if (directPrice.tier_pct > 0) parts.push(`loyalty −${directPrice.tier_pct}%`);
    if (directPrice.share_pct > 0) parts.push(`share −${directPrice.share_pct}%`);
    const suffix = directPrice.capped_at_max ? ` · capped at max` : "";
    bodyLines.push(
      `🎯 NEX Direct · ${parts.join(" · ")}${suffix} = −${
        directPrice.applied_pct
      }% · saves ${formatCartPrice(directPrice.saving_pence, currency)}`,
    );
    bodyLines.push(
      `Total after discount · ${formatCartPrice(
        directPrice.total_after_discount_pence,
        currency,
      )}`,
    );
  }
  const body = bodyLines.join("\n");

  // Slice 0.75 · Owner-approved 2026-10-18 · sender-aware conversation
  // creation so a recipient's `who_can_message = 'contacts'` preference
  // is enforced when the pair has no prior conversation. Existing
  // conversations bypass the gate · documented NEX policy sealed in
  // peer-conversation-service.getOrCreatePeerConversationAsSender
  // (lines 142-173) · users who have chatted before keep seeing each
  // other even if preferences change later.
  //
  // Fail-closed · any error (recipient_contacts_only · unexpected
  // service error) rejects the send without creating a cart message.
  // Buyer-facing copy is deliberately neutral and does NOT instruct
  // the buyer to "add the shop as a contact" · unlocking a
  // contacts-only recipient requires the shop owner to accept a
  // friend edge (chat-preferences-service.areContacts semantics) · a
  // one-sided action the buyer cannot guarantee. Actionable guidance:
  // reach the shop another way (phone · in-person · their published
  // channels).
  const CONTACTS_ONLY_ERROR = encodeURIComponent(
    "This shop isn't accepting cart orders from new senders right now. Please reach the shop another way to place this order.",
  );
  const CONVERSATION_ERROR = encodeURIComponent(
    "This order could not be sent. Please try again shortly.",
  );
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation =
      await peerConversationService.getOrCreatePeerConversationAsSender(
        session.account.id,
        peerAccountId,
      );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Re-throw NEXT_REDIRECT so nested redirects (none today, but safe)
    // propagate instead of being swallowed as a conversation error.
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    if (msg.includes("recipient_contacts_only")) {
      redirect("/nex-native/cart?send_error=" + CONTACTS_ONLY_ERROR);
    }
    console.warn(
      "[cart-order] conversation creation failed",
      e instanceof Error ? e.message : e,
    );
    redirect("/nex-native/cart?send_error=" + CONVERSATION_ERROR);
  }

  // §16.13 / §16.27 atomicity wire · Item #5 · 2026-11-20.
  // When `NEX_CART_ORDER_TX=1` and the sandbox RPC is reachable, route
  // the cart peer-message + representative-product nex_order insert
  // through `nex_create_cart_order_tx` so both land atomically. On ANY
  // RPC error (including `rpc_unavailable` when the DB has not yet
  // been migrated) we log and fall through to the legacy direct-write
  // path below · the legacy path's behaviour is byte-for-byte
  // preserved and remains the shipped default until flag flip.
  const useAtomicCartOrderTx = process.env.NEX_CART_ORDER_TX === "1";
  let atomicTxHandled = false;
  let atomicTxCreatedOrderId: string | null = null;

  if (useAtomicCartOrderTx) {
    const selfSupabaseUserId = session.supabaseUserId;
    if (selfSupabaseUserId) {
      const primaryProductItemForTx = items.find(
        (it) => it.kind === "product",
      );
      try {
        // The candidate wrapper's `AdminLike` shape asks only for
        // `.rpc(name, params)` returning `{ data, error }`. The real
        // SupabaseClient's rpc has richer overloads · we narrow via
        // an unknown cast at the callsite instead of broadening the
        // wrapper's reviewable interface. The wrapper is quarantined
        // under `src/lib/nex-native/calls/` and used only here · this
        // cast lives WITH the caller that chose that narrowing.
        const txResult = await createCartOrderTransactionalCandidate(
          nexSupabaseAdmin as unknown as Parameters<
            typeof createCartOrderTransactionalCandidate
          >[0],
          {
            selfSupabaseUserId,
            senderAccountId: session.account.id,
            conversationId: conversation.id,
            messageBody: body,
            attachmentMeta: { cart: snapshot },
            sendIntentId: sendIntentId ?? null,
            orderId: futureOrderId,
            primaryProductId: primaryProductItemForTx?.id ?? null,
            idempotencyKey: sendIntentId ?? null,
            customerNote:
              typeof buyerNotes === "string" && buyerNotes.trim().length > 0
                ? buyerNotes.trim().slice(0, 500)
                : null,
          },
        );
        if (txResult.ok) {
          atomicTxHandled = true;
          atomicTxCreatedOrderId = txResult.orderId ?? null;
        } else {
          console.warn(
            "[cart-order #5 wire] atomic RPC refused · falling back to legacy direct-write path",
            txResult.error,
          );
        }
      } catch (rpcErr) {
        console.warn(
          "[cart-order #5 wire] atomic RPC threw · falling back to legacy direct-write path",
          rpcErr instanceof Error ? rpcErr.message : rpcErr,
        );
      }
    } else {
      console.warn(
        "[cart-order #5 wire] NEX_CART_ORDER_TX=1 but session.supabaseUserId missing · falling back to legacy direct-write path",
      );
    }
  }

  if (!atomicTxHandled) {
    // P3-completion Phase 2 · 2026-11-23 · typed refusal → cart_error banner.
    // When the plaintext-freeze is on, the service throws PlaintextFrozenError.
    // Surface that as a user-visible query param rather than a generic 500.
    try {
      await peerMessageService.sendPeerMessage({
        conversation_id: conversation.id,
        sender_account_id: session.account.id,
        body,
        // D2 fix · sealed 2026-11-15 · cart orders live ENTIRELY inside
        // attachment_meta.cart. We MUST NOT stamp attachment_type='cart_order'
        // because the sealed DB CHECK (nex_peer_message_attachment_type_check)
        // only permits 'image'|'video'|'audio'|'call_invite' (plus other
        // document/sticker/etc per later migrations · still never 'cart_order').
        // Writing 'cart_order' here used to fail the insert outright when the
        // lead item carried an image (CHECK violation) and silently dropped
        // the snapshot off the seller's reader when it did not (both-or-neither
        // pair check kept the row but downstream readers filtered on
        // attachment_type='cart_order' and missed it). The snapshot already
        // carries every item's image_url inside items[] · the bubble renderer
        // hydrates the card from attachment_meta.cart, never from
        // attachment_url. Readers now detect cart orders via attachment_meta
        // -> 'cart' IS NOT NULL (see seller-insight-service, order detail
        // page, peer chat page, portrait bloom shell).
        attachment_url: null,
        attachment_type: null,
        attachment_meta: { cart: snapshot },
        // Track C · owner-authorised 2026-10-20 · idempotency key.
        // Undefined when the client did not supply a valid UUID · the
        // service layer treats absent send_intent_id as "no idempotency
        // requested" and uses the original insert path.
        send_intent_id: sendIntentId,
      });
    } catch (e) {
      if (e instanceof peerMessageService.PlaintextFrozenError) {
        redirect(
          "/nex-native/cart?send_error=" +
            encodeURIComponent(
              "Cart orders are temporarily unavailable · encrypted checkout path not yet live",
            ),
        );
      }
      throw e;
    }

    // #14 real activation · sealed 2026-11-16 · owner-authorised fresh
    // word-trigger "Wire the cart snapshot order id into the actual
    // checkout creation path". Persist a deterministic nex_order row
    // keyed by the EXACT UUID already stamped into
    // attachment_meta.cart.order_id so the seller's manage/orders list
    // and the per-order detail page resolve the originating cart
    // snapshot via Tier 0 exact-UUID match (no heuristic fallback).
    //
    // Representative-product rule: the first `kind: "product"` item
    // supplies product_id · price_pence · currency for the nex_order
    // row's snapshot columns. The full item list + totals live in
    // attachment_meta.cart (already written) and are rendered from
    // there by the sealed order detail reader. For carts that contain
    // no `kind: "product"` items (pure menu_item / food) we skip the
    // insert · those flows continue to live entirely as peer-messages
    // (no nex_order row, same as before this change).
    //
    // Fail-soft: the cart peer-message is already persisted. An
    // order-row insert failure must not reverse the send. The user's
    // chat always reflects the sent cart. A missing nex_order row for
    // this cart means the seller sees it ONLY in chat (same pre-#14
    // behaviour) · never a false-success.
    const primaryProductItem = items.find((it) => it.kind === "product");
    if (primaryProductItem?.id) {
      try {
        const createdOrder = await orderService.createOrder({
          id: futureOrderId,
          customer_account_id: session.account.id,
          product_id: primaryProductItem.id,
          source_conversation_id: null,
          // Lane E · prompt-7 round 8 continuation · 2026-11-19. The
          // send_intent_id UUID already gates nex_peer_message against
          // double-tap via UNIQUE (sender_account_id, send_intent_id)
          // (Migration 102 Part C). Propagate it to nex_order as the
          // idempotency_key so a double-tap that races past the message
          // dedupe still converges on ONE order row instead of two.
          // Fail-soft: when the client did not supply a valid UUID (per
          // the UUID_SHAPE check above), sendIntentId is undefined and
          // we fall back to the pre-existing null behaviour — matching
          // the sendPeerMessage branch that treats absent send_intent_id
          // as "no idempotency requested" instead of throwing.
          idempotency_key: sendIntentId ?? null,
          customer_note:
            typeof buyerNotes === "string" && buyerNotes.trim().length > 0
              ? buyerNotes.trim().slice(0, 500)
              : null,
        });

        // Owner directive 2026-11-23 · seller push-notification is NO
        // LONGER fired at order-create time. A created order has not
        // been settled by Stripe/PayPal/manual-confirm yet · advertising
        // it as a sale on push would mislead the seller + would fire
        // on bank-detail share / "payment sent" taps that are not
        // settlement events. The seller push now fires from the Stripe
        // / PayPal webhook branches only, gated on a verified settled
        // status, with its own `seller_notified_paid` marker in
        // nex_order_event for idempotency. The cart message + order
        // row are still persisted here · the order is still visible in
        // /manage/orders (as unpaid) so the seller can triage it.
      } catch (e) {
        console.warn(
          "[cart-order #14] deterministic nex_order insert failed · cart message retained",
          e instanceof Error ? e.message : e,
        );
      }
    }
  }
  // Owner directive 2026-11-23 · the former `else if (atomicTxCreatedOrderId)`
  // branch that fired a seller push after the atomic-tx RPC success is
  // retired. Seller push now fires from the Stripe / PayPal webhook
  // only, after a verified settled payment (see the webhook routes +
  // `notifySellerPaidOrder`). The atomic-tx RPC still commits the
  // message + order atomically · that behaviour is unchanged.

  // Phase 1 · Slice 1D · emit cart_sent after a confirmed cart
  // delivery. Metadata carries aggregate shape (item_count,
  // subtotal_pence, currency) + conversation + idempotency key.
  // Explicitly NOT included: buyer_notes (private · may contain
  // personal context), delivery_address (PII · recipient_name /
  // phone / street), per-line product names / notes.
  //
  // Idempotency honesty: same limitation as the enquiry emissions
  // above · a double-tap on Send yields two signals even though
  // sendPeerMessage dedups the message. send_intent_id is passed
  // through so a future partial unique index on
  // (account_id, metadata->>'send_intent_id') can close the gap.
  try {
    await recordDiscoverySignal({
      accountId: session.account.id,
      signalType: "cart_sent",
      businessId: shopId,
      metadata: {
        source: "cart_order",
        conversation_id: conversation.id,
        item_count: snapshot.item_count,
        subtotal_pence: snapshot.subtotal_pence,
        currency: snapshot.currency,
        has_delivery_quote: !!snapshot.delivery_quote,
        has_direct_price: !!snapshot.direct_price,
        send_intent_id: sendIntentId ?? null,
      },
    });
  } catch {
    // Fail-open · signal failure must not corrupt a successful cart.
  }

  // Bridge 49b-final · consume the applied grant · one-shot mark so
  // it can't be re-applied on a follow-up cart send within the 48hr
  // window. Non-fatal · if the mark fails, the grant will still lapse
  // at expires_at.
  if (grantIdToConsume) {
    try {
      const shareSvc = await import("@/lib/nex-native/share-service");
      await shareSvc.markGrantConsumed(grantIdToConsume, session.account.id);
    } catch (e) {
      console.warn(
        "[nex-direct-price] grant consume failed for",
        grantIdToConsume.slice(0, 8),
        e instanceof Error ? e.message : e,
      );
    }
  }

  // Bridge 22c-3 · after a successful send, drop this shop's lines
  // from the server-side cart so the buyer's other devices don't
  // resurrect them. Delivery address stays saved for reuse.
  try {
    const existing = await cartService.getServerCart(session.account.id);
    const remaining = existing.items.filter((x) => x.shop_id !== shopId);
    await cartService.saveServerCart(
      session.account.id,
      remaining,
      existing.delivery_address,
    );
  } catch {
    // Non-blocking · the client's optimistic clear covers this device.
  }

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Cart order is a confirmed first commerce message
  // (peer message carrying the order snapshot).
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}?cart_sent=1`);
}

/** Bridge 22c-3 · Sync the signed-in buyer's cart to the server so
 *  it follows them across devices. Client calls this debounced on
 *  every localStorage write · payload is the entire cart + address
 *  snapshot. Signed-out buyers get a redirect to /sign-in (which the
 *  client short-circuits by only calling this when signed-in). */
export async function saveServerCartAction(
  formData: FormData,
): Promise<{ ok: true; updated_at: string } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const itemsRaw = String(formData.get("items") ?? "").trim();
  const addressRaw = String(formData.get("delivery_address") ?? "").trim();

  let items: NexCartItem[] = [];
  let address: NexDeliveryAddress = NEX_DELIVERY_ADDRESS_EMPTY;
  try {
    if (itemsRaw) {
      const parsed = JSON.parse(itemsRaw);
      if (Array.isArray(parsed)) items = parsed;
    }
    if (addressRaw) {
      const parsed = JSON.parse(addressRaw);
      if (parsed && typeof parsed === "object") {
        address = { ...NEX_DELIVERY_ADDRESS_EMPTY, ...parsed };
      }
    }
  } catch {
    return { ok: false, error: "invalid_payload" };
  }

  try {
    const saved = await cartService.saveServerCart(
      session.account.id,
      items,
      address,
    );
    return { ok: true, updated_at: saved.updated_at };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "save_failed",
    };
  }
}

/** Bridge 22c-3 · Wipe the buyer's server-side cart. Called after a
 *  successful cart send so remaining devices don't show phantom
 *  items · client mirrors by clearing localStorage on receipt of
 *  ok:true. */
export async function clearServerCartAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };
  try {
    await cartService.clearServerCart(session.account.id);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "clear_failed",
    };
  }
}

function formatCartPrice(pence: number, currency: string): string {
  const majors = Math.round(pence / 100);
  const withCommas = majors.toLocaleString();
  if (currency === "IDR") return `Rp ${withCommas}`;
  if (currency === "GBP") return `£${(pence / 100).toFixed(2)}`;
  if (currency === "USD") return `$${(pence / 100).toFixed(2)}`;
  return `${currency} ${withCommas}`;
}

/** Bridge 21 · update the seller's return policy. Owner-only.
 *  Server-side enforces Indonesian legal minimums · seller can't
 *  weaken below UU No 8/1999. */
export async function updateReturnPolicyAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage/shop?e=returns_forbidden&m=" +
        encodeURIComponent("You don't own this shop"),
    );
  }

  const asStr = (k: string) => String(formData.get(k) ?? "").trim();
  const asBool = (k: string) => asStr(k) === "on" || asStr(k) === "true";
  const asNum = (k: string) => {
    const n = Number.parseInt(asStr(k), 10);
    return Number.isFinite(n) ? n : 0;
  };
  const reasons = formData.getAll("accepts_reasons").map((v) => String(v));
  const nonReturnable = String(formData.get("non_returnable") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  try {
    await businessService.updateReturnPolicy(businessId, {
      accepts_returns: asBool("accepts_returns"),
      window_days: asNum("window_days"),
      refund_days: asNum("refund_days"),
      accepts_reasons:
        reasons as import("@/lib/nex-native/types").NexReturnReason[],
      shipping_paid_by: (asStr("shipping_paid_by") ||
        "buyer_unless_defective") as import("@/lib/nex-native/types").NexReturnShippingPaidBy,
      restocking_fee_percent: asNum("restocking_fee_percent"),
      non_returnable: nonReturnable,
      notes: asStr("notes") || null,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/manage/shop?e=returns_failed&m=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/manage/shop");
  revalidatePath(`/nex-native/${business.slug}/returns`);
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    "/nex-native/manage/shop?e=returns_ok&m=" +
      encodeURIComponent("Return policy saved · legal minimums enforced"),
  );
}

/** Bridge 20b · create a typed product variant. Owner-only. Reads
 *  attribute (size/colour/etc.), name (S/M/L/Red/etc.), optional
 *  price override (IDR), optional per-variant stock status. */
export async function createProductVariantAction(
  productId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      "/nex-native/manage?e=variant_failed&m=" +
        encodeURIComponent("Product not found"),
    );
  }
  const business = await businessService.getBusinessById(product.business_id);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage?e=variant_forbidden&m=" +
        encodeURIComponent("You don't own this product"),
    );
  }

  const attribute = String(formData.get("attribute") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const priceIdrRaw = String(formData.get("price_idr") ?? "").trim();
  const stockRaw = String(formData.get("stock_status") ?? "").trim() || null;

  if (!name || !attribute) {
    redirect(
      `/nex-native/manage/products/${productId}?e=variant_failed&m=` +
        encodeURIComponent("Attribute + name are required"),
    );
  }

  let pricePence: number | null = null;
  if (priceIdrRaw) {
    const n = Number.parseInt(priceIdrRaw, 10);
    if (Number.isFinite(n) && n >= 0) {
      pricePence = n * 100; // IDR → pence storage convention
    }
  }

  type Attr = import("@/lib/nex-native/types").NexVariantAttribute;
  type Stock = import("@/lib/nex-native/types").NexProductStockStatus | null;
  try {
    await productService.createVariant({
      product_id: productId,
      name,
      attribute: attribute as Attr,
      price_pence: pricePence,
      stock_status: stockRaw as Stock,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      `/nex-native/manage/products/${productId}?e=variant_failed&m=` +
        encodeURIComponent(msg),
    );
  }

  revalidatePath(`/nex-native/manage/products/${productId}`);
  revalidatePath(`/nex-native/${business.slug}/${productId}`);
  redirect(
    `/nex-native/manage/products/${productId}?e=variant_ok&m=` +
      encodeURIComponent(`${name} added`),
  );
}

/** Bridge 20b · delete a variant. Owner-only. */
export async function deleteProductVariantAction(
  variantId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  const productId = String(formData.get("product_id") ?? "").trim();
  if (!productId) redirect("/nex-native/manage");

  const product = await productService.getProductById(productId);
  if (!product) redirect("/nex-native/manage");
  const business = await businessService.getBusinessById(product.business_id);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      `/nex-native/manage/products/${productId}?e=variant_forbidden&m=` +
        encodeURIComponent("You don't own this product"),
    );
  }

  try {
    await productService.deleteVariant(variantId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      `/nex-native/manage/products/${productId}?e=variant_failed&m=` +
        encodeURIComponent(msg),
    );
  }

  revalidatePath(`/nex-native/manage/products/${productId}`);
  revalidatePath(`/nex-native/${business.slug}/${productId}`);
  redirect(
    `/nex-native/manage/products/${productId}?e=variant_ok&m=` +
      encodeURIComponent("Variant deleted"),
  );
}

/** Bridge 20 · update the Specifications JSONB on a product. Owner-
 *  only. Reads a curated set of fields from FormData, coerces to
 *  the NexProductSpec shape, and calls the service. Empty strings
 *  and empty arrays are dropped by the service normaliser so the
 *  JSONB stays lean. */
export async function updateProductSpecAction(
  productId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      "/nex-native/manage?e=product_not_found&m=" +
        encodeURIComponent("Product not found"),
    );
  }
  const business = await businessService.getBusinessById(product.business_id);
  if (!business || business.owner_account_id !== session.account.id) {
    redirect(
      "/nex-native/manage?e=spec_forbidden&m=" +
        encodeURIComponent("You don't own this product"),
    );
  }

  const asStr = (key: string) => String(formData.get(key) ?? "").trim();
  const asList = (key: string) =>
    asStr(key)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  const asNum = (key: string): number | undefined => {
    const raw = asStr(key);
    if (!raw) return undefined;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : undefined;
  };

  const spec: import("@/lib/nex-native/types").NexProductSpec = {
    condition: (asStr("condition") ||
      undefined) as import("@/lib/nex-native/types").NexProductSpec["condition"],
    origin: asStr("origin") || undefined,
    brand: asStr("brand") || undefined,
    model: asStr("model") || undefined,
    authenticity: (asStr("authenticity") ||
      undefined) as import("@/lib/nex-native/types").NexProductSpec["authenticity"],
    materials: asList("materials"),
    dimensions: {
      w: asNum("dim_w"),
      h: asNum("dim_h"),
      d: asNum("dim_d"),
      unit: (asStr("dim_unit") ||
        "mm") as NonNullable<
        import("@/lib/nex-native/types").NexProductSpec["dimensions"]
      >["unit"],
    },
    weight: {
      value: asNum("weight_value"),
      unit: (asStr("weight_unit") ||
        "g") as NonNullable<
        import("@/lib/nex-native/types").NexProductSpec["weight"]
      >["unit"],
    },
    included: asList("included"),
    warranty: asStr("warranty") || undefined,
    certifications: asList("certifications"),
    age_rating: asStr("age_rating") || undefined,
    year_produced: asNum("year_produced"),
    care_instructions: asStr("care_instructions") || undefined,
    duration: asStr("duration") || undefined,
    service_location: (asStr("service_location") ||
      undefined) as import("@/lib/nex-native/types").NexProductSpec["service_location"],
    advance_booking: asStr("advance_booking") || undefined,
    age_range: asStr("age_range") || undefined,
    hs_code: asStr("hs_code") || undefined,
    export_markets: asList("export_markets"),
    factory_location: asStr("factory_location") || undefined,
    production_capacity: asStr("production_capacity") || undefined,
    lead_time: asStr("lead_time") || undefined,
  };

  try {
    await productService.updateProductSpec(productId, spec);
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      `/nex-native/manage/products/${productId}?e=spec_failed&m=` +
        encodeURIComponent(msg),
    );
  }

  revalidatePath(`/nex-native/manage/products/${productId}`);
  revalidatePath(`/nex-native/${business.slug}/${productId}`);
  revalidatePath(`/nex-native/${business.slug}`);
  redirect(
    `/nex-native/manage/products/${productId}?e=spec_ok&m=` +
      encodeURIComponent("Specifications saved"),
  );
}

/** Bridge 18 · toggle a like on a product. The hidden `intent`
 *  field tells us whether to add or remove · caller can also just
 *  omit it and the action flips whatever the current state is. */
export async function toggleLikeProductAction(
  productId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (!productId) redirect("/nex-native/liked");

  const backHref =
    String(formData.get("back") ?? "").trim() || "/nex-native/liked";
  const safeBack = backHref.startsWith("/nex-native/")
    ? backHref
    : "/nex-native/liked";
  const intent = String(formData.get("intent") ?? "").trim();

  try {
    if (intent === "unlike") {
      await likedProductService.unlikeProduct(session.account.id, productId);
    } else if (intent === "like") {
      await likedProductService.likeProduct(session.account.id, productId);
    } else {
      // No explicit intent · flip the state.
      const liked = await likedProductService.isLikedByViewer(
        session.account.id,
        productId,
      );
      if (liked) {
        await likedProductService.unlikeProduct(session.account.id, productId);
      } else {
        await likedProductService.likeProduct(session.account.id, productId);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "like_error=" +
        encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/liked");
  revalidatePath(safeBack);
  redirect(safeBack);
}

/** Bridge 18 · bulk-delete liked rows by id · consumes the checked
 *  boxes on /nex-native/liked. */
export async function bulkDeleteLikedProductsAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const ids = formData
    .getAll("liked_id")
    .map((v) => String(v).trim())
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));

  if (ids.length === 0) {
    redirect(
      "/nex-native/liked?bulk_error=" +
        encodeURIComponent("Pick at least one item"),
    );
  }

  try {
    await likedProductService.deleteLikedRowsByIds(session.account.id, ids);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirect(
      "/nex-native/liked?bulk_error=" + encodeURIComponent(msg),
    );
  }

  revalidatePath("/nex-native/liked");
  redirect(
    "/nex-native/liked?bulk_ok=" +
      encodeURIComponent(`${ids.length} removed`),
  );
}

/** Bridge 17 · share a product from ANY seller's shop to a NEX
 *  contact. Different from sendProductInquiryAction (Bridge 11)
 *  which locks the product to the peer's own shop. This one is
 *  cross-shop by design · Philip can browse Aisha's cameras and
 *  drop one into Priya's chat with a "just seen and it looks
 *  keen?" note.
 *
 *  Requires: viewer is signed in · peer != viewer · product exists.
 *  Snapshot carries the ORIGINATING shop's slug + name so the
 *  product card links back to the source shop, not to the peer's
 *  shop (peer may not have a shop at all). */
export async function shareProductToContactAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (peerAccountId === session.account.id) redirect("/nex-native/chat");

  const productId = String(formData.get("product_id") ?? "").trim();
  const customBody = String(formData.get("body") ?? "").trim();
  const shareBackHref = String(formData.get("back") ?? "").trim();
  const safeBack =
    shareBackHref.startsWith("/nex-native/") && !shareBackHref.includes("?e=")
      ? shareBackHref
      : "/nex-native/chat";

  // Phase 1 · Slice 1B · owner-authorised 2026-10-24 · persist the
  // originating live-session reference inside the product snapshot
  // when the share comes from the viewer-side "Order now" CTA on a
  // NEX Live Commerce broadcast. Audit 2 (2026-10-24) flagged this
  // action as DROPPING live_session_id · the composer form passes the
  // field (chat/peer/[accountId]/_composer.tsx:647-653) but the server
  // ignored it.
  //
  // Validation posture:
  //   · Shape validation only (UUID). Malformed values are DROPPED
  //     (field omitted from the snapshot) rather than throwing so
  //     non-Live product shares keep working.
  //   · Server-side session EXISTENCE + broadcaster OWNERSHIP checks
  //     are BLOCKED by G2 (no nex_live_session table yet · Phase 2
  //     schema work). A client-supplied id is therefore trusted ONLY
  //     as a historical reference to the session the client claims
  //     to have come from · NEVER as proof that a Live session is
  //     active or that peerAccountId is the broadcaster.
  //   · Downstream renderers that want to display "LIVE NOW" MUST
  //     look up the session's actual state (G2 Phase 2). Rendering a
  //     persisted live_session_id as currently-live without lookup is
  //     a doctrine violation. See NexPeerProductSnapshot JSDoc.
  const liveSessionRaw = String(
    formData.get("live_session_id") ?? "",
  ).trim();
  const UUID_SHAPE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const liveSessionId =
    liveSessionRaw.length > 0 && UUID_SHAPE.test(liveSessionRaw)
      ? liveSessionRaw
      : null;

  if (!productId) {
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "share_error=missing_product",
    );
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "share_error=not_found",
    );
  }

  // Resolve the originating shop from the product's business_id.
  const originShop = await businessService.getBusinessById(
    product.business_id,
  );
  if (!originShop) {
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        "share_error=shop_not_found",
    );
  }

  const snapshot: peerMessageService.NexPeerProductSnapshot = {
    product_id: product.id,
    business_id: originShop.id,
    business_slug: originShop.slug ?? null,
    name: product.name,
    price_pence: product.price_pence,
    currency: product.currency,
    image_url: product.image_url ?? null,
    short_description:
      product.description?.split(/[.··]/)[0]?.trim().slice(0, 140) ?? null,
    // Phase 1 · Slice 1B · additive. Null when the share is not from
    // a Live context (preserves pre-slice behaviour) or when the
    // client-supplied value failed shape validation.
    live_session_id: liveSessionId,
  };

  const defaultBody = `Just seen and it looks keen 👀 · from ${originShop.display_name}`;
  const body = customBody || defaultBody;

  // Slice 0.9 · Owner-approved 2026-10-18 · sender-aware · a recipient
  // with who_can_message = 'contacts' should not receive unsolicited
  // product shares from strangers. Existing conversations keep the
  // NEX gate-bypass policy. Error path uses the same safeBack the
  // rest of this action uses so the user returns to where they
  // triggered the share.
  let conversation: Awaited<
    ReturnType<typeof peerConversationService.getOrCreatePeerConversationAsSender>
  >;
  try {
    conversation =
      await peerConversationService.getOrCreatePeerConversationAsSender(
        session.account.id,
        peerAccountId,
      );
  } catch (e) {
    if (
      (e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT"
    ) {
      throw e;
    }
    const errMsg = e instanceof Error ? e.message : String(e);
    const errorToken = errMsg.includes("recipient_contacts_only")
      ? "contacts_only"
      : "send_failed";
    if (errorToken === "send_failed") {
      console.warn(
        "[share-product] conversation creation failed",
        e instanceof Error ? e.message : e,
      );
    }
    redirect(
      safeBack +
        (safeBack.includes("?") ? "&" : "?") +
        `share_error=${errorToken}`,
    );
  }

  const hasImage = !!product.image_url;
  // P3-completion Phase 2 · 2026-11-23 · typed refusal → share_error banner.
  try {
    await peerMessageService.sendPeerMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body,
      attachment_url: hasImage ? product.image_url : null,
      attachment_type: hasImage ? "product" : null,
      attachment_meta: hasImage ? { product: snapshot } : null,
    });
  } catch (e) {
    if (e instanceof peerMessageService.PlaintextFrozenError) {
      redirect(
        safeBack +
          (safeBack.includes("?") ? "&" : "?") +
          "share_error=plaintext_frozen",
      );
    }
    throw e;
  }

  // Phase 1 · Slice 1D · emit enquiry_initiated for product-share
  // path. This is the live-aware action · live_session_id (if the
  // client supplied a valid UUID per Slice 1B) is captured in the
  // metadata as `has_live_context: true` so a future seller
  // dashboard can count enquiries that originated from Live without
  // leaking the raw session id to anywhere the Marketing-layer
  // boundary says it should not go.
  //
  // The raw live_session_id is INTENTIONALLY NOT added to metadata
  // here · it is already persisted alongside the product snapshot
  // in the chat message (Slice 1B). Replicating it into
  // discovery_signal would spread the identifier across layers
  // unnecessarily. If a future slice needs it for cross-layer joins
  // that respect the Marketing boundary, add it then with explicit
  // scope.
  try {
    await recordDiscoverySignal({
      accountId: session.account.id,
      signalType: "enquiry_initiated",
      businessId: originShop.id,
      metadata: {
        source: "product_share",
        product_id: product.id,
        conversation_id: conversation.id,
        attachment_type: hasImage ? "product" : null,
        has_live_context: liveSessionId !== null,
      },
    });
  } catch {
    // Fail-open · signal failure must not corrupt a successful share.
  }

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Product share to a contact is a first peer message
  // from the sharer's perspective.
  await markInstallEligible();

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

export async function deletePeerMessageAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const messageId = String(formData.get("message_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (!messageId) redirect(`/nex-native/chat/peer/${peerAccountId}`);

  try {
    await peerMessageService.deletePeerMessageForEveryone(
      messageId,
      session.account.id,
    );
  } catch (e) {
    if ((e as { digest?: string } | undefined)?.digest === "NEXT_REDIRECT") {
      throw e;
    }
    // Classify to a safe enum before carrying through the URL. Raw
    // Error.message would leak service-layer internals (table names,
    // ids) into the user's address bar · logged server-side instead so
    // diagnostic info isn't lost.
    const rawMsg = e instanceof Error ? e.message : String(e);
    console.warn(
      "[peer-message] deletePeerMessageForEveryone failed",
      e instanceof Error ? e.message : e,
    );
    let code: "not_found" | "not_allowed" | "too_late" | "failed" = "failed";
    if (rawMsg.includes("message not found")) code = "not_found";
    else if (rawMsg.includes("only the sender can delete")) code = "not_allowed";
    else if (rawMsg.includes("delete window has passed")) code = "too_late";
    const qs = new URLSearchParams({ delete_error: code });
    redirect(`/nex-native/chat/peer/${peerAccountId}?${qs.toString()}`);
  }

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

/**
 * Bridge 66 · Toggle an emoji reaction on a peer message.
 * ------------------------------------------------------
 * Bound with peerAccountId so the client can redirect back to the
 * conversation on failure. Form fields:
 *   · message_id · uuid of the message being reacted to
 *   · emoji      · one of NEX_PEER_MESSAGE_QUICK_REACTIONS
 *
 * On success, revalidates the peer chat page so the reactions chip
 * row picks up the new count. The live-update path (broadcast on the
 * message-events channel so the peer sees it without a reload) can
 * layer on later; server-truth already reflects the change on next
 * fetch.
 */
/**
 * Bridge 74 · Register (or heartbeat) this device's public key.
 * -------------------------------------------------------------
 * Called by _device-key-hub on every mount. The client generates the
 * keypair once and stores the private half in IndexedDB · this action
 * publishes the public half so senders can encrypt messages to the
 * caller's account+device. Idempotent — repeat calls with the same
 * (device_id, public_key) refresh last_seen_at only.
 *
 * Form fields:
 *   · device_id   · opaque per-install token (uuid v4)
 *   · public_key  · base64-encoded 32-byte Curve25519 public key
 *
 * Returns a small JSON blob (never a redirect) since the caller is a
 * client component that just wants to know "OK, registered." Wrapped
 * in the string-return shape existing peer actions use.
 */
/**
 * Bridge 80 · Update the caller's display_name (the freely-chosen
 * username shown on chat bubbles, identity headers, and friend
 * cards). Emoji are allowed · only length is bounded (2..40 Unicode
 * code points per migration 095).
 *
 * Form fields:
 *   · display_name · new value, will be trimmed
 *
 * Returns a small JSON result rather than redirecting so the client
 * editor can render inline success + error banners without a
 * page-level reload.
 */
export async function updateDisplayNameAction(
  formData: FormData,
): Promise<{ ok: true; displayName: string } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const raw = String(formData.get("display_name") ?? "");
  const trimmed = raw.trim();
  const len = [...trimmed].length; // count code points, not UTF-16 code units
  const { NEX_DISPLAY_NAME_MIN, NEX_DISPLAY_NAME_MAX } = await import(
    "@/lib/nex-native/types"
  );
  if (len < NEX_DISPLAY_NAME_MIN) {
    return { ok: false, error: `too_short_min_${NEX_DISPLAY_NAME_MIN}` };
  }
  if (len > NEX_DISPLAY_NAME_MAX) {
    return { ok: false, error: `too_long_max_${NEX_DISPLAY_NAME_MAX}` };
  }

  try {
    const { nexSupabaseAdmin } = await import("@/lib/nex-native/supabase-admin");
    const { error } = await nexSupabaseAdmin
      .from("nex_account")
      .update({ display_name: trimmed })
      .eq("id", session.account.id);
    if (error) throw error;
    // Revalidate the profile page + the chat surfaces where the name
    // renders (every peer chat + the friends list). Path-scoped is
    // cheap; a "layout" flush would be over-eager here.
    revalidatePath("/nex-native/settings/profile");
    revalidatePath("/nex-native/chat");
    revalidatePath("/nex-native/friends");
    return { ok: true, displayName: trimmed };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg };
  }
}

/**
 * Update the signed-in viewer's user-chosen NEX display name
 * (chosen_handle · migration 204). Separate from Bridge-80's
 * updateDisplayNameAction (above), which edits nex_account.display_name
 * with emoji-friendly rules; this action edits nex_account.chosen_handle
 * under the stricter v12 Unicode-letters-only policy.
 *
 * Scope:
 *   · Open display names, non-unique. No availability check.
 *   · No change limit. Unlimited edits.
 *   · Permanent nex_handle (migration 013) is NOT touched.
 *   · Empty submission clears chosen_handle to null (user-initiated).
 *
 * Returns JSON (consistent with updateDisplayNameAction) so client
 * editors can render inline banners without a redirect.
 */
export async function updateChosenHandleAction(
  formData: FormData,
): Promise<{ ok: true; chosenHandle: string | null } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const raw = String(formData.get("chosen_handle") ?? "");

  // Empty submission · deliberate user action to clear the field.
  if (raw.length === 0) {
    try {
      await accountService.updateChosenHandle(session.account.id, null);
      revalidatePath("/nex-native/settings/profile");
      revalidatePath("/nex-native/chat");
      revalidatePath("/nex-native/friends");
      return { ok: true, chosenHandle: null };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  const v = validateChosenHandle(raw, isReservedHandle);
  if (!v.ok) {
    return { ok: false, error: `invalid_handle:${v.reason}` };
  }
  try {
    await accountService.updateChosenHandle(session.account.id, v.normalised);
    revalidatePath("/nex-native/settings/profile");
    revalidatePath("/nex-native/chat");
    revalidatePath("/nex-native/friends");
    return { ok: true, chosenHandle: v.normalised };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Bridge 89b · Register (or heartbeat) this browser's Web Push
 * subscription so calls / urgent messages can wake a closed tab.
 * Form fields: endpoint · p256dh · auth · user_agent.
 * Idempotent · repeat calls refresh last_seen_at.
 */
export async function upsertPushSubscriptionAction(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const endpoint = String(formData.get("endpoint") ?? "").trim();
  const p256dh = String(formData.get("p256dh") ?? "").trim();
  const auth = String(formData.get("auth") ?? "").trim();
  const userAgent = String(formData.get("user_agent") ?? "").trim() || null;
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, error: "invalid_subscription" };
  }
  try {
    const svc = await import("@/lib/nex-native/push-subscription-service");
    await svc.upsertPushSubscription(session.account.id, {
      endpoint, p256dh, auth, user_agent: userAgent,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Bridge 89b · Fire a Web Push wakeup to every subscription registered
 * for the target account. Used by the calling flow to wake up a peer's
 * closed tab / locked phone alongside the Realtime inbox ring.
 *
 * R8 Stage 3b (sealed 2026-10-15) · Call-push now routes through
 * `dispatchPushNotification` so the recipient's "call" category
 * preference AND Vault conversation boundary are enforced server-side.
 * The Realtime signalling ring remains the authoritative in-app signal;
 * this push is the discoverability layer that wakes a closed tab. When
 * the recipient has calls OFF or has moved this conversation to Vault,
 * no push wakes their device — the realtime ring still fires inside
 * the app for anyone with an open tab, and that is the correct
 * trade-off (user has explicitly opted into privacy-maximum).
 *
 * Returns delivered counts + skip reason. Dead endpoints are pruned by
 * the dispatch service.
 */
export async function sendCallPushAction(
  peerAccountId: string,
  payload: {
    callId: string;
    conversationId: string;
    callerName: string;
    media: "audio" | "video";
  },
): Promise<
  | { ok: true; delivered: number; skipped_reason?: string }
  | { ok: false; error: string }
> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };
  try {
    const acceptUrl =
      `/nex-native/chat/peer/${session.account.id}` +
      `?accept_call=${encodeURIComponent(payload.callId)}` +
      `&call_media=${payload.media}`;
    // Localise the title + body in the RECIPIENT's saved locale so the
    // peer sees "Alice sedang menelepon…" on an Indonesian device.
    const recipient = await accountService.getAccountById(peerAccountId);
    const recipientLocale = resolveAccountLocale(recipient?.locale);
    const title = tI18n(
      "push.title.isCallingTemplate",
      recipientLocale,
    ).replace("{name}", payload.callerName);
    const body = tI18n(
      payload.media === "video"
        ? "push.body.incomingVideoCall"
        : "push.body.incomingVoiceCall",
      recipientLocale,
    );
    const result = await dispatchPushNotification(peerAccountId, "call", {
      kind: "conversation",
      conversationId: payload.conversationId,
      title,
      body,
      data: {
        url: acceptUrl,
        kind: "incoming_call",
        callId: payload.callId,
        tag: `nex-call-${payload.callId}`,
        requireInteraction: true,
      },
    });
    return {
      ok: true,
      delivered: result.delivered,
      ...(result.skipped_reason ? { skipped_reason: result.skipped_reason } : {}),
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Bridge 76 · Read the active device keys for one account.
 * --------------------------------------------------------
 * Client calls this before every encrypted send so it knows which
 * (device_id, public_key) tuples to fan-out to. Also fetches its own
 * account's devices in the same call so the sender's other devices
 * get an encrypted copy for outbox rendering.
 *
 * Returns arrays — an empty result is a valid answer meaning "peer
 * hasn't opened NEX from any device since B74 landed"; the caller
 * falls back to the plaintext path.
 */
export async function listAccountDeviceKeysAction(
  targetAccountId: string,
): Promise<{
  ok: true;
  devices: Array<{ device_id: string; public_key: string; last_seen_at: string }>;
} | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };
  if (typeof targetAccountId !== "string" || targetAccountId.length < 8) {
    return { ok: false, error: "invalid_account_id" };
  }
  try {
    const svc = await import("@/lib/nex-native/device-key-service");
    const rows = await svc.listDeviceKeys(targetAccountId);
    return {
      ok: true,
      devices: rows.map((r) => ({
        device_id: r.device_id,
        public_key: r.public_key,
        last_seen_at: r.last_seen_at,
      })),
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg };
  }
}

export async function upsertDeviceKeyAction(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };

  const deviceId = String(formData.get("device_id") ?? "").trim();
  const publicKey = String(formData.get("public_key") ?? "").trim();
  if (deviceId.length < 8 || deviceId.length > 128) {
    return { ok: false, error: "invalid_device_id" };
  }
  // Base64 of a 32-byte key is 44 chars (with padding). Accept a small
  // window either side in case the client swaps encoders later.
  if (publicKey.length < 40 || publicKey.length > 64) {
    return { ok: false, error: "invalid_public_key" };
  }

  try {
    const svc = await import("@/lib/nex-native/device-key-service");
    await svc.upsertDeviceKey(session.account.id, deviceId, publicKey);
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg };
  }
}

export async function toggleMessageReactionAction(
  peerAccountId: string,
  formData: FormData,
): Promise<never> {
  const messageId = String(formData.get("message_id") ?? "").trim();
  const emoji = String(formData.get("emoji") ?? "");
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");
  if (!messageId || !emoji) {
    redirect(`/nex-native/chat/peer/${peerAccountId}`);
  }

  let nextReactions: Awaited<
    ReturnType<typeof peerMessageService.toggleMessageReaction>
  >;
  try {
    nextReactions = await peerMessageService.toggleMessageReaction(
      messageId,
      session.account.id,
      emoji,
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ reaction_error: msg });
    redirect(`/nex-native/chat/peer/${peerAccountId}?${qs.toString()}`);
  }

  // R8 Stage 3b · Only fire a push when the reaction was ADDED (not when
  // the user toggled their reaction off). The returned reactions map
  // contains the caller's account id in the emoji list iff the add path
  // ran. The push goes to the ORIGINAL message author (not the current
  // peer-chat partner) · which may be the viewer themselves if they
  // reacted to their own message. The service skips self-dispatch below
  // via the equality check. Fire-and-forget · never flips a successful
  // toggle into a failure.
  const wasAdded =
    nextReactions[emoji]?.includes(session.account.id) ?? false;
  if (wasAdded) {
    void (async () => {
      try {
        const ctx = await peerMessageService.getMessageAuthorContext(messageId);
        if (!ctx) return;
        if (ctx.sender_account_id === session.account.id) return; // self-react
        const recipient = await accountService.getAccountById(
          ctx.sender_account_id,
        );
        const recipientLocale = resolveAccountLocale(recipient?.locale);
        const body = tI18n(
          "push.body.reactedToYourMessageTemplate",
          recipientLocale,
        ).replace("{emoji}", emoji);
        await dispatchPushNotification(ctx.sender_account_id, "reaction", {
          kind: "conversation",
          conversationId: ctx.conversation_id,
          title: session.account.display_name || "Someone",
          body,
          data: {
            type: "peer_reaction",
            conversationId: ctx.conversation_id,
            messageId,
            reactorAccountId: session.account.id,
            emoji,
          },
        });
      } catch {
        /* fire-and-forget */
      }
    })();
  }

  revalidatePath(`/nex-native/chat/peer/${peerAccountId}`);
  redirect(`/nex-native/chat/peer/${peerAccountId}`);
}

// ---------------------------------------------------------------------------
// Onboarding · create business + first product
// ---------------------------------------------------------------------------

export async function createBusinessAction(formData: FormData): Promise<never> {
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  // Sealed 2026-10-01 · Seller Central wizard · display_name is now
  // OPTIONAL · when blank we derive a title-cased version of the slug
  // (e.g. "maria-coffee" → "Maria Coffee") so the seller never has to
  // type two name fields. They can edit the display name later from
  // /manage/shop. If they DO type one, we honour it.
  const displayNameRaw = String(formData.get("display_name") ?? "").trim();
  const productName = String(formData.get("product_name") ?? "").trim();
  const priceRaw = String(formData.get("product_price_gbp") ?? "").trim();
  // Sealed 2026-10-01 · the wizard defers "first product" to a
  // post-launch step · the product_name + price fields are optional.
  // Legacy callers that supply them still get the atomic business +
  // product create for free.
  const includeFirstProduct = productName.length > 0 && priceRaw.length > 0;
  // Bridge 16e · optional profile fields collected during shop create.
  const cityInput = String(formData.get("city") ?? "").trim();
  const hoursDisplayInput = String(formData.get("hours_display") ?? "").trim();
  // Bridge 16f · category dropdown from onboarding.
  const categoryInput = String(formData.get("business_category") ?? "").trim();
  // Bridge Profession-F · sealed 2026-09-30 · optional profession
  // pick at onboarding. Empty string means "skip" (falls back to
  // vertical then global terminology). Value is a nex_profession.id
  // UUID · validated in the soft-fail block below.
  const professionIdInput = String(formData.get("profession_id") ?? "").trim();
  // Seller Central wizard · optional logo URL · uploaded during
  // onboarding step 2 via uploadOnboardingLogoAction, which returns
  // a public URL the wizard holds in client state until this submit.
  const logoUrlInput = String(formData.get("logo_url") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to create a business");
  }

  // Derive display_name from slug when the seller didn't type one:
  // "maria-coffee" → "Maria Coffee". Acceptable fallback because the
  // seller can edit the display name later from /manage/shop. Still
  // enforce the length cap on whatever we end up with.
  const displayName = displayNameRaw.length > 0
    ? displayNameRaw
    : slug
        .split("-")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
  if (!displayName) {
    redirectToOnboardingWithError("missing_display_name", "business name required");
  }
  if (displayName.length > 200) {
    redirectToOnboardingWithError("long_display_name", "business name too long");
  }

  // .nex name · sealed 2026-10-01 · policy (B) "Reserved premium
  // namespace." Every seller picks their own slug up front. Short /
  // premium single-word slugs are Bisnis-only; Gratis sellers must
  // use ≥ 7 chars OR a compound name with a hyphen. If a Gratis
  // seller somehow submits an invalid slug (e.g. client-side rule
  // bypassed), we fall back to the auto-generated shop-<6chars> so
  // the create still succeeds instead of blocking the form.
  const { effectiveTier } = await import("@/lib/nex-native/account-service");
  const viewerTier = effectiveTier({
    tier: session.account.tier,
    bisnis_expires_at: session.account.bisnis_expires_at,
    themes_trial_used_at: session.account.themes_trial_used_at ?? null,
  });
  const RESERVED_SLUG_PREFIXES = [
    "nex-",
    "nex_",
    "system",
    "admin",
    "api",
    "support",
    "staff",
    "root",
    "help",
  ];
  const tierAllowsSlug = (candidate: string): boolean => {
    if (viewerTier === "bisnis") return true;
    if (candidate.length >= 7) return true;
    if (candidate.includes("-")) return true;
    return false;
  };
  let resolvedSlug: string;
  if (!slug) {
    redirectToOnboardingWithError("missing_slug", "slug required");
  }
  if (!NEX_SLUG_REGEX.test(slug)) {
    redirectToOnboardingWithError(
      "invalid_slug",
      "slug must be lowercase letters, digits, or hyphens · 1-64 chars · no leading/trailing hyphen",
    );
  }
  if (RESERVED_SLUG_PREFIXES.some((p) => slug.startsWith(p))) {
    redirectToOnboardingWithError(
      "reserved_slug",
      "that name starts with a reserved prefix (nex-, admin, system…). pick another",
    );
  }
  if (!tierAllowsSlug(slug)) {
    redirectToOnboardingWithError(
      "slug_requires_bisnis",
      "short single-word names are Bisnis-only · pick a longer name or use a hyphen (e.g. my-shop)",
    );
  }
  // Final live uniqueness check · the SlugInput component already does
  // this on the client but we re-verify server-side to close the race
  // between pick-and-submit.
  const slugClash = await businessService
    .getBusinessBySlug(slug)
    .catch(() => null);
  if (slugClash) {
    redirectToOnboardingWithError(
      "slug_taken",
      `${slug}.nex is already taken · pick another`,
    );
  }
  resolvedSlug = slug;
  // Product fields only validated when the caller actually supplied
  // them. The Seller Central wizard DEFERS first-product creation to
  // a post-launch step, so most new business creations skip this
  // block entirely. Legacy / direct callers that submit product_name
  // + product_price_gbp still get the atomic create.
  let pricePence = 0;
  if (includeFirstProduct) {
    if (productName.length > 200) {
      redirectToOnboardingWithError("long_product_name", "product name too long");
    }
    const priceGbp = Number(priceRaw);
    if (!Number.isFinite(priceGbp) || Number.isNaN(priceGbp)) {
      redirectToOnboardingWithError(
        "invalid_price",
        "price must be a number in GBP e.g. 24.50",
      );
    }
    if (priceGbp <= 0) {
      redirectToOnboardingWithError(
        "non_positive_price",
        "price must be greater than zero",
      );
    }
    pricePence = Math.round(priceGbp * 100);
    if (!Number.isFinite(pricePence) || pricePence <= 0) {
      redirectToOnboardingWithError(
        "invalid_price",
        "price could not be converted to pence",
      );
    }
    if (Math.abs(priceGbp * 100 - pricePence) > 0.5) {
      redirectToOnboardingWithError(
        "sub_penny_price",
        "price must be to the penny · e.g. 24.50 not 24.5678",
      );
    }
  }

  // One-shop-per-account pilot guard · sealed 2026-09-27 · updated
  // 2026-10-01 · instead of bouncing the seller back to the wizard
  // with an error banner (confusing dead-end), we send them FORWARD
  // to the first-product page of their existing shop. The wizard
  // itself remains unchanged — the guard just redirects them to the
  // next logical step in the flow using the shop they already own.
  const existing = await businessService.listBusinessesByOwner(session.account.id);
  if (existing.length > 0) {
    redirect(
      `/nex-native/onboarding/first-product?slug=${encodeURIComponent(existing[0].slug)}`,
    );
  }

  // I1 fix (owner-authorised 2026-10-20) · hoisted outside the outer
  // try/catch so it survives the business-create block and can be
  // read on the success path (after the outer catch would otherwise
  // have redirected out). Flipped to true only once the Supabase
  // profile update returns a null error.
  let verticalSubtypePersisted = false;
  let business;
  try {
    business = await businessService.createBusiness({
      owner_account_id: session.account.id,
      display_name: displayName,
      slug: resolvedSlug,
    });
    // Bridge 16e · stash the two optional profile fields right after
    // create · silent if either is blank · non-blocking failure.
    if (cityInput.length > 0 || hoursDisplayInput.length > 0) {
      try {
        await businessService.updateBusinessCityAndHours(business.id, {
          city: cityInput.length > 0 ? cityInput : null,
          hoursDisplay:
            hoursDisplayInput.length > 0 ? hoursDisplayInput : null,
        });
      } catch (persistErr) {
        // eslint-disable-next-line no-console
        console.warn(
          "createBusinessAction · city/hours soft-fail:",
          persistErr,
        );
      }
    }
    // Bridge 16f · category from onboarding dropdown · non-blocking.
    if (categoryInput.length > 0) {
      try {
        await businessService.updateBusinessCategoryAndKeywords(
          business.id,
          { category: categoryInput },
        );
      } catch (catErr) {
        // eslint-disable-next-line no-console
        console.warn(
          "createBusinessAction · category soft-fail:",
          catErr,
        );
      }
    }

    // Bridge Profession-F · persist the profession pick (writes ONLY
    // profession_id per the sealed invariant). Non-blocking. Also
    // captures the profession row for the layout-suggestion below so
    // profession beats category when both are set.
    let professionSuggestedLayoutId: string | null = null;
    if (professionIdInput.length > 0) {
      try {
        const { setBusinessProfession, getProfessionById, listVerticals } =
          await import("@/lib/nex-native/terminology-service");
        await setBusinessProfession(business.id, professionIdInput);
        const prof = await getProfessionById(professionIdInput);
        if (prof) {
          if (prof.default_cover_layout_id) {
            professionSuggestedLayoutId = prof.default_cover_layout_id;
          } else {
            const verts = await listVerticals();
            const vert = verts.find((v) => v.id === prof.vertical_id);
            professionSuggestedLayoutId =
              vert?.default_cover_layout_id ?? null;
          }
        }
      } catch (profErr) {
        // eslint-disable-next-line no-console
        console.warn(
          "createBusinessAction · profession soft-fail:",
          profErr,
        );
      }
    }

    // Phase A1 (owner-authorised 2026-10-20) · if the user came from
    // /create-account/business-kind with a declared vertical, read it
    // here to drive BOTH the cover layout AND the profile subtype on
    // the newly-created business. Soft-fail on everything so a
    // malformed cookie never blocks the business create. The cookie
    // is NOT cleared here · clearing is the responsibility of
    // saveBusinessActivationAction after it successfully persists the
    // subtype a second time via the activation wizard · see the
    // Phase A1 cookie-ownership condition.
    // I1 fix (owner-authorised 2026-10-20) · `verticalSubtypePersisted`
    // (hoisted above the outer try/catch) is set to true ONLY after
    // the Supabase profile update returns a null error. Checked
    // AFTER the outer try/catch exits · we clear vertical cookies
    // only on a confirmed write.
    let verticalPresetLayoutId: string | null = null;
    let verticalPresetSubtype: string | null = null;
    let verticalPresetCategory: string | null = null;
    try {
      const { readVerticalIntent } = await import(
        "@/lib/nex-native/welcome-intent"
      );
      const { getPreset } = await import(
        "@/lib/nex-native/vertical-presets"
      );
      const vertical = await readVerticalIntent();
      if (vertical) {
        const preset = getPreset(vertical.category, vertical.subtype);
        if (preset) {
          verticalPresetLayoutId = preset.suggestedCoverLayout;
          verticalPresetSubtype = preset.subtype;
          verticalPresetCategory = preset.category;
        }
      }
    } catch (vErr) {
      // eslint-disable-next-line no-console
      console.warn(
        "createBusinessAction · vertical preset soft-fail:",
        vErr,
      );
    }

    // Layout-A · sealed 2026-09-30 · auto-suggest cover_layout_id.
    // Priority (highest to lowest):
    //   1. Phase A1 vertical preset (owner-authorised 2026-10-20) ·
    //      the user explicitly declared Villa/Homestay/Kost · we honour
    //      that over any inferred category/profession suggestion.
    //      Satisfies the owner's acceptance criterion 6 for the
    //      cover persistence verification.
    //   2. Profession-derived suggestion (when the seller picked one).
    //   3. Category-derived (Layout-A auto-suggest).
    // Seller can override on /manage/shop at any time. This is the
    // INITIAL creation moment · no existing template to preserve · the
    // invariant "profession change does not alter template" applies
    // to later CHANGES only.
    try {
      let suggested: string | null = verticalPresetLayoutId;
      if (!suggested) suggested = professionSuggestedLayoutId;
      if (!suggested) {
        const { suggestCoverLayoutId } = await import(
          "@/lib/nex-native/cover-layout-suggest"
        );
        suggested = suggestCoverLayoutId(categoryInput || null);
      }
      await businessService.updateCoverLayoutId(
        business.id,
        suggested as import("@/app/nex-native/cover/layout-ids").CoverLayoutId | null,
      );
    } catch (layoutErr) {
      // eslint-disable-next-line no-console
      console.warn(
        "createBusinessAction · cover layout soft-fail:",
        layoutErr,
      );
    }

    // Phase A1 · persist profile.primary = { category, subtype } from
    // the vertical preset into nex_business.profile JSONB. The column
    // already exists (migration 126) so no schema change is needed.
    // Soft-fail · if the JSONB write errors the business still exists
    // and the user can set the subtype from /business-setup.
    //
    // I1 fix (owner-authorised 2026-10-20) · `verticalSubtypePersisted`
    // is set to true ONLY after the Supabase update returns a null
    // error. The flag is consulted AFTER the outer try/catch below
    // · we only clear the vertical cookies on a confirmed write.
    // A failed write leaves `verticalSubtypePersisted = false` and
    // the cookie survives (24h max-age) so the user's intent is
    // preserved for a retry.
    if (verticalPresetSubtype && verticalPresetCategory) {
      try {
        const { nexSupabaseAdmin } = await import(
          "@/lib/nex-native/supabase-admin"
        );
        const { data: current } = await nexSupabaseAdmin
          .from("nex_business")
          .select("profile")
          .eq("id", business.id)
          .maybeSingle();
        const existing =
          current &&
          typeof current.profile === "object" &&
          current.profile !== null
            ? (current.profile as Record<string, unknown>)
            : {};
        const nextProfile = {
          ...existing,
          primary: {
            category: verticalPresetCategory,
            subtype: verticalPresetSubtype,
          },
          secondary: Array.isArray(
            (existing as Record<string, unknown>).secondary,
          )
            ? (existing as Record<string, unknown>).secondary
            : [],
        };
        // I1 Check B (owner-authorised 2026-10-20) · Supabase returns
        // no error for an `.update().eq()` call that matches zero
        // rows · a null error alone does NOT prove the write landed.
        // Chaining `.select("id").single()` returns the affected row
        // (or an error if zero rows match), matching the sealed
        // repo convention in business-service.ts:249-260
        // (`updateBusinessProfile`). The success flag flips only
        // when BOTH the error is null AND an id is returned.
        const { data: profileUpdateRow, error: profileUpdateErr } =
          await nexSupabaseAdmin
            .from("nex_business")
            .update({ profile: nextProfile })
            .eq("id", business.id)
            .select("id")
            .single();
        if (profileUpdateErr) {
          throw new Error(profileUpdateErr.message);
        }
        if (!profileUpdateRow || profileUpdateRow.id !== business.id) {
          throw new Error(
            `profile update affected zero rows for business ${business.id}`,
          );
        }
        verticalSubtypePersisted = true;
      } catch (profileErr) {
        // eslint-disable-next-line no-console
        console.warn(
          "createBusinessAction · vertical profile soft-fail:",
          profileErr,
        );
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const looksLikeSlugCollision =
      /duplicate key/i.test(msg) || /already exists/i.test(msg) || /unique/i.test(msg);
    redirectToOnboardingWithError(
      looksLikeSlugCollision ? "slug_taken" : "business_create_failed",
      looksLikeSlugCollision ? "that slug is already taken · choose another" : msg
    );
  }

  // I1 fix (owner-authorised 2026-10-20) · clear the vertical-intent
  // and decline-sentinel cookies ONLY on a confirmed subtype write.
  //
  // Reaching this line means the outer try/catch did NOT redirect out
  // (business was created) · and `verticalSubtypePersisted` is true
  // only when the Supabase profile update inside the try returned a
  // null error. Any failure (business create itself failed · subtype
  // JSONB write failed · no vertical cookie was present) leaves the
  // cookie intact so the user's intent survives for a retry within
  // the 24h max-age window.
  //
  // This closes the "stale cookie leaks into business #2" window the
  // audit flagged · a NEW account could previously inherit the
  // vertical from an abandoned first business within 24h. With this
  // clear, each confirmed creation retires its own vertical cookie.
  // Soft-fail · never block the success path on a cookie-clear
  // failure · saveBusinessActivationAction's own clear serves as a
  // belt-and-braces no-op on the manual activation path.
  if (verticalSubtypePersisted) {
    // I1 Check C (owner-authorised 2026-10-20) · the two cookie
    // clears are INDEPENDENT · a failure in one must not stop the
    // other. Previously both lived under the same try/catch, so a
    // throw in `clearVerticalIntent()` would leave the decline
    // sentinel behind. Each clear now has its own try/catch and
    // soft-fails on its own.
    try {
      const { clearVerticalIntent } = await import(
        "@/lib/nex-native/welcome-intent"
      );
      await clearVerticalIntent();
    } catch (clearErr) {
      // eslint-disable-next-line no-console
      console.warn(
        "createBusinessAction · nex_welcome_vertical clear soft-fail:",
        clearErr,
      );
    }
    try {
      const { clearVerticalDeclined } = await import(
        "@/lib/nex-native/welcome-intent"
      );
      await clearVerticalDeclined();
    } catch (clearErr) {
      // eslint-disable-next-line no-console
      console.warn(
        "createBusinessAction · nex_welcome_vertical_declined clear soft-fail:",
        clearErr,
      );
    }
  }

  // Persist the onboarding logo URL (if the wizard uploaded one in
  // step 2). Soft-fail · never block the business create if the logo
  // write fails · the seller can retry from /manage/shop.
  if (logoUrlInput.length > 0) {
    try {
      // Lane C · prompt-7 round 11 · 2026-11-19 · service-layer owner
      // scope. `business.owner_account_id` was set on the row we just
      // created · pass it through so the write matches the writer's
      // required-owner contract.
      await businessService.updateBusinessLogo(business.id, business.owner_account_id, logoUrlInput);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(
        "createBusinessAction · logo soft-fail:",
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  // NEX Resellers opt-in · sealed 2026-10-01 · the Launch wizard
  // ticks this ON by default; sellers can un-tick. When ON we flip
  // the reseller_enabled flag so the Affiliate Marketplace surfaces
  // this shop to affiliates. Soft-fail · the business is already
  // created, missing the opt-in just means the seller can toggle it
  // later from /manage/shop.
  const joinResellerInput = String(formData.get("join_reseller") ?? "").trim();
  if (joinResellerInput === "1") {
    try {
      const { nexSupabaseAdmin } = await import(
        "@/lib/nex-native/supabase-admin"
      );
      await nexSupabaseAdmin
        .from("nex_business")
        .update({
          reseller_enabled: true,
          reseller_enabled_at: new Date().toISOString(),
        })
        .eq("id", business.id);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(
        "createBusinessAction · reseller_enabled soft-fail:",
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  // Sealed 2026-10-01 · first-product create only runs when the
  // caller actually supplied product fields. The Seller Central
  // wizard defers this to a post-launch "add your first product"
  // step so onboarding completes faster.
  if (includeFirstProduct) {
    try {
      await productService.createProduct({
        business_id: business.id,
        name: productName,
        price_pence: pricePence,
        currency: "GBP",
        status: "live",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const qs = new URLSearchParams({ e: "product_create_failed", m: msg });
      revalidatePath(`/nex-native/${business.slug}`);
      redirect(`/${business.slug}?${qs.toString()}`);
    }
  }

  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath("/nex-native/conversations");
  // Sealed 2026-10-01 · Seller Central wizard · after shop creation,
  // land on the first-product celebration page instead of jumping
  // straight to the shop slug. The seller sees "Your shop is live"
  // and gets guided through adding their first listing. Legacy
  // callers that supplied product_name + price in the SAME submit
  // bypass this (they already have a product) and go straight to
  // the shop page.
  if (includeFirstProduct) {
    redirect(`/${business.slug}`);
  }
  redirect(
    `/nex-native/onboarding/first-product?slug=${encodeURIComponent(business.slug)}`,
  );
}

/** Seller Central · post-launch first product add · sealed 2026-10-01.
 *  Called from /nex-native/onboarding/first-product when the seller
 *  submits their first product form. Validates owner, creates the
 *  product, redirects to the shop's live public page. Soft-fails
 *  on tier-cap errors with a friendly redirect. */
export async function createFirstProductAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to add a product");
  }

  const slugRaw = String(formData.get("slug") ?? "").trim().toLowerCase();
  if (!slugRaw) {
    redirect("/nex-native/manage");
  }
  const business = await businessService
    .getBusinessBySlug(slugRaw)
    .catch(() => null);
  if (!business) {
    redirect("/nex-native/manage");
  }
  if (business.owner_account_id !== session.account.id) {
    redirect(`/${business.slug}`);
  }

  const name = String(formData.get("product_name") ?? "").trim();
  const priceRaw = String(formData.get("product_price_major") ?? "").trim();
  const description = String(formData.get("product_description") ?? "").trim();
  const imageUrl = String(formData.get("product_image_url") ?? "").trim();
  const currencyRaw = String(formData.get("product_currency") ?? "").trim().toUpperCase();
  const sizeChartUrl = String(formData.get("product_size_chart_url") ?? "").trim();

  // Multi-image gallery · soft-parse the JSON blob the client sends.
  const galleryRaw = String(formData.get("product_gallery_urls") ?? "").trim();
  let galleryUrls: string[] = [];
  if (galleryRaw.length > 0) {
    try {
      const parsed = JSON.parse(galleryRaw);
      if (Array.isArray(parsed)) {
        galleryUrls = parsed
          .filter((x) => typeof x === "string")
          .map((x) => (x as string).trim())
          .filter((x) => x.length > 0)
          .slice(0, 3);
      }
    } catch {
      // ignore
    }
  }

  // Sealed 2026-10-01 · Phase 1 Shoppe-grade variants · the client
  // posts a JSON blob with the chosen variant attribute (size or
  // colour), the template key (for size), and the list of values.
  // Soft-parse so a bad payload just drops the variants, never
  // blocks the product create.
  const variantsRaw = String(formData.get("product_variants") ?? "").trim();
  interface ParsedVariant {
    attribute: string;
    name: string;
  }
  let parsedVariants: ParsedVariant[] = [];
  if (variantsRaw.length > 0) {
    try {
      const parsed = JSON.parse(variantsRaw);
      if (Array.isArray(parsed)) {
        parsedVariants = parsed
          .filter(
            (x) =>
              x &&
              typeof x === "object" &&
              typeof x.attribute === "string" &&
              typeof x.name === "string",
          )
          .map((x) => ({
            attribute: String(x.attribute).toLowerCase().trim(),
            name: String(x.name).trim(),
          }))
          .filter((x) => x.name.length > 0 && x.name.length <= 60)
          // Keep only known attribute slots so we never try to write a
          // value the DB CHECK constraint will reject.
          .filter((x) =>
            ["size", "colour"].includes(x.attribute),
          )
          .slice(0, 40);
      }
    } catch {
      // ignore
    }
  }

  if (!name) {
    redirect(
      `/nex-native/onboarding/first-product?slug=${encodeURIComponent(business.slug)}&e=missing_name&m=${encodeURIComponent("Product name required")}`,
    );
  }
  if (name.length > 200) {
    redirect(
      `/nex-native/onboarding/first-product?slug=${encodeURIComponent(business.slug)}&e=long_name&m=${encodeURIComponent("Name too long")}`,
    );
  }

  // Currency validation · defaults to IDR per 2026-09-27 Indonesia
  // launch package doctrine · falls through to GBP for backward
  // compat on legacy callers that still post product_price_gbp.
  const { isSupportedCurrency, DEFAULT_CURRENCY } = await import(
    "@/lib/nex-native/currencies"
  );
  const legacyPriceGbp = String(formData.get("product_price_gbp") ?? "").trim();
  const effectivePriceRaw = priceRaw || legacyPriceGbp;
  const effectiveCurrency = currencyRaw && isSupportedCurrency(currencyRaw)
    ? currencyRaw
    : legacyPriceGbp
      ? "GBP"
      : DEFAULT_CURRENCY;

  const priceMajor = Number(effectivePriceRaw);
  if (
    !effectivePriceRaw ||
    !Number.isFinite(priceMajor) ||
    priceMajor <= 0
  ) {
    redirect(
      `/nex-native/onboarding/first-product?slug=${encodeURIComponent(business.slug)}&e=invalid_price&m=${encodeURIComponent("Price required (e.g. 24.50)")}`,
    );
  }
  const pricePence = Math.round(priceMajor * 100);

  let created;
  try {
    created = await productService.createProduct({
      business_id: business.id,
      name,
      description: description || null,
      image_url: imageUrl || null,
      gallery_urls: galleryUrls.length > 0 ? galleryUrls : null,
      price_pence: pricePence,
      currency: effectiveCurrency,
      status: "live",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirect(
      `/nex-native/onboarding/first-product?slug=${encodeURIComponent(business.slug)}&e=product_create_failed&m=${encodeURIComponent(msg)}`,
    );
  }

  // Size chart · soft-fail · if the write errors we log and move on,
  // the product itself is already created. Seller can retry from
  // /manage/products.
  if (sizeChartUrl.length > 0) {
    try {
      const { nexSupabaseAdmin } = await import(
        "@/lib/nex-native/supabase-admin"
      );
      await nexSupabaseAdmin
        .from("nex_product")
        .update({ size_chart_url: sizeChartUrl })
        .eq("id", created.id);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("createFirstProductAction · size_chart soft-fail:", e);
    }
  }

  // Variants · each parsed entry becomes a nex_product_variant row.
  // Soft-fail per variant so one bad row doesn't block the rest.
  for (let i = 0; i < parsedVariants.length; i += 1) {
    const v = parsedVariants[i];
    try {
      await productService.createVariant({
        product_id: created.id,
        name: v.name,
        attribute: v.attribute as "size" | "colour",
        position: i,
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(
        "createFirstProductAction · variant soft-fail:",
        v.attribute,
        v.name,
        e,
      );
    }
  }

  revalidatePath(`/nex-native/${business.slug}`);
  redirect(`/${business.slug}`);
}

/** Seller Central · upload a size-chart image for a product. Called
 *  from the first-product form (and later from /manage/products).
 *  Returns the public URL that the form carries as a hidden field
 *  until final submit. Reuses onboarding storage path family. */
export async function uploadSizeChartAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };
  const file = formData.get("size_chart");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "no_file" };
  }
  try {
    const { url } = await businessService.uploadSizeChartImage(
      session.account.id,
      file,
    );
    return { ok: true, url };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "upload_failed",
    };
  }
}

/** Seller Central · post-launch first product · image upload. Returns
 *  a public URL that the first-product form carries as a hidden field
 *  until final submit. Reuses the onboarding logo storage path family
 *  for simplicity (first-product/onboarding/<accountId>/…). */
export async function uploadFirstProductImageAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, error: "not_signed_in" };
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "no_file" };
  }
  try {
    // Reuse the same onboarding-logo helper · it accepts any image
    // and parks it under the account's onboarding path. The returned
    // URL is public and permanent.
    const { url } = await businessService.uploadOnboardingLogo(
      session.account.id,
      file,
    );
    return { ok: true, url };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "upload_failed",
    };
  }
}

// ---------------------------------------------------------------------------
// Business profile edit (Slice 3 + Slice 4b offline payment)
// ---------------------------------------------------------------------------

export async function updateBusinessProfileAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit your business");
  }

  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) {
    redirectToOnboardingWithError(
      "no_business",
      "create a business before editing profile fields"
    );
  }

  const patch: Record<string, string | boolean | null> = {};
  const textFields = [
    "description",
    "logo_url",
    "address",
    "public_phone",
    "public_email",
    "website_url",
    "payment_instructions",
    "status_message",
    "status_message_expires_at",
    "instagram_handle",
    "facebook_handle",
    "tiktok_handle",
    "linkedin_handle",
    "x_handle",
  ] as const;
  for (const f of textFields) {
    if (!formData.has(f)) continue;
    patch[f] = String(formData.get(f) ?? "");
  }
  const boolFields = ["accepts_cod", "accepts_pickup"] as const;
  for (const f of boolFields) {
    if (!formData.has(`${f}_sentinel`)) continue;
    patch[f] = formData.get(f) === "on";
  }

  try {
    // Lane C · prompt-7 round 11 · 2026-11-19 · service-layer owner
    // scope. `session.account.id` is the authenticated owner who
    // already proved ownership via `listBusinessesByOwner(session)`
    // above · passing it to the writer closes the "future caller
    // bypasses requireBusiness()" gap.
    await businessService.updateBusinessProfile(business.id, session.account.id, patch);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("business_profile_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("business_profile_updated", business.display_name);
}

export async function updateBusinessHoursAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to edit hours");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business first");

  const clear = String(formData.get("clear_hours") ?? "") === "on";
  if (clear) {
    try { await businessService.updateBusinessHours(business.id, null); }
    catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      redirectToManageWithBanner("hours_update_failed", msg);
    }
    revalidatePath("/nex-native/manage");
    revalidatePath(`/nex-native/${business.slug}`);
    redirectToManageWithBanner("hours_cleared", business.display_name);
  }

  const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
  const hours: Record<string, { open: string; close: string } | null> = {};
  for (const d of days) {
    const closed = String(formData.get(`${d}_closed`) ?? "") === "on";
    if (closed) {
      hours[d] = null;
      continue;
    }
    const open = String(formData.get(`${d}_open`) ?? "").trim();
    const close = String(formData.get(`${d}_close`) ?? "").trim();
    if (!open || !close) {
      redirectToManageWithBanner("hours_incomplete", `${d}: fill both open and close, or mark closed`);
    }
    hours[d] = { open, close };
  }

  try {
    await businessService.updateBusinessHours(business.id, hours as never);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("hours_update_failed", msg);
  }
  revalidatePath("/nex-native/manage");
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("hours_updated", business.display_name);
}

// ---------------------------------------------------------------------------
// Merchant product management
// ---------------------------------------------------------------------------

function parseGbpPriceOrRedirect(priceRaw: string): number {
  if (!priceRaw) {
    redirectToManageWithBanner("missing_price", "product price required");
  }
  const priceGbp = Number(priceRaw);
  if (!Number.isFinite(priceGbp) || Number.isNaN(priceGbp)) {
    redirectToManageWithBanner("invalid_price", "price must be a number in GBP e.g. 24.50");
  }
  if (priceGbp <= 0) {
    redirectToManageWithBanner("non_positive_price", "price must be greater than zero");
  }
  const pricePence = Math.round(priceGbp * 100);
  if (!Number.isFinite(pricePence) || pricePence <= 0) {
    redirectToManageWithBanner("invalid_price", "price could not be converted to pence");
  }
  if (Math.abs(priceGbp * 100 - pricePence) > 0.5) {
    redirectToManageWithBanner(
      "sub_penny_price",
      "price must be to the penny · e.g. 24.50 not 24.5678"
    );
  }
  return pricePence;
}

export async function createManagedProductAction(formData: FormData): Promise<never> {
  const productName = String(formData.get("product_name") ?? "").trim();
  const priceRaw = String(formData.get("product_price_gbp") ?? "").trim();
  const descriptionRaw = String(formData.get("product_description") ?? "");
  const imageUrlRaw = String(formData.get("product_image_url") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to add a product");
  }

  if (!productName) {
    redirectToManageWithBanner("missing_product_name", "product name required");
  }
  if (productName.length > 200) {
    redirectToManageWithBanner("long_product_name", "product name too long");
  }

  const description = descriptionRaw.trim().length === 0 ? null : descriptionRaw.trim();
  if (description !== null && description.length > 2000) {
    redirectToManageWithBanner(
      "long_description",
      "description too long · max 2000 characters"
    );
  }

  const imageUrl = imageUrlRaw.trim().length === 0 ? null : imageUrlRaw.trim();
  if (imageUrl !== null) {
    if (imageUrl.length > 1024) {
      redirectToManageWithBanner("long_image_url", "image URL too long");
    }
    if (!/^https?:\/\//i.test(imageUrl)) {
      redirectToManageWithBanner(
        "invalid_image_url",
        "image URL must start with http:// or https://"
      );
    }
  }

  const pricePence = parseGbpPriceOrRedirect(priceRaw);

  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) {
    redirectToOnboardingWithError(
      "no_business",
      "create a business before adding products"
    );
  }

  try {
    await productService.createProduct({
      business_id: business.id,
      name: productName,
      description,
      image_url: imageUrl,
      price_pence: pricePence,
      currency: "GBP",
      status: "live",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("product_create_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("created", productName);
}

export async function updateProductPriceAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const priceRaw = String(formData.get("product_price_gbp") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }

  const pricePence = parseGbpPriceOrRedirect(priceRaw);

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  try {
    await productService.updateProductPrice(productId, pricePence);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("price_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("price_updated", product.name);
}

export async function updateProductDescriptionAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const descriptionRaw = String(formData.get("product_description") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }

  const description = descriptionRaw.trim().length === 0 ? null : descriptionRaw.trim();
  if (description !== null && description.length > 2000) {
    redirectToManageWithBanner(
      "long_description",
      "description too long · max 2000 characters"
    );
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  try {
    await productService.updateProductDescription(productId, description);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("description_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("description_updated", product.name);
}

export async function updateProductImageUrlAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const imageUrlRaw = String(formData.get("image_url") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }

  const imageUrl = imageUrlRaw.trim().length === 0 ? null : imageUrlRaw.trim();

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  // Shop tier gate · proposed total = (new hero? 1 : 0) + existing gallery
  // length. Blocks bypassing image caps via direct URL edits.
  const existingGallery = Array.isArray(product.gallery_urls)
    ? product.gallery_urls.length
    : 0;
  const proposedTotal = (imageUrl ? 1 : 0) + existingGallery;
  const tierDecision = await guardGalleryUpdate(
    product.business_id,
    productId,
    proposedTotal,
  );
  if (!tierDecision.ok) {
    redirectToManageWithBanner(
      `shop_tier_${tierDecision.code}`,
      tierDecision.message ?? "Shop tier limit reached",
    );
  }

  try {
    await productService.updateProductImageUrl(productId, imageUrl);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("image_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("image_updated", product.name);
}

export async function updateProductGalleryAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const galleryRaw = String(formData.get("gallery_urls") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }

  const urls = galleryRaw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const normalisedUrls: string[] | null = urls.length === 0 ? null : urls;

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  // Shop tier gate · total images = existing hero + proposed gallery
  // length. Blocks bypassing the per-tier image cap via direct URL
  // edits (owner-sealed 2026-11-07).
  const heroPresent = product.image_url ? 1 : 0;
  const proposedTotal = heroPresent + (normalisedUrls?.length ?? 0);
  const tierDecision = await guardGalleryUpdate(
    product.business_id,
    productId,
    proposedTotal,
  );
  if (!tierDecision.ok) {
    redirectToManageWithBanner(
      `shop_tier_${tierDecision.code}`,
      tierDecision.message ?? "Shop tier limit reached",
    );
  }

  try {
    await productService.updateProductGalleryUrls(productId, normalisedUrls);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("gallery_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("gallery_updated", product.name);
}

export async function updateProductTagsAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const tagsRaw = String(formData.get("tags") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }

  const tags = tagsRaw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const normalised: string[] | null = tags.length === 0 ? null : tags;

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  try {
    await productService.updateProductTags(productId, normalised);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("tags_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("tags_updated", product.name);
}

/** Legacy Slice-6 stock-status action · takes product_id from the
 *  FormData rather than the bound-id signature. Renamed 2026-09-28
 *  to unblock a duplicate-export error introduced by Bridge 13's
 *  bound-id equivalent. Kept live because /manage/page.tsx still
 *  uses this form shape. */
export async function updateProductStockStatusFromManageAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const raw = String(formData.get("stock_status") ?? "").trim();
  const clearing = raw === "" || raw === "none";
  const stockStatus = clearing ? null : (raw as NexProductStockStatus);

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }
  if (stockStatus !== null && !NEX_PRODUCT_STOCK_STATUSES.includes(stockStatus)) {
    redirectToManageWithBanner("invalid_stock_status", `unknown stock status '${raw}'`);
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner("not_owner", "you do not own this product's business");
  }

  try {
    await productService.updateProductStockStatus(productId, stockStatus);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("stock_status_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("stock_status_updated", product.name);
}

// Slice 6c · Product variants
async function resolveOwnerAndProduct(productId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to manage variants");
  if (!productId) redirectToManageWithBanner("missing_product_id", "product id required");
  const product = await productService.getProductById(productId);
  if (!product) redirectToManageWithBanner("product_not_found", "product not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner("not_owner", "you do not own this product's business");
  }
  return { session, product };
}

export async function createVariantAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const name = String(formData.get("name") ?? "");
  const priceMajorRaw = String(formData.get("price_major") ?? "").trim();
  const positionRaw = String(formData.get("position") ?? "").trim();
  const { product } = await resolveOwnerAndProduct(productId);
  let pricePence: number | null = null;
  if (priceMajorRaw) {
    const parsed = Math.round(Number(priceMajorRaw) * 100);
    if (!Number.isFinite(parsed) || parsed < 0) {
      redirectToManageWithBanner("invalid_variant_price", "price must be a non-negative number");
    }
    pricePence = parsed;
  }
  const position = positionRaw ? Number(positionRaw) : 0;
  try {
    await productService.createVariant({
      product_id: product.id, name, price_pence: pricePence, position,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("variant_create_failed", msg);
  }
  revalidatePath("/nex-native/manage");
  redirectToManageWithBanner("variant_created", name.slice(0, 40));
}

export async function deleteVariantAction(formData: FormData): Promise<never> {
  const variantId = String(formData.get("variant_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to manage variants");
  if (!variantId) redirectToManageWithBanner("missing_variant_id", "variant id required");
  const variant = await productService.getVariantById(variantId);
  if (!variant) redirectToManageWithBanner("variant_not_found", "variant not found");
  const product = await productService.getProductById(variant.product_id);
  if (!product) redirectToManageWithBanner("product_not_found", "parent product not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner("not_owner", "you do not own this product's business");
  }
  try {
    await productService.deleteVariant(variantId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("variant_delete_failed", msg);
  }
  revalidatePath("/nex-native/manage");
  redirectToManageWithBanner("variant_deleted", variant.name.slice(0, 40));
}

export async function updateProductSkuAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const rawSku = String(formData.get("sku") ?? "");

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to edit products");
  if (!productId) redirectToManageWithBanner("missing_product_id", "product id required");

  const product = await productService.getProductById(productId);
  if (!product) redirectToManageWithBanner("product_not_found", "product not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner("not_owner", "you do not own this product's business");
  }

  try {
    await productService.updateProductSku(productId, rawSku);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Duplicate-key from partial unique index appears as `23505` or "duplicate key" — surface plainly.
    if (/duplicate key|23505|unique/i.test(msg)) {
      redirectToManageWithBanner("sku_duplicate", "another product in your business already has that SKU");
    }
    redirectToManageWithBanner("sku_update_failed", msg);
  }
  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner("sku_updated", product.name);
}

export async function changeProductStatusAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit products");
  }
  if (!productId) {
    redirectToManageWithBanner("missing_product_id", "product id required");
  }
  if (statusRaw !== "live" && statusRaw !== "archived") {
    redirectToManageWithBanner(
      "invalid_status",
      "status must be 'live' or 'archived'"
    );
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToManageWithBanner("product_not_found", "product not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(product.business_id)) {
    redirectToManageWithBanner(
      "not_owner",
      "you do not own the business this product belongs to"
    );
  }

  // Shop tier gate · bringing a non-active product (archived) back to
  // 'live' re-counts it against the active cap. Archive → live is a
  // bypass path if ungated (owner-sealed 2026-11-07).
  if (statusRaw === "live" && product.status !== "live") {
    const tierDecision = await guardRestoreProduct(product.business_id);
    if (!tierDecision.ok) {
      redirectToManageWithBanner(
        `shop_tier_${tierDecision.code}`,
        tierDecision.message ?? "Shop tier limit reached",
      );
    }
  }

  try {
    await productService.updateProductStatus(
      productId,
      statusRaw as "live" | "archived"
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageWithBanner("status_update_failed", msg);
  }

  revalidatePath("/nex-native/manage");
  const business = owned.find((b) => b.id === product.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageWithBanner(
    statusRaw === "live" ? "made_live" : "archived",
    product.name
  );
}

// ---------------------------------------------------------------------------
// Merchant order fulfilment · state transitions + ledger side-effects (Slice 4a)
// ---------------------------------------------------------------------------

async function resolveOwnerAndOrder(orderId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to manage orders");
  }
  if (!orderId) {
    redirectToManageOrdersWithBanner("missing_order_id", "order id required");
  }
  const order = await orderService.getOrderById(orderId);
  if (!order) {
    redirectToManageOrdersWithBanner("order_not_found", "order not found");
  }
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(order.business_id)) {
    redirectToManageOrdersWithBanner("not_owner", "you do not own this order's business");
  }
  return { session, order };
}

/**
 * Merchant updates their internal note on an order. Editable at any state.
 * Owner check via resolveOwnerAndOrder · storage untouched on rejection.
 */
export async function updateMerchantNoteAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const merchantNoteRaw = String(formData.get("merchant_note") ?? "");
  const { order } = await resolveOwnerAndOrder(orderId);

  const merchantNote = merchantNoteRaw.trim().length === 0 ? null : merchantNoteRaw.trim();
  if (merchantNote !== null && merchantNote.length > 500) {
    redirectToManageOrdersWithBanner(
      "long_merchant_note",
      "note too long · max 500 characters"
    );
  }

  try {
    await orderService.updateMerchantNote(order.id, merchantNote);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("merchant_note_update_failed", msg);
  }
  revalidatePath("/nex-native/manage/orders");
  redirectToManageOrdersWithBanner("merchant_note_updated", order.id.slice(0, 8));
}

// Slice 4g · Order dispatch/tracking URL
export async function updateOrderTrackingAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const urlRaw = String(formData.get("dispatch_tracking_url") ?? "");
  const { order } = await resolveOwnerAndOrder(orderId);
  try {
    await orderService.updateOrderTracking(order.id, urlRaw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("tracking_update_failed", msg);
  }
  revalidatePath("/nex-native/manage/orders");
  revalidatePath(`/nex-native/orders/${order.id}`);
  redirectToManageOrdersWithBanner("tracking_updated", order.id.slice(0, 8));
}

export async function markOrderPaidAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const { session, order } = await resolveOwnerAndOrder(orderId);
  try {
    await commerceService.markOrderPaid(order.id, session.account.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("mark_paid_failed", msg);
  }
  revalidatePath("/nex-native/manage/orders");
  redirectToManageOrdersWithBanner("marked_paid", order.id.slice(0, 8));
}

export async function markOrderCompletedAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const { session, order } = await resolveOwnerAndOrder(orderId);
  try {
    await commerceService.markOrderCompleted(order.id, session.account.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("mark_completed_failed", msg);
  }
  // Bridge 49b · NEX Direct Price · when the seller marks an order
  // completed, bump the buyer's tier progress for this business. This
  // is the only "order truly happened" event we trust · order created
  // and even paid can be reversed · completion is the commitment
  // moment. Non-fatal · progress bump failure never blocks the
  // completion itself.
  try {
    const ladderSvc = await import("@/lib/nex-native/ladder-service");
    await ladderSvc.incrementBuyerProgress(
      order.customer_account_id,
      order.business_id,
    );
  } catch (e) {
    console.warn(
      "[nex-direct-price] tier progress bump failed for order",
      order.id.slice(0, 8),
      e instanceof Error ? e.message : e,
    );
  }
  revalidatePath("/nex-native/manage/orders");
  redirectToManageOrdersWithBanner("marked_completed", order.id.slice(0, 8));
}

export async function cancelOrderAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim() || undefined;
  const { session, order } = await resolveOwnerAndOrder(orderId);
  try {
    await commerceService.cancelOrder(order.id, session.account.id, reason);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("cancel_failed", msg);
  }
  revalidatePath("/nex-native/manage/orders");
  redirectToManageOrdersWithBanner("cancelled", order.id.slice(0, 8));
}

export async function refundOrderAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim() || undefined;
  const { session, order } = await resolveOwnerAndOrder(orderId);
  try {
    await commerceService.refundOrder(order.id, session.account.id, reason);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageOrdersWithBanner("refund_failed", msg);
  }
  revalidatePath("/nex-native/manage/orders");
  redirectToManageOrdersWithBanner("refunded", order.id.slice(0, 8));
}

// ---------------------------------------------------------------------------
// Customer-side order cancellation (Slice 4d)
// ---------------------------------------------------------------------------
// The buyer can cancel their own order while it is still pre-payment
// (state ∈ {created, pending}). After payment (state=paid, completed) the
// buyer must contact the seller to arrange a refund via the merchant
// refund flow · unilateral post-payment cancellation is not allowed.

/**
 * Buyer taps "I've sent payment" · transitions state created → pending.
 * The seller then either confirms (marks paid) or contacts the buyer.
 * State machine trigger only permits this transition from `created`.
 */
export async function customerMarkPaymentSentAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to manage your order");
  }
  if (!orderId) {
    redirect("/nex-native/orders");
  }

  const order = await orderService.getOrderById(orderId);
  if (!order) {
    redirect("/nex-native/orders");
  }
  if (order.customer_account_id !== session.account.id) {
    redirect("/nex-native/orders");
  }
  if (order.state !== "created") {
    const qs = new URLSearchParams({
      e: "not_created",
      m: `payment already recorded · state is '${order.state}'`,
    });
    redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
  }

  try {
    await commerceService.markOrderPending(orderId, session.account.id, reason);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "mark_sent_failed", m: msg });
    redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
  }

  revalidatePath("/nex-native/orders");
  revalidatePath(`/nex-native/orders/${orderId}`);
  const qs = new URLSearchParams({ e: "payment_sent", m: "seller has been notified" });
  redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
}

/**
 * Update the caller's chat theme preference. Account-scoped ·
 * survives sign-out/sign-in per Chat Theme sealed doctrine · never
 * URL parameter state.
 */
export async function updateChatThemeAction(formData: FormData): Promise<never> {
  const raw = String(formData.get("chat_theme") ?? "").trim();
  const clearing = raw === "" || raw === "default";
  const theme = clearing ? null : raw;

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to change your theme");
  }
  // Bridge 25a · Validate against the live catalogue (chatThemeService)
  // instead of the frozen NEX_CHAT_THEMES list · any theme registered
  // via nex_chat_theme + active passes. Fall back to static list only
  // if the DB lookup fails so we never leak stack traces on transient
  // connection blips.
  //
  // 2026-10-03 · Phase 1 premium-gate (founder-approved) · additionally
  // enforces tier entitlement SERVER-SIDE so a gratis user cannot bypass
  // the picker UI by POSTing a premium theme id directly. The /settings/
  // theme UI already hides premium options for gratis viewers; this is
  // the authoritative check. An active 7-day trial counts as `bisnis`
  // via effectiveTier() so trial users retain the intended access.
  if (theme !== null) {
    let row: Awaited<ReturnType<typeof chatThemeService.getThemeById>> = null;
    try {
      row = await chatThemeService.getThemeById(theme);
    } catch {
      // DB blip · row stays null · validation falls through to the
      // static-list check below.
    }
    // Step 1G hotfix (2026-10-11) · live-world themes (nex-bubbles,
    // nex-flat, waterworld, coffee, café family, food, pizza,
    // bike-rental) are code-registered packages that never land in
    // nex_chat_theme. The DB lookup returns null for them so the
    // old 2-branch gate (catalogue OR static list) would reject
    // every live-world id with "unknown theme". We additionally
    // accept any id that resolves to a LIVE_WORLD_PACKAGES key.
    const { isLiveWorldId } = await import("./chat-standard/_live-worlds");
    const allowedByLiveWorld = isLiveWorldId(theme);
    const allowedByCatalogue = Boolean(row && row.is_active);
    if (!allowedByCatalogue && !allowedByLiveWorld && !(NEX_CHAT_THEMES as readonly string[]).includes(theme)) {
      const qs = new URLSearchParams({
        e: "invalid_theme",
        m: `unknown theme '${raw}'`,
      });
      redirect(`/nex-native/chat-themes-library?${qs.toString()}`);
    }
    // Owner directive 2026-11-11 (Phase 3) · Themes Plus commercial
    // separation. The authoritative gate is now
    // canAccessChatTheme(theme, account) in
    // src/lib/nex-native/library/entitlement-service.ts · same service
    // the unified library uses · ensures ONE consistent rule across
    // both chat save paths (legacy and library).
    //
    // Replaces the previous effectiveTier-based check which allowed
    // Shop subscribers (bisnis tier via shop) to unlock premium Chat
    // themes. That coupling is now broken: only Themes Plus (nex_account
    // .themes_plus_until > now()) OR verified historical ownership
    // (nex_theme_ownership) grants premium access.
    //
    // Preserved semantics:
    //   · Static-list fallback themes (NEX_CHAT_THEMES) skip the check
    //     because they are gratis by construction.
    //   · Live-world themes skip the check (not in nex_chat_theme).
    //   · Catalogued gratis themes pass via Gate 1 of the service.
    if (row && row.tier !== "gratis") {
      const { canAccessChatTheme, loadThemesPlusUntil } = await import(
        "@/lib/nex-native/library/entitlement-service"
      );
      const themesPlusUntil = await loadThemesPlusUntil(session.account.id);
      const decision = await canAccessChatTheme(
        { id: row.id, tier: row.tier as "gratis" | "bisnis" | "pro" },
        { id: session.account.id, themes_plus_until: themesPlusUntil },
      );
      if (!decision.allow) {
        const qs = new URLSearchParams({
          e: "premium_required",
          m: `${row.name} requires NEX Themes Plus · Shop subscription does not unlock premium Chat themes`,
        });
        redirect(`/nex-native/chat-themes-library?${qs.toString()}`);
      }
    }
  }
  try {
    await accountService.updateChatTheme(session.account.id, theme);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "theme_update_failed", m: msg });
    redirect(`/nex-native/chat-themes-library?${qs.toString()}`);
  }
  revalidatePath("/nex-native/chat-themes-library");
  revalidatePath("/nex-native/conversations");
  // Sealed 2026-10-01 · when the caller passes `next` with a safe
  // in-app path (same-origin absolute path starting with /nex-native/)
  // land the user there so they see the theme live immediately
  // instead of bouncing back to the picker. Any other value is
  // ignored to prevent open-redirect abuse.
  const nextRaw = String(formData.get("next") ?? "").trim();
  const safeNext =
    nextRaw.startsWith("/nex-native/") && !nextRaw.includes("//")
      ? nextRaw
      : null;
  if (safeNext) {
    redirect(safeNext);
  }
  const qs = new URLSearchParams({ e: "theme_updated", m: theme ?? "default" });
  redirect(`/nex-native/chat-themes-library?${qs.toString()}`);
}

/** Bridge 56g · start the one-shot 7-day premium-theme trial.
 *  Called from the "Try 7 days free" pill on the tier page. Sets
 *  themes_trial_used_at (server-side, atomic) then redirects to the
 *  theme picker with a success banner so the buyer picks their trial
 *  theme immediately. */
export async function startThemesTrialAction(
  formData: FormData,
): Promise<never> {
  const packageId = String(formData.get("package_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirect("/nex-native/sign-in?next=/nex-native/settings/tier");
  }
  const validPackages = new Set(["buy", "ringan", "bisnis"]);
  const cleanPackageId = validPackages.has(packageId) ? packageId : "bisnis";
  const result = await accountService.startThemesTrial(
    session.account.id,
    cleanPackageId,
  );
  if (!result.ok) {
    const qs = new URLSearchParams({
      trial_error:
        result.reason === "already_used"
          ? "You've already used your free trial · one per account."
          : "Something went wrong · please try again.",
    });
    redirect(`/nex-native/settings/tier?${qs.toString()}`);
  }
  revalidatePath("/nex-native/settings/tier");
  revalidatePath("/nex-native/chat-themes-library");
  const qs = new URLSearchParams({
    trial_started: "1",
    expires: result.trialExpiresAt,
  });
  redirect(`/nex-native/chat-themes-library?${qs.toString()}`);
}

// ---------------------------------------------------------------------------
// Banner actions (Wave B Slice 12a · on top of banner-service)
// ---------------------------------------------------------------------------

async function resolveBannerOwner(bannerId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to edit banners");
  if (!bannerId) redirectToManageBannersWithBanner("missing_banner_id", "banner id required");
  const banner = await bannerService.getBannerById(bannerId);
  if (!banner) redirectToManageBannersWithBanner("banner_not_found", "banner not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(banner.business_id)) {
    redirectToManageBannersWithBanner("not_owner", "you do not own this banner's business");
  }
  return { session, banner };
}

export async function createBannerAction(formData: FormData): Promise<never> {
  const headline = String(formData.get("headline") ?? "").trim();
  const subline  = String(formData.get("subline") ?? "");
  const paletteRaw = String(formData.get("palette") ?? "ink").trim();
  const productIdRaw = String(formData.get("product_id") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to create a banner");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business before adding banners");

  if (!headline) redirectToManageBannersWithBanner("missing_headline", "headline required");
  if (headline.length > 80) redirectToManageBannersWithBanner("long_headline", "headline max 80 chars");
  if (subline.trim().length > 160) redirectToManageBannersWithBanner("long_subline", "subline max 160 chars");
  if (!NEX_BANNER_PALETTES.includes(paletteRaw as NexBannerPalette)) {
    redirectToManageBannersWithBanner("invalid_palette", `unknown palette '${paletteRaw}'`);
  }

  // product_id validation: if provided, must belong to caller's business
  let productId: string | null = null;
  if (productIdRaw) {
    const prod = await productService.getProductById(productIdRaw);
    if (!prod || prod.business_id !== business.id) {
      redirectToManageBannersWithBanner("invalid_product", "selected product is not one of yours");
    }
    productId = productIdRaw;
  }

  try {
    await bannerService.createBanner({
      business_id: business.id,
      product_id: productId,
      headline,
      subline: subline.trim() || null,
      palette: paletteRaw as NexBannerPalette,
      status: "draft",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageBannersWithBanner("banner_create_failed", msg);
  }
  revalidatePath("/nex-native/manage/banners");
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageBannersWithBanner("banner_created", headline);
}

export async function updateBannerStatusAction(formData: FormData): Promise<never> {
  const bannerId = String(formData.get("banner_id") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "").trim();
  if (!NEX_BANNER_STATUSES.includes(statusRaw as NexBannerStatus)) {
    redirectToManageBannersWithBanner("invalid_status", `unknown status '${statusRaw}'`);
  }
  const { banner } = await resolveBannerOwner(bannerId);
  try {
    await bannerService.updateBannerStatus(banner.id, statusRaw as NexBannerStatus);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageBannersWithBanner("banner_status_update_failed", msg);
  }
  const owned = await businessService.listBusinessesByOwner((await resolveNexAppSessionFromContext())!.account.id);
  const business = owned.find((b) => b.id === banner.business_id);
  revalidatePath("/nex-native/manage/banners");
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageBannersWithBanner(
    statusRaw === "live" ? "banner_live" : statusRaw === "archived" ? "banner_archived" : "banner_draft",
    banner.headline
  );
}

// ---------------------------------------------------------------------------
// Live actions (Wave B Slice 13a · phase-1 business announcements)
// ---------------------------------------------------------------------------

export async function createLivePostAction(formData: FormData): Promise<never> {
  const body = String(formData.get("body") ?? "").trim();
  const expiresInHoursRaw = String(formData.get("expires_in_hours") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to post live");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business before posting live");

  if (!body) redirectToManageLiveWithBanner("missing_body", "announcement body required");
  if (body.length > 280) redirectToManageLiveWithBanner("long_body", "announcement max 280 chars");

  let expiresAt: string | null = null;
  if (expiresInHoursRaw) {
    const hours = Number(expiresInHoursRaw);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 168) {
      redirectToManageLiveWithBanner("invalid_expiry", "expiry must be 1..168 hours");
    }
    expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
  }

  try {
    await liveService.createLivePost({
      business_id: business.id,
      body,
      expires_at: expiresAt,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageLiveWithBanner("live_create_failed", msg);
  }
  revalidatePath("/nex-native/manage/live");
  // Owner directive 2026-11-11 · nex-feed route retired per Scope Reduction sealed 2026-11-06 · revalidatePath removed (was a no-op since the route no longer exists).
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageLiveWithBanner("live_created", body.slice(0, 60));
}

export async function expireLivePostAction(formData: FormData): Promise<never> {
  const postId = String(formData.get("post_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to manage live posts");
  if (!postId) redirectToManageLiveWithBanner("missing_post_id", "post id required");

  const post = await liveService.getLivePostById(postId);
  if (!post) redirectToManageLiveWithBanner("post_not_found", "live post not found");

  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(post.business_id)) {
    redirectToManageLiveWithBanner("not_owner", "you do not own this business's live posts");
  }

  try {
    await liveService.expireLivePost(post.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageLiveWithBanner("live_expire_failed", msg);
  }
  revalidatePath("/nex-native/manage/live");
  // Owner directive 2026-11-11 · nex-feed route retired per Scope Reduction sealed 2026-11-06 · revalidatePath removed (was a no-op since the route no longer exists).
  const business = owned.find((b) => b.id === post.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageLiveWithBanner("live_expired", "post retired");
}

// Slice 13b · Live polish
async function resolveOwnerAndLivePost(postId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to edit live posts");
  if (!postId) redirectToManageLiveWithBanner("missing_post_id", "post id required");
  const post = await liveService.getLivePostById(postId);
  if (!post) redirectToManageLiveWithBanner("post_not_found", "live post not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(post.business_id)) {
    redirectToManageLiveWithBanner("not_owner", "you do not own this business's live posts");
  }
  return { session, post, owned };
}

export async function updateLivePostBodyAction(formData: FormData): Promise<never> {
  const postId = String(formData.get("post_id") ?? "").trim();
  const body = String(formData.get("body") ?? "");
  const { post, owned } = await resolveOwnerAndLivePost(postId);
  try {
    await liveService.updateLivePostBody(post.id, body);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageLiveWithBanner("live_body_update_failed", msg);
  }
  revalidatePath("/nex-native/manage/live");
  // Owner directive 2026-11-11 · nex-feed route retired per Scope Reduction sealed 2026-11-06 · revalidatePath removed (was a no-op since the route no longer exists).
  const business = owned.find((b) => b.id === post.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageLiveWithBanner("live_body_updated", post.id.slice(0, 8));
}

export async function extendLivePostExpiryAction(formData: FormData): Promise<never> {
  const postId = String(formData.get("post_id") ?? "").trim();
  const hoursRaw = String(formData.get("hours") ?? "").trim();
  const hours = Number(hoursRaw);
  const { post, owned } = await resolveOwnerAndLivePost(postId);
  try {
    await liveService.extendLivePostExpiry(post.id, hours);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToManageLiveWithBanner("live_extend_failed", msg);
  }
  revalidatePath("/nex-native/manage/live");
  // Owner directive 2026-11-11 · nex-feed route retired per Scope Reduction sealed 2026-11-06 · revalidatePath removed (was a no-op since the route no longer exists).
  const business = owned.find((b) => b.id === post.business_id);
  if (business) revalidatePath(`/nex-native/${business.slug}`);
  redirectToManageLiveWithBanner("live_expiry_extended", `+${hours}h`);
}

// Slice 3f-b · Theme-share toggle
export async function setThemeShareAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const shareStr = String(formData.get("share") ?? "").trim();
  const share = shareStr === "true" || shareStr === "on";

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to change theme sharing");
  if (!otherId) redirectToContactsWithBanner("missing_other", "invalid contact reference");

  try {
    await relationshipService.setThemeShare(session.account.id, otherId, share);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToContactsWithBanner("theme_share_failed", msg);
  }
  revalidatePath("/nex-native/contacts");
  redirectToContactsWithBanner(
    share ? "theme_shared" : "theme_unshared",
    otherId.slice(0, 8),
  );
}

// Wave C Slice 11b · Email lists actions
async function resolveOwnerAndList(listId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to manage lists");
  if (!listId) redirectToEmailListsWithBanner("missing_list_id", "list id required");
  const list = await emailService.getListById(listId);
  if (!list) redirectToEmailListsWithBanner("list_not_found", "list not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(list.business_id)) {
    redirectToEmailListsWithBanner("not_owner", "you do not own this list");
  }
  return { session, list };
}

export async function createEmailListAction(formData: FormData): Promise<never> {
  const name = String(formData.get("name") ?? "");
  const description = String(formData.get("description") ?? "");
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to create a list");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business first");
  try {
    await emailService.createList({
      business_id: business.id, name, description: description || null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListsWithBanner("list_create_failed", msg);
  }
  revalidatePath("/nex-native/manage/email");
  redirectToEmailListsWithBanner("list_created", name.slice(0, 60));
}

export async function deleteEmailListAction(formData: FormData): Promise<never> {
  const listId = String(formData.get("list_id") ?? "").trim();
  const { list } = await resolveOwnerAndList(listId);
  try {
    await emailService.deleteList(list.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListsWithBanner("list_delete_failed", msg);
  }
  revalidatePath("/nex-native/manage/email");
  redirectToEmailListsWithBanner("list_deleted", list.name.slice(0, 60));
}

export async function addEmailSubscriberAction(formData: FormData): Promise<never> {
  const listId = String(formData.get("list_id") ?? "").trim();
  const email = String(formData.get("email") ?? "");
  const { list } = await resolveOwnerAndList(listId);
  try {
    await emailService.addSubscriber({ list_id: list.id, email });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "subscriber_add_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}`);
  redirectToEmailListWithBanner(list.id, "subscriber_added", email.slice(0, 60));
}

// Slice 11c · Campaign actions
async function resolveOwnerAndCampaign(campaignId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in");
  if (!campaignId) redirectToEmailListsWithBanner("missing_campaign_id", "campaign id required");
  const campaign = await emailService.getCampaignById(campaignId);
  if (!campaign) redirectToEmailListsWithBanner("campaign_not_found", "campaign not found");
  const list = await emailService.getListById(campaign.list_id);
  if (!list) redirectToEmailListsWithBanner("list_not_found", "list not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const ownedIds = new Set(owned.map((b) => b.id));
  if (!ownedIds.has(list.business_id)) {
    redirectToEmailListWithBanner(list.id, "not_owner", "you do not own this campaign");
  }
  return { session, campaign, list };
}

export async function createCampaignAction(formData: FormData): Promise<never> {
  const listId = String(formData.get("list_id") ?? "").trim();
  const subject = String(formData.get("subject") ?? "");
  const bodyText = String(formData.get("body_text") ?? "");
  const bodyHtml = String(formData.get("body_html") ?? "");
  const { list } = await resolveOwnerAndList(listId);
  let created;
  try {
    created = await emailService.createCampaign({
      list_id: list.id,
      subject,
      body_text: bodyText,
      body_html: bodyHtml || null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "campaign_create_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}`);
  redirect(`/nex-native/manage/email/${list.id}/campaigns/${created.id}`);
}

export async function updateCampaignAction(formData: FormData): Promise<never> {
  const campaignId = String(formData.get("campaign_id") ?? "").trim();
  const subject = String(formData.get("subject") ?? "");
  const bodyText = String(formData.get("body_text") ?? "");
  const bodyHtml = String(formData.get("body_html") ?? "");
  const { campaign, list } = await resolveOwnerAndCampaign(campaignId);
  try {
    await emailService.updateCampaign(campaign.id, {
      subject,
      body_text: bodyText,
      body_html: bodyHtml || null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "campaign_update_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}/campaigns/${campaign.id}`);
  redirect(`/nex-native/manage/email/${list.id}/campaigns/${campaign.id}?e=campaign_updated&m=${encodeURIComponent(subject.slice(0, 40))}`);
}

export async function dispatchCampaignAction(formData: FormData): Promise<never> {
  const campaignId = String(formData.get("campaign_id") ?? "").trim();
  const { campaign, list } = await resolveOwnerAndCampaign(campaignId);
  let result;
  try {
    result = await emailService.dispatchCampaign(campaign.id, {
      unsubscribe_base_url: process.env.NEX_PUBLIC_BASE_URL
        ? `${process.env.NEX_PUBLIC_BASE_URL}/nex-native/unsubscribe`
        : undefined,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "campaign_dispatch_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}/campaigns/${campaign.id}`);
  const banner = result.adapter_is_dry_run
    ? `dry-run · ${result.sent} sent · ${result.skipped} skipped · adapter=${result.adapter_name}`
    : `${result.sent} sent · ${result.failed} failed · ${result.skipped} skipped`;
  redirect(`/nex-native/manage/email/${list.id}/campaigns/${campaign.id}?e=campaign_dispatched&m=${encodeURIComponent(banner)}`);
}

export async function deleteCampaignAction(formData: FormData): Promise<never> {
  const campaignId = String(formData.get("campaign_id") ?? "").trim();
  const { campaign, list } = await resolveOwnerAndCampaign(campaignId);
  try {
    await emailService.deleteCampaign(campaign.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "campaign_delete_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}`);
  redirectToEmailListWithBanner(list.id, "campaign_deleted", campaign.subject.slice(0, 40));
}

export async function unsubscribeEmailSubscriberAction(formData: FormData): Promise<never> {
  const listId = String(formData.get("list_id") ?? "").trim();
  const subscriberId = String(formData.get("subscriber_id") ?? "").trim();
  const { list } = await resolveOwnerAndList(listId);
  if (!subscriberId) redirectToEmailListWithBanner(list.id, "missing_subscriber_id", "subscriber id required");
  try {
    await emailService.unsubscribeById(subscriberId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToEmailListWithBanner(list.id, "subscriber_unsub_failed", msg);
  }
  revalidatePath(`/nex-native/manage/email/${list.id}`);
  redirectToEmailListWithBanner(list.id, "subscriber_unsubscribed", subscriberId.slice(0, 8));
}

// Wave D Slice 16a · Site builder actions
async function resolveOwnerAndSite(siteId: string) {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in");
  if (!siteId) redirectToSiteBuilderWithBanner("missing_site_id", "site id required");
  const site = await siteService.getSiteById(siteId);
  if (!site) redirectToSiteBuilderWithBanner("site_not_found", "site not found");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned.find((b) => b.id === site.business_id);
  if (!business) redirectToSiteBuilderWithBanner("not_owner", "you do not own this site");
  return { session, site, business };
}

export async function createSiteAction(formData: FormData): Promise<never> {
  const prompt = String(formData.get("prompt") ?? "");
  const templateName = String(formData.get("template_name") ?? "modern-minimal");
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to build a site");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business first");
  let created;
  try {
    created = await siteService.createSite({
      business_id: business.id,
      prompt,
      template_name: templateName as "modern-minimal" | "warm-artisan",
      business: { display_name: business.display_name, description: business.description },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_create_failed", msg);
  }
  revalidatePath("/nex-native/manage/site");
  redirect(`/nex-native/manage/site/${created.id}`);
}

export async function updateSitePromptAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const prompt = String(formData.get("prompt") ?? "");
  const { site, business } = await resolveOwnerAndSite(siteId);
  try {
    await siteService.updateSite(site.id, {
      prompt,
      business: { display_name: business.display_name, description: business.description },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_update_failed", msg);
  }
  revalidatePath(`/nex-native/manage/site/${site.id}`);
  redirect(`/nex-native/manage/site/${site.id}?e=site_updated&m=${encodeURIComponent("prompt regenerated")}`);
}

export async function publishSiteAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const { site } = await resolveOwnerAndSite(siteId);
  try { await siteService.publishSite(site.id); }
  catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_publish_failed", msg);
  }
  revalidatePath(`/nex-native/manage/site/${site.id}`);
  revalidatePath(`/nex-native/site/${site.view_token}`);
  redirect(`/nex-native/manage/site/${site.id}?e=site_published&m=${encodeURIComponent("live")}`);
}

// Wave D Slice 16g · NEX AI Builder · spec-driven create (Engine 2)
export async function generateSiteFromPromptAction(formData: FormData): Promise<never> {
  const prompt = String(formData.get("prompt") ?? "");
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business first");
  let created;
  try {
    const genResult = await DEFAULT_SITE_GEN_ADAPTER.generate({
      prompt,
      business: {
        business_id: business.id,
        display_name: business.display_name,
        description: business.description,
      },
    });
    created = await siteService.applySpec(genResult.spec, {
      business: { display_name: business.display_name, description: business.description },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("ai_generation_failed", msg);
  }
  revalidatePath("/nex-native/manage/site");
  redirect(`/nex-native/manage/site/${created.id}?e=site_updated&m=${encodeURIComponent(`AI-generated · adapter=${DEFAULT_SITE_GEN_ADAPTER.name}`)}`);
}

// Wave 4A · Template Picker · deterministic template-driven site build.
// Consumes a real registry entry + real NEX business, produces a coherent
// spec by construction, applies via applySpec which fires the Wave 3
// coherence gate. Never prompts the LLM: this is the "I want a real
// bakery site, not a mystery spec" path.
export async function startTemplateBuildAction(formData: FormData): Promise<never> {
  const templateId = String(formData.get("template_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in");
  const owned = await businessService.listBusinessesByOwner(session.account.id);
  const business = owned[0];
  if (!business) redirectToOnboardingWithError("no_business", "create a business first");

  const templates = await import("@/lib/nex-native/site-templates");
  const template = templates.getTemplate(templateId);
  if (!template) {
    const qs = new URLSearchParams({ e: "unknown_template", m: `template '${templateId}' not in registry` });
    redirect(`/nex-native/manage/site/new?${qs.toString()}`);
  }
  const spec = templates.buildSpecFromTemplate(template, {
    business_id: business.id,
    display_name: business.display_name,
    description: business.description,
  });
  let created;
  try {
    created = await siteService.applySpec(spec, {
      business: { display_name: business.display_name, description: business.description },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "coherence_or_shape_failure", m: msg });
    redirect(`/nex-native/manage/site/new?${qs.toString()}`);
  }
  revalidatePath("/nex-native/manage/site");
  revalidatePath(`/nex-native/manage/site/${created.id}`);
  redirect(`/nex-native/manage/site/${created.id}?e=site_updated&m=${encodeURIComponent(`built from template ${template.id}`)}`);
}

// Slice 16e · direct field update (Engine 1)
export async function updateSiteFieldAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const field = String(formData.get("field") ?? "").trim();
  const value = String(formData.get("value") ?? "");
  const { site } = await resolveOwnerAndSite(siteId);
  try {
    await siteService.updateSiteField(site.id, field as never, value);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_field_update_failed", msg);
  }
  revalidatePath(`/nex-native/manage/site/${site.id}`);
  revalidatePath(`/nex-native/site/${site.view_token}`);
  redirect(`/nex-native/manage/site/${site.id}?e=site_updated&m=${encodeURIComponent(`${field} saved`)}`);
}

export async function updateSiteSectionsAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const orderedRaw = String(formData.get("sections_ordered") ?? "").trim();
  const { site } = await resolveOwnerAndSite(siteId);
  const sections = orderedRaw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  try {
    await siteService.updateSiteSections(site.id, sections as never);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_sections_update_failed", msg);
  }
  revalidatePath(`/nex-native/manage/site/${site.id}`);
  revalidatePath(`/nex-native/site/${site.view_token}`);
  redirect(`/nex-native/manage/site/${site.id}?e=site_updated&m=${encodeURIComponent("sections updated")}`);
}

export async function unpublishSiteAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const { site } = await resolveOwnerAndSite(siteId);
  try { await siteService.unpublishSite(site.id); }
  catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_unpublish_failed", msg);
  }
  revalidatePath(`/nex-native/manage/site/${site.id}`);
  redirect(`/nex-native/manage/site/${site.id}?e=site_unpublished&m=${encodeURIComponent("draft")}`);
}

export async function deleteSiteAction(formData: FormData): Promise<never> {
  const siteId = String(formData.get("site_id") ?? "").trim();
  const { site } = await resolveOwnerAndSite(siteId);
  try { await siteService.deleteSite(site.id); }
  catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToSiteBuilderWithBanner("site_delete_failed", msg);
  }
  revalidatePath("/nex-native/manage/site");
  redirectToSiteBuilderWithBanner("site_deleted", site.prompt.slice(0, 40) || "site");
}

// Slice 12b · Banner share-to-chat
export async function shareBannerToChatAction(formData: FormData): Promise<never> {
  const bannerId = String(formData.get("banner_id") ?? "").trim();

  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to message a business");
  if (!bannerId) redirectToInboxWithError("missing_banner_id", "banner id required");

  const banner = await bannerService.getBannerById(bannerId);
  if (!banner) redirectToInboxWithError("banner_not_found", "banner not found");
  if (banner.status !== "live") {
    redirectToInboxWithError("banner_not_live", "this banner is not live");
  }

  const business = await businessService.getBusinessById(banner.business_id);
  if (!business) redirectToInboxWithError("business_not_found", "business not found");

  if (business.owner_account_id === session.account.id) {
    const qs = new URLSearchParams({
      e: "own_banner",
      m: "you own this banner · buyers see the share button, not you",
    });
    redirect(`/${business.slug}?${qs.toString()}`);
  }

  // Product context: banner may reference a product · thread scopes to it if so.
  const aboutProductId = banner.product_id ?? null;
  let productName: string | null = null;
  if (aboutProductId) {
    const prod = await productService.getProductById(aboutProductId);
    productName = prod?.name ?? null;
  }

  let conversation = await conversationService.findLatestCustomerConversation({
    customer_account_id: session.account.id,
    business_id: business.id,
    about_product_id: aboutProductId,
  });
  if (!conversation) {
    conversation = await conversationService.createConversation({
      business_id: business.id,
      about_product_id: aboutProductId,
    });
    await conversationService.addParticipant({
      conversation_id: conversation.id,
      account_id: session.account.id,
      side: "customer",
    });
    await conversationService.addParticipant({
      conversation_id: conversation.id,
      account_id: business.owner_account_id,
      side: "business",
    });
  }

  const productLine = productName ? `\nProduct: ${productName}` : "";
  const subLine = banner.subline ? `\n${banner.subline}` : "";
  const body =
    `Hello · I'm reaching out about your live banner:\n\n` +
    `"${banner.headline}"${subLine}${productLine}`;

  try {
    await conversationService.postMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "share_failed", m: msg });
    redirect(`/${business.slug}?${qs.toString()}`);
  }

  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Banner share reaches a business via the legacy
  // conversation surface · still a first interaction.
  await markInstallEligible();

  revalidatePath(`/nex-native/conversations`);
  revalidatePath(`/nex-native/conversations/${conversation.id}`);
  redirect(`/nex-native/conversations/${conversation.id}`);
}

// ---------------------------------------------------------------------------
// Friends actions (Wave B Slice 9b · on top of 9a backend)
// ---------------------------------------------------------------------------

export async function sendFriendInviteAction(formData: FormData): Promise<never> {
  const rawHandle = String(formData.get("handle") ?? "").trim().toLowerCase();
  // Accept "36474" as a shortcut for "nex-36474"
  const handle = rawHandle.startsWith("nex-") ? rawHandle : `nex-${rawHandle}`;
  // Owner directive 2026-10-17 · profile-page callers pass a
  // whitelisted return_to so the user lands BACK on the target
  // profile after send (Connect button flips to "Invite sent ·
  // waiting" in place) instead of bouncing to the Friends banner.
  // Any caller that omits return_to keeps the sealed Friends-banner
  // behaviour.
  const returnTo = sanitizeNexReturnTo(formData.get("return_to"));

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to add a friend");
  }
  if (!/^nex-[0-9]{5,}$/.test(handle)) {
    redirectToFriendsWithBanner("invalid_handle", "handle must be a NEX identity · e.g. nex-36474");
  }
  const target = await accountService.getAccountByNexHandle(handle);
  if (!target) {
    redirectToFriendsWithBanner("handle_not_found", `no NEX identity matches ${handle}`);
  }
  if (target.id === session.account.id) {
    redirectToFriendsWithBanner("self_friend", "you cannot friend yourself");
  }
  try {
    await friendService.sendInvite(session.account.id, target.id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("invite_failed", msg);
  }
  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Successfully adding a first contact (friend invite)
  // qualifies the user to see the install promotion.
  await markInstallEligible();
  revalidatePath("/nex-native/friends");
  revalidatePath("/nex-native/contacts");
  if (returnTo) {
    // Revalidate the caller's path so the pending-outgoing state
    // (Connect → "Invite sent · waiting") renders on first paint.
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  redirectToFriendsWithBanner("invite_sent", handle);
}

/** Whitelist a `return_to` FormData value so callers can't open-redirect
 *  us off /nex-native/*. Rejects anything without the correct prefix. */
function sanitizeNexReturnTo(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return null;
  return s.startsWith("/nex-native/") ? s : null;
}

export async function acceptFriendInviteAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const returnTo = sanitizeNexReturnTo(formData.get("return_to"));
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to respond to invites");
  }
  if (!otherId) {
    redirectToFriendsWithBanner("missing_other", "invalid invite reference");
  }
  try {
    await friendService.respondToInvite(session.account.id, otherId, "accept");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("accept_failed", msg);
  }
  // NEX-022 · install-promotion engagement gate. Owner-sealed
  // 2026-11-24. Accepting a friend invite establishes a new contact
  // and so qualifies as the "add contact" trigger just like
  // sendFriendInviteAction does on the inviter side.
  await markInstallEligible();
  revalidatePath("/nex-native/friends");
  if (returnTo) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  redirectToFriendsWithBanner("accepted", otherId.slice(0, 8));
}

export async function declineFriendInviteAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const returnTo = sanitizeNexReturnTo(formData.get("return_to"));
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to respond to invites");
  }
  if (!otherId) {
    redirectToFriendsWithBanner("missing_other", "invalid invite reference");
  }
  try {
    await friendService.respondToInvite(session.account.id, otherId, "decline");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("decline_failed", msg);
  }
  revalidatePath("/nex-native/friends");
  if (returnTo) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  redirectToFriendsWithBanner("declined", otherId.slice(0, 8));
}

// Slice 9d · block user
export async function blockAccountAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to block");
  if (!otherId) redirectToFriendsWithBanner("missing_other", "invalid account reference");
  try {
    await friendService.blockAccount(session.account.id, otherId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("block_failed", msg);
  }
  revalidatePath("/nex-native/friends");
  revalidatePath("/nex-native/contacts");
  redirectToFriendsWithBanner("blocked", otherId.slice(0, 8));
}

export async function unblockAccountAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to unblock");
  if (!otherId) redirectToFriendsWithBanner("missing_other", "invalid account reference");
  try {
    await friendService.unblockAccount(session.account.id, otherId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("unblock_failed", msg);
  }
  revalidatePath("/nex-native/friends");
  revalidatePath("/nex-native/contacts");
  redirectToFriendsWithBanner("unblocked", otherId.slice(0, 8));
}

// Slice 9c · unfriend
export async function removeFriendAction(formData: FormData): Promise<never> {
  const otherId = String(formData.get("other_account_id") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to remove a friend");
  if (!otherId) redirectToFriendsWithBanner("missing_other", "invalid friend reference");
  try {
    await friendService.removeFriend(session.account.id, otherId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToFriendsWithBanner("remove_failed", msg);
  }
  revalidatePath("/nex-native/friends");
  redirectToFriendsWithBanner("friend_removed", "friendship removed");
}

export async function customerCancelOrderAction(formData: FormData): Promise<never> {
  const orderId = String(formData.get("order_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to manage your order");
  }
  if (!orderId) {
    redirect("/nex-native/orders");
  }

  const order = await orderService.getOrderById(orderId);
  if (!order) {
    redirect("/nex-native/orders");
  }
  if (order.customer_account_id !== session.account.id) {
    // Silently redirect · never leak existence of another user's order
    redirect("/nex-native/orders");
  }
  if (order.state !== "created" && order.state !== "pending") {
    const qs = new URLSearchParams({
      e: "cannot_cancel",
      m: `orders in state '${order.state}' cannot be cancelled by the buyer · message the seller for a refund`,
    });
    redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
  }

  try {
    await commerceService.cancelOrder(orderId, session.account.id, reason);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "cancel_failed", m: msg });
    redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
  }

  revalidatePath("/nex-native/orders");
  revalidatePath(`/nex-native/orders/${orderId}`);
  const qs = new URLSearchParams({ e: "cancelled", m: "order cancelled" });
  redirect(`/nex-native/orders/${orderId}?${qs.toString()}`);
}

// ---------------------------------------------------------------------------
// Customer place-order (Slice 4b · offline payment doctrine)
// ---------------------------------------------------------------------------

export async function placeOrderAction(formData: FormData): Promise<never> {
  const productId = String(formData.get("product_id") ?? "").trim();
  const idempotencyKey = String(formData.get("idempotency_key") ?? "").trim() || undefined;
  const customerNoteRaw = String(formData.get("customer_note") ?? "");

  // 2026-11-18 · R4 retail refusal · wholesale orders use
  // `initiateWholesaleOrderAction` behind a server-persisted
  // discriminator · never the retail product-page checkout. A
  // formData indicator is either tampering or mis-wired UI · refuse.
  const wholesaleIndicator = String(
    formData.get("wholesale_quote_id") ?? "",
  ).trim();
  if (wholesaleIndicator.length > 0) {
    redirectToInboxWithError(
      "wholesale_wrong_entry_point",
      "wholesale orders use a separate flow",
    );
  }

  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to place an order");
  }
  if (!productId) {
    redirectToInboxWithError("missing_product_id", "product id required");
  }

  const product = await productService.getProductById(productId);
  if (!product) {
    redirectToInboxWithError("product_not_found", "product not found");
  }
  if (product.status !== "live") {
    redirectToInboxWithError("product_not_live", "this product is not available right now");
  }

  const business = await businessService.getBusinessById(product.business_id);
  if (!business) {
    redirectToInboxWithError("business_not_found", "business not found");
  }

  if (business.owner_account_id === session.account.id) {
    const qs = new URLSearchParams({
      e: "own_business",
      m: "you own this business · manage orders from the queue",
    });
    redirect(`/${business.slug}?${qs.toString()}`);
  }

  let conversation = await conversationService.findLatestCustomerConversation({
    customer_account_id: session.account.id,
    business_id: business.id,
    about_product_id: product.id,
  });
  if (!conversation) {
    conversation = await conversationService.createConversation({
      business_id: business.id,
      about_product_id: product.id,
    });
    await conversationService.addParticipant({
      conversation_id: conversation.id,
      account_id: session.account.id,
      side: "customer",
    });
    await conversationService.addParticipant({
      conversation_id: conversation.id,
      account_id: business.owner_account_id,
      side: "business",
    });
  }

  const customerNote = customerNoteRaw.trim().length === 0 ? null : customerNoteRaw.trim();
  if (customerNote !== null && customerNote.length > 500) {
    const qs = new URLSearchParams({
      e: "long_note",
      m: "note too long · max 500 characters",
    });
    redirect(`/${business.slug}?${qs.toString()}`);
  }

  // Payment-gateway orchestration · owner-sealed 2026-11-10 ·
  // NEX is NEVER in the money flow. We only decide which of the
  // seller's configured surfaces to send the buyer to:
  //   · 0 methods → buyer and seller arrange via existing chat
  //   · 1 method  → direct to that method's checkout page
  //   · 2+ methods → buyer picks on /pay
  // The resolver fails soft · a dependency outage ⇒ no methods ⇒
  // chat fallback · the buyer is NEVER blocked from ordering.
  const { methods, destination } = await getCheckoutDestinationForBusiness(business.id);

  let order;
  try {
    order = await orderService.createOrder({
      customer_account_id: session.account.id,
      product_id: product.id,
      source_conversation_id: conversation.id,
      idempotency_key: idempotencyKey,
      customer_note: customerNote,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const qs = new URLSearchParams({ e: "order_create_failed", m: msg });
    redirect(`/${business.slug}?${qs.toString()}`);
  }

  // Owner directive 2026-11-23 · no seller push at order create. The
  // seller is notified ONLY after a verified settled payment via the
  // Stripe / PayPal webhook branches (see notifySellerPaidOrder). The
  // order row is still persisted above · it will appear in the
  // seller's /manage/orders queue as unpaid until a settlement event
  // fires.

  // Tag payment_method based on the resolver outcome. Multi-method
  // picker leaves the tag unset until the buyer picks. chat_only
  // leaves it unset because there is no gateway involved. Fail-soft:
  // mig 320 may not be applied yet in the current environment.
  try {
    if (destination.kind === "qr") {
      await orderService.setPaymentMethod(order.id, "qr_manual");
      await orderService.transitionOrderState(
        order.id,
        "pending",
        session.account.id,
        { event: "awaiting_manual_payment", payment_method: "qr_manual" },
      );
    } else if (destination.kind === "paypal") {
      await orderService.setPaymentMethod(order.id, "paypal");
      await orderService.transitionOrderState(
        order.id,
        "pending",
        session.account.id,
        { event: "awaiting_paypal", payment_method: "paypal" },
      );
    } else if (destination.kind === "qris_dynamic") {
      await orderService.setPaymentMethod(order.id, "qris_dynamic");
      await orderService.transitionOrderState(
        order.id,
        "pending",
        session.account.id,
        { event: "awaiting_qris_dynamic", payment_method: "qris_dynamic" },
      );
    } else if (destination.kind === "picker") {
      // Transition to pending without a method tag · buyer selects on /pay.
      await orderService.transitionOrderState(
        order.id,
        "pending",
        session.account.id,
        {
          event: "awaiting_method_selection",
          methods_available: {
            qr_manual: methods.qr_manual,
            paypal: methods.paypal,
            qris_dynamic: methods.qris_dynamic,
          },
        },
      );
    } else {
      // chat_only · order stays in `created` state · no gateway to await.
      await orderService.recordOrderEvent({
        order_id: order.id,
        event: "awaiting_chat_arrangement",
        actor_account_id: session.account.id,
        metadata: { note: "no gateway configured · buyer and seller arrange via chat" },
      });
    }
  } catch { /* silent · P5 metadata is additive */ }

  // Always post a chat message so both parties see the order details.
  try {
    const noteLine = customerNote ? `\nBuyer note: ${customerNote}` : "";
    const paymentLine =
      destination.kind === "chat_only"
        ? "Payment: please arrange with seller via this chat."
        : destination.kind === "qr"
          ? "Payment: open the order to scan the seller's QR."
          : destination.kind === "paypal"
            ? "Payment: open the order to pay with PayPal."
            : destination.kind === "qris_dynamic"
              ? "Payment: open the order to pay via QRIS."
              : "Payment: open the order to choose how to pay.";
    await conversationService.postMessage({
      conversation_id: conversation.id,
      sender_account_id: session.account.id,
      body:
        `Order placed · ${product.name} · ${product.currency} ${(product.price_pence / 100).toFixed(2)}\n` +
        `Order id: ${order.id.slice(0, 8)}\n` +
        paymentLine +
        noteLine,
    });
  } catch {
    /* non-fatal · the order exists · the message is a UX affordance */
  }

  revalidatePath("/nex-native/orders");
  revalidatePath(`/nex-native/orders/${order.id}`);
  revalidatePath(`/nex-native/conversations/${conversation.id}`);
  redirect(destination.url(order.id));
}

// ---------------------------------------------------------------------------
// Bridge 2 · nex_account_profile actions (migration 042)
// ---------------------------------------------------------------------------

function redirectToKindStepWithError(code: string, message: string): never {
  // 2026-11-25 · Cycle-14 F2 · retired `/nex-native/create-account/kind`
  // → sealed signup on `/nex-native/sign-in?mode=signup`. The signup
  // form reads `kind` off the query string so the account kind survives
  // the error-bounce round-trip.
  const qs = new URLSearchParams({ mode: "signup", e: code, m: message });
  redirect(`/nex-native/sign-in?${qs.toString()}`);
}

function redirectToProfileWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/settings/profile?${qs.toString()}`);
}

/** Onboarding step · "What best describes what you do?" · sets kind on the
 *  caller's nex_account_profile (upsert). No other profile fields touched.
 *  On success, redirects to the inbox. */
export async function setProfileKindAction(formData: FormData): Promise<never> {
  const raw = String(formData.get("kind") ?? "").trim();
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to answer this");
  }
  if (!raw) {
    redirectToKindStepWithError("missing_kind", "Choose one so we know how to help.");
  }
  if (!NEX_ACCOUNT_KINDS.includes(raw as NexAccountKind)) {
    redirectToKindStepWithError("invalid_kind", `unknown kind '${raw}'`);
  }
  try {
    await accountProfileService.upsertProfile(session.account.id, {
      kind: raw as NexAccountKind,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToKindStepWithError("kind_save_failed", msg);
  }
  revalidatePath("/nex-native/conversations");
  revalidatePath("/nex-native/settings/profile");
  // Bridge 42 · face enrolment step retired. Users who manually visit
  // /kind (no longer part of the auto flow) now continue to the
  // contacts hub after saving their kind.
  redirect("/nex-native/chat");
}

// ---------------------------------------------------------------------------
// Bridge 2c · profile avatar upload (migration 045)
// ---------------------------------------------------------------------------

const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const AVATAR_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const AVATAR_TYPE_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Accept a File from the settings/profile form, validate MIME + size,
 *  upload it to the public `nex-avatars` Supabase Storage bucket under
 *  `{account_id}/avatar-{timestamp}.{ext}`, and persist the resulting
 *  public URL into nex_account_profile.avatar_url. */
export async function uploadAvatarAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in to upload a profile image");

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    redirectToProfileWithBanner("avatar_missing_file", "Pick an image to upload.");
  }
  if (file.size > AVATAR_MAX_BYTES) {
    redirectToProfileWithBanner(
      "avatar_too_large",
      `Image must be ≤ 5 MB · yours is ${(file.size / 1024 / 1024).toFixed(1)} MB`,
    );
  }
  if (!AVATAR_ALLOWED_TYPES.has(file.type)) {
    redirectToProfileWithBanner(
      "avatar_wrong_type",
      `Only JPEG, PNG, and WebP images are allowed · got ${file.type || "unknown"}`,
    );
  }

  const ext = AVATAR_TYPE_TO_EXT[file.type]!;
  const path = `${session.account.id}/avatar-${Date.now()}.${ext}`;

  const admin = (await import("@/lib/nex-native/supabase-admin")).nexSupabaseAdmin;
  const bytes = new Uint8Array(await file.arrayBuffer());

  const uploadResult = await admin.storage
    .from("nex-avatars")
    .upload(path, bytes, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
  if (uploadResult.error) {
    redirectToProfileWithBanner(
      "avatar_upload_failed",
      uploadResult.error.message.slice(0, 200),
    );
  }

  const publicUrl = admin.storage.from("nex-avatars").getPublicUrl(path).data.publicUrl;
  if (!publicUrl) {
    redirectToProfileWithBanner("avatar_url_missing", "Upload succeeded but URL missing.");
  }

  // Bridge 40 · when the file arrived via the live-camera flow with
  // MediaPipe face detection, the client attaches face_verified=true.
  // We flip the profile flag alongside the URL so the Verified
  // Personal ✓ tick can compute correctly. File-upload paths (or
  // camera-refused fallbacks) leave the flag false.
  const faceVerifiedRaw = String(formData.get("face_verified") ?? "");
  const faceVerified = faceVerifiedRaw === "true";

  try {
    await accountProfileService.upsertProfile(session.account.id, {
      avatar_url: publicUrl,
      avatar_face_verified: faceVerified,
    });
  } catch (e) {
    redirectToProfileWithBanner(
      "avatar_save_failed",
      e instanceof Error ? e.message.slice(0, 200) : "unknown",
    );
  }

  revalidatePath("/nex-native/settings/profile");
  revalidatePath("/nex-native/home");
  revalidatePath("/nex-native/chat");
  redirectToProfileWithBanner("profile_saved", "Profile image updated.");
}

function parseCsvList(raw: string): string[] {
  if (typeof raw !== "string" || raw.trim().length === 0) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Full profile editor · settings/profile form target · every field optional
 *  · empty inputs become null · saves via account-profile-service which
 *  validates against migration 042 CHECK constraints. */
export async function updateProfileAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) {
    redirectToInboxWithError("unauthenticated", "sign in to edit your profile");
  }
  const kindRaw = String(formData.get("kind") ?? "").trim();
  const headline = String(formData.get("headline") ?? "");
  const bio = String(formData.get("bio") ?? "");
  const profession = String(formData.get("profession") ?? "");
  const locationLabel = String(formData.get("location_label") ?? "");
  const skillsRaw = String(formData.get("skills") ?? "");
  const lookingForRaw = String(formData.get("looking_for") ?? "");
  // Bridge 38 · personal profiles are never Directory-listed, so
  // is_public arrives as a hidden "false" string from the form.
  // Legacy "on" checkbox format still supported for safety.
  const isPublicRaw = String(formData.get("is_public") ?? "");
  const isPublic = isPublicRaw === "on" || isPublicRaw === "true";

  // Phase 3A · migration 134 · explicit opt-in. The Settings UI posts
  // an unchecked checkbox as missing (empty string), checked as "on".
  // Default to FALSE on every save unless the owner explicitly ticked
  // the discoverability toggle in the Personal tab. `is_public` is
  // never repurposed for this · the two columns are independent.
  const isDiscoverableRaw = String(formData.get("is_discoverable") ?? "");
  const isDiscoverable =
    isDiscoverableRaw === "on" || isDiscoverableRaw === "true";

  // Bridge 39 · structured day-to-day activity + cascading follow-ups.
  const dailyActivityRaw = String(formData.get("daily_activity") ?? "").trim();
  const dailyActivityDetail = {
    field_of_study: String(formData.get("da_field_of_study") ?? ""),
    institution: String(formData.get("da_institution") ?? ""),
    year: String(formData.get("da_year") ?? ""),
    business: String(formData.get("da_business") ?? ""),
    industry: String(formData.get("da_industry") ?? ""),
    company: String(formData.get("da_company") ?? ""),
    role: String(formData.get("da_role") ?? ""),
    seeking: String(formData.get("da_seeking") ?? ""),
    since_month: String(formData.get("da_since_month") ?? ""),
    note: String(formData.get("da_note") ?? ""),
  };

  let kind: NexAccountKind | null = null;
  if (kindRaw !== "" && kindRaw !== "unset") {
    if (!NEX_ACCOUNT_KINDS.includes(kindRaw as NexAccountKind)) {
      redirectToProfileWithBanner("invalid_kind", `unknown kind '${kindRaw}'`);
    }
    kind = kindRaw as NexAccountKind;
  }

  // Phase 3A Adoption-Ready UX · capture previous discoverability
  // BEFORE the save so we can detect whether the toggle flipped and
  // emit a specific banner code. Fetch is best-effort · missing data
  // just degrades to the generic "profile_saved" banner.
  let previousDiscoverable: boolean | null = null;
  try {
    const current = await accountProfileService.getProfileByAccountId(
      session.account.id,
    );
    previousDiscoverable = current?.is_discoverable ?? false;
  } catch {
    previousDiscoverable = null;
  }

  try {
    await accountProfileService.upsertProfile(session.account.id, {
      kind,
      headline,
      bio,
      profession,
      location_label: locationLabel,
      skills: parseCsvList(skillsRaw),
      looking_for: parseCsvList(lookingForRaw),
      is_public: isPublic,
      is_discoverable: isDiscoverable,
      // Service layer runs assertDailyActivity (empty / "unset" → null)
      // and sanitiseDailyActivityDetail (drops empty values). Passing
      // the raw form strings through is safe.
      daily_activity: dailyActivityRaw as NexDailyActivity,
      daily_activity_detail: dailyActivityDetail,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToProfileWithBanner("profile_save_failed", msg);
  }
  revalidatePath("/nex-native/settings/profile");
  // Phase 3A Adoption-Ready UX · tailor the banner based on whether
  // the discoverability toggle actually changed state. Three paths:
  //   · changed OFF → ON  · "profile_saved_discoverable_on"
  //   · changed ON → OFF  · "profile_saved_discoverable_off"
  //   · unchanged         · generic "profile_saved"
  if (previousDiscoverable !== null && previousDiscoverable !== isDiscoverable) {
    if (isDiscoverable) {
      redirectToProfileWithBanner(
        "profile_saved_discoverable_on",
        "Your profile is now discoverable on NEX.",
      );
    } else {
      redirectToProfileWithBanner(
        "profile_saved_discoverable_off",
        "Your profile is no longer discoverable.",
      );
    }
  }
  redirectToProfileWithBanner("profile_saved", "Profile saved.");
}

// ---------------------------------------------------------------------------
// Phase 4A · premium theme intro-video · mark-seen server action.
// ---------------------------------------------------------------------------
//
// Called by the ThemeIntroInterstitial client component when the video
// ends (or when the hard 5s safety ceiling fires). Fire-and-forget by
// design: the chat has already opened when this fires. If the DB write
// fails the user sees the intro once more next time · worst case · no
// user-visible breakage.
//
// Takes a plain string so it can be invoked from both FormData-style
// and useTransition-style client code without reshaping the signature.

/** Phase 4A · fire-and-forget. The returned promise resolves to true
 *  on success, false on validation error. Errors are never thrown.
 *  Callers invoke this but do not block UI on its completion. */
export async function markThemeIntroSeenAction(
  themeId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const session = await resolveNexAppSessionFromContext();
    if (!session) return { ok: false, reason: "unauthenticated" };
    if (typeof themeId !== "string" || themeId.length === 0 || themeId.length > 120) {
      return { ok: false, reason: "invalid theme_id" };
    }
    const { markThemeIntroSeen } = await import(
      "@/lib/nex-native/theme-intro-service"
    );
    await markThemeIntroSeen(session.account.id, themeId);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

// ---------------------------------------------------------------------------
// Admin tier management · migration 046 · package doctrine (sealed 2026-09-27)
// ---------------------------------------------------------------------------

function redirectToAdminTierWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/admin/tier?${qs.toString()}`);
}

/** Dev-admin-only server action to promote or demote an account tier.
 *
 *  Gate stack (BOTH must pass):
 *    1 · env `NEX_ALLOW_DEV_ADMIN=1` (never enabled in production)
 *    2 · caller's session is the provisioned dev-admin account
 *        (`dev-admin@nex-native.local`)
 *
 *  On success: sets `tier` and `bisnis_expires_at` on the target account
 *  and redirects back to /admin/tier with a success banner.
 *
 *  Phase 1 of the Indonesia payment sequence · unblocks first paying
 *  customers before wallet/subscription infra exists.
 */
export async function adminSetAccountTierAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in first");

  // Owner-sealed 2026-10-17 Phase 2.1 · INDEPENDENT server-action gate.
  // Previously this action gated on the hardcoded
  // `dev-admin@nex-native.local` email check. Now gated on
  // nex_account.hq_role = 'admin' via the sealed server-only helper.
  // CRITICAL: this gate runs INDEPENDENTLY of the /admin/tier page
  // gate · a direct invocation of this action (e.g. forged form POST
  // from outside the admin surface) must be rejected on its own
  // merits · do NOT assume the page-level check protects us.
  // The gate uses a non-revealing banner ("This action is not
  // available") rather than leaking the specific role requirement.
  const {
    requireHqAdmin,
    isHqAuthorizationError,
  } = await import("@/lib/nex-native/hq-authorization");
  try {
    await requireHqAdmin(session.account.id);
  } catch (e) {
    if (isHqAuthorizationError(e)) {
      redirectToAdminTierWithBanner(
        "not_authorised",
        "This action is not available.",
      );
    }
    throw e;
  }

  const emailRaw = String(formData.get("email") ?? "").trim().toLowerCase();
  const tierRaw = String(formData.get("tier") ?? "").trim();
  const monthsRaw = String(formData.get("months") ?? "1").trim();
  // Bridge 57c · subscription_plan on the same admin form so ops
  // records WHICH package the buyer paid for (drives the tier-page
  // label). "auto" means derive from tier + months (default rules
  // below · keeps ops onboarding a Bisnis-only workflow quick).
  const planRaw = String(formData.get("subscription_plan") ?? "auto").trim();

  if (!emailRaw) redirectToAdminTierWithBanner("missing_email", "enter an account email");
  if (!NEX_ACCOUNT_TIERS.includes(tierRaw as NexAccountTier)) {
    redirectToAdminTierWithBanner("invalid_tier", `unknown tier '${tierRaw}'`);
  }
  const tier = tierRaw as NexAccountTier;
  const months = Number(monthsRaw);
  if (!Number.isFinite(months) || months < 0 || months > 120) {
    redirectToAdminTierWithBanner("invalid_months", "months must be a number 0-120");
  }
  const validPlans = new Set(["auto", "buy", "ringan", "bisnis", "custom", "none"]);
  if (!validPlans.has(planRaw)) {
    redirectToAdminTierWithBanner(
      "invalid_plan",
      `unknown subscription_plan '${planRaw}'`,
    );
  }

  // Look up the target account by email → supabase auth → nex_account
  const list = await nexSupabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const found = (list.data?.users ?? []).find((u) => (u.email ?? "").toLowerCase() === emailRaw);
  if (!found) {
    redirectToAdminTierWithBanner("no_auth_user_for_email", `no auth user for ${emailRaw}`);
  }
  const targetAcc = await nexSupabaseAdmin
    .from("nex_account")
    .select("id, display_name")
    .eq("supabase_user_id", found.id)
    .maybeSingle();
  if (targetAcc.error || !targetAcc.data) {
    redirectToAdminTierWithBanner(
      "no_nex_account",
      `no nex_account for auth user ${emailRaw}`,
    );
  }
  const target = targetAcc.data as { id: string; display_name: string };

  // Compute expiry for paid tiers
  let bisnisExpiresAt: string | null = null;
  if (tier === "bisnis" || tier === "pro") {
    if (months > 0) {
      const expiry = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
      bisnisExpiresAt = expiry.toISOString();
    } else {
      // months=0 → indefinite subscription (admin comp · never lapses)
      bisnisExpiresAt = null;
    }
  }

  // Bridge 57c · resolve subscription_plan. "auto" picks a sensible
  // default given the tier + months: bisnis subscription for paid
  // tiers, null (gratis) for downgrades. Ops can override explicitly
  // for ringan / buy / custom / none.
  let subscriptionPlan: string | null;
  if (planRaw === "none" || tier === "gratis") {
    subscriptionPlan = null;
  } else if (planRaw === "auto") {
    subscriptionPlan = tier === "bisnis" || tier === "pro" ? "bisnis" : null;
  } else {
    subscriptionPlan = planRaw;
  }

  const upd = await nexSupabaseAdmin
    .from("nex_account")
    .update({
      tier,
      bisnis_expires_at: bisnisExpiresAt,
      subscription_plan: subscriptionPlan,
    })
    .eq("id", target.id);
  if (upd.error) {
    redirectToAdminTierWithBanner("update_failed", upd.error.message);
  }

  // Bridge 57c · drop a confirmation message from NEX1 into the
  // buyer's peer chat so they see the activation land in-app. Best-
  // effort · a failure here doesn't undo the tier update.
  //
  // P3 Phase 3 · owner-authorised 2026-11-23 · now routes through the
  // approved `plan_activation` GenericNoticeTemplate. The admin does
  // NOT supply any text · `plan` is narrowed to the closed enum
  // ("ringan" | "custom" | "buy" | "bisnis"; unknown values fall to
  // "bisnis" as the lifetime-admin-comp default) and `expires_on` is
  // the ISO calendar date (YYYY-MM-DD) extracted from the validated
  // bisnisExpiresAt computed above · or null for lifetime. The
  // template renderer owns the full user-visible string.
  if (tier !== "gratis") {
    try {
      const { NEX_OFFICIAL_ACCOUNT_ID } = await import(
        "@/lib/nex-native/nex-official"
      );
      const conv =
        await peerConversationService.getOrCreatePeerConversation(
          NEX_OFFICIAL_ACCOUNT_ID,
          target.id,
        );
      // Narrow subscriptionPlan to the template's closed enum. Any
      // unknown value (should not reach here after planRaw validation
      // above, but defence in depth) falls to "bisnis" · matches the
      // previous fall-through label "NEX Bisnis".
      const templatePlan: "ringan" | "custom" | "buy" | "bisnis" =
        subscriptionPlan === "ringan" ||
        subscriptionPlan === "custom" ||
        subscriptionPlan === "buy" ||
        subscriptionPlan === "bisnis"
          ? subscriptionPlan
          : "bisnis";
      // Extract the calendar-date portion of the ISO timestamp. The
      // template renderer re-validates this against /^\d{4}-\d{2}-\d{2}$/
      // and will throw if the shape is wrong · a fresh-defence against
      // a future upstream change that changes bisnisExpiresAt format.
      const templateExpiresOn =
        bisnisExpiresAt && /^\d{4}-\d{2}-\d{2}/.test(bisnisExpiresAt)
          ? bisnisExpiresAt.slice(0, 10)
          : null;
      await peerMessageService.sendGenericNotice({
        conversation_id: conv.id,
        sender_account_id: NEX_OFFICIAL_ACCOUNT_ID,
        template: {
          kind: "plan_activation",
          plan: templatePlan,
          expires_on: templateExpiresOn,
        },
      });
    } catch (e) {
      // sendGenericNotice can still fail for infrastructure reasons
      // (participant lookup, conversation creation). Log distinctly so
      // ops can tell a template-validation error from a transient DB
      // problem · tier update already committed above, so we never
      // unwind here.
      if (e instanceof peerMessageService.PlaintextFrozenError) {
        // Should not happen on this path · sendGenericNotice supplies
        // the module-private bypass. If this fires, it indicates a
        // logic regression (bypass symbol lost or renamed) that ops
        // must investigate.
        console.warn(
          "[admin-set-tier] plan_activation unexpectedly refused by plaintext_frozen · bypass may have regressed",
          { account_id: target.id, plan: subscriptionPlan },
        );
      } else {
        console.warn(
          "[admin-set-tier] activation confirmation message failed",
          e instanceof Error ? e.message : e,
        );
      }
    }
  }

  const planTag =
    subscriptionPlan ? ` · plan=${subscriptionPlan}` : "";
  const successMsg =
    tier === "gratis"
      ? `${target.display_name} (${emailRaw}) → gratis${planTag}`
      : `${target.display_name} (${emailRaw}) → ${tier}${
          bisnisExpiresAt
            ? ` · expires ${bisnisExpiresAt.slice(0, 10)}`
            : " · indefinite"
        }${planTag}`;

  revalidatePath("/nex-native/admin/tier");
  revalidatePath("/nex-native/settings/tier");
  redirectToAdminTierWithBanner("tier_set", successMsg);
}

// ---------------------------------------------------------------------------
// Admin theme builder · Bridge 4 · migration 048
// ---------------------------------------------------------------------------

function redirectToAdminThemeWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-head-quarters/nex-native-themes?${qs.toString()}`);
}

/** Dev-admin-only server action to CREATE a new chat theme.
 *
 *  Gate stack (BOTH must pass):
 *    1 · env `NEX_ALLOW_DEV_ADMIN=1`
 *    2 · caller's session is `dev-admin@nex-native.local`
 *
 *  Persists via chat-theme-service.createTheme. Slug must be unique.
 */
export async function adminCreateChatThemeAction(
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirectToInboxWithError("unauthenticated", "sign in first");

  // Owner-sealed 2026-10-18 Phase 2.1 completeness fix (audit Finding
  // 2.1 · companion to adminSetAccountTierAction). INDEPENDENT server-
  // action gate · the sealed `requireHqAdmin` reads nex_account.hq_role
  // (migration 206 · authored, awaiting apply). Creating chat themes
  // is an enforcement/catalog-write decision · admin-only · reviewer
  // alone is INSUFFICIENT. Direct form POSTs from outside the admin
  // surface must be rejected on their own merits · do NOT rely on
  // page-level gates.
  // Non-revealing banner ("This action is not available") rather than
  // leaking the specific role requirement.
  const {
    requireHqAdmin,
    isHqAuthorizationError,
  } = await import("@/lib/nex-native/hq-authorization");
  try {
    await requireHqAdmin(session.account.id);
  } catch (e) {
    if (isHqAuthorizationError(e)) {
      redirectToAdminThemeWithBanner(
        "not_authorised",
        "This action is not available.",
      );
    }
    throw e;
  }

  const id = String(formData.get("id") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const tagline = String(formData.get("tagline") ?? "").trim();
  const accentHex = String(formData.get("accent_hex") ?? "").trim();
  const tier = String(formData.get("tier") ?? "gratis").trim() as
    | "gratis"
    | "bisnis";
  const sortOrderRaw = String(formData.get("sort_order") ?? "100").trim();
  // Category is derived from tier · gratis → standard · bisnis →
  // premium. Keeps the admin form simple by removing a redundant field.
  const category: "standard" | "premium" =
    tier === "bisnis" ? "premium" : "standard";
  // Hero image · optional file upload. When provided, upload to the
  // nex-chat-theme-hero bucket and use the returned public URL.
  const heroFile = formData.get("hero_image_file");

  if (!id) redirectToAdminThemeWithBanner("missing_id", "theme id is required");
  if (!/^[a-z][a-z0-9_-]{1,30}$/.test(id)) {
    redirectToAdminThemeWithBanner(
      "invalid_id",
      "theme id must be 2-31 chars, lowercase letters/numbers/hyphens/underscores, starting with a letter",
    );
  }
  if (!name) redirectToAdminThemeWithBanner("missing_name", "theme name is required");
  if (!/^#[0-9A-Fa-f]{6}$/.test(accentHex)) {
    redirectToAdminThemeWithBanner(
      "invalid_accent",
      "accent must be a hex colour like #009FEF",
    );
  }
  if (tier !== "gratis" && tier !== "bisnis") {
    redirectToAdminThemeWithBanner("invalid_tier", `unknown tier '${tier}'`);
  }
  const sortOrder = Number(sortOrderRaw);
  if (!Number.isFinite(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    redirectToAdminThemeWithBanner("invalid_sort", "sort order must be a number between 0 and 10000");
  }

  let heroImageUrl: string | null = null;
  if (heroFile && heroFile instanceof File && heroFile.size > 0) {
    if (heroFile.size > 5 * 1024 * 1024) {
      redirectToAdminThemeWithBanner(
        "image_too_big",
        "background image must be under 5 MB",
      );
    }
    const okMime = ["image/png", "image/jpeg", "image/webp", "image/avif"].includes(
      heroFile.type,
    );
    if (!okMime) {
      redirectToAdminThemeWithBanner(
        "image_bad_type",
        `background image must be PNG, JPG, WebP or AVIF (got ${heroFile.type || "unknown"})`,
      );
    }
    try {
      heroImageUrl = await chatThemeService.uploadThemeHero(id, heroFile);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      redirectToAdminThemeWithBanner("upload_failed", `image upload failed · ${msg}`);
    }
  }

  try {
    await chatThemeService.createTheme({
      id,
      name,
      tagline: tagline || null,
      accent_hex: accentHex.toUpperCase(),
      tier,
      category,
      hero_image_url: heroImageUrl,
      sort_order: sortOrder,
      is_active: true,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    redirectToAdminThemeWithBanner("create_failed", msg);
  }

  revalidatePath("/nex-head-quarters/nex-native-themes");
  revalidatePath("/nex-native/chat-themes-library");
  redirectToAdminThemeWithBanner(
    "theme_created",
    `${name} (${id}) created${heroImageUrl ? " with background image" : ""}`,
  );
}

// ---------------------------------------------------------------------------
// Bridge 15b · Menu editor (restaurants + cafes)
// ---------------------------------------------------------------------------
//
// Ownership pattern: for section actions we bind businessId; for item
// actions we bind either businessId (create) or itemId (mutate/delete).
// In every case we resolve back to the business + verify
// owner_account_id === session.account.id before touching the DB.

function redirectToMenuWithBanner(code: string, message: string): never {
  redirect(
    "/nex-native/manage/menu?e=" + code + "&m=" + encodeURIComponent(message),
  );
}

/** Bridge 15b · create a new menu section for the seller's business. */
export async function createMenuSectionAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirectToMenuWithBanner("section_forbidden", "You don't own this shop");
  }

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sortOrderRaw = String(formData.get("sort_order") ?? "").trim();
  const sortOrder = sortOrderRaw ? Number.parseInt(sortOrderRaw, 10) : 0;

  if (name.length < 1 || name.length > 80) {
    redirectToMenuWithBanner(
      "section_failed",
      "Section name must be 1-80 characters",
    );
  }

  try {
    await menuService.createSection({
      business_id: businessId,
      name,
      description,
      sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("section_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath(`/nex-native/${business.slug}/menu`);
  redirectToMenuWithBanner("section_ok", `Section "${name}" added`);
}

/** Bridge 15b · rename a menu section · owner-only. */
export async function updateMenuSectionAction(
  sectionId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const sections = await businessService.listBusinessesByOwner(
    session.account.id,
  );
  // Resolve owner via section → business join. Simpler path: fetch the
  // section row via any listSectionsByBusiness call across owned
  // businesses. Cheaper alt: expose a getSectionById in the service.
  // For now iterate owned businesses (usually 1) and match.
  let ownerBusiness: (typeof sections)[number] | null = null;
  for (const b of sections) {
    const arr = await menuService.listSectionsByBusiness(b.id);
    if (arr.some((s) => s.id === sectionId)) {
      ownerBusiness = b;
      break;
    }
  }
  if (!ownerBusiness) {
    redirectToMenuWithBanner("section_forbidden", "Section not found");
  }

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (name.length < 1 || name.length > 80) {
    redirectToMenuWithBanner(
      "section_failed",
      "Section name must be 1-80 characters",
    );
  }

  try {
    await menuService.updateSection(sectionId, {
      name,
      description: description.length > 0 ? description : null,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("section_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${ownerBusiness.slug}/menu`);
  redirectToMenuWithBanner("section_ok", "Section updated");
}

/** Bridge 15b · delete a menu section · items in it become uncategorised. */
export async function deleteMenuSectionAction(
  sectionId: string,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const ownedBusinesses = await businessService.listBusinessesByOwner(
    session.account.id,
  );
  let ownerBusiness: (typeof ownedBusinesses)[number] | null = null;
  for (const b of ownedBusinesses) {
    const arr = await menuService.listSectionsByBusiness(b.id);
    if (arr.some((s) => s.id === sectionId)) {
      ownerBusiness = b;
      break;
    }
  }
  if (!ownerBusiness) {
    redirectToMenuWithBanner("section_forbidden", "Section not found");
  }

  try {
    await menuService.deleteSection(sectionId);
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("section_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${ownerBusiness.slug}`);
  revalidatePath(`/nex-native/${ownerBusiness.slug}/menu`);
  redirectToMenuWithBanner("section_ok", "Section deleted");
}

/** Bridge 15b · create a menu item. Reads canonical dietary_tags[] +
 *  allergens[] via FormData.getAll. Price is IDR (whole rupiah stored
 *  as price_pence · IDR has no fractional unit). */
export async function createMenuItemAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirectToMenuWithBanner("item_forbidden", "You don't own this shop");
  }

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sectionIdRaw = String(formData.get("section_id") ?? "").trim();
  const sectionId = sectionIdRaw.length > 0 ? sectionIdRaw : null;
  const priceRaw = String(formData.get("price_idr") ?? "").trim();
  const priceIdr = Number.parseInt(priceRaw, 10);
  // Menu items store centi-rupiah (matches product-service) · UI takes
  // whole IDR, service stores * 100.
  const price = Number.isFinite(priceIdr) ? priceIdr * 100 : NaN;
  const imageUrl = String(formData.get("image_url") ?? "").trim() || null;
  const dietaryTags = formData
    .getAll("dietary_tags")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const allergens = formData
    .getAll("allergens")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const spiceRaw = String(formData.get("spice_level") ?? "0").trim();
  const spice = Number.parseInt(spiceRaw, 10);
  const isFeatured = String(formData.get("is_featured") ?? "") === "on";
  const preparationTime =
    String(formData.get("preparation_time") ?? "").trim() || null;
  const portionNote =
    String(formData.get("portion_note") ?? "").trim() || null;
  // Bridge 23a · free-perk chips · service normalises unknown values away.
  const perks = formData
    .getAll("perks")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const perksNote =
    String(formData.get("perks_note") ?? "").trim() || null;

  if (name.length < 1 || name.length > 120) {
    redirectToMenuWithBanner(
      "item_failed",
      "Dish name must be 1-120 characters",
    );
  }
  if (!Number.isFinite(price) || price < 0) {
    redirectToMenuWithBanner("item_failed", "Price must be a positive number");
  }

  try {
    await menuService.createMenuItem({
      business_id: businessId,
      section_id: sectionId,
      name,
      description,
      price_pence: price,
      currency: "IDR",
      image_url: imageUrl,
      dietary_tags: dietaryTags,
      allergens: allergens,
      spice_level: Number.isFinite(spice) ? spice : 0,
      is_available: true,
      is_featured: isFeatured,
      preparation_time: preparationTime,
      portion_note: portionNote,
      perks,
      perks_note: perksNote,
      status: "live",
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("item_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${business.slug}`);
  revalidatePath(`/nex-native/${business.slug}/menu`);
  redirectToMenuWithBanner("item_ok", `"${name}" added to the menu`);
}

async function resolveMenuItemOwnership(
  itemId: string,
  accountId: string,
): Promise<{
  item: NonNullable<Awaited<ReturnType<typeof menuService.getMenuItemById>>>;
  business: NonNullable<Awaited<ReturnType<typeof businessService.getBusinessById>>>;
} | null> {
  const item = await menuService.getMenuItemById(itemId);
  if (!item) return null;
  const business = await businessService.getBusinessById(item.business_id);
  if (!business || business.owner_account_id !== accountId) return null;
  return { item, business };
}

/** Bridge 15b · toggle a menu item's daily availability (sold-out state). */
export async function toggleMenuItemAvailableAction(
  itemId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const nextRaw = String(formData.get("is_available") ?? "").trim();
  const nextAvailable = nextRaw === "true";

  const owned = await resolveMenuItemOwnership(itemId, session.account.id);
  if (!owned) {
    redirectToMenuWithBanner("item_forbidden", "Dish not found");
  }

  try {
    await menuService.updateMenuItem(itemId, { is_available: nextAvailable });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("item_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${owned.business.slug}/menu`);
  redirectToMenuWithBanner(
    "item_ok",
    nextAvailable
      ? `${owned.item.name} · available`
      : `${owned.item.name} · sold out today`,
  );
}

/** Bridge 15b · toggle the chef's-choice star on a menu item. */
export async function toggleMenuItemFeaturedAction(
  itemId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const nextRaw = String(formData.get("is_featured") ?? "").trim();
  const nextFeatured = nextRaw === "true";

  const owned = await resolveMenuItemOwnership(itemId, session.account.id);
  if (!owned) {
    redirectToMenuWithBanner("item_forbidden", "Dish not found");
  }

  try {
    await menuService.updateMenuItem(itemId, { is_featured: nextFeatured });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("item_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${owned.business.slug}`);
  revalidatePath(`/nex-native/${owned.business.slug}/menu`);
  redirectToMenuWithBanner(
    "item_ok",
    nextFeatured
      ? `${owned.item.name} · marked as house special`
      : `${owned.item.name} · no longer featured`,
  );
}

/** Bridge 15b · delete a menu item permanently. */
/** Bridge 23c-2 · Update every editable field on an existing dish
 *  · seller-only. Includes the fields the create form supports plus
 *  spice + perks + perks_note so the edit form can adjust them
 *  after launch. Redirects back to /manage/menu on success. */
export async function updateMenuItemAction(
  itemId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const owned = await resolveMenuItemOwnership(itemId, session.account.id);
  if (!owned) {
    redirectToMenuWithBanner("item_forbidden", "Dish not found");
  }

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sectionIdRaw = String(formData.get("section_id") ?? "").trim();
  const sectionId = sectionIdRaw.length > 0 ? sectionIdRaw : null;
  const priceRaw = String(formData.get("price_idr") ?? "").trim();
  const priceIdr = Number.parseInt(priceRaw, 10);
  const price = Number.isFinite(priceIdr) ? priceIdr * 100 : NaN;
  const imageUrl = String(formData.get("image_url") ?? "").trim() || null;
  const dietaryTags = formData
    .getAll("dietary_tags")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const allergens = formData
    .getAll("allergens")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const spiceRaw = String(formData.get("spice_level") ?? "0").trim();
  const spice = Number.parseInt(spiceRaw, 10);
  const isFeatured = String(formData.get("is_featured") ?? "") === "on";
  const preparationTime =
    String(formData.get("preparation_time") ?? "").trim() || null;
  const portionNote =
    String(formData.get("portion_note") ?? "").trim() || null;
  const perks = formData
    .getAll("perks")
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  const perksNote =
    String(formData.get("perks_note") ?? "").trim() || null;

  if (name.length < 1 || name.length > 120) {
    redirectToMenuWithBanner(
      "item_failed",
      "Dish name must be 1-120 characters",
    );
  }
  if (!Number.isFinite(price) || price < 0) {
    redirectToMenuWithBanner("item_failed", "Price must be a positive number");
  }

  try {
    await menuService.updateMenuItem(itemId, {
      section_id: sectionId,
      name,
      description,
      price_pence: price,
      image_url: imageUrl,
      dietary_tags: dietaryTags,
      allergens,
      spice_level: Number.isFinite(spice) ? spice : 0,
      is_featured: isFeatured,
      preparation_time: preparationTime,
      portion_note: portionNote,
      perks,
      perks_note: perksNote,
    });
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("item_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/manage/menu/${itemId}`);
  revalidatePath(`/nex-native/${owned.business.slug}`);
  revalidatePath(`/nex-native/${owned.business.slug}/menu`);
  redirectToMenuWithBanner("item_ok", `${name} updated`);
}

export async function deleteMenuItemAction(
  itemId: string,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const owned = await resolveMenuItemOwnership(itemId, session.account.id);
  if (!owned) {
    redirectToMenuWithBanner("item_forbidden", "Dish not found");
  }

  try {
    await menuService.deleteMenuItem(itemId);
    await sellerResponsivenessService
      .markBusinessOwnerActive(session.account.id)
      .catch(() => {});
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToMenuWithBanner("item_failed", msg);
  }

  revalidatePath("/nex-native/manage/menu");
  revalidatePath(`/nex-native/${owned.business.slug}`);
  revalidatePath(`/nex-native/${owned.business.slug}/menu`);
  redirectToMenuWithBanner("item_ok", `${owned.item.name} deleted`);
}

// ---------------------------------------------------------------------
// Bridge 49b-next · NEX Direct Price · share to a NEX friend
// ---------------------------------------------------------------------

/** Server action · buyer taps "Share · friend" on the /direct product
 *  view, picks a friend, adds an optional note, submits. Runs all
 *  doctrine gates through share-service (cooldown 7d · active
 *  recipient · self-share · ladder active) · returns redirects that
 *  the picker client component reads as banners.
 *
 *  FormData:
 *    receiver_account_id  · UUID of the picked friend
 *    business_id          · UUID of the shop
 *    product_id           · UUID of the product being shared
 *    personal_note        · optional (200 chars)
 */
export async function shareToFriendAction(formData: FormData): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const receiverId = String(formData.get("receiver_account_id") ?? "").trim();
  const businessId = String(formData.get("business_id") ?? "").trim();
  const productId = String(formData.get("product_id") ?? "").trim();
  const personalNote = String(formData.get("personal_note") ?? "").trim();

  const business = await businessService.getBusinessById(businessId);
  const product = await productService.getProductById(productId);
  if (!business || !product || product.business_id !== business.id) {
    const qs = new URLSearchParams({
      e: "share_bad_product",
      m: "Product not found · try again from the product page",
    });
    redirect(`/${business?.slug ?? ""}?${qs.toString()}`);
  }

  const shareSvc = await import("@/lib/nex-native/share-service");
  try {
    await shareSvc.createFriendShareGrant({
      sharer_account_id: session.account.id,
      receiver_account_id: receiverId,
      business_id: businessId,
      product_id: productId,
      product_name: product.name,
      product_price_pence: product.price_pence,
      product_currency: product.currency,
      product_image_url: product.image_url ?? product.gallery_urls?.[0] ?? null,
      business_name: business.display_name,
      business_slug: business.slug,
      business_location: business.city,
      personal_note: personalNote.length > 0 ? personalNote : null,
    });
  } catch (e) {
    if (e instanceof shareSvc.ShareRejectedError) {
      const qs = new URLSearchParams({
        e: `share_${e.reason}`,
        m: e.detail,
      });
      redirect(
        `/${business.slug}/${product.id}/direct?${qs.toString()}`,
      );
    }
    const qs = new URLSearchParams({
      e: "share_unknown",
      m: e instanceof Error ? e.message.slice(0, 200) : "unknown",
    });
    redirect(
      `/${business.slug}/${product.id}/direct?${qs.toString()}`,
    );
  }

  revalidatePath(`/nex-native/${business.slug}/${product.id}/direct`);
  const qs = new URLSearchParams({
    e: "share_ok",
    m: "Shared · both of you get the discount",
  });
  redirect(
    `/${business.slug}/${product.id}/direct?${qs.toString()}`,
  );
}

// ---------------------------------------------------------------------
// Bridge 49c · NEX Direct Price · seller ladder editor
// ---------------------------------------------------------------------

function redirectToLadderWithBanner(code: string, message: string): never {
  const qs = new URLSearchParams({ e: code, m: message });
  redirect(`/nex-native/manage/ladder?${qs.toString()}`);
}

/** Bridge 49c · Save the seller's NEX Direct Price ladder + share
 *  bonuses + compare channel + compare markup %. FormData carries:
 *    tiers_json   · stringified JSON array of {order,discount,label}
 *    max_cap_pct
 *    share_friend_bonus_pct
 *    share_group_bonus_pct
 *    share_expiry_hours
 *    compare_channel
 *    compare_markup_pct  (writes to nex_business, not ladder)
 *    active              (checkbox "on" or absent)
 *
 *  Validation lives in ladder-service.upsertLadder (monotonic tiers,
 *  competitor-name denylist on compare_channel, range checks) and
 *  business-service.updateBusinessCompareMarkup.
 */
export async function upsertLadderAction(
  businessId: string,
  formData: FormData,
): Promise<never> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) redirect("/nex-native/sign-in");

  const business = await businessService.getBusinessById(businessId);
  if (!business || business.owner_account_id !== session.account.id) {
    redirectToLadderWithBanner(
      "ladder_forbidden",
      "You don't own this shop",
    );
  }

  // Parse tiers · fall through to sane default if malformed rather
  // than blocking the whole save. Service layer rejects invalid shape.
  let tiers: Array<{ order: number; discount: number; label: string }> | undefined;
  const tiersRaw = String(formData.get("tiers_json") ?? "").trim();
  if (tiersRaw.length > 0) {
    try {
      const parsed = JSON.parse(tiersRaw);
      if (Array.isArray(parsed)) {
        tiers = parsed
          .filter((t) => t && typeof t === "object")
          .map((t) => ({
            order: Number(t.order),
            discount: Number(t.discount),
            label: String(t.label ?? "").trim(),
          }))
          .filter((t) => Number.isFinite(t.order) && Number.isFinite(t.discount) && t.label.length > 0);
      }
    } catch {
      redirectToLadderWithBanner(
        "ladder_json_bad",
        "Tier list is malformed · reset to defaults and try again",
      );
    }
  }

  const parseInt10 = (v: unknown): number | undefined => {
    const s = String(v ?? "").trim();
    if (s.length === 0) return undefined;
    const n = Number.parseInt(s, 10);
    return Number.isFinite(n) ? n : undefined;
  };

  const maxCap = parseInt10(formData.get("max_cap_pct"));
  const shareFriend = parseInt10(formData.get("share_friend_bonus_pct"));
  const shareGroup = parseInt10(formData.get("share_group_bonus_pct"));
  const shareExpiry = parseInt10(formData.get("share_expiry_hours"));
  const compareChannel = String(formData.get("compare_channel") ?? "").trim();
  const compareMarkup = parseInt10(formData.get("compare_markup_pct"));
  const active = String(formData.get("active") ?? "") === "on";

  const ladderSvc = await import("@/lib/nex-native/ladder-service");
  try {
    await ladderSvc.upsertLadder({
      business_id: businessId,
      ...(tiers !== undefined ? { tiers } : {}),
      ...(maxCap !== undefined ? { max_cap_pct: maxCap } : {}),
      ...(shareFriend !== undefined ? { share_friend_bonus_pct: shareFriend } : {}),
      ...(shareGroup !== undefined ? { share_group_bonus_pct: shareGroup } : {}),
      ...(shareExpiry !== undefined ? { share_expiry_hours: shareExpiry } : {}),
      ...(compareChannel.length > 0 ? { compare_channel: compareChannel } : {}),
      active,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    redirectToLadderWithBanner("ladder_save_failed", msg.slice(0, 200));
  }

  // compare_markup_pct lives on nex_business · separate update path.
  if (compareMarkup !== undefined) {
    if (compareMarkup < 0 || compareMarkup > 60) {
      redirectToLadderWithBanner(
        "ladder_markup_bad",
        "Compare markup must be 0-60%",
      );
    }
    const { error } = await nexSupabaseAdmin
      .from("nex_business")
      .update({ compare_markup_pct: compareMarkup })
      .eq("id", businessId);
    if (error) {
      redirectToLadderWithBanner(
        "ladder_markup_failed",
        error.message.slice(0, 200),
      );
    }
  }

  revalidatePath("/nex-native/manage/ladder");
  revalidatePath(`/nex-native/${business.slug}`);
  redirectToLadderWithBanner(
    "ladder_ok",
    "Direct Price ladder saved",
  );
}

// ---------------------------------------------------------------------------
// Universal Chat-Based Order Submission · owner directive 2026-11-30.
// ---------------------------------------------------------------------------
// Supersedes the X-Rated Tool Belts chat-checkout wrapper authored
// 2026-11-29. The product-direction change: EVERY NEX shop now uses the
// same chat-first order flow (not just X-Rated). The order itself is
// delivered CLIENT-SIDE via the end-to-end-encrypted peer-message
// path (`sendEncryptedPeerMessage`). This server action does ONE thing:
// mint the buyer's NEX account + session so the follow-up browser-side
// encrypted send has a signed-in sender.
//
// Explicit non-goals (kept out of this action deliberately):
//   · NO cart snapshot or order write to Supabase.
//   · NO delivery address written to any server-visible column.
//   · NO phone / country / buyer_notes written to user_metadata.
//   · NO nex_order row insert.
//   · NO plaintext `sendPeerMessage` call (the sealed NEX_CHAT_PLAINTEXT_
//     FREEZE would refuse it anyway; we don't attempt it).
//
// Those travel exclusively inside the encrypted body that the browser
// emits in `sendEncryptedCartOrder` (see
// src/lib/nex-native/cart-checkout/encrypted-order-submit.ts).
//
// Return shape: this is a JSON-returning server action (not a redirect
// action), because the browser needs the resulting account_id to run
// the follow-up encryption + send. The caller is responsible for the
// navigation after the encrypted send succeeds.
export type ProvisionCartCheckoutActionResult =
  | { readonly ok: true; readonly outcome: "created"; readonly account_id: string }
  | { readonly ok: true; readonly outcome: "signed_in_existing"; readonly account_id: string }
  | { readonly ok: false; readonly reason: "pre_existing_auth_user" }
  | { readonly ok: false; readonly reason: "invalid_email" }
  | { readonly ok: false; readonly reason: "missing_name" }
  | { readonly ok: false; readonly reason: "server_error"; readonly message: string };

export async function provisionCartCheckoutAccountAction(
  input: { email: string; display_name: string },
): Promise<ProvisionCartCheckoutActionResult> {
  // 1. Already signed in? Return current account_id so the caller can
  //    skip provisioning and go straight to the encrypted send.
  const existing = await resolveNexAppSessionFromContext();
  if (existing) {
    return {
      ok: true,
      outcome: "signed_in_existing",
      account_id: existing.account.id,
    };
  }

  // 2. Shape validation · never trust client input.
  const emailRaw = String(input.email ?? "").trim().toLowerCase();
  const nameRaw = String(input.display_name ?? "").trim();
  const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRaw || !EMAIL_SHAPE.test(emailRaw) || emailRaw.length > 254) {
    return { ok: false, reason: "invalid_email" };
  }
  if (!nameRaw || nameRaw.length > 80) {
    return { ok: false, reason: "missing_name" };
  }

  // 3. Provision. Dynamic import keeps the helper out of the hot-path
  //    graph for the 100+ other server actions in this file.
  const { provisionCartCheckoutAccount } = await import(
    "@/lib/nex-native/cart-checkout/provision-and-sign-in"
  );
  const outcome = await provisionCartCheckoutAccount({
    email: emailRaw,
    displayName: nameRaw.slice(0, 80),
  });

  if (outcome.outcome === "pre_existing_auth_user") {
    return { ok: false, reason: "pre_existing_auth_user" };
  }
  if (outcome.outcome === "error") {
    console.warn(
      "[provision-cart-checkout] provisioning failed",
      outcome.message?.slice(0, 200),
    );
    return {
      ok: false,
      reason: "server_error",
      message: "We could not set up your account. Please try again.",
    };
  }
  return { ok: true, outcome: "created", account_id: outcome.accountId };
}

// Compatibility shim retained so any lingering form `action={registerAndSendCartOrderAction}`
// does not blow up with a reference error. New callers should not use
// this · it redirects back to the cart with a clear error so broken UI
// never silently fakes a successful send.
export async function registerAndSendCartOrderAction(
  _formData: FormData,
): Promise<never> {
  redirect(
    "/nex-native/cart?send_error=" +
      encodeURIComponent(
        "Checkout has moved to the universal chat-based flow. Reload the page.",
      ),
  );
}

// Universal Chat-Based Order Submission · ensure-conversation step.
// The browser needs the peer-conversation id (and the signed-in buyer's
// account id) before it can encrypt and POST the order. The `getOr
// CreatePeerConversationAsSender` service enforces the recipient's
// who_can_message policy · if the shop owner has set contacts-only and
// has never spoken to this buyer before, this action returns a typed
// refusal so the UI can show an honest message instead of a silent
// drop.
export type EnsureCartConversationResult =
  | {
      readonly ok: true;
      readonly conversation_id: string;
      readonly self_account_id: string;
    }
  | { readonly ok: false; readonly reason: "unauthenticated" }
  | { readonly ok: false; readonly reason: "self_message_refused" }
  | { readonly ok: false; readonly reason: "recipient_contacts_only" }
  | { readonly ok: false; readonly reason: "server_error"; readonly message: string };

export async function ensureCartConversationAction(
  peerAccountId: string,
): Promise<EnsureCartConversationResult> {
  const session = await resolveNexAppSessionFromContext();
  if (!session) return { ok: false, reason: "unauthenticated" };

  const peerId = String(peerAccountId ?? "").trim();
  if (!peerId) {
    return {
      ok: false,
      reason: "server_error",
      message: "Missing shop owner id",
    };
  }
  if (peerId === session.account.id) {
    return { ok: false, reason: "self_message_refused" };
  }

  try {
    const conv = await peerConversationService.getOrCreatePeerConversationAsSender(
      session.account.id,
      peerId,
    );
    return {
      ok: true,
      conversation_id: conv.id,
      self_account_id: session.account.id,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("recipient_contacts_only")) {
      return { ok: false, reason: "recipient_contacts_only" };
    }
    console.warn(
      "[ensure-cart-conversation] get-or-create failed",
      msg.slice(0, 200),
    );
    return {
      ok: false,
      reason: "server_error",
      message: "Could not open the shop's chat. Please try again.",
    };
  }
}
