// src/app/x-rated/category/[sectionId]/page.tsx
//
// Owner directive 2026-12-05 · screen 3 (category with 2-col grid of
// product cards) + screen 4 (family detail with hero card). The same
// route handles both by rendering a prominent "family hero" at the
// top of the grid whenever the section has at least one family-lead
// with a declared sibling group. Non-lead products never appear here.

import { notFound } from "next/navigation";
import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  loadXRatedCatalogue,
  findSection,
  type XRatedSection,
} from "@/lib/nex-native/x-rated-public/catalogue-data";
import { resolveFamilyLeadId } from "@/lib/nex-native/catalogue/product-family-overrides";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedImage } from "@/components/nex-native/x-rated-public/XRatedImage";
import {
  XRatedProductCard,
  XRatedProductGrid,
} from "@/components/nex-native/x-rated-public/XRatedProductCard";
import Link from "next/link";

export const dynamic = "force-dynamic";

type RouteParams = {
  sectionId: string;
};

function formatPrice(price_pence: number | null, currency: string | null): string {
  if (typeof price_pence !== "number" || !currency) return "—";
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(price_pence / 100);
  } catch {
    return `${(price_pence / 100).toFixed(2)} ${currency}`;
  }
}

/** The family-lead hero card shown at the top of screen 4. Full-width
 *  image, product name, price, short description extract, CTA. */
function FamilyHeroCard({
  section,
}: {
  readonly section: XRatedSection;
}): React.JSX.Element | null {
  // Find the first family lead that has at least one sibling · that's
  // the one whose family detail we highlight at the top.
  const withSiblings = section.leadProducts.find((lead) => {
    return section.allProducts.some(
      (p) => p.id !== lead.id && resolveFamilyLeadId(p.id) === lead.id,
    );
  });
  if (!withSiblings) return null;
  const lead = withSiblings;
  const href = `/x-rated/product/${lead.id}`;
  return (
    <article
      data-nex-xrated-family-hero
      style={{
        background: XRATED.bgCard,
        border: `1px solid ${XRATED.border}`,
        borderRadius: 16,
        boxShadow: XRATED.shadowLift,
        overflow: "hidden",
        marginBottom: 14,
      }}
    >
      <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
        <XRatedImage
          src={lead.image_url}
          alt={lead.name ?? "Featured product"}
          ratio="16 / 10"
          placeholderLabel="Family cover"
          radius={0}
        />
      </Link>
      <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
        <Link
          href={href}
          style={{
            textDecoration: "none",
            color: XRATED.inkPrimary,
            fontWeight: 900,
            fontSize: 17,
            lineHeight: 1.25,
          }}
        >
          {lead.name ?? "Featured product"}
        </Link>
        <span
          style={{
            color: XRATED.accent,
            fontWeight: 900,
            fontSize: 20,
            letterSpacing: "0.01em",
          }}
        >
          {formatPrice(lead.price_pence, lead.currency)}
        </span>
        {lead.description ? (
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 13,
              lineHeight: 1.45,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {lead.description}
          </p>
        ) : null}
        <Link
          href={href}
          data-nex-xrated-family-hero-cta
          style={{
            marginTop: 6,
            alignSelf: "flex-start",
            textDecoration: "none",
            padding: "10px 18px",
            borderRadius: 999,
            background: XRATED.accent,
            color: XRATED.accentInk,
            fontSize: 12,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            border: `1px solid ${XRATED.accentDeep}`,
          }}
        >
          View Details
        </Link>
      </div>
    </article>
  );
}

export default async function XRatedCategoryPage({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<React.JSX.Element> {
  const { sectionId } = await params;
  const catalogue = await loadXRatedCatalogue();
  const section = findSection(catalogue, sectionId);
  if (!section) notFound();
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "Categories", href: "/x-rated/categories" },
        { label: section.name },
      ]}
    />
  );
  // The hero card holds the family lead already, so remove it from
  // the grid underneath to avoid a duplicate card on screen.
  const hero = section.leadProducts.find((lead) =>
    section.allProducts.some(
      (p) => p.id !== lead.id && resolveFamilyLeadId(p.id) === lead.id,
    ),
  );
  const gridProducts = hero
    ? section.leadProducts.filter((p) => p.id !== hero.id)
    : section.leadProducts;
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="categories"
    >
      <section>
        <h1
          style={{
            margin: "0 0 4px",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.01em",
            color: XRATED.inkPrimary,
          }}
        >
          {section.name}
        </h1>
        <p
          style={{
            margin: "0 0 14px",
            color: XRATED.inkDim,
            fontSize: 13,
          }}
        >
          {section.leadProducts.length === 0
            ? "No products yet in this category."
            : `${section.leadProducts.length} product${section.leadProducts.length === 1 ? "" : "s"}`}
        </p>
        {hero ? <FamilyHeroCard section={section} /> : null}
        <XRatedProductGrid products={gridProducts} />
      </section>
    </XRatedPageShell>
  );
}
