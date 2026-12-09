// src/app/nex-native/hq/contact-register/page.tsx
//
// Owner-authorised 2026-12-05 · HQ Contact Register (autonomous directive).
//
// Reads from the three sandbox tables introduced in migration 375:
//   - nex_contact_register          (canonical row per lower(email))
//   - nex_contact_research_source   (per-sighting provenance)
//   - nex_email_import              (one row per import run)
//
// Surface:
//   - total + distinct-country + distinct-jurisdiction + eligibility tiles
//   - country / jurisdiction / compliance / eligibility breakdowns
//   - search by email prefix
//   - filter by country (dropdown · reflects actual distinct values)
//   - table of first 200 matching rows with provenance + seen_count
//   - "Import history" link to the sibling imports page
//
// Hard gates preserved:
//   - all rows land with marketing_eligibility='not_eligible_pending_review'
//   - this page is READ-ONLY · no mutations
//   - sandbox-only · production Supabase is sealed per CLAUDE.md § 8.a
//
// Server-rendered (Next.js 16 App Router). HQ auth via requireHqAdmin.

import { notFound } from "next/navigation";
import Link from "next/link";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import { BatchCopyTool } from "./_batch-copy";

export const dynamic = "force-dynamic";

const INK = "#F2F5F8";
const INK_DIM = "#B5C3D6";
const INK_MUTED = "#7D9BC0";
const ACCENT = "#16D66B";
const WARN = "#F6B01E";
const BORDER = "rgba(22,214,107,0.18)";
const SURFACE = "#071A12";
const BLUE_BORDER = "rgba(0,175,255,0.18)";

interface SearchParams {
  readonly q?: string;
  readonly country?: string;
  readonly jurisdiction?: string;
  readonly industry?: string;
  readonly bucket?: string;
}

// Owner six-category framework (sealed 2026-12-09). Maps the fine-grained
// industry_category values stored in nex_contact_register (18+ distinct values
// from earlier research passes + 7 values from the wave3-compliant classifier)
// into the six buckets the owner uses for HQ navigation.
//
// Rules are evidence-based by category name only: a row's membership in a
// bucket is deterministic from its industry_category text. Null / unknown /
// 'unclassified_needs_review' land in 'unclassified'. The mapping NEVER
// mutates source data — it is a presentation-layer bucket.
type OwnerBucket =
  | "scaffolders"
  | "plasterers"
  | "construction_companies"
  | "suppliers_manufacturers"
  | "associations"
  | "training_providers"
  | "unclassified";

function ownerBucketFor(cat: string | null): OwnerBucket {
  if (!cat) return "unclassified";
  const c = cat.toLowerCase();
  if (c.startsWith("scaffold")) return "scaffolders";
  if (
    c.startsWith("plaster")
    || c === "stucco_contractor"
    || c === "rendering_contractor"
    || c === "plasterers"
  ) {
    // Finer: training & association sub-buckets still roll up to their own
    // owner category.
    if (c.includes("training")) return "training_providers";
    if (c.includes("association")) return "associations";
    if (c.includes("supplier")) return "suppliers_manufacturers";
    return "plasterers";
  }
  if (c === "construction_contractor" || c === "construction_companies") return "construction_companies";
  if (c === "roofing_contractor") return "construction_companies";
  if (c === "training_provider" || c === "training_providers") return "training_providers";
  if (c === "trade_association" || c === "associations") return "associations";
  if (c === "unclassified_needs_review") return "unclassified";
  if (c === "suppliers_manufacturers") return "suppliers_manufacturers";
  if (/manufacturer|supplier|wholesale|merchant|materials|hardware|ppe|workwear|_tool|height_safety|formwork|roofing_supplier/.test(c)) {
    return "suppliers_manufacturers";
  }
  return "unclassified";
}

const OWNER_BUCKET_LABELS: Record<OwnerBucket, string> = {
  scaffolders: "Scaffolders",
  plasterers: "Plasterers",
  construction_companies: "Construction Companies",
  suppliers_manufacturers: "Suppliers & Manufacturers",
  associations: "Associations",
  training_providers: "Training Providers",
  unclassified: "Unclassified / Needs Review",
};

interface RegisterRow {
  readonly id: string;
  readonly email: string;
  readonly country: string | null;
  readonly jurisdiction: string | null;
  readonly company_name: string | null;
  readonly industry_category: string | null;
  readonly marketing_compliance_status: string;
  readonly marketing_eligibility: string;
  readonly seen_count: number;
  readonly last_seen_at: string;
}

interface PageData {
  readonly ok: boolean;
  readonly error: string | null;
  readonly totals: {
    readonly registerTotal: number;
    readonly sightingsTotal: number;
    readonly importsTotal: number;
    readonly pendingReview: number;
    readonly eligible: number;
    readonly suppressed: number;
    readonly distinctCountries: number;
    readonly distinctJurisdictions: number;
  };
  readonly byCountry: ReadonlyArray<{ country: string; count: number }>;
  readonly byJurisdiction: ReadonlyArray<{ jurisdiction: string; count: number }>;
  readonly byCompliance: ReadonlyArray<{ status: string; count: number }>;
  readonly byEligibility: ReadonlyArray<{ eligibility: string; count: number }>;
  readonly byIndustryCategory: ReadonlyArray<{ industry_category: string; count: number }>;
  readonly byOwnerBucket: ReadonlyArray<{ bucket: OwnerBucket; count: number }>;
  readonly bucketCategories: Partial<Record<OwnerBucket, ReadonlyArray<string>>>;
  readonly rows: ReadonlyArray<RegisterRow>;
  readonly rowsTotalForFilter: number;
  readonly allFilteredEmails: ReadonlyArray<string>;
  readonly allFilteredEmailsTruncated: boolean;
}

const BATCH_COPY_FETCH_CAP = 20000;

async function loadData(params: SearchParams): Promise<PageData> {
  const empty: PageData = {
    ok: false,
    error: null,
    totals: {
      registerTotal: 0,
      sightingsTotal: 0,
      importsTotal: 0,
      pendingReview: 0,
      eligible: 0,
      suppressed: 0,
      distinctCountries: 0,
      distinctJurisdictions: 0,
    },
    byCountry: [],
    byJurisdiction: [],
    byCompliance: [],
    byEligibility: [],
    byIndustryCategory: [],
    byOwnerBucket: [],
    bucketCategories: {},
    rows: [],
    rowsTotalForFilter: 0,
    allFilteredEmails: [],
    allFilteredEmailsTruncated: false,
  };

  try {
    // Aggregate counts (head-only · cheap)
    const registerTotal = await nexSupabaseAdmin
      .from("nex_contact_register")
      .select("id", { count: "exact", head: true });
    const sightingsTotal = await nexSupabaseAdmin
      .from("nex_contact_research_source")
      .select("id", { count: "exact", head: true });
    const importsTotal = await nexSupabaseAdmin
      .from("nex_email_import")
      .select("id", { count: "exact", head: true });
    const pendingReview = await nexSupabaseAdmin
      .from("nex_contact_register")
      .select("id", { count: "exact", head: true })
      .eq("marketing_eligibility", "not_eligible_pending_review");
    const eligible = await nexSupabaseAdmin
      .from("nex_contact_register")
      .select("id", { count: "exact", head: true })
      .eq("marketing_eligibility", "eligible");
    const suppressed = await nexSupabaseAdmin
      .from("nex_contact_register")
      .select("id", { count: "exact", head: true })
      .eq("marketing_eligibility", "suppressed");

    // Breakdown queries (pull all distinct values · small cardinalities).
    // Paginated to cover the full register — PostgREST caps at 1000/page.
    const facetRows: Array<{
      country: string | null;
      jurisdiction: string | null;
      marketing_compliance_status: string | null;
      marketing_eligibility: string | null;
      industry_category: string | null;
    }> = [];
    {
      const FACET_PAGE = 1000;
      for (let offset = 0; offset < 50000; offset += FACET_PAGE) {
        const res = await nexSupabaseAdmin
          .from("nex_contact_register")
          .select("country,jurisdiction,marketing_compliance_status,marketing_eligibility,industry_category")
          .range(offset, offset + FACET_PAGE - 1);
        const page = (res.data ?? []) as typeof facetRows;
        facetRows.push(...page);
        if (page.length < FACET_PAGE) break;
      }
    }

    const countryMap = new Map<string, number>();
    const jurMap = new Map<string, number>();
    const compMap = new Map<string, number>();
    const eligMap = new Map<string, number>();
    const indMap = new Map<string, number>();
    const bucketMap = new Map<OwnerBucket, number>();
    const bucketCatSet = new Map<OwnerBucket, Set<string>>();
    for (const r of facetRows) {
      if (r.country) countryMap.set(r.country, (countryMap.get(r.country) ?? 0) + 1);
      if (r.jurisdiction) jurMap.set(r.jurisdiction, (jurMap.get(r.jurisdiction) ?? 0) + 1);
      if (r.marketing_compliance_status) compMap.set(r.marketing_compliance_status, (compMap.get(r.marketing_compliance_status) ?? 0) + 1);
      if (r.marketing_eligibility) eligMap.set(r.marketing_eligibility, (eligMap.get(r.marketing_eligibility) ?? 0) + 1);
      if (r.industry_category) indMap.set(r.industry_category, (indMap.get(r.industry_category) ?? 0) + 1);
      const b = ownerBucketFor(r.industry_category);
      bucketMap.set(b, (bucketMap.get(b) ?? 0) + 1);
      if (r.industry_category) {
        if (!bucketCatSet.has(b)) bucketCatSet.set(b, new Set());
        bucketCatSet.get(b)!.add(r.industry_category);
      }
    }
    const byCountry = Array.from(countryMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([country, count]) => ({ country, count }));
    const byJurisdiction = Array.from(jurMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([jurisdiction, count]) => ({ jurisdiction, count }));
    const byCompliance = Array.from(compMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({ status, count }));
    const byEligibility = Array.from(eligMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([eligibility, count]) => ({ eligibility, count }));
    const byIndustryCategory = Array.from(indMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([industry_category, count]) => ({ industry_category, count }));
    const bucketOrder: OwnerBucket[] = [
      "scaffolders",
      "plasterers",
      "construction_companies",
      "suppliers_manufacturers",
      "associations",
      "training_providers",
      "unclassified",
    ];
    const byOwnerBucket = bucketOrder
      .map((bucket) => ({ bucket, count: bucketMap.get(bucket) ?? 0 }));
    const bucketCategories: Partial<Record<OwnerBucket, ReadonlyArray<string>>> = {};
    for (const [b, set] of bucketCatSet.entries()) {
      bucketCategories[b] = Array.from(set).sort();
    }

    // Bucket → set of industry_category values that roll up into it
    const bucketFilterCats: string[] | null = (() => {
      const b = params.bucket?.trim();
      if (!b) return null;
      const cats = bucketCategories[b as OwnerBucket];
      return cats ? [...cats] : [];
    })();

    // Filtered rows for table
    let q = nexSupabaseAdmin
      .from("nex_contact_register")
      .select(
        "id,email,country,jurisdiction,company_name,industry_category,marketing_compliance_status,marketing_eligibility,seen_count,last_seen_at",
        { count: "exact" },
      )
      .order("last_seen_at", { ascending: false })
      .limit(200);
    if (params.q && params.q.trim().length > 0) {
      q = q.ilike("email", `${params.q.trim().toLowerCase()}%`);
    }
    if (params.country && params.country.trim().length > 0) {
      q = q.eq("country", params.country.trim());
    }
    if (params.jurisdiction && params.jurisdiction.trim().length > 0) {
      q = q.eq("jurisdiction", params.jurisdiction.trim());
    }
    if (params.industry && params.industry.trim().length > 0) {
      q = q.eq("industry_category", params.industry.trim());
    }
    if (bucketFilterCats !== null) {
      if (bucketFilterCats.length === 0) {
        // unclassified bucket → nulls
        q = q.is("industry_category", null);
      } else {
        q = q.in("industry_category", bucketFilterCats);
      }
    }
    const rowsRes = await q;
    const rows = (rowsRes.data ?? []) as ReadonlyArray<RegisterRow>;

    // Full-filter email list for batch-copy tool (paginated · PostgREST
    // default cap is 1,000 rows per request; we stitch pages to reach the
    // BATCH_COPY_FETCH_CAP ceiling).
    const PAGE = 1000;
    const allFilteredEmails: string[] = [];
    for (let offset = 0; offset < BATCH_COPY_FETCH_CAP; offset += PAGE) {
      let eq = nexSupabaseAdmin
        .from("nex_contact_register")
        .select("email")
        .order("last_seen_at", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (params.q && params.q.trim().length > 0) {
        eq = eq.ilike("email", `${params.q.trim().toLowerCase()}%`);
      }
      if (params.country && params.country.trim().length > 0) {
        eq = eq.eq("country", params.country.trim());
      }
      if (params.jurisdiction && params.jurisdiction.trim().length > 0) {
        eq = eq.eq("jurisdiction", params.jurisdiction.trim());
      }
      if (params.industry && params.industry.trim().length > 0) {
        eq = eq.eq("industry_category", params.industry.trim());
      }
      if (bucketFilterCats !== null) {
        if (bucketFilterCats.length === 0) {
          eq = eq.is("industry_category", null);
        } else {
          eq = eq.in("industry_category", bucketFilterCats);
        }
      }
      const pageRes = await eq;
      const pageRows = ((pageRes.data ?? []) as ReadonlyArray<{ email: string }>)
        .map((r) => r.email)
        .filter((e): e is string => typeof e === "string" && e.length > 0);
      allFilteredEmails.push(...pageRows);
      if (pageRows.length < PAGE) break;
    }
    const allFilteredEmailsTruncated = allFilteredEmails.length >= BATCH_COPY_FETCH_CAP;

    return {
      ok: true,
      error: null,
      totals: {
        registerTotal: registerTotal.count ?? 0,
        sightingsTotal: sightingsTotal.count ?? 0,
        importsTotal: importsTotal.count ?? 0,
        pendingReview: pendingReview.count ?? 0,
        eligible: eligible.count ?? 0,
        suppressed: suppressed.count ?? 0,
        distinctCountries: byCountry.length,
        distinctJurisdictions: byJurisdiction.length,
      },
      byCountry,
      byJurisdiction,
      byCompliance,
      byEligibility,
      byIndustryCategory,
      byOwnerBucket,
      bucketCategories,
      rows,
      rowsTotalForFilter: rowsRes.count ?? rows.length,
      allFilteredEmails,
      allFilteredEmailsTruncated,
    };
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : String(e) };
  }
}

export default async function HqContactRegisterPage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}): Promise<React.JSX.Element> {
  const session = await resolveSessionWithDevOverride();
  if (!session) notFound();
  const authorised = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  if (!authorised) notFound();

  const sp = await searchParams;
  const data = await loadData(sp);

  const filterBits: string[] = [];
  if (sp.country && sp.country.trim().length > 0) filterBits.push(`country=${sp.country.trim()}`);
  if (sp.jurisdiction && sp.jurisdiction.trim().length > 0) filterBits.push(`jurisdiction=${sp.jurisdiction.trim()}`);
  if (sp.industry && sp.industry.trim().length > 0) filterBits.push(`industry=${sp.industry.trim()}`);
  if (sp.bucket && sp.bucket.trim().length > 0) filterBits.push(`category=${OWNER_BUCKET_LABELS[sp.bucket.trim() as OwnerBucket] ?? sp.bucket.trim()}`);
  if (sp.q && sp.q.trim().length > 0) filterBits.push(`prefix=${sp.q.trim().toLowerCase()}`);
  const filterSummary = filterBits.length === 0
    ? "all addresses · no filter"
    : filterBits.join(" · ");

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", color: INK }}>
      <header style={{ marginBottom: 24 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: INK_MUTED,
            textTransform: "uppercase",
            letterSpacing: "0.18em",
          }}
        >
          HQ · Contact Register
        </div>
        <h1
          style={{
            fontSize: 30,
            fontWeight: 900,
            margin: "6px 0 10px",
            letterSpacing: "0.01em",
          }}
        >
          Research Contact Register
        </h1>
        <p
          style={{
            fontSize: 14,
            color: INK_DIM,
            lineHeight: 1.6,
            maxWidth: 820,
            margin: 0,
          }}
        >
          Canonical contact-register store. One row per unique lowercased
          email across every research source. Every imported row lands with
          marketing eligibility <b>not eligible pending review</b> per owner
          directive 2026-12-05 &mdash; marketing dispatch is blocked until
          a lawful basis is recorded and the row is promoted.
        </p>
      </header>

      <GateBanner />

      <section
        aria-label="Totals"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <Tile label="Register total" value={data.totals.registerTotal} accent />
        <Tile label="Sightings" value={data.totals.sightingsTotal} />
        <Tile label="Imports" value={data.totals.importsTotal} />
        <Tile label="Countries" value={data.totals.distinctCountries} />
        <Tile label="Jurisdictions" value={data.totals.distinctJurisdictions} />
        <Tile label="Pending review" value={data.totals.pendingReview} warn />
        <Tile label="Eligible" value={data.totals.eligible} />
        <Tile label="Suppressed" value={data.totals.suppressed} />
      </section>

      <nav style={{ marginBottom: 18, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link
          href="/nex-native/hq/contact-register/imports"
          style={navBtnStyle()}
        >
          Import history &rarr;
        </Link>
        <Link
          href="/nex-native/hq/email-lists"
          style={navBtnStyle(true)}
        >
          Email lists (subscriber model) &rarr;
        </Link>
      </nav>

      <section
        aria-label="Industry categories"
        style={{ marginBottom: 18 }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: INK_MUTED,
            textTransform: "uppercase",
            letterSpacing: "0.14em",
            marginBottom: 10,
          }}
        >
          Industry categories &mdash; click a tile to filter the register
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 10,
          }}
        >
          {data.byOwnerBucket.map(({ bucket, count }) => {
            const active = sp.bucket?.trim() === bucket;
            return (
              <Link
                key={bucket}
                href={`/nex-native/hq/contact-register?bucket=${encodeURIComponent(bucket)}`}
                style={{
                  display: "block",
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: active ? "rgba(22,214,107,0.12)" : SURFACE,
                  border: `1px solid ${active ? ACCENT : BORDER}`,
                  color: INK,
                  textDecoration: "none",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    color: active ? ACCENT : INK_MUTED,
                    textTransform: "uppercase",
                    letterSpacing: "0.14em",
                  }}
                >
                  {OWNER_BUCKET_LABELS[bucket]}
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 900,
                    color: INK,
                    marginTop: 4,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {count.toLocaleString("en-GB")}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {!data.ok && (
        <div
          role="alert"
          style={{
            marginTop: 16,
            padding: "12px 14px",
            borderRadius: 10,
            background: "#1F0E0E",
            border: "1px solid rgba(255,80,80,0.35)",
            color: "#FFD3D3",
            fontSize: 12.5,
            lineHeight: 1.6,
          }}
        >
          Supabase read failed &mdash; {data.error ?? "unknown error"}.
        </div>
      )}

      <section
        aria-label="Filters"
        style={{
          padding: "14px 16px",
          background: SURFACE,
          border: `1px solid ${BORDER}`,
          borderRadius: 14,
          marginBottom: 18,
        }}
      >
        <form method="get" style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.6fr auto", gap: 10, alignItems: "end" }}>
          <Field label="Search email prefix">
            <input
              type="search"
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="e.g. info@ or admin"
              style={inputStyle()}
            />
          </Field>
          <Field label="Country">
            <select name="country" defaultValue={sp.country ?? ""} style={inputStyle()}>
              <option value="">All countries</option>
              {data.byCountry.map((c) => (
                <option key={c.country} value={c.country}>
                  {c.country} ({c.count.toLocaleString("en-GB")})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Jurisdiction">
            <select name="jurisdiction" defaultValue={sp.jurisdiction ?? ""} style={inputStyle()}>
              <option value="">All jurisdictions</option>
              {data.byJurisdiction.map((j) => (
                <option key={j.jurisdiction} value={j.jurisdiction}>
                  {j.jurisdiction} ({j.count.toLocaleString("en-GB")})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Industry (fine-grained)">
            <select name="industry" defaultValue={sp.industry ?? ""} style={inputStyle()}>
              <option value="">All industries</option>
              {data.byIndustryCategory.map((i) => (
                <option key={i.industry_category} value={i.industry_category}>
                  {i.industry_category} ({i.count.toLocaleString("en-GB")})
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" style={submitBtnStyle()}>
            Apply
          </button>
        </form>
        {sp.bucket && sp.bucket.trim().length > 0 ? (
          <div style={{ marginTop: 10, fontSize: 12, color: INK_MUTED }}>
            Category tile filter active:{" "}
            <b style={{ color: INK }}>
              {OWNER_BUCKET_LABELS[sp.bucket.trim() as OwnerBucket] ?? sp.bucket.trim()}
            </b>
            {" · "}
            <Link href="/nex-native/hq/contact-register" style={{ color: ACCENT }}>
              clear
            </Link>
          </div>
        ) : null}
      </section>

      <BatchCopyTool
        emails={data.allFilteredEmails}
        filterSummary={
          data.allFilteredEmailsTruncated
            ? `${filterSummary} · capped at ${BATCH_COPY_FETCH_CAP.toLocaleString("en-GB")}`
            : filterSummary
        }
      />

      <section
        aria-label="Compliance + eligibility breakdowns"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <BreakdownCard
          title="Marketing compliance status"
          rows={data.byCompliance.map((r) => ({ label: r.status, count: r.count }))}
        />
        <BreakdownCard
          title="Marketing eligibility"
          rows={data.byEligibility.map((r) => ({ label: r.eligibility, count: r.count }))}
        />
      </section>

      <section
        aria-label="Register rows"
        style={{
          background: SURFACE,
          border: `1px solid ${BORDER}`,
          borderRadius: 14,
          overflow: "hidden",
        }}
      >
        <header
          style={{
            padding: "12px 16px",
            borderBottom: `1px solid ${BORDER}`,
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 800 }}>
            Contacts {sp.q || sp.country || sp.jurisdiction ? "(filtered)" : "(all)"}
          </div>
          <div style={{ fontSize: 11.5, color: INK_MUTED }}>
            Showing {Math.min(data.rows.length, 200)} of {data.rowsTotalForFilter.toLocaleString("en-GB")}
          </div>
        </header>
        {data.rows.length === 0 ? (
          <div style={{ padding: "24px 16px", color: INK_DIM, textAlign: "center" }}>
            No rows match this filter.
          </div>
        ) : (
          <RegisterTable rows={data.rows} />
        )}
      </section>
    </div>
  );
}

function Tile({
  label,
  value,
  accent,
  warn,
}: {
  readonly label: string;
  readonly value: number;
  readonly accent?: boolean;
  readonly warn?: boolean;
}): React.JSX.Element {
  const col = warn ? WARN : accent ? ACCENT : INK;
  return (
    <div
      style={{
        padding: "14px 16px",
        borderRadius: 12,
        background: SURFACE,
        border: `1px solid ${BORDER}`,
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 800,
          color: INK_MUTED,
          textTransform: "uppercase",
          letterSpacing: "0.14em",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 22,
          fontWeight: 900,
          color: col,
          marginTop: 4,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value.toLocaleString("en-GB")}
      </div>
    </div>
  );
}

function GateBanner(): React.JSX.Element {
  return (
    <div
      role="note"
      style={{
        padding: "10px 14px",
        marginBottom: 16,
        borderRadius: 10,
        background: "rgba(246,176,30,0.08)",
        border: `1px solid ${WARN}44`,
        color: INK_DIM,
        fontSize: 12.5,
        lineHeight: 1.6,
      }}
    >
      <span
        aria-hidden
        style={{
          display: "inline-block",
          width: 9,
          height: 9,
          borderRadius: 999,
          background: WARN,
          boxShadow: `0 0 10px ${WARN}`,
          marginRight: 8,
          verticalAlign: "middle",
        }}
      />
      <b style={{ color: INK }}>Marketing dispatch blocked.</b> Every row
      is <i>not eligible pending review</i> by default. Promotion to
      <i> eligible</i> requires a recorded lawful basis and named owner
      authorisation. Read-only surface.
    </div>
  );
}

function BreakdownCard({
  title,
  rows,
}: {
  readonly title: string;
  readonly rows: ReadonlyArray<{ label: string; count: number }>;
}): React.JSX.Element {
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${BLUE_BORDER}`,
        borderRadius: 14,
        padding: "14px 16px",
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 800,
          color: INK_MUTED,
          textTransform: "uppercase",
          letterSpacing: "0.14em",
          marginBottom: 10,
        }}
      >
        {title}
      </div>
      {rows.length === 0 ? (
        <div style={{ color: INK_DIM, fontSize: 12.5 }}>No data.</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} style={{ borderTop: `1px solid ${BLUE_BORDER}` }}>
                <td style={{ padding: "6px 0", color: INK }}>{r.label}</td>
                <td style={{ padding: "6px 0", textAlign: "right", color: INK_DIM, fontVariantNumeric: "tabular-nums" }}>
                  {r.count.toLocaleString("en-GB")}
                </td>
                <td style={{ padding: "6px 0 6px 10px", textAlign: "right", color: INK_MUTED, width: 60 }}>
                  {total > 0 ? ((r.count / total) * 100).toFixed(1) + "%" : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RegisterTable({ rows }: { readonly rows: ReadonlyArray<RegisterRow> }): React.JSX.Element {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: INK }}>
        <thead>
          <tr style={{ background: "rgba(255,255,255,0.02)" }}>
            <Th>Email</Th>
            <Th>Country</Th>
            <Th>Jurisdiction</Th>
            <Th>Industry</Th>
            <Th>Compliance</Th>
            <Th>Eligibility</Th>
            <Th align="right">Seen</Th>
            <Th>Last seen</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} style={{ borderTop: `1px solid ${BORDER}` }}>
              <Td>
                <div style={{ fontWeight: 700 }}>{r.email}</div>
                {r.company_name ? (
                  <div style={{ fontSize: 11, color: INK_MUTED }}>{r.company_name}</div>
                ) : null}
              </Td>
              <Td>{r.country ?? <span style={{ color: INK_MUTED }}>&mdash;</span>}</Td>
              <Td>{r.jurisdiction ?? <span style={{ color: INK_MUTED }}>&mdash;</span>}</Td>
              <Td>{r.industry_category ?? <span style={{ color: INK_MUTED }}>&mdash;</span>}</Td>
              <Td>{r.marketing_compliance_status}</Td>
              <Td>
                <span
                  style={{
                    padding: "2px 8px",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: r.marketing_eligibility === "eligible" ? "rgba(22,214,107,0.15)" : "rgba(246,176,30,0.12)",
                    color: r.marketing_eligibility === "eligible" ? ACCENT : WARN,
                    border: `1px solid ${r.marketing_eligibility === "eligible" ? ACCENT : WARN}44`,
                  }}
                >
                  {r.marketing_eligibility}
                </span>
              </Td>
              <Td align="right">
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{r.seen_count}</span>
              </Td>
              <Td>
                <span style={{ fontSize: 11, color: INK_MUTED }}>
                  {new Date(r.last_seen_at).toLocaleDateString("en-GB")}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  readonly label: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <label style={{ display: "block", fontSize: 11, color: INK_MUTED, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700 }}>
      <span style={{ display: "block", marginBottom: 4 }}>{label}</span>
      {children}
    </label>
  );
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    padding: "8px 10px",
    borderRadius: 8,
    border: `1px solid ${BORDER}`,
    background: "#0B2316",
    color: INK,
    fontSize: 13,
    outline: "none",
  };
}

function submitBtnStyle(): React.CSSProperties {
  return {
    padding: "8px 14px",
    borderRadius: 8,
    border: `1px solid ${ACCENT}`,
    background: ACCENT,
    color: "#031309",
    fontWeight: 900,
    fontSize: 12.5,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    cursor: "pointer",
  };
}

function navBtnStyle(dim: boolean = false): React.CSSProperties {
  return {
    padding: "8px 12px",
    borderRadius: 999,
    border: `1px solid ${dim ? BORDER : ACCENT}`,
    background: dim ? "transparent" : ACCENT,
    color: dim ? INK_DIM : "#031309",
    fontWeight: 800,
    fontSize: 12,
    textDecoration: "none",
    letterSpacing: "0.04em",
  };
}

function Th({
  children,
  align = "left",
}: {
  readonly children: React.ReactNode;
  readonly align?: "left" | "right";
}): React.JSX.Element {
  return (
    <th
      style={{
        textAlign: align,
        padding: "10px 14px",
        fontSize: 10.5,
        color: INK_MUTED,
        textTransform: "uppercase",
        letterSpacing: "0.12em",
        fontWeight: 800,
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align = "left",
}: {
  readonly children: React.ReactNode;
  readonly align?: "left" | "right";
}): React.JSX.Element {
  return (
    <td style={{ textAlign: align, padding: "10px 14px", verticalAlign: "top" }}>
      {children}
    </td>
  );
}
