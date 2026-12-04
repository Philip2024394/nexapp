// src/app/x-rated/country-distribution/page.tsx
//
// Owner-directive 2026-12-05 · Country Distribution Partnership
// page. Attracts committed distributors — not discount-wholesalers.
// Explains the full-range, three-month rolling production + 50%
// deposit model and ends with an application form. Server-component
// shell wraps a client application component (XRatedDistribution-
// ApplicationClient) which handles draft persistence and WhatsApp
// submission while the HQ-visible storage is pending (migration
// 374 DRAFT).

import * as React from "react";
import Link from "next/link";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";

export const dynamic = "force-dynamic";

/** Headline tokens the eye reads before paragraphs — reused so the
 *  styling is consistent between sections without a new util layer. */
const H2: React.CSSProperties = {
  margin: "0 0 10px",
  fontSize: 19,
  fontWeight: 900,
  letterSpacing: "0.01em",
  color: XRATED.inkPrimary,
  lineHeight: 1.25,
};

const P: React.CSSProperties = {
  margin: "0 0 10px",
  color: XRATED.inkBody,
  fontSize: 14,
  lineHeight: 1.6,
};

const CARD: React.CSSProperties = {
  padding: 16,
  borderRadius: 14,
  background: XRATED.bgCard,
  border: `1px solid ${XRATED.border}`,
};

interface RequirementCardProps {
  readonly number: number;
  readonly title: string;
  readonly children: React.ReactNode;
}

function RequirementCard({
  number,
  title,
  children,
}: RequirementCardProps): React.JSX.Element {
  return (
    <div style={{ ...CARD, display: "flex", gap: 12 }}>
      <div
        aria-hidden
        style={{
          flexShrink: 0,
          width: 34,
          height: 34,
          borderRadius: 999,
          background: XRATED.accentSoft,
          color: XRATED.accentDeep,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 14,
          fontWeight: 900,
        }}
      >
        {number}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h3
          style={{
            margin: 0,
            fontSize: 15,
            fontWeight: 900,
            color: XRATED.inkPrimary,
            lineHeight: 1.3,
          }}
        >
          {title}
        </h3>
        <div style={{ color: XRATED.inkBody, fontSize: 13.5, lineHeight: 1.6 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function XRatedCountryDistributionPage(): React.JSX.Element {
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "Country Distribution" },
      ]}
    />
  );

  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="contact"
    >
      <section
        data-nex-xrated-country-distribution
        style={{ display: "flex", flexDirection: "column", gap: 22 }}
      >
        {/* ── Hero ───────────────────────────────────────────── */}
        <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 900,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: XRATED.accentDeep,
            }}
          >
            Country Distribution Partnership
          </span>
          <h1
            style={{
              margin: 0,
              fontSize: 26,
              lineHeight: 1.15,
              fontWeight: 900,
              letterSpacing: "0.005em",
              color: XRATED.inkPrimary,
            }}
          >
            Become an X-Rated Country Distribution Partner
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: 15,
              fontWeight: 700,
              color: XRATED.accent,
              lineHeight: 1.4,
            }}
          >
            Build your market. Represent the full range. Grow with us.
          </p>
          <p style={{ ...P, marginTop: 4 }}>
            X-Rated is looking to establish relationships with selected
            distribution partners who want to develop and grow our product
            range within their local markets. We believe successful
            distribution is built on commitment, planning and a shared
            understanding of the market.
          </p>
          <p style={P}>
            We welcome businesses with established trade networks, retail
            relationships and the ambition to build a recognised product range
            in their country.
          </p>
        </header>

        {/* ── Section 2 · More than wholesale ─────────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={H2}>More Than Wholesale — A Market-Building Partnership</h2>
          <p style={P}>
            We are interested in working with businesses that want to actively
            develop the X-Rated brand in their country.
          </p>
          <p style={P}>
            A distribution partnership is different from an ordinary wholesale
            account. It involves planning the product range, understanding
            local demand, maintaining product availability and building
            customer relationships over time.
          </p>
          <p style={P}>
            Our intention is to work with partners who want to grow a
            sustainable business rather than simply purchase occasional
            quantities at discounted prices.
          </p>
        </section>

        {/* ── Section 3 · Requirements ────────────────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={H2}>Country Distribution Requirements</h2>
          <RequirementCard number={1} title="Full product range">
            <p style={{ margin: "0 0 6px" }}>
              Country distribution partners commit to representing the complete
              agreed X-Rated product range. The intention is to develop the full
              brand offering in the territory — partners should not select only
              the most popular products while expecting exclusive country
              representation.
            </p>
            <p style={{ margin: 0 }}>
              Product quantities can vary according to market demand. An agreed
              opening range and ongoing range plan is established with X-Rated.
              We do not require equal quantities of every SKU.
            </p>
          </RequirementCard>

          <RequirementCard
            number={2}
            title="Three-month rolling production commitment"
          >
            <p style={{ margin: "0 0 6px" }}>
              Distribution partners maintain a forward-looking three-month
              production order schedule. Three production months are planned
              ahead. Each production month requires its own confirmed order,
              accepted by X-Rated in writing, with its agreed deposit paid to
              secure the production commitment.
            </p>
            <p style={{ margin: 0, fontStyle: "italic", color: XRATED.inkDim }}>
              A forecast alone is not a confirmed production order. A production
              slot is not secured until the order is accepted and the required
              deposit has cleared.
            </p>
          </RequirementCard>

          <RequirementCard number={3} title="Deposit and payment structure">
            <p style={{ margin: "0 0 6px" }}>
              All confirmed production orders follow the agreed payment
              structure:
            </p>
            <ul
              style={{
                margin: "0 0 8px",
                paddingLeft: 18,
                color: XRATED.inkBody,
              }}
            >
              <li>
                <strong>50% deposit</strong> — payable against each accepted
                monthly production order to proceed with production planning
                and commitment.
              </li>
              <li>
                <strong>50% balance</strong> — payable at dispatch.
              </li>
            </ul>
            <p style={{ margin: 0 }}>
              Deposits apply separately to each production month's confirmed
              order. One deposit does not cover the entire three-month
              programme.
            </p>
          </RequirementCard>

          <RequirementCard number={4} title="Complete market development">
            <p style={{ margin: "0 0 6px" }}>
              A country distribution partner should demonstrate the ability
              and intention to develop the market. Applicants should have a
              credible plan for:
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                color: XRATED.inkBody,
              }}
            >
              <li>Retail and trade customer development.</li>
              <li>Existing business relationships and distribution channels.</li>
              <li>Product promotion and brand representation.</li>
              <li>Local market understanding.</li>
              <li>Customer support and repeat business.</li>
            </ul>
          </RequirementCard>

          <RequirementCard number={5} title="Ongoing performance review">
            <p style={{ margin: "0 0 6px" }}>
              Country distribution arrangements are performance-based.
              Distribution performance is reviewed against:
            </p>
            <ul
              style={{
                margin: "0 0 8px",
                paddingLeft: 18,
                color: XRATED.inkBody,
              }}
            >
              <li>Monthly order commitments.</li>
              <li>Deposit and payment reliability.</li>
              <li>Full-range representation.</li>
              <li>Market development.</li>
              <li>Customer and brand support.</li>
            </ul>
            <p style={{ margin: 0, fontStyle: "italic", color: XRATED.inkDim }}>
              Territory protection or exclusivity, if agreed, is conditional
              on meeting the agreed requirements. We do not promise permanent
              exclusivity or automatic country rights.
            </p>
          </RequirementCard>
        </section>

        {/* ── Section 4 · Timeline example ────────────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={H2}>Three-Month Production Planning — Example</h2>
          <p style={P}>
            The illustration below shows how the rolling three-month pipeline
            works in principle. This is an example, not an automatic
            production schedule or guaranteed production capacity — actual
            quantities and production timing are agreed with X-Rated.
          </p>
          <ol
            style={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 10,
              margin: 0,
              padding: 0,
              listStyle: "none",
              counterReset: "distmonth",
            }}
          >
            {["Month 1", "Month 2", "Month 3"].map((m, i) => (
              <li
                key={m}
                style={{
                  ...CARD,
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <div
                  aria-hidden
                  style={{
                    flexShrink: 0,
                    width: 42,
                    height: 42,
                    borderRadius: 999,
                    background: XRATED.accentSoft,
                    color: XRATED.accentDeep,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 900,
                    letterSpacing: "0.04em",
                    textAlign: "center",
                    lineHeight: 1.2,
                  }}
                >
                  M{i + 1}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span
                    style={{
                      fontWeight: 900,
                      color: XRATED.inkPrimary,
                      fontSize: 13.5,
                    }}
                  >
                    {m}
                  </span>
                  <span style={{ color: XRATED.inkBody, fontSize: 13 }}>
                    Confirmed production order + 50% deposit.
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <p style={P}>
            As Month 1 is dispatched and its remaining balance is paid, the
            distributor plans and secures Month 4 to maintain the rolling
            three-month pipeline.
          </p>
        </section>

        {/* ── Section 5 · Sustainable pace ─────────────────── */}
        <section
          style={{
            ...CARD,
            background: XRATED.accentSoft,
            borderColor: XRATED.accentDeep,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <h2 style={H2}>Build the Range at a Sustainable Pace</h2>
          <p style={{ ...P, color: XRATED.inkBody, marginBottom: 6 }}>
            Every market develops differently. You may already know which
            products have strong demand, while other products may need time
            to establish themselves.
          </p>
          <p style={{ ...P, marginBottom: 6 }}>
            Our approach is to build a product range with a sensible foundation
            and increase quantities as the market develops.
          </p>
          <p style={{ ...P, margin: 0 }}>
            The commitment is to <strong>represent the complete agreed
            product range</strong> and maintain a planned production programme
            — not to purchase identical quantities of every product. We want
            our partners to grow with their market rather than overcommit
            before they understand it.
          </p>
        </section>

        {/* ── Section 6 · Lead times ──────────────────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={H2}>Planning Ahead Matters</h2>
          <p style={P}>Typical production lead times:</p>
          <ul
            style={{
              margin: "0 0 10px",
              paddingLeft: 18,
              color: XRATED.inkBody,
              lineHeight: 1.6,
            }}
          >
            <li>Off-peak periods: approximately 3–4 weeks.</li>
            <li>Peak periods: approximately 2 months.</li>
          </ul>
          <p style={{ ...P, fontStyle: "italic", color: XRATED.inkDim }}>
            These are normal estimates, not guaranteed delivery dates. Actual
            availability and lead times are confirmed for each accepted order.
          </p>
          <p style={P}>
            Three-month forward planning helps both parties prepare for
            production requirements and market demand.
          </p>
        </section>

        {/* ── Section 7 · Who should apply ─────────────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={H2}>Who Should Apply?</h2>
          <p style={P}>Good candidates include:</p>
          <ul
            style={{
              margin: "0 0 10px",
              paddingLeft: 18,
              color: XRATED.inkBody,
              lineHeight: 1.6,
            }}
          >
            <li>Established scaffolding and construction equipment suppliers.</li>
            <li>Tool and safety equipment distributors.</li>
            <li>Trade wholesalers with an established customer base.</li>
            <li>
              Businesses with access to retail and professional trade markets.
            </li>
            <li>
              Companies capable of developing a product range within their
              country.
            </li>
          </ul>
          <p style={P}>
            We welcome businesses that are prepared to build a long-term
            relationship and develop the brand properly. An applicant does
            not need to claim to be the largest distributor in their country
            — we are interested in capability, commitment and a realistic
            market plan.
          </p>
        </section>

        {/* ── Section 9 · Commercial distinctions ──────────── */}
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={H2}>Important Commercial Distinctions</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 10,
            }}
          >
            <div style={CARD}>
              <strong style={{ color: XRATED.inkPrimary }}>
                Open Trade Customer
              </strong>
              <p style={{ ...P, margin: "4px 0 0" }}>
                Can purchase products at the published catalogue price without
                country exclusivity.
              </p>
            </div>
            <div style={CARD}>
              <strong style={{ color: XRATED.inkPrimary }}>
                Wholesale Account
              </strong>
              <p style={{ ...P, margin: "4px 0 0" }}>
                May discuss wholesale purchasing arrangements with X-Rated but
                does not automatically receive country distribution rights.
              </p>
            </div>
            <div style={CARD}>
              <strong style={{ color: XRATED.inkPrimary }}>
                Country Distribution Partner
              </strong>
              <p style={{ ...P, margin: "4px 0 0" }}>
                Meets the agreed full-range, three-month rolling production
                and deposit commitments. Any territory protection or
                exclusivity is separately agreed and conditional on
                performance.
              </p>
            </div>
          </div>
        </section>

        {/* ── Section 8 · Call-to-action → separate application page ──
            Owner directive 2026-12-05 · the inline form was moved to
            its own route (/x-rated/country-distribution/apply) so the
            overview page reads as a presentation and the application
            opens as a dedicated screen. */}
        <section
          id="apply"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div>
            <h2 style={H2}>Apply for Country Distribution</h2>
            <p style={P}>
              Tell us about your business and the market you want to develop.
              Our team will review your application and discuss whether a
              distribution partnership is appropriate.
            </p>
            <p
              style={{
                ...P,
                fontStyle: "italic",
                color: XRATED.inkDim,
                marginBottom: 10,
              }}
            >
              Wholesale pricing, minimum monthly order value and territory
              exclusivity are agreed privately once your application has been
              reviewed. We do not publish those terms before we understand
              your market.
            </p>
          </div>
          <Link
            href="/x-rated/country-distribution/apply"
            data-nex-xrated-distribution-apply-cta
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              padding: "16px 22px",
              borderRadius: 999,
              background: "#FF7A1A",
              color: "#000000",
              border: "1px solid #CC5200",
              fontSize: 14,
              fontWeight: 900,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              textDecoration: "none",
              boxShadow: "0 3px 8px rgba(204,82,0,0.28)",
              alignSelf: "flex-start",
              whiteSpace: "nowrap",
            }}
          >
            Apply Sole Distribution →
          </Link>
        </section>

        {/* ── Closer · owner-sealed 2026-12-05 ────────────────
            Brand declaration. No container. Two rows:
            Row 1 · "Banks are here for credit." on the left,
                    Doberman cutout on the right (no overlap).
            Row 2 · "We're here for business." on a single row,
                    full-width below the dog. */}
        <section
          data-nex-xrated-distribution-closer
          aria-label="Banks are here for credit — we're here for business"
          style={{
            marginTop: 18,
            padding: "8px 2px 0",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 14,
            }}
          >
            <h2
              style={{
                margin: 0,
                flex: "1 1 auto",
                fontSize: "clamp(20px, 5vw, 32px)",
                lineHeight: 1.15,
                fontWeight: 900,
                letterSpacing: "0.005em",
                color: XRATED.inkPrimary,
              }}
            >
              Banks For Credit
            </h2>
            {/* Regal Doberman Pinscher cutout · owner-supplied
                2026-12-05. Sits to the right of the headline so
                it never covers the text. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/x-rated/regal-doberman-cutout.png"
              alt=""
              aria-hidden
              style={{
                flex: "0 0 auto",
                height: "clamp(140px, 36vw, 220px)",
                width: "auto",
                objectFit: "contain",
                pointerEvents: "none",
                userSelect: "none",
              }}
            />
          </div>
          <p
            data-nex-xrated-distribution-closer-tagline
            style={{
              margin: 0,
              fontSize: "clamp(18px, 4.6vw, 28px)",
              lineHeight: 1.15,
              fontWeight: 900,
              letterSpacing: "0.005em",
              color: XRATED.accentDeep,
              whiteSpace: "nowrap",
            }}
          >
            We are For Business
          </p>
        </section>
      </section>
    </XRatedPageShell>
  );
}
