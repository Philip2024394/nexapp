// src/app/x-rated/all-products/_search-client.tsx
//
// Owner directive 2026-12-05 (revision) · replace the horizontal
// category jump-to pill nav with a single search input. The input
// filters the live products client-side by product name, keeping
// the grouped-by-category rendering intact.

"use client";

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { XRatedProductGrid } from "@/components/nex-native/x-rated-public/XRatedProductCard";
import type { NexProductRow } from "@/lib/nex-native/types";

interface Section {
  readonly id: string;
  readonly name: string;
  readonly leadProducts: ReadonlyArray<NexProductRow>;
}

function sortAlpha(a: NexProductRow, b: NexProductRow): number {
  const an = (a.name ?? "").trim().toLowerCase();
  const bn = (b.name ?? "").trim().toLowerCase();
  if (!an && !bn) return 0;
  if (!an) return 1;
  if (!bn) return -1;
  return an.localeCompare(bn);
}

export function XRatedAllProductsSearch({
  sections,
}: {
  readonly sections: ReadonlyArray<Section>;
}): React.JSX.Element {
  const [query, setQuery] = React.useState("");
  const q = query.trim().toLowerCase();

  const visibleSections = React.useMemo(() => {
    if (!q) {
      return sections.map((s) => ({
        ...s,
        filtered: [...s.leadProducts].sort(sortAlpha),
      }));
    }
    return sections
      .map((s) => ({
        ...s,
        filtered: s.leadProducts
          .filter((p) => (p.name ?? "").toLowerCase().includes(q))
          .sort(sortAlpha),
      }))
      .filter((s) => s.filtered.length > 0);
  }, [sections, q]);

  const totalVisible = visibleSections.reduce(
    (n, s) => n + s.filtered.length,
    0,
  );

  return (
    <>
      <label
        htmlFor="xrated-all-products-search"
        data-nex-xrated-all-products-search
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          margin: "0 0 14px",
          padding: "10px 12px",
          borderRadius: 999,
          background: XRATED.bgCard,
          border: `1px solid ${XRATED.border}`,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            fontSize: 14,
            color: XRATED.inkDim,
            fontWeight: 900,
          }}
        >
          ⌕
        </span>
        <input
          id="xrated-all-products-search"
          type="search"
          inputMode="search"
          placeholder="Search products…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{
            flex: 1,
            border: "none",
            outline: "none",
            background: "transparent",
            color: XRATED.inkPrimary,
            fontSize: 14,
            minWidth: 0,
          }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            style={{
              border: "none",
              background: "transparent",
              color: XRATED.inkDim,
              fontSize: 14,
              fontWeight: 900,
              cursor: "pointer",
              padding: "2px 6px",
            }}
          >
            ×
          </button>
        ) : null}
      </label>

      {q ? (
        <p
          style={{
            margin: "0 0 10px",
            color: XRATED.inkDim,
            fontSize: 12.5,
          }}
        >
          {totalVisible === 0
            ? `No products match "${query}".`
            : `${totalVisible} match${totalVisible === 1 ? "" : "es"} for "${query}"`}
        </p>
      ) : null}

      {visibleSections.length === 0 ? null : (
        visibleSections.map((s) => (
          <section
            key={s.id}
            data-nex-xrated-all-products-group
            style={{ marginBottom: 28 }}
          >
            <header
              style={{
                margin: "14px 0 10px",
                paddingBottom: 6,
                borderBottom: `1px solid ${XRATED.border}`,
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.01em",
                  color: XRATED.inkPrimary,
                }}
              >
                {s.name}
              </h2>
            </header>
            <XRatedProductGrid products={s.filtered} />
          </section>
        ))
      )}
    </>
  );
}
