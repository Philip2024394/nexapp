// src/app/x-rated/materials-we-use/page.tsx
//
// Owner directive 2026-12-05 · Materials We Use · brand page for the
// X-Rated public catalogue.
//
// Positioning doctrine (owner-sealed 2026-12-05):
//   - X-Rated uses GENUINE LEATHER that has been commercially processed
//     and supplied in finished sheets for leather-goods manufacturing.
//   - It is NOT synthetic / PU / bonded leather.
//   - We are NOT claiming full-grain, top-grain, corrected-grain or
//     pigmented classification, because the exact supplier spec has
//     not been independently confirmed.
//   - We are NOT claiming a named competitor uses our exact leather.
//   - We ARE explaining confidently that commercially processed,
//     finished genuine leather is an established material category
//     across leather-goods and belt manufacturing, and that we select
//     materials by purpose · intended use · appearance · construction
//     · commercial practicality.
//   - No waterproof / abrasion-resistance / certification claims.
//
// Visual language reuses the How Ordering Works template:
//   - XRatedPageShell + XRatedHeader + XRatedBreadcrumb chrome
//   - Cream page background, white content cards, burnt-orange rondels
//     for the section numbers, consistent typography scales
//   - No photography is inserted · per spec we report missing imagery
//     under REMAINING rather than using unrelated stock.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";

export const dynamic = "force-dynamic";

/** Mirrors the block model used by How Ordering Works so the two
 *  pages render with identical rhythm. A section is a sequence of
 *  paragraphs or bullet lists; lists carry an optional bold "lead"
 *  phrase on each item. */
type Block =
  | { readonly kind: "p"; readonly text: string }
  | {
      readonly kind: "ul";
      readonly items: ReadonlyArray<{
        readonly lead?: string;
        readonly text: string;
      }>;
    };

interface Section {
  readonly n: number;
  readonly title: string;
  readonly blocks: ReadonlyArray<Block>;
}

const SECTIONS: ReadonlyArray<Section> = [
  {
    n: 1,
    title: "Genuine Leather, Professionally Finished",
    blocks: [
      {
        kind: "p",
        text: "Leather used in manufacturing can arrive in different forms and undergo different processing and finishing methods.",
      },
      {
        kind: "p",
        text: "The leather we use is supplied as commercially processed sheets, prepared for manufacturing and finished with a coloured surface.",
      },
      {
        kind: "p",
        text: "It remains genuine leather. Its finished appearance does not make it a synthetic substitute.",
      },
      {
        kind: "p",
        text: "This distinction matters because customers should understand what they are buying. A finished leather surface is part of the material's processing and presentation.",
      },
    ],
  },
  {
    n: 2,
    title: "A Material Used Across Leather-Goods Manufacturing",
    blocks: [
      {
        kind: "p",
        text: "Commercially processed and finished genuine leather is an established choice in the wider leather-goods industry, including belt manufacturing.",
      },
      {
        kind: "p",
        text: "It is used by manufacturers producing different types of leather goods because prepared material offers a practical and consistent starting point for production.",
      },
      {
        kind: "p",
        text: "X-Rated follows this established manufacturing approach, selecting finished genuine leather suited to the intended products.",
      },
    ],
  },
  {
    n: 3,
    title: "Different Stages. Different Purposes.",
    blocks: [
      {
        kind: "p",
        text: "Raw hide and finished leather are not interchangeable descriptions.",
      },
      {
        kind: "p",
        text: "Raw hide has not yet gone through the tanning and finishing processes required to become finished leather suitable for manufacturing. Further processing is necessary before it can be made into finished leather products.",
      },
      {
        kind: "p",
        text: "Some specialist leather goods, including certain luxury handbags, place particular demands on hide selection, grain appearance and leather finishing. Those requirements are different from the requirements of a professional scaffolding tool belt.",
      },
      {
        kind: "p",
        text: "Using a more expensive or less processed material does not automatically make it the better choice for every application.",
      },
      {
        kind: "p",
        text: "We select materials according to the product being made and the practical requirements of its intended use.",
      },
    ],
  },
  {
    n: 4,
    title: "Consistency Across Production",
    blocks: [
      {
        kind: "p",
        text: "Professional equipment needs to be manufactured with attention to material selection and construction.",
      },
      {
        kind: "p",
        text: "Using commercially prepared leather provides a consistent starting point for manufacturing and helps us maintain a considered approach to material appearance and production.",
      },
      {
        kind: "p",
        text: "The finished product also depends on its design, cutting, stitching, reinforcement and assembly.",
      },
      {
        kind: "p",
        text: "Leather is one part of the finished product. Workmanship matters too.",
      },
    ],
  },
  {
    n: 5,
    title: "Selected with Purpose. Made for the Work.",
    blocks: [
      {
        kind: "p",
        text: "We do not believe that every product needs the most expensive material available.",
      },
      {
        kind: "p",
        text: "We believe in selecting the right material for the job.",
      },
      {
        kind: "p",
        text: "Our focus is on manufacturing practical leather equipment for scaffolding professionals and working tradespeople.",
      },
      {
        kind: "p",
        text: "We consider the intended application, material suitability, appearance, construction and commercial practicality when selecting materials for our products.",
      },
    ],
  },
];

function SectionBlocks({
  blocks,
}: {
  readonly blocks: ReadonlyArray<Block>;
}): React.JSX.Element {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === "p") {
          return (
            <p
              key={i}
              style={{
                margin: 0,
                color: XRATED.inkBody,
                fontSize: 13.5,
                lineHeight: 1.55,
              }}
            >
              {b.text}
            </p>
          );
        }
        return (
          <ul
            key={i}
            style={{
              margin: 0,
              paddingLeft: 18,
              color: XRATED.inkBody,
              fontSize: 13.5,
              lineHeight: 1.55,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {b.items.map((it, j) => (
              <li key={j}>
                {it.lead ? (
                  <strong style={{ color: XRATED.inkPrimary, fontWeight: 900 }}>
                    {it.lead}
                  </strong>
                ) : null}
                {it.lead ? " " : ""}
                {it.text}
              </li>
            ))}
          </ul>
        );
      })}
    </>
  );
}

export default function XRatedMaterialsWeUsePage(): React.JSX.Element {
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "Materials We Use" },
      ]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="home"
    >
      <article
        data-nex-xrated-materials-we-use-root
        style={{ display: "flex", flexDirection: "column", gap: 20 }}
      >
        {/* Hero · brand voice, confident material positioning. The
            eyebrow + H1 pattern mirrors the How Ordering Works intro
            so the two pages feel like siblings. */}
        <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span
            data-nex-xrated-materials-eyebrow
            style={{
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: XRATED.accentDeep,
            }}
          >
            Materials We Use
          </span>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 900,
              letterSpacing: "0.01em",
              color: XRATED.inkPrimary,
              lineHeight: 1.2,
            }}
          >
            Genuine Leather. Selected for the Job.
          </h1>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            At X-Rated, we believe that the right material is the one that
            performs the job it was selected for.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            We use commercially processed and finished genuine leather for
            our leather tool belts and work equipment. It is a
            well-established material choice across the leather-goods and
            belt manufacturing industry, offering a practical foundation
            for consistent product manufacturing.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            Our approach is straightforward: select materials that are
            appropriate for professional equipment, manufacture them with
            care and deliver products designed around the needs of working
            tradespeople.
          </p>
        </header>

        {/* Material summary pill row · at-a-glance positioning. Three
            short chips so a buyer scanning the page absorbs the headline
            claim before reading the numbered sections. Nothing in these
            chips extends beyond the agreed, defensible description. */}
        <section
          data-nex-xrated-materials-pills
          aria-label="Material summary"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          {[
            "Genuine leather",
            "Commercially processed",
            "Finished for manufacturing",
          ].map((chip) => (
            <span
              key={chip}
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "6px 12px",
                borderRadius: 999,
                background: XRATED.accentSoft,
                color: XRATED.accentDeep,
                border: `1px solid ${XRATED.border}`,
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              {chip}
            </span>
          ))}
        </section>

        {/* Numbered sections. Rondel + heading + body blocks, same card
            grammar as /how-ordering-works so the two pages read as one
            voice. */}
        <section
          data-nex-xrated-materials-sections
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          {SECTIONS.map((sec) => (
            <div
              key={sec.n}
              data-nex-xrated-materials-section
              data-section={sec.n}
              style={{
                display: "grid",
                gridTemplateColumns: "48px 1fr",
                gap: 14,
                padding: "14px 16px",
                background: XRATED.bgCard,
                border: `1px solid ${XRATED.border}`,
                borderRadius: 14,
                boxShadow: XRATED.shadow,
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 999,
                  background: XRATED.accent,
                  color: XRATED.accentInk,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                  fontWeight: 900,
                  border: `1px solid ${XRATED.accentDeep}`,
                  boxShadow: XRATED.shadow,
                }}
              >
                {sec.n}
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: 16,
                    fontWeight: 900,
                    color: XRATED.inkPrimary,
                    letterSpacing: "0.01em",
                  }}
                >
                  {sec.title}
                </h2>
                <SectionBlocks blocks={sec.blocks} />
              </div>
            </div>
          ))}
        </section>

        {/* Accuracy note · owner-sealed · explicit about what we do NOT
            claim, so the page reads as confident but honest. Styled as
            a soft cream note card so it reads as informational, not a
            warning. */}
        <section
          data-nex-xrated-materials-accuracy
          aria-label="Honest material claims"
          style={{
            padding: "14px 16px",
            background: XRATED.bgSoft,
            border: `1px solid ${XRATED.border}`,
            borderRadius: 14,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: 14,
              fontWeight: 900,
              color: XRATED.inkPrimary,
              letterSpacing: "0.02em",
              textTransform: "uppercase",
            }}
          >
            Honest Material Claims
          </h3>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            We describe our material as commercially processed, finished
            genuine leather because that is what it is. Where a specific
            technical classification such as full-grain, top-grain or any
            coating or certification would require independent supplier
            confirmation, we do not publish it as fact.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            We also do not claim that our leather is identical to the
            material used by any named competitor or luxury brand. What we
            can say confidently is that commercially processed, finished
            genuine leather is an established material category used
            widely across leather-goods and belt manufacturing.
          </p>
        </section>

        {/* Closer tagline · brand sign-off identical in rhythm to the
            How Ordering Works closer so the brand voice is consistent
            across educational pages. */}
        <footer
          data-nex-xrated-materials-closer
          style={{
            textAlign: "center",
            padding: "24px 18px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 15,
              fontWeight: 700,
              lineHeight: 1.45,
            }}
          >
            Genuine leather. Practical material choices. Equipment made
            for the work.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.accentDeep,
              fontSize: 14,
              fontWeight: 900,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            X-Rated — Build on the Right Foundation. Build to Last.
          </p>
        </footer>
      </article>
    </XRatedPageShell>
  );
}
