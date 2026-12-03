"use client";

// src/lib/nex-native/catalogue/product-specification-sheet.tsx
//
// Owner directive 2026-11-30 · the specs block under each product's
// "Full Description" dropdown must render as a professional, premium
// product specification sheet — NOT as chat bubbles, NOT inside the
// actual messaging chat. This file is the single reusable renderer
// used across NEX Shop so every product-detail page, every category
// and every merchant storefront shows specs in one consistent style.
//
// Shape of an entry (SpecEntry) mirrors the existing shape used on
// the product-detail client · a label plus a scalar string value OR
// an array of strings for multi-value specs (materials, colours,
// certifications, bullet lists supplied by the seller).
//
// Grouping · entries are bucketed into logical sections. Callers can
// supply their own classifier; by default the component uses a
// built-in label → group mapping that covers the labels generated
// by `extractSpecEntries` on the product-detail page. Unclassified
// labels fall into a "Details" bucket so no entry is ever lost.
//
// Responsive · two-column (label / value) grid at normal widths;
// stacks to one column below 380 px so values keep breathing room
// on narrow phones. Values use `overflow-wrap: anywhere` so long
// unbroken strings (SKUs, URLs, HS codes) never push the row.
//
// Reusability · the component is a pure render of `entries`. It
// owns NO data fetching, NO expansion state, NO scroll behaviour.
// A caller that wants the sheet to scroll into view on open passes
// `scrollRef` and calls `.scrollIntoView()` on its own schedule —
// same contract the previous inline `<dl>` had.

import * as React from "react";

export type ProductSpecificationEntry = {
  /** Human label. Used as the row's left column. */
  readonly label: string;
  /** Scalar value renders as one line. Array value renders as a
   *  bulleted list inside the right column. Empty strings are the
   *  caller's responsibility to filter upstream. */
  readonly value: string | readonly string[];
  /** Optional override of the auto-assigned group. If present the
   *  classifier is skipped for this entry and it lands directly in
   *  this named group. */
  readonly group?: string;
};

// ---- Palette ---------------------------------------------------------
// Matches the product-detail page palette (INK / INK_DIM) so the sheet
// reads as part of the same product surface. Not themed per shop —
// specs are a utility surface, not a brand surface.
const INK = "#1A1F2B";
const INK_DIM = "#5F6773";
const PAPER = "#FFFFFF";
const HAIR = "rgba(15, 23, 42, 0.09)";
const HAIR_SOFT = "rgba(15, 23, 42, 0.05)";
const ZEBRA = "rgba(15, 23, 42, 0.028)";
const TITLE_BG = "rgba(15, 23, 42, 0.045)";
const GROUP_BG = "rgba(15, 23, 42, 0.015)";
const GROUP_HEAD_COLOR = "rgba(15, 23, 42, 0.55)";

// ---- Default classifier ---------------------------------------------
// Labels here mirror those produced by `UNIVERSAL_LABELS` and the
// "Item Ref #" / "Dispatch time" / "Sample request" rows prepended
// by the product-detail page. Any label not listed falls into
// FALLBACK_GROUP ("Details") so freeform seller-supplied additional.*
// entries still render tidily.
const DEFAULT_GROUP_FOR_LABEL: Readonly<Record<string, string>> = {
  "Item Ref #": "Identification",
  Availability: "Identification",
  Condition: "Identification",
  Origin: "Identification",
  Brand: "Identification",
  Model: "Identification",
  Authenticity: "Identification",
  "Year produced": "Identification",

  Materials: "Build",
  Dimensions: "Build",
  Weight: "Build",
  Included: "Build",

  Certifications: "Compliance & care",
  Warranty: "Compliance & care",
  "Age rating": "Compliance & care",
  "Age range": "Compliance & care",
  "Care instructions": "Compliance & care",

  Duration: "Service",
  "Service location": "Service",
  "Advance booking": "Service",

  "Dispatch time": "Fulfilment",
  "Sample request": "Fulfilment",
};

const DEFAULT_GROUP_ORDER: readonly string[] = [
  "Identification",
  "Build",
  "Compliance & care",
  "Service",
  "Fulfilment",
  "Details",
];

const FALLBACK_GROUP = "Details";

// ---- Component -------------------------------------------------------

export type ProductSpecificationSheetProps = {
  readonly entries: readonly ProductSpecificationEntry[];
  /** Header shown above the first group. Pass "" to hide. Default
   *  "Specifications". */
  readonly title?: string;
  /** Override the default label → group classifier. Return `undefined`
   *  to defer to the default. */
  readonly groupClassifier?: (label: string) => string | undefined;
  /** Order in which groups are rendered. Unlisted groups follow in
   *  insertion order after listed ones. */
  readonly groupOrder?: readonly string[];
  /** Attached to the outer `<section>` so callers can scroll the
   *  sheet into view (e.g. after an expand toggle). */
  readonly scrollRef?: React.Ref<HTMLElement>;
  /** Additional inline style on the outer container. */
  readonly style?: React.CSSProperties;
  /** Additional className on the outer container. */
  readonly className?: string;
};

export function ProductSpecificationSheet({
  entries,
  title = "Specifications",
  groupClassifier,
  groupOrder = DEFAULT_GROUP_ORDER,
  scrollRef,
  style,
  className,
}: ProductSpecificationSheetProps): React.ReactElement | null {
  // Compute groups. useMemo must be called unconditionally; return
  // `null` after the hook if the result is empty so React's rules
  // of hooks are satisfied regardless of input.
  const groups = React.useMemo(() => {
    if (!entries || entries.length === 0) {
      return [] as ReadonlyArray<{
        readonly name: string;
        readonly rows: readonly ProductSpecificationEntry[];
      }>;
    }
    const classify = (entry: ProductSpecificationEntry): string => {
      if (entry.group) return entry.group;
      const override = groupClassifier?.(entry.label);
      if (override) return override;
      return DEFAULT_GROUP_FOR_LABEL[entry.label] ?? FALLBACK_GROUP;
    };

    const buckets = new Map<string, ProductSpecificationEntry[]>();
    for (const entry of entries) {
      const name = classify(entry);
      let arr = buckets.get(name);
      if (!arr) {
        arr = [];
        buckets.set(name, arr);
      }
      arr.push(entry);
    }

    // Declared groups first (in declared order), then any undeclared
    // groups in their first-seen order so freeform categories still
    // render deterministically.
    const seen = new Set<string>();
    const ordered: Array<{
      readonly name: string;
      readonly rows: readonly ProductSpecificationEntry[];
    }> = [];
    for (const name of groupOrder) {
      const rows = buckets.get(name);
      if (rows && rows.length > 0) {
        ordered.push({ name, rows });
        seen.add(name);
      }
    }
    for (const [name, rows] of buckets) {
      if (seen.has(name)) continue;
      ordered.push({ name, rows });
    }
    return ordered;
  }, [entries, groupClassifier, groupOrder]);

  if (groups.length === 0) return null;

  const hasMultipleGroups = groups.length > 1;
  const resolvedTitle = title && title.trim().length > 0 ? title : null;

  return (
    <section
      ref={scrollRef}
      data-nex-spec-sheet
      className={className}
      aria-label={resolvedTitle ?? "Specifications"}
      style={{
        background: PAPER,
        border: `1px solid ${HAIR}`,
        borderRadius: 14,
        overflow: "hidden",
        margin: "12px 0 0",
        scrollMarginTop: 16,
        ...style,
      }}
    >
      {/* Local responsive rules · grid collapses to single column on
          narrow mobile. Scoped with a data attribute so these rules
          never leak into any other product-page element. */}
      <style>{`
        [data-nex-spec-sheet] [data-nex-spec-row] {
          display: grid;
          grid-template-columns: minmax(110px, 38%) 1fr;
          column-gap: 16px;
          padding: 10px 14px;
          align-items: baseline;
        }
        @media (max-width: 380px) {
          [data-nex-spec-sheet] [data-nex-spec-row] {
            grid-template-columns: 1fr;
            row-gap: 4px;
            padding: 10px 14px 12px;
          }
        }
      `}</style>

      {resolvedTitle ? (
        <div
          data-nex-spec-title
          style={{
            padding: "12px 14px",
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: INK,
            background: TITLE_BG,
            borderBottom: `1px solid ${HAIR}`,
          }}
        >
          {resolvedTitle}
        </div>
      ) : null}

      {groups.map((group, gi) => (
        <div
          key={group.name}
          data-nex-spec-group
          data-nex-spec-group-name={group.name}
          style={{
            borderTop:
              gi > 0 || resolvedTitle ? "none" : `0px solid transparent`,
          }}
        >
          {hasMultipleGroups ? (
            <div
              data-nex-spec-group-heading
              style={{
                padding: "10px 14px 6px",
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: GROUP_HEAD_COLOR,
                background: GROUP_BG,
                borderTop: gi === 0 ? "none" : `1px solid ${HAIR}`,
              }}
            >
              {group.name}
            </div>
          ) : null}
          {group.rows.map((entry, ri) => {
            const isArr = Array.isArray(entry.value);
            const zebra = ri % 2 === 1;
            return (
              <div
                key={`${group.name}:${entry.label}`}
                data-nex-spec-row
                style={{
                  background: zebra ? ZEBRA : "transparent",
                  borderTop:
                    ri === 0 ? "none" : `1px solid ${HAIR_SOFT}`,
                }}
              >
                <div
                  data-nex-spec-label
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                    color: INK,
                    overflowWrap: "anywhere",
                  }}
                >
                  {entry.label}
                </div>
                <div
                  data-nex-spec-value
                  style={{
                    fontSize: 13,
                    fontWeight: 400,
                    color: INK,
                    lineHeight: 1.5,
                    overflowWrap: "anywhere",
                    minWidth: 0,
                  }}
                >
                  {isArr ? (
                    <ul
                      style={{
                        margin: 0,
                        padding: 0,
                        listStyle: "none",
                        display: "grid",
                        rowGap: 3,
                      }}
                    >
                      {(entry.value as readonly string[]).map((item) => (
                        <li
                          key={item}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "10px 1fr",
                            columnGap: 8,
                            alignItems: "baseline",
                          }}
                        >
                          <span
                            aria-hidden
                            style={{
                              display: "inline-block",
                              width: 4,
                              height: 4,
                              borderRadius: 999,
                              background: INK_DIM,
                              marginTop: 6,
                            }}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span>{entry.value as string}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}
