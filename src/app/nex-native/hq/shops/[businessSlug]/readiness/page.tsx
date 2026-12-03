// src/app/nex-native/hq/shops/[businessSlug]/readiness/page.tsx
//
// Owner-approved 2026-12-03 Cycle-10 M1 · HQ readiness register.
//
// Read-only view. One row per product in the shop. For each row the
// seven readiness checks from `computeProductReadiness` are rendered
// as PASS / FAIL chips plus a score % and an overall status chip.
// Clicking a row's "Open in products" link jumps to the sibling
// `products/` page where the existing edit drawer handles mutations.
//
// Doctrine
//   · HQ authorisation gate · resolveSessionWithDevOverride +
//     requireHqAdmin · deny → notFound() (match the existing HQ
//     surface convention; do not advertise HQ paths).
//   · Service-role reads bypass RLS · HQ-gate first.
//   · Zero DB writes. Pure projection of existing data through the
//     already-tested `computeProductReadiness` function.
//   · Supplier evidence status is pulled from the owner-maintained
//     manifest (`getSupplierSourcesForSkus`), not fabricated.
//   · Weight check honours the 2026-12-03 "explicit zero = resolved"
//     owner rule exactly as the pure function encodes it. The
//     register MUST NOT re-interpret readiness rules locally.

import { notFound } from "next/navigation";
import Link from "next/link";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { getBusinessBySlug } from "@/lib/nex-native/business-service";
import { fetchAllShopProductsForHq } from "@/lib/nex-native/hq-shop/shop-page-queries";
import { getSupplierSourcesForSkus } from "@/lib/nex-native/hq-shop/supplier-source-service";
import {
  ALL_READINESS_BLOCKER_KEYS,
  computeProductReadiness,
  type ReadinessBlockerKey,
  type ReadinessResult,
} from "@/lib/nex-native/hq-shop/readiness";

export const dynamic = "force-dynamic";

const INK = "#F2F5F8";
const INK_DIM = "#B5C3D6";
const INK_MUTED = "#7D9BC0";
const BORDER = "rgba(0,175,255,0.14)";
const CARD_BG = "#07152A";

const PASS_BG = "rgba(16,185,129,0.14)";
const PASS_FG = "#34D399";
const PASS_BORDER = "rgba(16,185,129,0.35)";
const FAIL_BG = "rgba(239,68,68,0.14)";
const FAIL_FG = "#F87171";
const FAIL_BORDER = "rgba(239,68,68,0.35)";
const READY_BG = "rgba(16,185,129,0.2)";
const BLOCKED_BG = "rgba(239,68,68,0.2)";

interface Params {
  readonly businessSlug: string;
}

/** Short labels for the seven checks in render order. Order must match
 *  the keys in ReadinessChecks so admin scanning is consistent across
 *  rows. */
const CHECK_COLUMNS: ReadonlyArray<{
  readonly key: keyof ReadinessResult["checks"];
  readonly label: string;
  readonly title: string;
}> = [
  { key: "industryRelevance", label: "IR", title: "Industry Relevance QUALIFIED" },
  { key: "approvedCost", label: "£", title: "Approved unit cost resolved" },
  { key: "supplierEvidence", label: "SUP", title: "Supplier evidence VERIFIED" },
  { key: "mainImage", label: "IMG", title: "Main image present" },
  { key: "description", label: "DESC", title: "Description present" },
  { key: "sku", label: "SKU", title: "SKU present" },
  { key: "weight", label: "KG", title: "Weight resolved (value or explicit zero)" },
];

const BLOCKER_SHORT_LABELS: Record<ReadinessBlockerKey, string> = {
  INDUSTRY_RELEVANCE_NOT_QUALIFIED: "Industry Relevance",
  APPROVED_COST_MISSING: "Approved cost",
  SUPPLIER_EVIDENCE_NOT_VERIFIED: "Supplier evidence",
  MAIN_IMAGE_MISSING: "Main image",
  DESCRIPTION_MISSING: "Description",
  SKU_MISSING: "SKU",
  WEIGHT_UNDECIDED: "Weight",
};

export default async function HqShopReadinessPage({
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

  // 3. Load catalogue + supplier manifest. Readiness cares about every
  //    status (draft/live/archived) so we don't filter here — admin sees
  //    the full picture.
  const allProducts = await fetchAllShopProductsForHq(shop.id, { limit: 500 });
  const supplierSources = await getSupplierSourcesForSkus(
    allProducts.map((p) => p.sku),
  );

  // 4. Compute readiness for every row. Pure function · no I/O.
  const rows = allProducts.map((p) => {
    const supplierRec = p.sku ? supplierSources.get(p.sku) : undefined;
    const readiness = computeProductReadiness({
      product: {
        id: p.id,
        // ReadinessProductInput.name is typed `NexProductRow["name"]`
        // (non-null string). The HQ row allows null — coerce the same
        // way the Activate Live server action does so the type-checker
        // stays happy and the readiness rule evaluates an empty string
        // against its non-empty predicates.
        name: p.name ?? "",
        description: p.description,
        sku: p.sku,
        image_url: p.imageUrl,
        spec: p.spec,
      },
      supplierEvidenceStatus: supplierRec?.evidenceStatus ?? null,
    });
    return { product: p, readiness };
  });

  // 5. Aggregate counts for the summary strip.
  const readyCount = rows.filter((r) => r.readiness.status === "READY").length;
  const blockedCount = rows.length - readyCount;
  const blockerCounts: Record<ReadinessBlockerKey, number> = {
    INDUSTRY_RELEVANCE_NOT_QUALIFIED: 0,
    APPROVED_COST_MISSING: 0,
    SUPPLIER_EVIDENCE_NOT_VERIFIED: 0,
    MAIN_IMAGE_MISSING: 0,
    DESCRIPTION_MISSING: 0,
    SKU_MISSING: 0,
    WEIGHT_UNDECIDED: 0,
  };
  for (const row of rows) {
    for (const b of row.readiness.blockers) {
      blockerCounts[b.key] = (blockerCounts[b.key] ?? 0) + 1;
    }
  }

  // 6. Sort: blocked-with-highest-score first (closest to ready), then
  //    the rest, then already-ready at the bottom. Admin triages the
  //    "almost there" column first.
  const sortedRows = [...rows].sort((a, b) => {
    const aReady = a.readiness.status === "READY" ? 1 : 0;
    const bReady = b.readiness.status === "READY" ? 1 : 0;
    if (aReady !== bReady) return aReady - bReady; // blocked first
    return b.readiness.score - a.readiness.score; // higher score first
  });

  const shopProductsHref = `/nex-native/hq/shops/${encodeURIComponent(shop.slug)}/products`;

  return (
    <div
      style={{ width: "100%", maxWidth: "none", color: INK }}
      data-nex-hq-readiness-register
    >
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
          HQ · Shops · {shop.display_name ?? shop.slug} · readiness
        </div>
        <h1
          style={{
            fontSize: 24,
            fontWeight: 900,
            margin: "6px 0 10px",
            letterSpacing: "0.01em",
          }}
          data-nex-hq-readiness-title
        >
          Product readiness register
        </h1>
        <div
          style={{
            fontSize: 12.5,
            color: INK_DIM,
            lineHeight: 1.5,
            marginBottom: 10,
          }}
        >
          One row per product · seven checks per row · identical rules
          to the Activate Live gate. Read-only view · edits happen in
          the products page drawer.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link
            href={`/nex-native/hq/shops/${encodeURIComponent(shop.slug)}`}
            style={backLinkStyle}
          >
            ← Shop overview
          </Link>
          <Link href={shopProductsHref} style={backLinkStyle}>
            → Product catalogue
          </Link>
          <Link href="/nex-native/hq" style={backLinkStyle}>
            ← HQ
          </Link>
        </div>
      </header>

      {/* Summary strip · aggregate counts. */}
      <section
        aria-label="Readiness summary"
        style={{
          padding: "14px 16px",
          marginBottom: 16,
          borderRadius: 12,
          border: `1px solid ${BORDER}`,
          background: CARD_BG,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
          fontSize: 13,
        }}
        data-nex-hq-readiness-summary
      >
        <Field
          label="Products (all statuses)"
          value={String(rows.length)}
        />
        <Field
          label="Ready"
          value={String(readyCount)}
          emphasis="pass"
          testAttr={{ "data-nex-hq-readiness-summary-ready": readyCount }}
        />
        <Field
          label="Blocked"
          value={String(blockedCount)}
          emphasis="fail"
          testAttr={{ "data-nex-hq-readiness-summary-blocked": blockedCount }}
        />
      </section>

      {/* Blocker breakdown · which rule is biting hardest. */}
      <section
        aria-label="Blocker breakdown"
        style={{
          padding: "14px 16px",
          marginBottom: 20,
          borderRadius: 12,
          border: `1px solid ${BORDER}`,
          background: CARD_BG,
          fontSize: 13,
        }}
      >
        <div
          style={{
            fontSize: 10.5,
            color: INK_MUTED,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            marginBottom: 10,
          }}
        >
          Blocker breakdown
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 8,
          }}
        >
          {ALL_READINESS_BLOCKER_KEYS.map((k) => (
            <div
              key={k}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "6px 10px",
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
              }}
              data-nex-hq-readiness-blocker-count={k}
            >
              <span style={{ color: INK_DIM, fontWeight: 600 }}>
                {BLOCKER_SHORT_LABELS[k]}
              </span>
              <span
                style={{
                  fontWeight: 800,
                  color: blockerCounts[k] > 0 ? FAIL_FG : PASS_FG,
                }}
              >
                {blockerCounts[k]}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Register table. */}
      <section aria-label="Readiness register" data-nex-hq-readiness-table>
        {sortedRows.length === 0 ? (
          <div
            style={{
              padding: "24px",
              border: `1px solid ${BORDER}`,
              borderRadius: 12,
              background: CARD_BG,
              color: INK_DIM,
              fontSize: 13,
              textAlign: "center",
            }}
          >
            No products in this shop yet.
          </div>
        ) : (
          <div
            style={{
              border: `1px solid ${BORDER}`,
              borderRadius: 12,
              background: CARD_BG,
              overflow: "hidden",
            }}
          >
            {/* Header row. */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "minmax(220px,1.7fr) 90px repeat(7, 46px) 100px minmax(140px,1fr) 110px",
                gap: 8,
                padding: "10px 14px",
                borderBottom: `1px solid ${BORDER}`,
                background: "rgba(0,175,255,0.04)",
                fontSize: 10.5,
                color: INK_MUTED,
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                fontWeight: 800,
                alignItems: "center",
              }}
            >
              <div>Product</div>
              <div style={{ textAlign: "center" }}>Status</div>
              {CHECK_COLUMNS.map((c) => (
                <div
                  key={c.key}
                  title={c.title}
                  style={{ textAlign: "center" }}
                >
                  {c.label}
                </div>
              ))}
              <div style={{ textAlign: "center" }}>Score</div>
              <div>Top blocker</div>
              <div style={{ textAlign: "right" }}>Edit</div>
            </div>

            {/* Data rows. */}
            {sortedRows.map(({ product, readiness }) => {
              const top = readiness.blockers[0] ?? null;
              const ready = readiness.status === "READY";
              return (
                <div
                  key={product.id}
                  data-nex-hq-readiness-row={product.id}
                  data-nex-hq-readiness-row-status={readiness.status}
                  data-nex-hq-readiness-row-score={readiness.score}
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "minmax(220px,1.7fr) 90px repeat(7, 46px) 100px minmax(140px,1fr) 110px",
                    gap: 8,
                    padding: "10px 14px",
                    borderBottom: `1px solid ${BORDER}`,
                    fontSize: 12.5,
                    alignItems: "center",
                  }}
                >
                  {/* Product cell: name + sku + lifecycle status chip */}
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        color: INK,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={product.name ?? product.id}
                    >
                      {product.name ?? "(unnamed)"}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: INK_MUTED,
                        marginTop: 2,
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span style={{ fontFamily: "monospace" }}>
                        {product.sku ?? "—"}
                      </span>
                      <span>·</span>
                      <span style={{ textTransform: "uppercase" }}>
                        {product.status}
                      </span>
                    </div>
                  </div>

                  {/* Status chip */}
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: "4px 8px",
                        borderRadius: 6,
                        letterSpacing: "0.08em",
                        background: ready ? READY_BG : BLOCKED_BG,
                        color: ready ? PASS_FG : FAIL_FG,
                        border: `1px solid ${ready ? PASS_BORDER : FAIL_BORDER}`,
                      }}
                    >
                      {ready ? "READY" : "BLOCKED"}
                    </span>
                  </div>

                  {/* Seven check chips */}
                  {CHECK_COLUMNS.map((c) => {
                    const passed = readiness.checks[c.key];
                    return (
                      <div
                        key={c.key}
                        title={`${c.title} · ${passed ? "PASS" : "FAIL"}`}
                        data-nex-hq-readiness-check={c.key}
                        data-nex-hq-readiness-check-passed={
                          passed ? "1" : "0"
                        }
                        style={{
                          display: "flex",
                          justifyContent: "center",
                        }}
                      >
                        <span
                          aria-label={`${c.title}: ${passed ? "pass" : "fail"}`}
                          style={{
                            display: "inline-block",
                            width: 22,
                            height: 22,
                            lineHeight: "20px",
                            textAlign: "center",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 800,
                            background: passed ? PASS_BG : FAIL_BG,
                            color: passed ? PASS_FG : FAIL_FG,
                            border: `1px solid ${passed ? PASS_BORDER : FAIL_BORDER}`,
                          }}
                        >
                          {passed ? "✓" : "✗"}
                        </span>
                      </div>
                    );
                  })}

                  {/* Score */}
                  <div
                    style={{
                      textAlign: "center",
                      fontWeight: 800,
                      color: ready ? PASS_FG : INK,
                    }}
                    data-nex-hq-readiness-row-score-value={readiness.score}
                  >
                    {readiness.score}%
                  </div>

                  {/* Top blocker */}
                  <div
                    style={{
                      fontSize: 11.5,
                      color: top ? FAIL_FG : PASS_FG,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={
                      top
                        ? `${top.label}${top.detail ? ` · ${top.detail}` : ""}`
                        : "All checks pass"
                    }
                  >
                    {top ? top.label : "All checks pass"}
                  </div>

                  {/* Edit link → products page (drawer lives there) */}
                  <div style={{ textAlign: "right" }}>
                    <Link
                      href={`${shopProductsHref}#product-${product.id}`}
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: `1px solid ${BORDER}`,
                        color: INK_DIM,
                        textDecoration: "none",
                        textTransform: "uppercase",
                        letterSpacing: "0.1em",
                      }}
                      data-nex-hq-readiness-edit={product.id}
                    >
                      Open ↗
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  emphasis,
  testAttr,
}: {
  readonly label: string;
  readonly value: string;
  readonly emphasis?: "pass" | "fail";
  readonly testAttr?: Record<string, string | number>;
}): React.JSX.Element {
  const colour =
    emphasis === "pass" ? PASS_FG : emphasis === "fail" ? FAIL_FG : INK;
  return (
    <div {...testAttr}>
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
      <div style={{ fontSize: 18, fontWeight: 900, color: colour }}>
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
