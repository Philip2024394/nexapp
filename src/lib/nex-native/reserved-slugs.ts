// src/lib/nex-native/reserved-slugs.ts
//
// Owner directive 2026-11-28 (Option A · root-level shop URLs) ·
// reserved slug list.
// -----------------------------------------------------------------------------
// With shops served at `nexcorner.com/<slug>` (via middleware rewrite to
// `/nex-native/<slug>`), a seller-chosen slug must NOT collide with a
// top-level NEX app route. This module is the single source of truth for
// those exact-match collisions.
//
// Two layers of protection already exist:
//
//   · `/api/nex-native/slug-availability/route.ts` enforces
//     `RESERVED_PREFIXES` (`nex-`, `admin`, `api`, `support`, …), which
//     blocks any slug *starting with* those strings. That already covers
//     `nex-generated`, `nex-native`, `admin*`, `api*`, etc.
//
//   · Next.js static routes resolve before dynamic `[businessSlug]`
//     routes, so a seller who somehow got `chat` as a slug would be
//     masked by `/nex-native/chat` (the chat surface). The customer-facing
//     side would still work because middleware rewrites `/chat/*` would
//     NEVER fire (`chat` is in this reserved set).
//
// This module adds EXACT-MATCH blocks for the remaining top-level app
// directories so the slug-availability API rejects them up-front with a
// clear reason.
//
// Reserved entries are LOWERCASE and matched against the normalised slug.

/** Every top-level directory under `src/app/` and every Next.js
 *  framework-reserved top-level path that would collide with a shop
 *  URL at `nexcorner.com/<slug>`. */
export const RESERVED_SHOP_SLUGS: ReadonlySet<string> = new Set([
  // Top-level app route directories (enumerated 2026-11-28).
  "api",
  "chat",
  "nexcorner",
  "nex-generated",
  "nex-native",
  // Next.js convention file routes (served at the top level).
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
  // Well-known web standards (defensive · not currently handlers).
  ".well-known",
  "security.txt",
]);

/** Prefixes that must never be used as a slug · the slug-availability API
 *  already honours these, duplicated here so edge middleware can do the
 *  same check without pulling in the full route module. */
export const RESERVED_SHOP_SLUG_PREFIXES: readonly string[] = [
  "nex-",
  "nex_",
  "_next",
  "api-",
  "admin",
  "system",
  "support",
  "staff",
  "root",
  "help",
];

/** True when `slug` is reserved and must not be used as a shop URL
 *  segment. Case-insensitive. */
export function isReservedShopSlug(slug: string | null | undefined): boolean {
  if (!slug) return true;
  const normalised = slug.trim().toLowerCase();
  if (normalised.length === 0) return true;
  if (RESERVED_SHOP_SLUGS.has(normalised)) return true;
  for (const p of RESERVED_SHOP_SLUG_PREFIXES) {
    if (normalised.startsWith(p)) return true;
  }
  return false;
}
