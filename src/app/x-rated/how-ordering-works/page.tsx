// src/app/x-rated/how-ordering-works/page.tsx
//
// Owner-directive 2026-12-05 · Order-Enquiry Model + Navigation
// Doctrine · fourth drawer link. Static content page explaining
// the enquiry → confirm → deposit → shipping handover flow.
//
// 2026-12-05 REVISION · owner-authored copy supersedes the earlier
// draft:
//   - Step 2 now names what we confirm (availability, pricing,
//     production requirements, shipping arrangements).
//   - Step 3 absorbs the "typical estimates, not guaranteed" lead-
//     time wording inline · the standalone yellow callout is removed.
//   - Step 4 moves to 70/30 (was 50/50) with bullet leaders, adds
//     the "production or stock allocation will not proceed until
//     the deposit has cleared" + cancellation clauses.
//   - New Step 5 · "Shipping and freight arrangements" · customer
//     nominates the forwarder and pays freight/duties unless agreed
//     otherwise.
//   - The standalone "Payment terms" card at the bottom is removed
//     (its content is now inside Step 4).
//   - Closer tagline + brand sign-off unchanged.
// Copy is owner-authored and must not be reworded without a
// doctrine update.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";

export const dynamic = "force-dynamic";

/** A step is a sequence of blocks · paragraphs or bullet lists.
 *  Lists optionally carry a bold "lead" phrase on each item (used
 *  by the payment-terms step to bold "70% deposit" / "30% balance"). */
type Block =
  | { readonly kind: "p"; readonly text: string }
  | {
      readonly kind: "ul";
      readonly items: ReadonlyArray<{
        readonly lead?: string;
        readonly text: string;
      }>;
    };

interface Step {
  readonly n: number;
  readonly title: string;
  readonly blocks: ReadonlyArray<Block>;
}

const STEPS: ReadonlyArray<Step> = [
  {
    n: 1,
    title: "Choose your products",
    blocks: [
      {
        kind: "p",
        text: "Browse our catalogue and add the products you're interested in to your order enquiry.",
      },
      {
        kind: "p",
        text: "Select the quantities you would like for each product. You can start with a small order or submit a much larger one.",
      },
      {
        kind: "p",
        text: "There is no need to commit to large quantities before you understand your market.",
      },
    ],
  },
  {
    n: 2,
    title: "Submit your order enquiry",
    blocks: [
      {
        kind: "p",
        text: "Once you've selected your products and quantities, send us your enquiry with your contact and business details.",
      },
      {
        kind: "p",
        text: "We'll review your selection and contact you to confirm availability, pricing, production requirements and shipping arrangements.",
      },
    ],
  },
  {
    n: 3,
    title: "We confirm availability and lead time",
    blocks: [
      {
        kind: "p",
        text: "If your selected products are in stock, we'll confirm availability.",
      },
      {
        kind: "p",
        text: "If products need to be manufactured or replenished, we'll confirm the expected production lead time before you proceed.",
      },
      {
        kind: "p",
        text: "Typical estimates are 3–4 weeks during off-peak periods and approximately 2 months during peak periods. Your actual lead time will be confirmed with your order.",
      },
    ],
  },
  {
    n: 4,
    title: "Payment arrangements",
    blocks: [
      {
        kind: "p",
        text: "Once X-Rated has confirmed and accepted your order, the following payment terms apply:",
      },
      {
        kind: "ul",
        items: [
          {
            lead: "70% deposit",
            text: "payable to confirm the order and begin production or stock preparation.",
          },
          {
            lead: "30% balance",
            text: "payable when the goods are ready and before dispatch.",
          },
        ],
      },
      {
        kind: "p",
        text: "Production or stock allocation will not proceed until the deposit has cleared. Goods will not be released for dispatch until the full balance has been received.",
      },
      {
        kind: "p",
        text: "Any cancellation and associated costs will be handled in accordance with the agreed order terms.",
      },
    ],
  },
  {
    n: 5,
    title: "Shipping and freight arrangements",
    blocks: [
      {
        kind: "p",
        text: "Before dispatch, customers must nominate and confirm their shipping agent or freight forwarder.",
      },
      {
        kind: "p",
        text: "Please provide the shipping company's name, contact details and agreed destination or collection arrangements.",
      },
      {
        kind: "p",
        text: "The customer is responsible for arranging and paying the freight and any applicable import duties, customs charges or destination costs, unless otherwise agreed in writing.",
      },
      {
        kind: "p",
        text: "X-Rated will coordinate the agreed handover once the goods are ready, the full balance has cleared and the shipping arrangements have been confirmed.",
      },
    ],
  },
  {
    n: 6,
    title: "Build your product range",
    blocks: [
      {
        kind: "p",
        text: "You don't have to get everything right on your first order.",
      },
      {
        kind: "p",
        text: "Start with the products you believe your customers need. See how they perform in your market, learn what sells and build your next order around that experience.",
      },
      {
        kind: "p",
        text: "Our aim is to help you develop a reliable product range over time, with an ordering approach that can grow alongside your business.",
      },
    ],
  },
];

function StepBlocks({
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
                lineHeight: 1.5,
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

export default function XRatedHowOrderingWorksPage(): React.JSX.Element {
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "How Ordering Works" },
      ]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="home"
    >
      <article
        data-nex-xrated-how-ordering-works-root
        style={{ display: "flex", flexDirection: "column", gap: 20 }}
      >
        {/* Intro · "foundation" metaphor, friendly welcome. */}
        <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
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
            Start with what you need. Grow as your business grows.
          </h1>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            At X-Rated, we believe in building business the right way. Like
            building a house, a strong foundation takes time, but it gives
            you something solid to build on.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            You don't need to place a huge order to get started. Whether
            you're interested in 5 products or 500, we want to help you
            build the right product range for your market.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            If you're unsure which products will sell best, start with the
            products that interest you. Test the demand, understand your
            customers and expand your range as your business grows.
          </p>
        </header>

        {/* Six numbered steps. Each step is a numbered rondel + title
            + prose paragraphs / bullet lists. Cream card background,
            orange accent rondel so the step numbering reads clearly. */}
        <section
          data-nex-xrated-how-ordering-works-steps
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          {STEPS.map((step) => (
            <div
              key={step.n}
              data-nex-xrated-how-ordering-works-step
              data-step={step.n}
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
                {step.n}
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
                  {step.title}
                </h2>
                <StepBlocks blocks={step.blocks} />
              </div>
            </div>
          ))}
        </section>

        {/* Closer · owner-sealed tagline. */}
        <footer
          data-nex-xrated-how-ordering-works-closer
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
            Start with what you need today. Build towards what your market
            needs tomorrow.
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
