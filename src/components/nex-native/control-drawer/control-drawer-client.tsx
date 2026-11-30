"use client";

// src/components/nex-native/control-drawer/control-drawer-client.tsx
//
// NEX Control Drawer · sealed 2026-10-16.
// --------------------------------------------------------------------
// One reusable right-side drawer invoked from the three-dot icon on
// consumer-hub pages (landing · home · contacts · chat inbox ·
// settings). Owner-approved shape per the 2026-10-16 directive.
//
// Hard rules this component enforces:
//
//   1. ANCHORED TO THE PHONE FRAME · `position: absolute` within
//      `.nex-native-frame` (position: relative). On mobile the frame
//      IS viewport-sized, so absolute positioning is visually
//      identical to fixed. On desktop the drawer stays INSIDE the
//      420x909 phone frame rather than escaping to the real viewport.
//
//   2. ENTITLEMENT GATE · the "Business Vault" row renders ONLY
//      when the server-passed `isBisnis` prop is true. Caller
//      resolves `effectiveTier(account) === "bisnis"` server-side
//      and passes a boolean · the client never derives entitlement
//      from untrusted data. The Vault itself enforces its own gate
//      independently (defence-in-depth · see src/lib/nex-native/vault/*).
//
//   3. LOGOUT CONFIRMATION · the "Log out" button at the bottom
//      opens a nested confirmation modal. Only "Yes, log out"
//      submits the sealed `signOutAction` server action. Cancel
//      leaves the session untouched. No one-click sign-out.
//
//   4. FOCUS HANDLING · on open, focus moves to the close button.
//      On close, focus returns to the trigger button. Escape key
//      closes the drawer. Backdrop click closes.
//
//   5. REUSES EXISTING ROUTES ONLY · zero new routes created · every
//      href resolves to a page.tsx that exists today (verified in
//      the pre-build audit).
//
//   6. BACKGROUND SCROLL · the drawer uses `aria-modal="true"` but
//      does NOT body-lock the page · the frame already clips its
//      content and the backdrop blocks pointer events. Horizontal
//      overflow guarded by `overflow-x: hidden` on the drawer
//      container.

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/nex-native/_actions";
// Owner-authorised 2026-11-17 continuation 3 · translation pilot Gap D.
// Primary cleanup path · fires before the sealed signOutAction form
// submit so the in-memory translation cache + DOM nodes + broadcast
// to other tabs happen in the SAME tab that is logging out. The
// layout-level `TranslationLogoutSweeper` covers out-of-band paths.
// Runs synchronously · never cancels the submit.
import { runTranslationLogoutCleanup } from "@/lib/nex-native/translation/client/translation-logout-cleanup";
// Owner directive 2026-10-18 · guest viewers see a sealed 3D lock
// icon next to any row that requires an account. Reusing the
// existing primitive rather than inventing a second lock shape
// keeps the visual language consistent with SettingsHeaderSlot.
import { LockedSettingsIcon } from "@/components/nex-native/account-gate/LockedSettingsIcon";
// Owner directive 2026-11-09 · Emergency Help row removed from drawer.
// Emergency UX moved to the splash page (/nex-native) where activated
// users see a round HELP button + countdown-overlay. Non-activated
// users see nothing and auto-divert in 2 seconds. See
// src/app/nex-native/_splash-emergency-ui-client.tsx.
// Owner directive 2026-11-01 · Batch D+ · auto-gate Creator Support row
// by qualification. The type is client-safe (lives in creator-badges-
// common.ts, no server-only Supabase chain pulled into the bundle).
import type { SectionProgress } from "@/lib/nex-native/creator/creator-badges-common";
// Owner directive 2026-11-01 · Batch D++ · tap "Creator Support" opens
// the sealed CreatorSupportSheet directly from the drawer, honouring the
// original §4 directive. We re-use the SAME sheet component the profile
// badge uses · never a second sheet.
// CreatorSupportSheet import removed 2026-11-10 (Creator Support deleted · sheet no longer mounted).
// CreatorSupportSettings type removed 2026-11-10 (Creator Support feature deleted).
type CreatorSupportSettings = unknown;

// ─── Types ─────────────────────────────────────────────────────────

export interface ControlDrawerSession {
  readonly displayName: string;
  readonly nexHandle: string | null;
  /** Server-resolved · true iff `effectiveTier(account) === "bisnis"`
   *  AND the Bisnis subscription has not expired. Never trust a
   *  client-supplied value for this flag · the Vault page enforces
   *  its own gate at the route level. */
  readonly isBisnis: boolean;
  /** Owner directive 2026-10-20 · optional thumbnail of the account's
   *  currently-active chat theme wallpaper. When present, the drawer
   *  identity bar renders a tappable thumbnail on the right that
   *  routes to /nex-native/chat-themes-library so the viewer can
   *  change their chat theme in one tap. Null / omitted = no
   *  thumbnail (preserves identity-bar layout for surfaces that
   *  don't resolve it yet). */
  readonly activeChatThemeImageUrl?: string | null;
}

export interface ControlDrawerProps {
  /** Null when the viewer is anonymous · the drawer shows a sign-in
   *  prompt instead of the identity bar + Business groups. */
  readonly session: ControlDrawerSession | null;
  /** Optional portal target · when the trigger has no `.nex-native-frame`
   *  ancestor (e.g. full-viewport chat theme previews) the drawer would
   *  silently fail to render. Supplying `document.body` here keeps the
   *  slide-in working on those surfaces. 2026-10-18 · owner directive ·
   *  same drawer on chat theme previews. */
  readonly portalTarget?: HTMLElement | null;
  /** Optional style overrides spread onto the trigger button so a caller
   *  (preview surfaces, custom chrome) can match the surrounding button
   *  cluster's size + colour. */
  readonly triggerStyle?: React.CSSProperties;
  /** Owner directive 2026-11-05 · global drawer unification · the +
   *  glyph is now the default on every surface that mounts ControlDrawer.
   *  Legacy surfaces that still want the sealed three-dot glyph can opt
   *  in with `triggerIcon="dots"` · no caller currently does. */
  readonly triggerIcon?: "dots" | "plus";
  /** Owner directive 2026-10-19 · "side menu should be the same name
   *  in chat header as on the side drawer". When present, the drawer's
   *  identity-bar primary name renders this string INSTEAD of
   *  `session.displayName` · the nexHandle below is unchanged. Theme
   *  previews pass the theme name (e.g. "Crispy Chicken") so the
   *  drawer identity matches the chat header's title line. Real chat
   *  surfaces omit this and keep the sealed per-user displayName. */
  readonly identityNameOverride?: string;
  /** Optional theme accent hex · when supplied the drawer panel picks
   *  it up on the left border, section divider borders, and a subtle
   *  top-of-panel accent-tinted glow so the drawer visibly belongs to
   *  the current theme. Owner directive 2026-10-18 · chat theme
   *  previews pass theme accent. Real chat surfaces omit this and keep
   *  the sealed NEX cyan rims. */
  readonly themeAccent?: string;
  /** Owner directive 2026-11-01 · Batch D+ Creator-Support auto-gate.
   *  Earned Creator badges resolved for the VIEWER (signed-in user)
   *  server-side via `resolveCreatorBadges(session.id)`. The drawer
   *  uses this to show the "Creator Support" row ONLY when the viewer
   *  has qualified in at least one eligible section (music / shop /
   *  video). When `undefined` (caller hasn't opted into the gate yet),
   *  the drawer preserves the pre-2026-11-01 behaviour of always
   *  showing the row — this prevents unmigrated surfaces regressing.
   *  Pass `[]` (empty array) to EXPLICITLY say "viewer is signed-in
   *  but not qualified — hide the row". */
  readonly viewerEarnedCreatorBadges?: readonly SectionProgress[];
  /** Owner directive 2026-11-01 · Batch D+ · when the viewer qualifies
   *  but has NOT configured their Support settings yet (no QR / no
   *  bio / enabled=false), the row label flips to "Set up Creator
   *  Support" so the CTA is honest. True = configured + visible-to-
   *  visitors. False/undefined = unconfigured. Resolved server-side
   *  via `getCreatorSupportSettings(session.id)`. */
  readonly viewerCreatorSupportConfigured?: boolean;
  /** Owner directive 2026-11-01 · Batch D++ · the viewer's own
   *  CreatorSupportSettings row. The sheet mounted inside the drawer
   *  needs the full object (QR, PayPal, external links, suggested
   *  amounts, thank-you message), not just the boolean above. When
   *  null (never configured OR disabled) the sheet renders its
   *  sealed empty state. Resolved server-side alongside
   *  `viewerCreatorSupportConfigured`. */
  readonly viewerSupportSettings?: CreatorSupportSettings | null;
  /** Owner directive 2026-11-01 · Batch D+ § "excluding Chat" · pass
   *  `true` on chat conversation surfaces (/nex-native/chat/*) to
   *  hide the Creator Support row even for qualified viewers. The
   *  rationale: don't solicit support during a conversation. Default
   *  (undefined / false) = show when qualified. */
  readonly hideCreatorSupportRow?: boolean;
  /** Owner directive 2026-11-05 later-same-day iter 8 · when set, the
   *  drawer renders a "Shared media" row above the Discovery row so
   *  peer-chat viewers can jump to the per-conversation media gallery.
   *  Non-peer surfaces (free-chat home, profile, etc.) omit this prop
   *  and the row doesn't render. Value is the full href. */
  readonly peerSharedMediaHref?: string;
  /** Owner directive 2026-11-05 iter 26 · which surface the drawer is
   *  being rendered from. Used for tiny context-aware tweaks (e.g. the
   *  Discovery row self-hides when the viewer is already on
   *  /nex-feed). Not a full context-aware drawer · the vast majority
   *  of rows stay identical across surfaces (muscle-memory principle). */
  readonly currentSurface?: "live" | "chat" | "profile" | null;
  /** Owner directive 2026-11-05 iter 27 · commit 3 of the visitor
   *  identity model · when session is null AND a provisional visitor
   *  was resolved from the sealed nex_session cookie, the IdentityBar
   *  surfaces the visitor's nex-id and a "Create account to connect"
   *  chip (replaces the sealed "Sign in to NEX" prompt). Mutually
   *  exclusive with `session` by convention (if both are passed,
   *  session wins · visitor state is pre-signup). */
  readonly drawerVisitor?: {
    readonly accountId: string;
    readonly nexHandle: string;
    readonly displayName: string;
  } | null;
}

// ─── Destinations · all verified to exist in the audit ──────────────

interface MenuRow {
  readonly key: string;
  readonly label: string;
  readonly subtitle?: string;
  readonly href: string;
  /** Owner directive 2026-10-18 · when true + the viewer is a guest,
   *  the drawer renders a sealed 3D LockedSettingsIcon on the right
   *  of the row and routes taps through /sign-in?next=<href> so the
   *  user lands back on this exact feature after signing in. Rows
   *  that are safe for guests (Help & feedback, etc.) leave this
   *  undefined. */
  readonly locked?: boolean;
  /** Owner directive 2026-11-05 later-same-day iter 12 · when set,
   *  tapping the row dispatches this window event name INSTEAD of
   *  navigating to `href`. Lets the drawer trigger in-page overlays
   *  (e.g. the Discovery live-feed picker) without leaving the chat.
   *  The row still carries an `href` for right-click/open-in-new-tab
   *  parity · the primary tap just prevents default + fires the event. */
  readonly dispatchEvent?: string;
}

/** Build a /sign-in URL that returns the visitor to the row's intended
 *  destination after a successful auth. The sign-in page validates
 *  the `next` param via its own `safeNext` whitelist, so we always
 *  pass the raw internal path · it will be rejected server-side if
 *  it ever becomes something unsafe. */
function signInWithReturn(destination: string): string {
  return `/nex-native/sign-in?next=${encodeURIComponent(destination)}`;
}

/** Owner directive 2026-10-23 · forward `?dev=1` to drawer destinations
 *  so account-gated routes (e.g. /nex-native/contacts) can run their
 *  own matching dev bypass. Handles existing query strings and fragments
 *  without stomping them. External URLs are returned untouched. */
function appendDevFlag(href: string): string {
  if (!href.startsWith("/")) return href;
  const [path, hash] = href.split("#");
  if (path === undefined) return href;
  const sep = path.includes("?") ? "&" : "?";
  const withFlag = `${path}${sep}dev=1`;
  return hash === undefined ? withFlag : `${withFlag}#${hash}`;
}

// Owner directive 2026-10-23 · in non-production builds the drawer
// routes directly to the contacts dev-bypass URL (?dev=1) so an
// unauthenticated viewer lands on the real contacts page in its honest
// empty state rather than being bounced to /sign-in. Production always
// routes to the clean path and the auth gate takes over.
const CONTACTS_HREF: string =
  process.env.NODE_ENV !== "production"
    ? "/nex-native/contacts?dev=1"
    : "/nex-native/contacts";

// Owner directive 2026-10-18 · guest viewers see a 3D lock on every
// row that requires a NEX account. Each row below carries an
// explicit `locked` flag so the gate decision is visible at the
// source of truth. Rows that are legitimately public for guests
// (help docs) leave `locked` undefined.
// Owner directive 2026-11-04 later-same-day · NEX Ireland drawer trim.
// Previous rows retired from the drawer surface (still reachable via
// direct URL) · home-contacts (duplicate of chats-contacts) ·
// shop-appearance (consolidated into chat-appearance) · intro-video
// (deferred) · status (deferred).
// Owner directive 2026-11-05 iter 26 · drawer reorganised into two
// labelled sections: CREATE (upload video / upload music / list
// product) sits ABOVE YOUR NEX (profile / chats / themes / discovery).
// Same drawer on every surface · zero muscle-memory cost · context-
// relevant ordering (Create is the primary action on NEX Live, while
// still useful everywhere else).

// Owner directive 2026-11-09 · "Upload video" + "Upload music" removed
// because NEX Live feed is retired · neither destination had a page.tsx
// anyway, so the rows pointed at 404. The sealed CREATE section now
// only surfaces product-listing.
//
// Owner directive 2026-11-09 · "List a product" row now routes to
// /create/product/category (the real first step of the sealed product-
// creation journey · category selection). Previously pointed at
// /create/product which, at the time of the 2026-11-09 directive, had
// no page.tsx (only its /category subroute). 2026-11-15 restored a
// /create/product/page.tsx landing (routes 0-business → /manage/shop/setup,
// 1-business → auto-forward to /category?business=<id>, 2+ → picker).
// The drawer destination stays pinned at /create/product/category so
// signed-in merchants land directly on the sealed first step without
// a double-hop. L-041 cycle-2 (2026-11-26) verified this row renders
// under signed-in shop-owner × IE identity (17/17 drawer rows VERIFIED,
// evidence: tests/e2e/_runs/20261126T-L041-merchant-ie-verified.log).
const CREATE_ROWS: ReadonlyArray<MenuRow> = [
  {
    key: "create-product",
    label: "List a product",
    subtitle: "Shoppable card · optional video",
    href: "/nex-native/create/product/category",
    locked: false,
  },
];

// 2026-11-27 · Founder scope-simplification seal · NEX launches with
// three pillars: Chat · Shop · Themes. Drawer rows that promote
// on-hold products are filtered out of ordinary customer-facing drawer
// presentation. The row definitions below remain in-source with their
// historical comments so that re-exposing a row is a single-line
// deletion from this Set (not a rewrite of the array). Underlying
// routes + migrations + DB tables + HQ admin surfaces (e.g.
// `/nex-native/hq/communities`, `/nex-native/hq/members/vault`) are
// preserved unchanged. A user with a direct URL can still reach the
// destination; this only removes the drawer-level entry point.
const SCOPE_SIMPLIFICATION_HIDDEN_KEYS: ReadonlySet<string> = new Set([
  "wholesale", // owner directive 2026-11-18 · wholesale catalogue on hold
  "nex-store", // owner directive 2026-11-07 · NEX Store (vault + extras) on hold
  "buying-guides", // owner directive 2026-11-18 · independent buyer research on hold
]);

const YOUR_NEX_ROWS: ReadonlyArray<MenuRow> = [
  // Owner directive 2026-11-12 · "Chats and contacts" promoted to the
  // top of the drawer so it's the first link on every surface · lets
  // the user bail back to their conversation list from any page with
  // one tap. Supersedes the previous ordering where My profile sat
  // first.
  {
    key: "chats-contacts",
    label: "Chats and contacts",
    subtitle: "Back to conversations",
    href: CONTACTS_HREF,
    locked: false,
  },
  {
    key: "profile",
    label: "My profile",
    subtitle: "Your identity details",
    href: "/nex-native/profile/me",
    locked: false,
  },
  // Owner directive 2026-11-12 · dedicated "Edit Profile" row routes
  // straight to the full profile edit form (/settings/profile/edit)
  // with every field pre-filled from nex_account + nex_account_profile.
  // Supersedes the former pattern of View-then-tap-Edit · one tap now
  // lands the owner on the editable surface.
  {
    key: "edit-profile",
    label: "Edit Profile",
    subtitle: "Name · country · interests · socials",
    href: "/nex-native/settings/profile/edit",
    locked: false,
  },
  // Owner directive 2026-11-12 · dedicated "Shop Settings" row routes
  // to the sealed /nex-native/manage landing · three tiles (Edit Shop,
  // Edit Products, Edit Shop Theme) that each reuse their existing
  // surface. Sellers with no business row yet are redirected by the
  // landing to the sealed shop-setup dispatcher · no broken state.
  // Renamed from "Manage Shop" to "Shop Settings" 2026-11-13 so the
  // drawer reads as a pair with Chat Settings · both are the hub
  // entry for their domain.
  {
    key: "manage-shop",
    label: "Shop Settings",
    subtitle: "Edit shop · products · theme",
    href: "/nex-native/manage",
    locked: false,
  },
  // Owner directive 2026-11-17 · dedicated "FAQ" row sits next to
  // Shop Settings · routes to the seller FAQ editor which seeds
  // from the sealed starter bank and publishes answered entries
  // into nex_business.info_pages.faq_items. Ownership gating is
  // enforced at page-load (listBusinessesByOwner · redirect to
  // /manage/shop/setup for non-owners) · same pattern as other
  // shop rows that are visible to all signed-in users but gate
  // server-side.
  {
    key: "shop-faq",
    label: "FAQ",
    subtitle: "Answer once · reuse in every chat",
    href: "/nex-native/manage/shop/faq",
    locked: false,
  },
  // Owner directive 2026-11-13 · standalone "Chat themes" drawer row
  // retired · Chat Settings now hosts the Chat Theme link on-page so
  // the drawer stays lean. Direct URL /nex-native/chat-themes-library
  // still works for external deep links.
  //
  // Owner directive 2026-11-12 · one drawer row routes to the existing
  // Chat Settings hub (/nex-native/settings/chat-settings) which carries
  // links on-page for everything chat-related, including the new
  // "My chat screen" preview (how your chat looks to another NEX user).
  {
    key: "chat-settings",
    label: "Chat Settings",
    subtitle: "Visibility · themes · preview",
    href: "/nex-native/settings/chat-settings",
    locked: false,
  },
  // Owner directive 2026-11-10 · Payment Providers central hub ·
  // seller/business accounts connect Stripe · PayPal · upload their
  // own QR code · manage checkout methods per shop.
  {
    key: "payment-providers",
    label: "Payment Providers",
    subtitle: "Receive payments",
    href: "/nex-native/settings/payments",
    locked: false,
  },
  // Owner-sealed 2026-11-10 P3 · merchant order-management dashboard.
  {
    key: "my-orders",
    label: "My Orders",
    subtitle: "Confirm and track orders",
    href: "/nex-native/manage/orders",
    locked: false,
  },
  // Owner directive 2026-11-30 · Shipment Center · cream-background
  // landing with a cinematic DHL cargo-jet flyover. Sits next to My
  // Orders because fulfilment / shipping is the natural next step
  // after an order is confirmed. Route resolves to
  // /nex-native/manage/shipment-center/page.tsx (created in same
  // cycle). No entitlement gate at the drawer row · the page itself
  // is the sealed enforcement point in follow-up cycles.
  {
    key: "shipment-center",
    label: "Shipment Center",
    subtitle: "Track parcels · freight · routes",
    href: "/nex-native/manage/shipment-center",
    locked: false,
  },
  // Owner directive 2026-11-18 · Wholesale catalogue. Sellers with an
  // active Shop subscription can expose their existing products as a
  // trade-only view with quantity-based pricing and seller-approved
  // buyers. Visible to every signed-in viewer; the destination page
  // itself gates ownership server-side (same pattern as Shop Settings /
  // FAQ / Payment Providers · redirects non-owners to the setup
  // dispatcher). The buyer catalogue sits at /<businessSlug>/wholesale
  // behind seller-scoped approval — not reached from this drawer row.
  {
    key: "wholesale",
    label: "Wholesale",
    subtitle: "Trade pricing · approved buyers",
    href: "/nex-native/manage/wholesale",
    locked: false,
  },
  // Owner directive 2026-11-07 · NEX Store · dedicated place to
  // discover + purchase NEX's own optional extras (Vault, future
  // themes packs, future add-ons). NOT a third-party marketplace ·
  // NEX-owned product catalogue only. Sits between Chat themes and
  // Discovery because it extends the "your NEX" vocabulary with
  // purchasable additions.
  {
    key: "nex-store",
    label: "🛍  NEX Store",
    subtitle: "Vault, themes, extras",
    href: "/nex-native/store",
    locked: false,
  },
  // Owner directive 2026-11-09 · NEX Live Feed retired · Discovery row
  // now routes to /nex-native/directory (the current discovery surface
  // for NEX businesses + products). Preserves user intent · they tapped
  // "Discovery" to discover things · directory IS NEX's discovery.
  //
  // Historical comments retained for context:
  // · 2026-11-05 · Discovery moved from chat header into the drawer.
  // · 2026-11-05 iter 22 · Previously routed to /nex-feed (NEX Live
  //   Feed · music · food · stays · trades merged) · now retired.
  // · 2026-11-05 iter 26 · Self-hides when currentSurface === "live"
  //   because the viewer is already there (kept for layout parity
  //   even though live surface itself is retired).
  {
    key: "discovery",
    label: "Discovery",
    subtitle: "Browse NEX businesses",
    href: "/nex-native/directory",
    locked: false,
  },
  // NEX-022 · owner-sealed 2026-11-24 (decision B2) · permanent
  // "Install NEX" row. Always reachable from the drawer so a user
  // who dismissed the install card (Maybe Later) can still install
  // later. The destination page at /nex-native/install detects
  // whether the app is already installed and renders platform-
  // appropriate instructions (Android native prompt · iOS Safari
  // Share → Add to Home Screen · desktop install). Narrow-scope
  // addition — no other row in this array changed in the same seal.
  {
    key: "install-nex",
    label: "Install NEX",
    subtitle: "Add NEX to your home screen",
    href: "/nex-native/install",
    locked: false,
  },
];

// Owner directive 2026-11-05 · YOUR_BUSINESS_ROWS, BUSINESS_VAULT_ROW,
// buildBusinessSectionRows all REMOVED. The drawer renders exactly one
// row set globally (see YOUR_NEX_ROWS + PREFERENCES_ROWS). My shop,
// Creator, Payments, Membership + billing, Business Vault destinations
// remain reachable by direct URL · they are no longer surfaced through
// this drawer.

// Owner directive 2026-11-04 later-same-day · Ireland drawer trim.
// Retired from drawer (still reachable by URL): settings-and-privacy,
// security. Only Help · NEX1 remains in PREFERENCES.
// Owner directive 2026-11-09 revision 4 · NEX 1 routes to the sealed
// new chat surface at `/nex-native/nex-1` · dedicated path to avoid
// clobbering the pre-existing `/nex-native/support` branching help
// landing (Bridge 16c). Chat interface loads with a welcome bubble
// from NEX Support on first visit.
//
// Owner directive 2026-11-11 (Cycle 36) · Settings reinstated. The
// 2026-11-04 trim removed it after audit showed Settings routes were
// reachable by URL only; today's direction is to surface it from the
// drawer so users can reach the 7-group hub (Your account · Your NEX
// · Messages · Privacy & Safety · Storage & Data · Payments & NEX
// Wallet · Help) without typing the URL. Links to the sealed landing
// at /nex-native/settings which reads from _sections.ts.
const PREFERENCES_ROWS: ReadonlyArray<MenuRow> = [
  {
    key: "settings",
    label: "Settings",
    subtitle: "Profile · privacy · payments · more",
    href: "/nex-native/settings",
  },
  // Owner directive 2026-11-18 · Buying Guides educational hub. Public
  // buyer-facing content (independent Next guides, no Rolex / brand
  // affiliation). Deliberately placed in PREFERENCES — not in Shop
  // Settings — because this is reader content, not seller management.
  // Landing index lives at /nex-generated/buying-guides and links to
  // the per-brand guides (Rolex is the first). Rows are visible to
  // every viewer (signed-in or anonymous) · no auth gate.
  {
    key: "buying-guides",
    label: "Buying Guides",
    subtitle: "Independent product research",
    href: "/nex-generated/buying-guides",
  },
  {
    key: "nex-1",
    label: "NEX 1",
    subtitle: "Help and support",
    href: "/nex-native/nex-1",
  },
];

// ─── Entry component · trigger + drawer + confirmation modal ────────

export function ControlDrawer({
  session,
  themeAccent,
  identityNameOverride,
  viewerEarnedCreatorBadges,
  viewerCreatorSupportConfigured,
  viewerSupportSettings,
  hideCreatorSupportRow,
  portalTarget,
  triggerStyle,
  triggerIcon = "plus",
  peerSharedMediaHref,
  currentSurface,
  drawerVisitor,
}: ControlDrawerProps) {
  // Owner directive 2026-11-01 · Batch D++ · Creator-Support sheet
  // open state. The drawer owns the state; DrawerBody receives the
  // callback that flips it. Separate from the sealed logout-confirm
  // state so the two never collide.
  const [supportSheetOpen, setSupportSheetOpen] = React.useState(false);
  // Owner directive 2026-11-01 · Batch D+ Creator-Support auto-gate.
  // Three states for the creator-support drawer row:
  //
  //   LEGACY       · caller omits `viewerEarnedCreatorBadges` ·
  //                  preserves the pre-2026-11-01 "always visible"
  //                  behaviour so unmigrated surfaces (any surface
  //                  that still passes bare ControlDrawerProps) do
  //                  not regress. The row routes to /settings/creator
  //                  with the generic "Creator Support" label.
  //   QUALIFIED    · caller passes a non-empty earned-badges array ·
  //                  row renders with label flipping on configured
  //                  state. Hidden when hideCreatorSupportRow=true
  //                  (chat surfaces).
  //   NOT-QUALIFIED· caller passes `[]` (empty array) ·
  //                  row is hidden entirely.
  //
  // Both qualified-configured and qualified-unconfigured route to
  // /nex-native/settings/creator for Batch D+. Opening the Support
  // shade DIRECTLY from the drawer tap (owner §4) is deferred to a
  // separate batch — see batch report for rationale. Routing to
  // /settings/creator reaches the sheet via the configured surface
  // (shared-primitive link + preview button) without requiring a
  // SectionGroup refactor to intercept clicks.
  // Owner-sealed 2026-11-10 · Creator Support feature deleted ·
  // the drawer row + sheet are force-hidden here. The surrounding
  // prop plumbing + sheet component stay on disk for low-risk tear-
  // out · those surfaces never render while this flag is false.
  const legacyAlwaysShow = viewerEarnedCreatorBadges === undefined;
  const qualifiedAndNotHidden =
    hideCreatorSupportRow !== true &&
    viewerEarnedCreatorBadges !== undefined &&
    viewerEarnedCreatorBadges.length > 0;
  // Preserved so TypeScript sees the variables; both flags remain
  // unreachable via the forced override below.
  void legacyAlwaysShow;
  void qualifiedAndNotHidden;
  const showCreatorSupportRow = false;
  const creatorSupportLabelOverride =
    viewerCreatorSupportConfigured === true || legacyAlwaysShow
      ? "Creator Support"
      : "Set up Creator Support";
  const creatorSupportSubtitleOverride =
    viewerCreatorSupportConfigured === true || legacyAlwaysShow
      ? "QR code · payment links · your fans"
      : "Enable support · upload your QR + bio";
  const [open, setOpen] = React.useState(false);
  // `rendered` tracks whether the drawer+backdrop are in the DOM at
  // all. It stays true for ~200ms after close so the slide-out
  // transition completes before the elements unmount. `visible`
  // controls the current transform (open=1 vs closed=0).
  const [rendered, setRendered] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const [confirmLogout, setConfirmLogout] = React.useState(false);
  const [frameNode, setFrameNode] = React.useState<HTMLElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);

  const close = React.useCallback(() => {
    setConfirmLogout(false);
    setOpen(false);
  }, []);

  // Owner directive 2026-11-13 · the drawer previously had no mechanism
  // to close on navigation · a row tap that fired `router.push` left the
  // drawer visibly open on top of the new page (which bled through as
  // "the Chats and contacts link doesn't work · drawer stays open" from
  // the owner's test surface). Two complementary closers now run:
  //   (1) `usePathname` watcher · closes on any route change (covers
  //       Next.js Link, interceptor-driven view transitions, and
  //       server-action redirects).
  //   (2) row-level `closeDrawer` callback passed into SectionGroup ·
  //       closes the drawer IMMEDIATELY on tap, including same-path
  //       taps (e.g. tapping "Chats and contacts" while already on
  //       /contacts · otherwise pathname never changes, (1) never
  //       fires, drawer never closes).
  const pathname = usePathname();
  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Owner directive 2026-11-01 · Batch D++ · the sealed-sheet tap
  // callback. Opens the shade AND closes the drawer underneath so the
  // viewer isn't stacking two overlays. The slide-out + sheet fade-in
  // overlap by ~200 ms which reads as a smooth hand-off. Memoised so
  // the DrawerBody click-interception stays stable across renders.
  const onCreatorSupportTap = React.useCallback(() => {
    setSupportSheetOpen(true);
    close();
  }, [close]);

  // Resolve the containing `.nex-native-frame` so the drawer can
  // portal INTO it. Owner-approved fix 2026-10-16 (Phase 1 repair) ·
  // without the portal the drawer anchors to the landing page's
  // <main> (which has minHeight: 100dvh and overflows the frame) ·
  // the drawer then inherited that oversize and bled past the
  // phone bezel on desktop. Portaling into the frame gives the
  // drawer a definite-height containing block that matches the
  // visible phone surface at every viewport.
  // Owner directive 2026-11-07 · "wire the existing portalTarget API
   //  · if an explicit portalTarget is supplied, use it as the portal
   //  destination · otherwise retain the existing automatic
   //  .nex-native-frame detection". Preserves section + phone-frame
   //  containment · callers today pass nothing so auto-detect still
   //  runs and nothing visual changes. Surfaces outside .nex-native-
   //  frame (full-viewport theme previews etc.) can now supply an
   //  explicit target and have the drawer actually render there.
  React.useEffect(() => {
    if (portalTarget) {
      setFrameNode(portalTarget);
      return;
    }
    const frame = triggerRef.current?.closest<HTMLElement>(
      ".nex-native-frame",
    );
    setFrameNode(frame ?? null);
    // Dev-mode observability · surfaces the "drawer fails silently
    // because no portal target resolved" case early so future
    // callers get a loud signal instead of a missing menu.
    if (!frame && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[ControlDrawer] portal target did not resolve · neither an " +
          "explicit `portalTarget` prop nor the automatic " +
          "`.nex-native-frame` ancestor could be found. Drawer will " +
          "not render.",
        {
          currentSurface: currentSurface ?? "(unknown)",
          triggerIcon,
          triggerAtPath:
            typeof window !== "undefined" ? window.location.pathname : null,
        },
      );
    }
  }, [portalTarget, currentSurface, triggerIcon]);

  // Drive the mount + visibility lifecycle so the slide-in and
  // slide-out transitions have an element to animate.
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (open) {
      setRendered(true);
      // Next tick so the browser paints the entry (transform:
      // translateX(100%)) before we toggle to translateX(0). Without
      // this, the drawer appears instantly with no animation.
      timer = setTimeout(() => setVisible(true), 20);
    } else {
      setVisible(false);
      // Match the CSS transition duration below so the drawer
      // remains in the DOM long enough to animate out.
      timer = setTimeout(() => setRendered(false), 220);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [open]);

  // Focus on close button when drawer opens; return focus to trigger
  // when drawer closes. Honours the slide-in by waiting for `visible`.
  //
  // Owner directive 2026-10-18 · `preventScroll: true` is REQUIRED ·
  // without it the browser's default focus behaviour scrolls the
  // ancestor `.nex-native-frame` (overflow-y: auto on desktop) to
  // align the focused element in view, which caused the welcome page
  // to visibly "jump" when the drawer opened and closed. The drawer
  // and trigger are already positioned correctly (drawer slides in
  // from translateX(100%); trigger stays in the header), so we never
  // actually need a scroll to make them visible.
  React.useEffect(() => {
    if (visible) {
      closeButtonRef.current?.focus({ preventScroll: true });
    } else if (!open) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [visible, open]);

  // Escape closes · prefers closing confirmation modal first if open.
  React.useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmLogout) {
          setConfirmLogout(false);
        } else {
          setOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, confirmLogout]);

  const overlay = (
    <>
      <div
        style={{
          ...backdropStyle,
          opacity: visible ? 1 : 0,
        }}
        onClick={close}
        aria-hidden="true"
        data-nex-control-drawer-backdrop
      />
      <aside
        ref={panelRef}
        style={{
          ...drawerStyle,
          /* Owner directive 2026-10-18 · "side drawer back ground
             color is same as themes color · same all themes". The
             FULL panel background is a dark version of the theme
             accent (navy base + 48% accent-tint) so the drawer
             visibly belongs to the theme instead of reading as a
             generic NEX navy. Left border + section dividers inherit
             the pure accent via --nex-drawer-accent. Falls back to
             the sealed NEX cyan rim when themeAccent is omitted
             (real chat routes). */
          ...(themeAccent
            ? {
                borderLeft: `1.5px solid ${themeAccent}`,
                background: `linear-gradient(180deg, ${themeAccent}55 0%, ${themeAccent}33 100%), ${BG}`,
                boxShadow: `-8px 0 32px rgba(0,0,0,0.6), -2px 0 32px ${themeAccent}44`,
              }
            : {}),
          ["--nex-drawer-accent" as unknown as string]:
            themeAccent ?? PANEL_BORDER,
          transform: visible ? "translateX(0)" : "translateX(100%)",
        }}
        role="dialog"
        aria-label="NEX menu"
        aria-modal="true"
        data-nex-control-drawer
        data-nex-control-drawer-themed={themeAccent ? "true" : "false"}
        data-nex-control-drawer-visible={visible ? "true" : "false"}
      >
        {/* Owner-authorised 2026-11-04 later-same-day · NEX Ireland
            drawer trim · running-edge-light · 3 px gold streak travels
            top → bottom down the drawer's interior (left) edge on a
            3400 ms infinite loop. Ireland-only · gated by
            `--nex-world-control-drawer-edge-light-display` which the
            world stylesheet sets to `block` on Ireland and leaves
            unset on Worldwide / Indonesia / future worlds (fallback
            `display: none` keeps the overlay out of their chrome and
            out of the a11y tree). Mirrors the sealed LiveSideDrawer
            pattern byte-for-byte so both drawers share one visual
            vocabulary on Ireland. */}
        <style>{`
          @keyframes nex-control-drawer-edge-light {
            0% { transform: translateY(-100px); opacity: 0; }
            12% { opacity: 1; }
            88% { opacity: 1; }
            100% { transform: translateY(calc(100vh + 20px)); opacity: 0; }
          }
        `}</style>
        <div
          aria-hidden
          data-nex-control-drawer-edge
          style={{
            display:
              "var(--nex-world-control-drawer-edge-light-display, none)",
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: 1,
            overflow: "hidden",
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -1,
              width: 3,
              height: 90,
              background:
                "linear-gradient(180deg, rgba(198,161,91,0) 0%, #C6A15B 50%, rgba(198,161,91,0) 100%)",
              boxShadow: "0 0 10px rgba(198,161,91,0.6)",
              animation:
                "nex-control-drawer-edge-light 3400ms linear infinite",
              willChange: "transform",
            }}
          />
        </div>
        <DrawerHeader onClose={close} closeRef={closeButtonRef} />
        <DrawerBody
          session={session}
          onLogoutClick={() => setConfirmLogout(true)}
          identityNameOverride={identityNameOverride}
          showCreatorSupportRow={showCreatorSupportRow}
          creatorSupportLabelOverride={creatorSupportLabelOverride}
          creatorSupportSubtitleOverride={creatorSupportSubtitleOverride}
          onCreatorSupportTap={onCreatorSupportTap}
          peerSharedMediaHref={peerSharedMediaHref}
          currentSurface={currentSurface}
          drawerVisitor={drawerVisitor}
          closeDrawer={close}
        />
      </aside>
      {confirmLogout ? (
        <LogoutConfirmModal onCancel={() => setConfirmLogout(false)} />
      ) : null}
      {/* Owner-sealed 2026-11-10 · Creator Support feature deleted ·
          the CreatorSupportSheet mount is removed. supportSheetOpen
          state remains harmlessly unused (would be removed in a
          follow-up cleanup cycle). */}
      {/* prefers-reduced-motion override · the drawer transitions
          cancel to zero duration so motion-sensitive viewers see an
          instant open/close without the slide.

          Desktop bezel clip · the phone-frame has `border-radius:44px`
          + `overflow-y: auto`. The vertical-overflow policy prevents
          the rounded corners from clipping the drawer's sharp
          right-side corners. Giving the drawer matching
          `border-radius: 0 44px 44px 0` on desktop makes the drawer's
          right edge trace the bezel cleanly. On mobile the frame is
          full-viewport (no bezel) · the drawer stays square. */}
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          [data-nex-control-drawer],
          [data-nex-control-drawer-backdrop] {
            transition: none !important;
          }
        }
        @media (min-width: 500px) {
          [data-nex-control-drawer] {
            border-radius: 0 44px 44px 0;
          }
          [data-nex-control-drawer-backdrop] {
            border-radius: 44px;
          }
        }
        /* Owner directive 2026-11-17 · hide the drawer's native
           vertical scrollbar on the right edge while keeping scroll
           functionality. Firefox + Edge/IE use the standard
           scrollbar-width / -ms-overflow-style; WebKit uses the
           pseudo-element below. overflow-y: auto on drawerStyle is
           unchanged so the panel still scrolls when content exceeds
           the frame height. */
        [data-nex-control-drawer] {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        [data-nex-control-drawer]::-webkit-scrollbar {
          width: 0;
          height: 0;
          display: none;
        }
        /* Owner directive 2026-11-17 · side drawer must render as a
           full-height viewport panel on real mobile screens.
           On desktop (min-width 500px) the drawer stays position
           absolute inside the 288x624 phone-frame · unchanged.
           On mobile (max-width 499.98px), the surrounding
           .nex-native-frame is min-height 100dvh rather than a fixed
           scroll container, so an absolute-positioned drawer at
           top:0/bottom:0 grows to the full document height and
           scrolls out of view with the page. Switching to
           position:fixed on mobile anchors the drawer to the viewport
           itself so it covers the entire mobile screen regardless of
           page scroll. */
        @media (max-width: 499.98px) {
          [data-nex-control-drawer] {
            position: fixed !important;
            top: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            height: 100dvh !important;
            max-height: 100dvh !important;
          }
          [data-nex-control-drawer-backdrop] {
            position: fixed !important;
            inset: 0 !important;
          }
        }
      `}</style>
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-haspopup="menu"
        aria-expanded={open}
        // Owner directive 2026-11-02 · profile-page three-dots gets a
        // solid black circular backdrop so it reads clearly against
        // the cover image. Other surfaces that don't pass triggerStyle
        // keep the sealed transparent trigger (video + music viewers
        // + other surfaces where the icon lives on dark navy chrome).
        style={{ ...triggerButtonStyle, ...(triggerStyle ?? {}) }}
        data-nex-control-drawer-trigger
        data-nex-control-drawer-trigger-icon={triggerIcon}
      >
        {triggerIcon === "plus" ? <PlusGlyph /> : <ThreeDotIcon />}
      </button>

      {rendered && frameNode ? createPortal(overlay, frameNode) : null}
    </>
  );
}

// ─── Drawer header (close button) ──────────────────────────────────

function DrawerHeader({
  onClose,
  closeRef,
}: {
  readonly onClose: () => void;
  readonly closeRef: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div style={drawerHeaderStyle}>
      <h2 style={drawerTitleStyle}>NEX CENTER</h2>
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close menu"
        style={closeButtonStyle}
      >
        Close
      </button>
    </div>
  );
}

// ─── Drawer body · identity + section groups + logout ──────────────

function DrawerBody({
  session,
  onLogoutClick,
  identityNameOverride,
  // Owner directive 2026-11-01 · Batch D+ Creator-Support auto-gate.
  // Props are optional with legacy-preserving defaults so (a) existing
  // tests that invoke DrawerBody directly without the new props keep
  // passing and (b) any future caller that forgets to pass them falls
  // back to the pre-2026-11-01 "always visible" behaviour rather than
  // silently losing the row.
  showCreatorSupportRow = true,
  creatorSupportLabelOverride = "Creator Support",
  creatorSupportSubtitleOverride = "QR code · payment links · your fans",
  // Owner directive 2026-11-01 · Batch D++ · optional click-intercept
  // callback. When supplied, the YOUR BUSINESS wrapper's onClickCapture
  // intercepts clicks on the creator-support row's <Link> and invokes
  // this instead of letting the Link navigate to /settings/creator.
  // When OMITTED (tests, legacy mounts) the Link navigates normally —
  // same backward-compat guarantee as the D+ gating props.
  onCreatorSupportTap,
  peerSharedMediaHref,
  currentSurface,
  drawerVisitor,
  // Owner directive 2026-11-18 · fix for window.close bug ·
  // DrawerBody previously called a bare `close` identifier at the
  // SectionGroup `closeDrawer={close}` sites, which resolved to the
  // global `window.close` (DrawerBody is a top-level function; the
  // `close` useCallback lives inside ControlDrawer's component scope).
  // The parent now threads its drawer-close callback through this
  // typed prop so row taps close the drawer instead of the browser
  // tab. Prop is required so a future caller can never regress to the
  // global by omitting it.
  closeDrawer,
}: {
  readonly session: ControlDrawerSession | null;
  readonly onLogoutClick: () => void;
  readonly identityNameOverride?: string;
  readonly showCreatorSupportRow?: boolean;
  readonly creatorSupportLabelOverride?: string;
  readonly creatorSupportSubtitleOverride?: string;
  readonly onCreatorSupportTap?: () => void;
  readonly peerSharedMediaHref?: string;
  readonly currentSurface?: "live" | "chat" | "profile" | null;
  readonly drawerVisitor?: {
    readonly accountId: string;
    readonly nexHandle: string;
    readonly displayName: string;
  } | null;
  readonly closeDrawer: () => void;
}) {
  // Owner directive 2026-10-23 · "unlock them for admin dev entry".
  // Non-production builds · if the URL carries `?dev=1` the drawer
  // treats the viewer as not-guest and skips the account-required
  // lock on every row. Production ignores the flag entirely so the
  // bypass can never leak to real users.
  const [devUnlock, setDevUnlock] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (process.env.NODE_ENV === "production") return;
    const params = new URLSearchParams(window.location.search);
    setDevUnlock(params.get("dev") === "1");
  }, []);
  const effectiveIsGuest = session === null && !devUnlock;

  // Stream B · 2026-11-16 · S1/S10 · poll the sealed unread-count
  // endpoint and surface the "orders" channel as a cyan pill on the
  // "My Orders" drawer row. Device-switch safe (server-sourced) ·
  // opening the drawer does NOT silently mark orders read. Honest-
  // null: a 503 preserves the previous value; guests get null.
  const ordersUnread = useDrawerOrdersUnread(session !== null);
  const rowBadges = React.useMemo<Record<string, { count: number; label: string } | null>>(() => {
    const out: Record<string, { count: number; label: string } | null> = {};
    if (ordersUnread !== null && ordersUnread > 0) {
      const label = ordersUnread === 1
        ? "1 unseen order"
        : `${ordersUnread} unseen orders`;
      out["my-orders"] = { count: ordersUnread, label };
    }
    return out;
  }, [ordersUnread]);

  return (
    <div style={drawerBodyStyle}>
      {/* Owner directive 2026-10-24 · "over the container in side
          drawer sign into nex - i want 3 buttons - first is live
          which opens the live page - Vault opens the vault page -
          Socials opens the socials page". The three quick-access
          buttons sit ABOVE the IdentityBar so they are the first
          thing a guest or signed-in viewer sees when the drawer
          opens. The equivalent rows further down (`go-live` in
          YOUR_BUSINESS_ROWS · `business-vault` conditional row ·
          and the Socials entry) are kept intact until the owner
          confirms the quick-access buttons work and asks for them
          to be removed.

          Owner-authorised 2026-11-04 later-same-day · NEX Ireland
          drawer trim · QuickAccessRow render removed. Live / Vault /
          Socials destinations remain reachable via direct URL. The
          QuickAccessRow + QUICK_ACCESS_ROWS definitions below are
          retained for future reuse (tree-shaken when unused). */}

      <IdentityBar
        session={session}
        identityNameOverride={identityNameOverride}
        drawerVisitor={drawerVisitor ?? null}
      />

      {/* Owner directive 2026-11-09 · Emergency Help row removed from
          the drawer. The emergency UX now lives on the splash page
          (round HELP button top-right for activated users · countdown
          overlay · Enter-NEX bottom button). Non-activated users see
          nothing emergency-related and auto-divert in 2 seconds. */}

      {/* Owner directive 2026-10-18 · guest viewers see a 3D lock
          on every account-gated row. The row stays tappable · tap
          routes through /sign-in with next=<destination> so the
          user lands back on the exact feature after they sign in. */}
      {/* Owner directive 2026-11-05 iter 26 · CREATE section sits
          ABOVE YOUR NEX · upload-video · upload-music · list-product.
          Context-relevant on NEX Live, still useful everywhere else. */}
      <SectionGroup
        title="CREATE"
        icon="✨"
        rows={CREATE_ROWS}
        isGuest={effectiveIsGuest}
        devUnlockMode={devUnlock}
        closeDrawer={closeDrawer}
      />

      <SectionGroup
        title="YOUR NEX"
        icon="👤"
        rowBadges={rowBadges}
        rows={(() => {
          // Owner directive 2026-11-05 iter 26 · on NEX Live surfaces
          // the Discovery row self-hides · the viewer is already on
          // the feed the row would navigate them to. Zero mental-
          // model cost · one row omitted, section intact.
          const base =
            currentSurface === "live"
              ? YOUR_NEX_ROWS.filter(
                  (r) =>
                    r.key !== "discovery" &&
                    !SCOPE_SIMPLIFICATION_HIDDEN_KEYS.has(r.key),
                )
              : YOUR_NEX_ROWS.filter(
                  (r) => !SCOPE_SIMPLIFICATION_HIDDEN_KEYS.has(r.key),
                );
          if (!peerSharedMediaHref) return base;
          return [
            // Owner directive 2026-11-05 iter 8 · Shared media row
            // injected only on peer-chat surfaces (caller passes
            // peerSharedMediaHref). Appended after the sealed rows
            // so stable ordering is preserved on non-peer surfaces.
            ...base,
            {
              key: "shared-media",
              label: "Shared media",
              subtitle: "Photos, videos, docs",
              href: peerSharedMediaHref,
              locked: false,
            } as const,
          ];
        })()}
        isGuest={effectiveIsGuest}
        devUnlockMode={devUnlock}
        closeDrawer={closeDrawer}
      />

      {/* Owner-authorised 2026-11-04 later-same-day · NEX Ireland drawer
       *  trim · YOUR BUSINESS section removed from the drawer surface.
       *  My shop · Business Vault · Creator · Payments · Membership +
       *  billing destinations remain reachable via direct URL + the
       *  dedicated /manage + /settings pages. The onClickCapture
       *  creator-support interception is retired together with the
       *  section · the `onCreatorSupportTap` + creator-support override
       *  props stay in the component signature for API stability. */}

      <SectionGroup
        title="NEX SUPPORT"
        icon="⚙️"
        rows={PREFERENCES_ROWS.filter(
          (r) => !SCOPE_SIMPLIFICATION_HIDDEN_KEYS.has(r.key),
        )}
        isGuest={effectiveIsGuest}
        devUnlockMode={devUnlock}
        closeDrawer={closeDrawer}
      />

      {session !== null ? (
        <div style={logoutRowStyle}>
          <button
            type="button"
            onClick={onLogoutClick}
            style={logoutButtonStyle}
            data-nex-control-drawer-logout
          >
            <DoorIcon />
            Log out
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ─── Copy-identity button · solid blue chip, right-centre of bar ──

function CopyIdentityButton({
  displayName,
  handle,
  compact = false,
}: {
  readonly displayName: string;
  readonly handle: string;
  /** Owner directive 2026-11-10 · when true, render a smaller chip
   *  sized to sit inline next to the NEX-handle on the same row. */
  readonly compact?: boolean;
}): React.JSX.Element {
  const [copied, setCopied] = React.useState(false);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);
  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof navigator === "undefined" || !navigator.clipboard) return;
      // Owner directive 2026-10-22 (afternoon) · one tap copies both
      // the display name AND the NEX ID. Two-line format reads cleanly
      // when pasted (vCard-style) and keeps the pair atomic.
      const payload = `${displayName}\n${handle}`;
      void navigator.clipboard
        .writeText(payload)
        .then(() => {
          setCopied(true);
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 1400);
          // Owner-authored 2026-11-05 · global action-toast integration ·
          // dynamic import keeps the toast module out of the drawer's
          // initial bundle for viewers who never tap Copy.
          void (async () => {
            const mod = await import(
              "@/components/nex-native/ui/action-toast"
            );
            mod.showActionToast({
              message: "Copied to clipboard",
              kind: "info",
            });
          })();
        })
        .catch(() => {
          /* best-effort · older browsers / permissions denied */
        });
    },
    [displayName, handle],
  );
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={
        copied
          ? "Name and NEX ID copied"
          : `Copy ${displayName} and ${handle}`
      }
      title={copied ? "Copied" : "Copy name + ID"}
      data-nex-control-drawer-copy-identity
      style={compact ? identityCopyBtnCompactStyle : identityCopyBtnStyle}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// Owner directive 2026-11-05 · QUICK_ACCESS_ROWS + QuickAccessRow
// REMOVED. Live / Vault / Socials chips are retired from the drawer ·
// destinations still reachable via /nex-native/nex-feed, /vault, and
// /nex-native/nex-socials/intro respectively.

// ─── Identity bar · name + NEX ID (or sign-in prompt) ──────────────

function IdentityBar({
  session,
  identityNameOverride,
  drawerVisitor,
}: {
  readonly session: ControlDrawerSession | null;
  readonly identityNameOverride?: string;
  readonly drawerVisitor?: {
    readonly accountId: string;
    readonly nexHandle: string;
    readonly displayName: string;
  } | null;
}) {
  if (!session) {
    // Owner directive 2026-11-05 iter 27 · commit 3 · when the viewer
    // is a provisional visitor (nex_session cookie set but no
    // Supabase auth link yet), surface their nex-id + "Create account
    // to connect" chip. Falls back to the sealed "Sign in to NEX"
    // prompt when there's no visitor state either.
    if (drawerVisitor && drawerVisitor.nexHandle) {
      const handleDisplay = drawerVisitor.nexHandle.replace(/^nex-/i, "NEX-");
      // Pre-load the provisional nex-id on the signup URL so the
      // signup action can claim it atomically (preserve view history /
      // likes). Query-string param only · the cookie is still the
      // source of truth.
      //
      // 2026-11-25 · Cycle-14 F2 · retired `/nex-native/create-account`
      // → sealed one-URL auth on `/nex-native/sign-in?mode=signup`.
      const claimHref = `/nex-native/sign-in?mode=signup&claim=${encodeURIComponent(drawerVisitor.accountId)}`;
      return (
        <Link
          href={claimHref}
          style={identityBarAnonStyle}
          data-nex-control-drawer-visitor
          data-nex-control-drawer-visitor-handle={drawerVisitor.nexHandle}
        >
          <div style={identityBarAnonTextColumnStyle}>
            <span style={identityBarAnonLabelStyle}>Visiting as {handleDisplay}</span>
            <span style={identityBarAnonHintStyle}>
              Create account to connect
            </span>
          </div>
          <span
            aria-hidden
            data-nex-control-drawer-visitor-chip
            style={identityBarAnonChipStyle}
          >
            Create →
          </span>
        </Link>
      );
    }
    return (
      <Link
        href="/nex-native/sign-in"
        style={identityBarAnonStyle}
        data-nex-control-drawer-anon
      >
        <div style={identityBarAnonTextColumnStyle}>
          {/* Owner directive 2026-11-27 (revised) · the guest sign-in
              row now reads as a single tight stack: "Sign in to NEX"
              on row 1 (one line · no wrap · ellipsis if forced), and
              a smaller "to access your account →" sub-line underneath
              with a trailing arrow glyph to signal the selection
              affordance. The earlier right-side blue "Sign in →"
              chip has been retired · the arrow on the sub-line now
              carries the selection semantics, which matches the
              NEX-handle pattern on signed-in rows (smaller sub-line
              + inline affordance). The whole row remains a clickable
              <Link> so the hit-target is unchanged. */}
          <span style={identityBarAnonLabelStyle}>Sign in to NEX</span>
          <span style={identityBarAnonHintStyle}>
            to access your account{" "}
            <span aria-hidden style={{ fontWeight: 700 }}>
              →
            </span>
          </span>
        </div>
      </Link>
    );
  }
  // Owner directive 2026-11-13 · "side drawer remove this Hammerex
  // Products / NEX-99901 / Copy · under header side drawer add the
  // Nex Id NEX CENTER". The display name + Copy chip are retired ·
  // the identity bar now reads as the branded eyebrow "NEX CENTER"
  // above the Nex ID (e.g. NEX-99901). `nameToRender` + Copy stay
  // defined in the file for revert-safety but are no longer rendered.
  void identityNameOverride;
  void session.displayName;
  return (
    <div style={identityBarStyle} data-nex-control-drawer-identity>
      <div
        style={{
          ...identityOneRowStyle,
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 2,
        }}
      >
        <div
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "var(--nex-world-secondary, #C6A15B)",
            lineHeight: 1,
          }}
        >
          NEX CENTER
        </div>
        {session.nexHandle ? (
          <div style={identityHandleStyle}>
            {/* Owner directive 2026-10-17 · the "nex-" prefix is a
                brand mark · always rendered uppercase as "NEX-" · the
                numeric part is preserved exactly. */}
            {session.nexHandle.replace(/^nex-/i, "NEX-")}
          </div>
        ) : null}
      </div>
      {/* Owner directive 2026-10-20 · right-side thumbnail of the
          account's currently-active chat theme wallpaper · tap to
          jump to /nex-native/chat-themes-library and pick a new one.
          Rendered only when the surface populated activeChatThemeImageUrl ·
          preserves the two-line text layout for every other surface. */}
      {session.activeChatThemeImageUrl ? (
        <Link
          href="/nex-native/chat-themes-library"
          data-nex-control-drawer-identity-chat-theme
          aria-label="Change chat theme"
          style={identityBarThumbStyle}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={session.activeChatThemeImageUrl}
            alt=""
            aria-hidden
            style={identityBarThumbImageStyle}
          />
        </Link>
      ) : null}
    </div>
  );
}

// ─── Stream B · 2026-11-16 · orders unread hook ────────────────────
//
// Polls `/api/nex-native/unread-count` (sealed endpoint · session-scoped
// read · honest-null on 503) and exposes the `orders` channel so the
// "My Orders" drawer row can surface a cyan unread pill.
//
// Design parity with the manage-inbox badge (sealed `_inbox-unread-
// badge-client.tsx`): 60s poll, visible-only, visibilitychange re-sync,
// inflight-guard, no fabrication of 0 on transient DB outage.
//
// Returns null when:
//   · the viewer is anonymous (hook caller passes enabled=false), OR
//   · the endpoint has not responded yet, OR
//   · the endpoint returned 503 (preserve last value).
// Returns 0 when the endpoint returned an honest-zero.

function useDrawerOrdersUnread(enabled: boolean): number | null {
  const [count, setCount] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    let cancelled = false;
    let inflight = false;
    const POLL_MS = 60_000;

    const sync = async (): Promise<void> => {
      if (inflight) return;
      inflight = true;
      try {
        const res = await fetch("/api/nex-native/unread-count", {
          credentials: "include",
          cache: "no-store",
          headers: { accept: "application/json" },
        });
        if (cancelled) return;
        if (!res.ok) return; // honest-null · preserve previous value
        const body = (await res.json()) as { orders?: unknown };
        const raw = body?.orders;
        if (typeof raw === "number" && Number.isFinite(raw)) {
          setCount(Math.max(0, Math.floor(raw)));
        }
      } catch {
        // network error · swallow · preserve previous value
      } finally {
        inflight = false;
      }
    };

    void sync();
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void sync();
    }, POLL_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
    };
  }, [enabled]);
  return count;
}

// ─── Section group · title + rows ──────────────────────────────────

function SectionGroup({
  title,
  icon,
  rows,
  isGuest,
  devUnlockMode = false,
  closeDrawer,
  rowBadges,
}: {
  readonly title: string;
  /** Owner directive 2026-11-09 · emoji glyph shown before the title
   *  so each section header reads as a bold, scannable grouping. */
  readonly icon?: string;
  readonly rows: ReadonlyArray<MenuRow>;
  /** Owner directive 2026-10-18 · when true, rows carrying `locked: true`
   *  show the sealed 3D lock icon on the right and route through
   *  /sign-in?next=<href> so the viewer lands back on the exact
   *  feature after they create or sign in to an account. */
  readonly isGuest: boolean;
  /** Owner directive 2026-10-23 · when the drawer is in dev-unlock
   *  mode (non-production `?dev=1`), rows forward the `?dev=1` flag
   *  so account-gated destinations can run their own matching bypass
   *  (e.g. /nex-native/contacts synthesizes a stub session when
   *  ?dev=1 arrives). Production ignores this flag entirely. */
  readonly devUnlockMode?: boolean;
  /** Owner directive 2026-11-13 · invoked on any row tap so the drawer
   *  closes immediately · covers same-path taps where the pathname
   *  watcher never fires. */
  readonly closeDrawer?: () => void;
  /** Stream B · 2026-11-16 · optional per-row unread pill map keyed by
   *  row.key. When a row's key maps to a positive integer, a compact
   *  cyan pill renders at the end of the row with aria-label describing
   *  the count. Honest-null: absent keys or null values render nothing. */
  readonly rowBadges?: Readonly<Record<string, { count: number; label: string } | null | undefined>>;
}) {
  return (
    <section style={sectionStyle}>
      <h3 style={sectionTitleStyle}>
        {icon ? (
          <span aria-hidden style={sectionTitleIconStyle}>
            {icon}
          </span>
        ) : null}
        <span>{title}</span>
      </h3>
      <ul style={sectionListStyle}>
        {rows.map((row) => {
          const showLock = isGuest && row.locked === true;
          const rawHref = showLock ? signInWithReturn(row.href) : row.href;
          const href = devUnlockMode && !showLock ? appendDevFlag(rawHref) : rawHref;
          return (
            <li key={row.key} style={sectionListItemStyle}>
              <Link
                href={href}
                style={rowLinkStyle}
                data-nex-control-drawer-row={row.key}
                data-nex-control-drawer-row-locked={showLock ? "true" : "false"}
                aria-label={
                  showLock
                    ? `${row.label} · requires NEX account · tap to sign in`
                    : undefined
                }
                onClick={(e) => {
                  if (row.dispatchEvent && !showLock) {
                    e.preventDefault();
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent(row.dispatchEvent));
                    }
                  }
                  // Owner directive 2026-11-13 · close the drawer on
                  // every row tap · belt-and-braces alongside the
                  // pathname-watcher (which doesn't fire on same-path
                  // taps).
                  closeDrawer?.();
                }}
              >
                <div style={rowTextColumnStyle}>
                  <span style={rowLabelStyle}>{row.label}</span>
                  {row.subtitle ? (
                    <span style={rowSubtitleStyle}>{row.subtitle}</span>
                  ) : null}
                </div>
                {showLock ? (
                  <span style={rowLockSlotStyle}>
                    <LockedSettingsIcon
                      size={18}
                      idPrefix={`nex-drawer-lock-${row.key}`}
                      ariaLabel="Account required"
                    />
                  </span>
                ) : (() => {
                    // Stream B · 2026-11-16 · optional unread pill on
                    // the right side of the row (e.g. "My Orders").
                    // Honest-null: absent / null / <=0 renders nothing.
                    const badge = rowBadges?.[row.key];
                    if (!badge || !Number.isFinite(badge.count) || badge.count <= 0) {
                      return null;
                    }
                    const n = Math.floor(badge.count);
                    const text = n > 99 ? "99+" : String(n);
                    return (
                      <span
                        aria-label={badge.label}
                        data-nex-control-drawer-row-unread={row.key}
                        style={{
                          display: "inline-flex",
                          minWidth: 20,
                          height: 20,
                          padding: "0 6px",
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 999,
                          background: "#00AFFF",
                          color: "#02121F",
                          fontSize: 10,
                          fontWeight: 700,
                          lineHeight: 1,
                          marginLeft: 8,
                        }}
                      >
                        {text}
                      </span>
                    );
                  })()}
              </Link>
              {/* Owner directive 2026-11-09 revision 2 · broken gold
                  divider under EVERY row · 30% of the row width ·
                  left-aligned. Previously border-bottom spanned 100%;
                  this short dashed segment reads as a subtle tick
                  between rows rather than a full dividing line. Last
                  row in a section still carries one per owner request. */}
              <div
                aria-hidden
                data-nex-control-drawer-row-divider
                style={{
                  height: 0,
                  width: "30%",
                  margin: "0 auto",
                  borderBottom: "1px dashed rgba(198, 161, 91, 0.55)",
                }}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ─── Logout confirmation modal ─────────────────────────────────────

function LogoutConfirmModal({
  onCancel,
}: {
  readonly onCancel: () => void;
}) {
  return (
    <div
      style={confirmBackdropStyle}
      role="dialog"
      aria-modal="true"
      aria-label="Confirm log out"
      data-nex-control-drawer-confirm
    >
      <div style={confirmPanelStyle}>
        <h3 style={confirmTitleStyle}>Log out of NEX?</h3>
        <p style={confirmBodyStyle}>
          You will need to sign in again to access your account.
        </p>
        <div style={confirmActionsStyle}>
          <button
            type="button"
            onClick={onCancel}
            style={confirmCancelStyle}
            data-nex-control-drawer-confirm-cancel
          >
            Cancel
          </button>
          <form
            action={signOutAction}
            style={{ flex: 1 }}
            onSubmit={() => {
              // Owner-authorised 2026-11-17 continuation 3 · Gap D.
              // Fires SYNCHRONOUSLY before the sealed signOutAction
              // server action submits so the in-memory translation
              // cache, translation DOM nodes, and account-scoped
              // consent broadcast all happen in THIS tab before
              // navigation. Never throws (helper is guarded) · never
              // cancels the submit (no preventDefault). AccountId is
              // not threaded through to this modal, so the helper
              // falls back to iterating known translation-prefs keys
              // for scoped broadcasts. Encryption keys, Vault data
              // and IDB message cache are NOT touched.
              try {
                runTranslationLogoutCleanup(null);
              } catch {
                /* ignore · never block the sealed logout path */
              }
            }}
          >
            <button
              type="submit"
              style={confirmLogoutStyle}
              data-nex-control-drawer-confirm-submit
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ─── Icon ───────────────────────────────────────────────────────────

function ThreeDotIcon() {
  // Three stacked circles · reliable across every browser · no font
  // or emoji dependency. Semantic "More" via aria-label on the parent.
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="5" r="1.6" fill={TEXT} />
      <circle cx="12" cy="12" r="1.6" fill={TEXT} />
      <circle cx="12" cy="19" r="1.6" fill={TEXT} />
    </svg>
  );
}

// Owner directive 2026-11-05 · chat + page-header surfaces use a "+"
// trigger glyph in the drawer button. Crisp SVG strokes so the glyph
// stays sharp regardless of pixel ratio. Uses currentColor so the
// caller's triggerStyle.color flows through (e.g. gold glyph on dark
// panel for chat 9001, dark glyph on gold button for page header).
function PlusGlyph() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.8}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

// Owner directive 2026-10-18 · door glyph for the Log out row.
// Open-door shape with an arrow pointing out · universally reads as
// "exit / sign out" without a danger-red badge.
function DoorIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H9" />
      <path d="M15 12H3" />
      <path d="M6 9l-3 3 3 3" />
    </svg>
  );
}

// ─── Styles ────────────────────────────────────────────────────────

// Owner-authorised 2026-11-01 · Social Commerce palette sweep · Path A ·
// step 2: ControlDrawer picks up Ireland theming through the sealed
// world tokens. On Worldwide/Indonesia/any deployment that doesn't
// override `--nex-world-secondary` or `--nex-world-drawer-bg`, the
// hex fallbacks preserve byte-identical rendering. On Ireland:
//   CYAN   → #C6A15B (sealed Irish gold · matches drawer edge-light,
//                     Visit Shop badge, View Details pill)
//   PANEL  → #123D2B (sealed Ireland drawer-bg · matches LiveSideDrawer)
// Universal colours (TEXT · MUTED · DANGER · EMERGENCY_DARK_RED) stay
// hardcoded because they signal universal legibility / destructive /
// emergency semantics.
const CYAN = "var(--nex-world-secondary, #00AFFF)";
// Owner-authorised 2026-11-04 later-same-day · NEX Ireland drawer trim +
// palette alignment. TEXT + MUTED route through world-palette vars so the
// drawer ink belongs to the active world (Ireland → Sage #AFC5B5 / dim
// Sage #8FA69A). Other worlds leave the vars unset → fallback renders the
// sealed cool-white / cool-grey byte-identical to the previous surface.
const TEXT = "var(--nex-world-primary-ink, #F2F5F8)";
const MUTED = "var(--nex-world-muted-ink, #7D9BC0)";
const BG = "var(--nex-world-background-base, #020914)";
const PANEL = "var(--nex-world-drawer-bg, #0A1526)";
// Owner directive 2026-11-02 · panel border routes through the sealed
// world-secondary token so Ireland's forest-green drawer gets an Irish
// gold rim instead of global cyan. Worldwide / Indonesia preserve the
// hex fallback #00AFFF for byte-identical rendering.
const PANEL_BORDER =
  "color-mix(in srgb, var(--nex-world-secondary, #00AFFF) 18%, transparent)";
const DANGER = "#FF4D4F";
const DANGER_INK = "#1A0505";
// Owner directive 2026-10-20 · the Emergency Help row inside the drawer
// is a dark red (not bright) so it reads as "serious / use only when
// needed" rather than a cosmetic accent. Border uses a brighter red
// ring so the row still has visual presence against the drawer navy.
// EMERGENCY_DARK_RED + EMERGENCY_DARK_RED_RING constants retired
// with the Emergency Help row (owner directive 2026-11-09). Splash
// emergency UI defines its own dark-red palette locally so the drawer
// bundle doesn't keep unused colour tokens around.

const triggerButtonStyle: React.CSSProperties = {
  // Owner directive 2026-11-10 iter 3 · the 3-dot / default drawer
  // trigger now fills SOLID NEX ORANGE with a WHITE glyph · matches
  // the cart + side-drawer "+" treatment so every header drawer
  // trigger reads as an orange CTA on the ivory canvas. The earlier
  // 2026-10-18 "no container line" fix is preserved via `outline:
  // none` + `boxShadow` managed below + `WebkitTapHighlightColor:
  // transparent`.
  width: 36,
  height: 36,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  background: "#FF7200",
  border: "1px solid #FF7200",
  borderRadius: "50%",
  outline: "none",
  boxShadow: "0 2px 8px rgba(255, 114, 0, 0.35)",
  WebkitTapHighlightColor: "transparent",
  cursor: "pointer",
  color: "#FFFFFF",
  padding: 0,
};

// Backdrop + drawer BOTH use position: absolute so they anchor to the
// `.nex-native-frame` (position: relative) and stay inside the phone
// frame on desktop. Owner directive 2026-10-16 · same pattern as the
// sealed FilterSheet.
const backdropStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  background: "rgba(0,0,0,0.55)",
  zIndex: 60,
  cursor: "pointer",
  // 200 ms fade matches the drawer slide for coordinated motion.
  transition: "opacity 200ms ease-out",
  opacity: 0,
};

const drawerStyle: React.CSSProperties = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  // Owner-approved Phase 1 repair 2026-10-16 · explicit `height: 100%`
  // because the probe showed `top:0; bottom:0` alone leaves the
  // drawer sized by its intrinsic flex-column content (900px) rather
  // than the containing block (868px frame height on desktop). The
  // sibling backdrop at `inset:0` was already measuring correctly,
  // which confirmed the drawer-specific flex interaction.
  height: "100%",
  maxHeight: "100%",
  // Owner directive 2026-11-10 iter 2 · side drawer covers 70% of
  // the phone frame width (first iter was 60% · owner asked for a
  // touch more). Pairs with the Cycle 19 subtitle rewording that
  // trimmed every row's gray subtitle to one line.
  width: "70%",
  maxWidth: 280,
  // Owner-authorised 2026-11-04 later-same-day · NEX Ireland drawer trim.
  // Was `background: BG` which resolves to `--nex-world-background-base`
  // → Ireland's cream page base #FAF8F4 (correct for the page body,
  // wrong for the drawer shell · made the drawer read as a white panel).
  // Swapped to PANEL → `--nex-world-drawer-bg` → Ireland's deep emerald
  // #123D2B. Worldwide/Indonesia unchanged (both vars fall back to navy).
  background: PANEL,
  borderLeft: `1.5px solid ${PANEL_BORDER}`,
  boxShadow: "-8px 0 32px rgba(0,0,0,0.6)",
  zIndex: 61,
  display: "flex",
  flexDirection: "column",
  overflowX: "hidden",
  overflowY: "auto",
  color: TEXT,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  // 200 ms right-side slide-in · owner-approved restrained motion
  // 2026-10-16. prefers-reduced-motion override lives in the <style>
  // tag inside the overlay payload (see entry component above).
  transform: "translateX(100%)",
  transition: "transform 200ms ease-out",
  willChange: "transform",
};

const drawerHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "14px 16px 10px 16px",
  borderBottom: `1px solid var(--nex-drawer-accent, ${PANEL_BORDER})`,
};
const drawerTitleStyle: React.CSSProperties = {
  margin: 0,
  color: TEXT,
  fontSize: 16,
  fontWeight: 800,
  letterSpacing: 0.3,
};
// Owner directive 2026-11-09 revision 2 · white text on the dark-red
// Close chip was retired per owner request. Text is now the sealed
// NEX gold so the label still contrasts against the red fill but
// reads as brand-forward, not alarm-signal white.
// Owner directive 2026-11-27 (revised 12) · side-drawer Close button
// flipped from dark red (#8B0000 bg · #6B0E0E rim · #C6A15B gold text)
// to NEX ORANGE. Matches the sealed Apply button treatment in the
// plain-themes preview and the orange card eye icon · one accent
// family across every chat surface that mounts the side drawer.
const closeButtonStyle: React.CSSProperties = {
  minHeight: 26,
  padding: "3px 10px",
  background: "#FF7200",
  border: "1px solid rgba(0, 0, 0, 0.35)",
  color: "#1A0A00",
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: 0.4,
  lineHeight: 1,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 6,
  fontFamily: "inherit",
};

const drawerBodyStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: "12px 12px 24px 12px",
};

// Owner directive 2026-11-05 · quick-access row style constants REMOVED
// together with the QuickAccessRow component · Live / Vault / Socials
// chips are no longer surfaced in the drawer.

// emergency*Style constants retired with the Emergency Help row
// (owner directive 2026-11-09). See splash emergency UI for the
// new styling.

// Owner directive 2026-10-18 · the identity-bar container picks up
// the drawer's theme color. Background drops from solid PANEL to
// a semi-transparent dark navy so the drawer's accent-tinted panel
// shows through · border inherits from --nex-drawer-accent (already
// in place) · handle text swaps from fixed CYAN to the accent var
// so NEX-10842 reads in the active theme colour.
const identityBarStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  padding: "12px 12px",
  marginBottom: 6,
  background: "rgba(2, 9, 20, 0.55)",
  border: `1px solid var(--nex-drawer-accent, ${PANEL_BORDER})`,
  borderRadius: 12,
};
const identityBarTextColumnStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  flex: 1,
  minWidth: 0,
};
const identityBarThumbStyle: React.CSSProperties = {
  display: "inline-grid",
  placeItems: "center",
  width: 44,
  height: 44,
  borderRadius: 10,
  overflow: "hidden",
  border: `1px solid var(--nex-drawer-accent, ${PANEL_BORDER})`,
  background: "rgba(2, 9, 20, 0.85)",
  textDecoration: "none",
  flexShrink: 0,
};
const identityBarThumbImageStyle: React.CSSProperties = {
  width: "100%",
  height: "100%",
  objectFit: "cover",
  display: "block",
};
const identityNameStyle: React.CSSProperties = {
  color: TEXT,
  fontSize: 14,
  fontWeight: 700,
};
const identityHandleStyle: React.CSSProperties = {
  // Owner directive 2026-10-17 · the NEX handle is the hero
  // identifier in the ControlDrawer identity bar · "header size
  // bold" · 20px/800 with tighter letter-spacing to read as a
  // title. Monospace keeps the digits aligned like an ID badge.
  //
  // Owner directive 2026-10-22 (afternoon) · colour reverts to a
  // neutral grey (#8BA9D1 · same textDim token used elsewhere) so
  // the ID reads as metadata, not as the hero accent. Paired with
  // the small "Copy" button on the right-hand side of the row.
  color: "#8BA9D1",
  fontSize: 20,
  fontWeight: 800,
  lineHeight: 1.1,
  fontFamily:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, "Courier New", monospace',
  letterSpacing: 0.5,
};
// Owner directive 2026-10-22 (afternoon) · solid blue chip pinned to
// the right-centre of the identity bar. One tap copies name + NEX ID
// together. Alignment: the parent identityBarStyle is a flex row with
// align-items:center · flexShrink:0 keeps the chip's width stable
// while the text column flex-grows to fill the remaining space.
const identityCopyBtnStyle: React.CSSProperties = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 60,
  minHeight: 32,
  padding: "0 12px",
  background: "var(--nex-world-secondary, #00AFFF)",
  border: "1px solid var(--nex-world-secondary, #00AFFF)",
  borderRadius: 8,
  color: "#001223",
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 0.6,
  textTransform: "uppercase",
  cursor: "pointer",
  fontFamily: "inherit",
  boxShadow: "0 2px 8px rgba(0, 175, 255, 0.35)",
};
// Owner directive 2026-11-10 · compact Copy chip sized to sit inline
// on the NEX-handle row. Smaller min-width/height, tighter padding,
// lighter shadow. Same colour vocabulary as the full-size chip.
const identityCopyBtnCompactStyle: React.CSSProperties = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 48,
  minHeight: 24,
  padding: "0 8px",
  background: "var(--nex-world-secondary, #00AFFF)",
  border: "1px solid var(--nex-world-secondary, #00AFFF)",
  borderRadius: 6,
  color: "#001223",
  fontSize: 10,
  fontWeight: 800,
  letterSpacing: 0.5,
  textTransform: "uppercase",
  cursor: "pointer",
  fontFamily: "inherit",
  boxShadow: "0 1px 4px rgba(0, 175, 255, 0.28)",
};
// Owner directive 2026-11-10 · NEX-handle + compact Copy chip share
// one flex row inside the identity text column. `space-between` keeps
// the handle on the left and the chip on the right.
const identityHandleRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  width: "100%",
  marginTop: 2,
};
// Owner directive 2026-11-10 iter 3 · identity bar collapsed to a
// SINGLE row: display name + NEX handle + Copy chip. Previous layout
// stacked name above handle+chip; owner wants all three side-by-side.
const identityOneRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  minWidth: 0,
};
// Name inline on the one-row identity layout · truncates when space
// runs out so the handle + Copy stay visible on narrow drawers.
const identityNameInlineStyle: React.CSSProperties = {
  color: "#F2F5F8",
  fontSize: 14,
  fontWeight: 700,
  lineHeight: 1.1,
  letterSpacing: 0.1,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  minWidth: 0,
  flex: "0 1 auto",
};
// Owner directive 2026-10-18 · the anon "Sign in to NEX" row now
// splits into a left text-column + right round blue arrow button.
// The row itself overrides the default identityBar vertical stack
// so the arrow button can sit on the right.
const identityBarAnonStyle: React.CSSProperties = {
  ...identityBarStyle,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  textDecoration: "none",
  cursor: "pointer",
};
const identityBarAnonTextColumnStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  minWidth: 0,
  flex: 1,
};
const identityBarAnonLabelStyle: React.CSSProperties = {
  color: CYAN,
  fontSize: 14,
  fontWeight: 700,
  // Owner directive 2026-11-27 (revised) · the "Sign in to NEX" label
  // must sit on EXACTLY ONE row with no wrap · the smaller hint
  // sub-line + arrow below carries the selection affordance. Ellipsis
  // guards against extreme accessibility text-scaling.
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};
const identityBarAnonHintStyle: React.CSSProperties = {
  color: MUTED,
  fontSize: 11,
};
// Owner directive 2026-11-09 · Sign-in chip is now solid NEX gold with
// dark-emerald text · earlier cyan theme-accent variant (2026-10-18) is
// retired so the sign-in CTA reads as a brand-accent affordance
// distinct from the Close button's dark-red dismiss.
const identityBarAnonChipStyle: React.CSSProperties = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 26,
  padding: "3px 10px",
  borderRadius: 6,
  background: "#C6A15B",
  color: "#061710",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.4,
  lineHeight: 1,
};

const sectionStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  marginTop: 10,
};
// Owner directive 2026-11-09 · section headers upgraded · larger text,
// solid gold tone, bolder weight, with an inline emoji icon beside the
// title so each group reads as a distinct scannable landmark. Previous
// 10px muted uppercase label (sealed 2026-10-18) retired.
const sectionTitleStyle: React.CSSProperties = {
  margin: "0 0 6px 10px",
  color: "#C6A15B",
  fontSize: 15,
  fontWeight: 900,
  letterSpacing: 0.6,
  textTransform: "uppercase",
  display: "flex",
  alignItems: "center",
  gap: 8,
  lineHeight: 1.1,
};
const sectionTitleIconStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 18,
  lineHeight: 1,
  flexShrink: 0,
};
const sectionListStyle: React.CSSProperties = {
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexDirection: "column",
  gap: 2,
};
const sectionListItemStyle: React.CSSProperties = {
  margin: 0,
  padding: 0,
};
// Owner directive 2026-10-18 · the row is now a flex-row so the
// optional 3D lock icon can sit on the right. The text column
// (label + subtitle) takes `flex: 1` so the lock is right-pinned.
// Rows that are not locked render the same label + subtitle column
// with no icon on the right — layout is byte-identical to the pre-
// 2026-10-18 version.
const rowLinkStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  padding: "10px 12px",
  borderRadius: 10,
  textDecoration: "none",
  background: "transparent",
  color: TEXT,
};
const rowTextColumnStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  flex: 1,
  minWidth: 0,
};
const rowLockSlotStyle: React.CSSProperties = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 24,
  height: 24,
};
const rowLabelStyle: React.CSSProperties = {
  color: TEXT,
  fontSize: 14,
  fontWeight: 600,
};
const rowSubtitleStyle: React.CSSProperties = {
  color: MUTED,
  fontSize: 11,
  lineHeight: 1.3,
};

const logoutRowStyle: React.CSSProperties = {
  marginTop: 18,
  paddingTop: 14,
  borderTop: `1px solid var(--nex-drawer-accent, ${PANEL_BORDER})`,
};
// Owner directive 2026-11-09 · Log out text + door icon flipped to
// dark red so the destructive action reads clearly. DoorIcon inherits
// via currentColor. Earlier muted-grey variant (2026-10-18) retired.
const logoutButtonStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  padding: "0 16px",
  borderRadius: 10,
  background: "transparent",
  color: "#8B0000",
  border: "none",
  fontSize: 14,
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: "inherit",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 10,
};

// ─── Logout confirmation modal · nested dialog ──────────────────────

const confirmBackdropStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  background: "rgba(0,0,0,0.75)",
  zIndex: 62,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
};
const confirmPanelStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: 320,
  // Owner-authorised 2026-11-04 later-same-day · NEX Ireland drawer trim.
  // Same BG → PANEL swap as the drawer shell above · the log-out confirm
  // modal should sit on the drawer-bg colour, not the cream page base.
  background: PANEL,
  border: `1.5px solid ${PANEL_BORDER}`,
  borderRadius: 16,
  padding: 20,
  display: "flex",
  flexDirection: "column",
  gap: 10,
  color: TEXT,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  boxShadow: "0 12px 40px rgba(0,0,0,0.7)",
};
const confirmTitleStyle: React.CSSProperties = {
  margin: 0,
  color: TEXT,
  fontSize: 16,
  fontWeight: 800,
};
const confirmBodyStyle: React.CSSProperties = {
  margin: 0,
  color: MUTED,
  fontSize: 13,
  lineHeight: 1.4,
};
const confirmActionsStyle: React.CSSProperties = {
  display: "flex",
  gap: 10,
  marginTop: 10,
};
const confirmCancelStyle: React.CSSProperties = {
  flex: 1,
  minHeight: 44,
  borderRadius: 999,
  background: "transparent",
  color: CYAN,
  border: `1.5px solid rgba(0,175,255,0.5)`,
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "inherit",
};
const confirmLogoutStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  borderRadius: 999,
  background: DANGER,
  color: DANGER_INK,
  border: `1.5px solid ${DANGER}`,
  fontSize: 14,
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: "inherit",
};

// ─── Exports for tests ──────────────────────────────────────────────

export const __internal = {
  YOUR_NEX_ROWS,
  PREFERENCES_ROWS,
  DrawerBody,
  LogoutConfirmModal,
};
