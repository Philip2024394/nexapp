// src/app/x-rated/product/[productId]/page.tsx
//
// Owner directive 2026-12-05 · screen 5 of the reference. Large main
// image + thumbnail gallery, product name, one selling price,
// description, key features (from spec), specifications table, and
// a WhatsApp enquire CTA at the bottom. No qty / cart · every CTA
// funnels to WhatsApp or email.

import { notFound } from "next/navigation";
import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  loadXRatedCatalogue,
  resolveFamily,
} from "@/lib/nex-native/x-rated-public/catalogue-data";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedImage } from "@/components/nex-native/x-rated-public/XRatedImage";
import { XRatedEnquireButtons } from "@/components/nex-native/x-rated-public/XRatedEnquireButtons";
import { XRatedAddToEnquiry } from "./_add-to-enquiry";
import type { NexProductRow } from "@/lib/nex-native/types";
import Link from "next/link";

export const dynamic = "force-dynamic";

type RouteParams = { productId: string };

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

/** Extract bulleted "key features" from a product's description.
 *  Supports Markdown-ish bullets (`- `, `• `, `* `) at line-start,
 *  or a short fallback list cut from the description itself. */
function extractKeyFeatures(product: NexProductRow): string[] {
  const d = product.description ?? "";
  const lines = d.split(/\r?\n/).map((l) => l.trim());
  const bullets = lines
    .filter((l) => /^(-|•|\*)\s+/.test(l))
    .map((l) => l.replace(/^(-|•|\*)\s+/, "").trim())
    .filter(Boolean);
  if (bullets.length > 0) return bullets.slice(0, 6);
  return [];
}

/** Flatten a product's spec JSONB into label/value rows for the
 *  specifications block. Scalars render as single rows; nested
 *  arrays join with commas; nested objects are skipped (owner rule:
 *  spec stays flat per authoring doctrine). */
function extractSpecRows(product: NexProductRow): Array<{ k: string; v: string }> {
  const spec = (product.spec ?? {}) as Record<string, unknown>;
  const rows: Array<{ k: string; v: string }> = [];
  for (const [k, raw] of Object.entries(spec)) {
    if (raw === null || raw === undefined) continue;
    let v: string | null = null;
    if (typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean") {
      v = String(raw);
    } else if (Array.isArray(raw)) {
      v = raw.map((x) => String(x)).join(", ");
    }
    if (v !== null && v.length > 0) {
      const label = k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      rows.push({ k: label, v });
    }
  }
  return rows;
}

export default async function XRatedProductPage({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<React.JSX.Element> {
  const { productId } = await params;
  const catalogue = await loadXRatedCatalogue();
  const fam = resolveFamily(catalogue, productId);
  // Honour the family-lead rule: non-lead product URLs redirect to
  // the family lead so buyers always land on the canonical page.
  if (!fam) notFound();
  const product = fam.lead.id === productId ? fam.lead : fam.lead;
  // Find the section this product belongs to for the breadcrumb.
  const section = catalogue.sections.find((s) =>
    s.allProducts.some((p) => p.id === product.id),
  );
  const gallery: string[] = [];
  if (product.image_url) gallery.push(product.image_url);
  (product.gallery_urls ?? []).forEach((u) => {
    if (u && !gallery.includes(u)) gallery.push(u);
  });
  const keyFeatures = extractKeyFeatures(product);
  const specRows = extractSpecRows(product);
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "Categories", href: "/x-rated/categories" },
        section
          ? { label: section.name, href: `/x-rated/category/${section.id}` }
          : { label: "Products" },
        { label: product.name ?? "Product" },
      ]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="categories"
    >
      <section
        data-nex-xrated-product-detail
        data-product-id={product.id}
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        {/* Main image · 4:5 aspect for a tall hero image. */}
        <div
          style={{
            background: XRATED.bgCard,
            border: `1px solid ${XRATED.border}`,
            borderRadius: 16,
            boxShadow: XRATED.shadow,
            padding: 12,
          }}
        >
          <XRatedImage
            src={gallery[0] ?? null}
            alt={product.name ?? "Product image"}
            ratio="4 / 5"
            placeholderLabel="Product photo"
            radius={12}
          />
          {gallery.length > 1 ? (
            <div
              data-nex-xrated-product-thumbs
              style={{
                display: "grid",
                gridAutoFlow: "column",
                gridAutoColumns: "72px",
                gap: 8,
                marginTop: 10,
                overflowX: "auto",
                paddingBottom: 4,
              }}
            >
              {gallery.map((u, i) => (
                <div
                  key={`${i}-${u}`}
                  style={{
                    borderRadius: 10,
                    overflow: "hidden",
                    border: `1px solid ${i === 0 ? XRATED.accent : XRATED.border}`,
                  }}
                >
                  {/* Static thumbnails · future enhancement: click to swap
                      main image via client-component state. */}
                  <XRatedImage
                    src={u}
                    alt={`${product.name ?? "Product"} thumbnail ${i + 1}`}
                    ratio="1 / 1"
                    radius={0}
                    decorative
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Name + price */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 22,
              lineHeight: 1.2,
              fontWeight: 900,
              color: XRATED.inkPrimary,
            }}
          >
            {product.name ?? "Untitled product"}
          </h1>
          <span
            style={{
              color: XRATED.accent,
              fontWeight: 900,
              fontSize: 26,
              letterSpacing: "0.01em",
            }}
          >
            {formatPrice(product.price_pence, product.currency)}
          </span>
          {product.sku ? (
            <span style={{ color: XRATED.inkDim, fontSize: 11, fontFamily: "ui-monospace, Menlo, monospace" }}>
              SKU · {product.sku}
            </span>
          ) : null}
        </div>

        {/* Description · prose only · spec goes in its own block */}
        {product.description ? (
          <section data-nex-xrated-product-description>
            <h2
              style={{
                margin: "0 0 6px",
                fontSize: 13,
                fontWeight: 800,
                color: XRATED.inkDim,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Description
            </h2>
            <p
              style={{
                margin: 0,
                color: XRATED.inkBody,
                fontSize: 14,
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
              }}
            >
              {product.description}
            </p>
          </section>
        ) : null}

        {/* Key features · bullet list derived from description bullets */}
        {keyFeatures.length > 0 ? (
          <section data-nex-xrated-product-features>
            <h2
              style={{
                margin: "0 0 8px",
                fontSize: 13,
                fontWeight: 800,
                color: XRATED.inkDim,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Key Features
            </h2>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                color: XRATED.inkBody,
                fontSize: 14,
                lineHeight: 1.5,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {keyFeatures.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Specifications */}
        {specRows.length > 0 ? (
          <section data-nex-xrated-product-spec>
            <h2
              style={{
                margin: "0 0 8px",
                fontSize: 13,
                fontWeight: 800,
                color: XRATED.inkDim,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Specifications
            </h2>
            <dl
              style={{
                margin: 0,
                display: "grid",
                gridTemplateColumns: "140px 1fr",
                rowGap: 6,
                columnGap: 12,
                fontSize: 13,
                background: XRATED.bgCard,
                border: `1px solid ${XRATED.border}`,
                borderRadius: 12,
                padding: 12,
              }}
            >
              {specRows.map((r) => (
                <React.Fragment key={r.k}>
                  <dt style={{ color: XRATED.inkDim, fontWeight: 700 }}>{r.k}</dt>
                  <dd style={{ margin: 0, color: XRATED.inkPrimary }}>{r.v}</dd>
                </React.Fragment>
              ))}
            </dl>
          </section>
        ) : null}

        {/* Siblings · other products in this family */}
        {fam.siblings.length > 0 ? (
          <section data-nex-xrated-product-siblings>
            <h2
              style={{
                margin: "0 0 10px",
                fontSize: 13,
                fontWeight: 800,
                color: XRATED.inkDim,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Also in this family
            </h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                gap: 10,
              }}
            >
              {fam.siblings.map((s) => (
                <Link
                  key={s.id}
                  href={`/x-rated/product/${s.id}`}
                  style={{
                    textDecoration: "none",
                    color: XRATED.inkPrimary,
                    background: XRATED.bgCard,
                    border: `1px solid ${XRATED.border}`,
                    borderRadius: 12,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <XRatedImage
                    src={s.image_url}
                    alt={s.name ?? "Related product"}
                    ratio="1 / 1"
                    placeholderLabel="Photo"
                    radius={0}
                  />
                  <div style={{ padding: "8px 10px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.25 }}>{s.name ?? "—"}</span>
                    <span style={{ color: XRATED.accent, fontWeight: 900, fontSize: 13 }}>
                      {formatPrice(s.price_pence, s.currency)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* Owner directive 2026-12-05 · Order-Enquiry Model doctrine.
            Two ways to enquire about this product: (1) Add it to a
            multi-product Order Enquiry from the AddToEnquiry panel
            (reuses the shared cart storage; no stock reserve · no
            price lock), or (2) Open a direct WhatsApp message to the
            team via the Enquire buttons. Both coexist — buyers who
            want a single-product chat skip the queue; buyers building
            a basket use the enquiry flow. */}
        <XRatedAddToEnquiry
          product={{
            id: product.id,
            name: product.name ?? "Untitled product",
            price_pence: product.price_pence ?? 0,
            currency: product.currency ?? "GBP",
            image_url: product.image_url ?? gallery[0] ?? null,
            description: product.description ?? null,
          }}
        />

        {/* Direct WhatsApp rail · unchanged. */}
        <section
          data-nex-xrated-product-enquire
          style={{
            background: XRATED.bgCard,
            border: `1px solid ${XRATED.border}`,
            borderRadius: 16,
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontWeight: 900, fontSize: 15, color: XRATED.inkPrimary }}>
              Prefer a direct question?
            </span>
            <span style={{ color: XRATED.inkDim, fontSize: 12 }}>
              Message us on WhatsApp about this product — pricing, bulk
              quotes or delivery.
            </span>
          </div>
          <XRatedEnquireButtons
            context={{
              productName: product.name ?? undefined,
              sku: product.sku,
              subject: "Product enquiry",
            }}
            layout="stack"
            showPhone
          />
        </section>
      </section>
    </XRatedPageShell>
  );
}
