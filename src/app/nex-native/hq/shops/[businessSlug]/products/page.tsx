// src/app/nex-native/hq/shops/[businessSlug]/products/page.tsx
//
// Owner directive 2026-12-02 Cycle 7 · "the products cards on hq move
// to its own page with side menu on the left side and the traffic
// stats and products hits add to cart just show small count number on
// each product card. we need clear product cards for admin to see.
// and clear information on each product card in hq".
//
// This is the new DEDICATED product-management page. The HQ layout
// chrome (260px sidebar + emerald workspace backdrop) is inherited
// from `src/app/nex-native/hq/layout.tsx`, so no nav duplication here.
//
// Capabilities
//   · Full product catalogue for the shop (draft + live + archived).
//   · Reuses the existing ProductsPanelClient island so admin edits,
//     inline competitor-research editor, landed-cost editor, supplier
//     source chip and View Listing all continue to work · one source
//     of truth, no parallel UI.
//   · Passes a per-product 30-day view-count map so the panel can
//     render a small traffic badge on each card (👁 N / —).
//   · Cart-add counter is deliberately omitted here — the owner's
//     "add to cart small count" directive requires a sandbox
//     migration to create a server-side counter table. Rule 7
//     forbids applying migrations without a named approval phrase,
//     so the panel renders a `—` placeholder (clearly-labelled
//     pending) instead of fabricating a number.
//
// Doctrine
//   · HQ authorisation gate · resolveSessionWithDevOverride +
//     requireHqAdmin · deny → notFound() (match the existing HQ
//     surface convention; do not advertise HQ paths).
//   · Service-role reads bypass RLS · we HQ-gate first.
//   · Pre-migration-303 (nex_page_view missing): fetchAllProductViewCounts
//     returns an empty Map, every card shows `0` · nothing throws.

import { notFound } from "next/navigation";
import Link from "next/link";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { getBusinessBySlug } from "@/lib/nex-native/business-service";
import {
  fetchAllShopProductsForHq,
  fetchAllProductViewCounts,
} from "@/lib/nex-native/hq-shop/shop-page-queries";
import { getSupplierSourcesForSkus } from "@/lib/nex-native/hq-shop/supplier-source-service";
import { listSectionsByBusiness } from "@/lib/nex-native/product-section-service";
import { ProductsPanelClient } from "../_products-panel-client";

export const dynamic = "force-dynamic";

const INK = "#F2F5F8";
const INK_DIM = "#B5C3D6";
const INK_MUTED = "#7D9BC0";
const BORDER = "rgba(0,175,255,0.14)";

interface Params {
  readonly businessSlug: string;
}

export default async function HqShopProductsPage({
  params,
}: {
  readonly params: Promise<Params>;
}): Promise<React.JSX.Element> {
  // 1. Auth + HQ gate.
  const session = await resolveSessionWithDevOverride();
  if (!session) notFound();
  const authorised = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  if (!authorised) notFound();

  // 2. Shop resolver.
  const { businessSlug } = await params;
  if (!businessSlug || businessSlug.length > 128) notFound();
  const shop = await getBusinessBySlug(businessSlug);
  if (!shop) notFound();

  // 3. Parallel reads · catalogue + view counts. Supplier sources are
  //    bulk-fetched by SKU after the catalogue is known.
  const [allProducts, viewCountMap, sections] = await Promise.all([
    fetchAllShopProductsForHq(shop.id, { limit: 100 }),
    fetchAllProductViewCounts(shop.id, { days: 30 }),
    // Phase E · owner directive 2026-12-02 · load the shop's product
    // sections so the HQ Admin Details drawer can show a category-move
    // dropdown. The service wraps the 3-section cap + name validation
    // rules so we do not duplicate business logic here.
    listSectionsByBusiness(shop.id),
  ]);
  const supplierSources = await getSupplierSourcesForSkus(
    allProducts.map((p) => p.sku),
  );

  return (
    <div style={{ width: "100%", maxWidth: "none", color: INK }}>
      <header style={{ marginBottom: 18 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: INK_MUTED,
            textTransform: "uppercase",
            letterSpacing: "0.18em",
          }}
        >
          HQ · Shops · {shop.display_name ?? shop.slug} · products
        </div>
        <h1
          style={{
            fontSize: 24,
            fontWeight: 900,
            margin: "6px 0 10px",
            letterSpacing: "0.01em",
          }}
          data-nex-hq-shop-products-title
        >
          Product catalogue
        </h1>
        <div
          style={{
            fontSize: 12.5,
            color: INK_DIM,
            lineHeight: 1.5,
            marginBottom: 10,
          }}
        >
          Dedicated admin view · one card per product · includes draft
          and archived rows · small badges show 30-day product-page
          views and (pending migration) add-to-cart events.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link
            href={`/nex-native/hq/shops/${encodeURIComponent(shop.slug)}`}
            style={backLinkStyle}
          >
            ← Shop overview
          </Link>
          <Link
            href="/nex-native/hq"
            style={backLinkStyle}
          >
            ← HQ
          </Link>
          <Link
            href={`/nex-native/shop/${encodeURIComponent(shop.slug)}`}
            target="_blank"
            rel="noreferrer"
            style={backLinkStyle}
            data-nex-hq-shop-open-storefront
          >
            Open storefront ↗
          </Link>
        </div>
      </header>

      {/* Summary strip */}
      <section
        aria-label="Products summary"
        style={{
          padding: "14px 16px",
          marginBottom: 16,
          borderRadius: 12,
          border: `1px solid ${BORDER}`,
          background: "#07152A",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
          fontSize: 13,
        }}
        data-nex-hq-shop-products-summary
      >
        <Field label="Shop slug" value={shop.slug} mono />
        <Field label="Products (all statuses)" value={String(allProducts.length)} />
        <Field
          label="With views (30d)"
          value={String(viewCountMap.size)}
        />
        <Field
          label="Draft"
          value={String(allProducts.filter((p) => p.status === "draft").length)}
        />
        <Field
          label="Live"
          value={String(allProducts.filter((p) => p.status === "live").length)}
        />
        <Field
          label="Archived"
          value={String(allProducts.filter((p) => p.status === "archived").length)}
        />
      </section>

      <ProductsPanelClient
        products={allProducts}
        supplierSourceEntries={Array.from(supplierSources.entries())}
        businessSlug={businessSlug}
        viewCountEntries={Array.from(viewCountMap.entries())}
        sectionOptions={sections.map((s) => ({ id: s.id, name: s.name }))}
      />
    </div>
  );
}

function Field({
  label,
  value,
  mono,
}: {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
}): React.JSX.Element {
  return (
    <div>
      <div
        style={{
          fontSize: 10.5,
          color: INK_MUTED,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          marginBottom: 2,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 13,
          color: INK,
          fontFamily: mono ? "monospace" : "inherit",
          wordBreak: "break-word",
        }}
      >
        {value}
      </div>
    </div>
  );
}

const backLinkStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  padding: "8px 14px",
  borderRadius: 8,
  border: `1px solid ${BORDER}`,
  color: INK_DIM,
  textDecoration: "none",
  textTransform: "uppercase",
  letterSpacing: "0.1em",
};
