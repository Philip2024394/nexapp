"use client";

// src/components/nex-native/hq/category-move-dropdown.tsx
//
// Owner directive 2026-12-02 · Cycle 6+ Phase E · HQ-admin category
// move dropdown. Lists the shop's `nex_product_section`s and calls
// `moveProductSectionAction` on change.
//
// Preserves DB id + research + specs + landed cost by invariant:
//   The server action's UPDATE payload contains EXACTLY one key
//   (`section_id`). Price_pence, status, approval_status, spec and
//   every other column are deliberately omitted.
//   See src/app/nex-native/hq/_actions/__tests__/move-product-section.test.ts
//
// Must be rendered inside an HQ-gated surface · the server action
// itself re-checks the HQ admin gate so a stray client import cannot
// bypass authorisation.

import * as React from "react";
import { moveProductSectionAction } from "@/app/nex-native/hq/_actions/move-product-section";
import { HQ } from "./hq-palette";

export interface CategoryMoveDropdownProps {
  readonly productId: string;
  readonly currentSectionId: string | null;
  readonly sectionOptions: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  readonly revalidatePath: string;
}

const UNASSIGNED_VALUE = "__unassigned__";

export function CategoryMoveDropdown({
  productId,
  currentSectionId,
  sectionOptions,
  revalidatePath,
}: CategoryMoveDropdownProps): React.JSX.Element | null {
  const [status, setStatus] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<string>(
    currentSectionId ?? UNASSIGNED_VALUE,
  );

  // No sections → nothing to choose. Hide rather than render an empty
  // dropdown that would mislead the admin into thinking something is
  // configurable here.
  if (sectionOptions.length === 0) return null;

  async function onChange(
    e: React.ChangeEvent<HTMLSelectElement>,
  ): Promise<void> {
    const next = e.target.value;
    setSelected(next);
    setStatus("saving");
    setErrorMessage(null);
    const toSectionId = next === UNASSIGNED_VALUE ? null : next;
    try {
      const result = await moveProductSectionAction({
        productId,
        toSectionId,
        revalidatePath,
      });
      if (result.ok) {
        setStatus("saved");
      } else {
        setStatus("error");
        setErrorMessage(result.error);
        // Roll back the control to the previous selection so the admin
        // sees exactly what the server has, not an optimistic lie.
        setSelected(currentSectionId ?? UNASSIGNED_VALUE);
      }
    } catch {
      setStatus("error");
      setErrorMessage("network-error");
      setSelected(currentSectionId ?? UNASSIGNED_VALUE);
    }
  }

  return (
    <div
      data-nex-hq-category-move
      data-nex-hq-category-move-status={status}
      style={{
        padding: "6px 10px",
        borderRadius: 8,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        fontSize: 11,
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: HQ.inkDim,
        }}
      >
        Category
      </span>
      <select
        aria-label="Move product to category"
        data-nex-hq-category-move-select
        value={selected}
        onChange={onChange}
        disabled={status === "saving"}
        style={{
          padding: "4px 8px",
          borderRadius: 6,
          border: `1px solid ${HQ.borderStrong}`,
          background: HQ.bgInput,
          color: HQ.inkPrimary,
          fontSize: 12,
          fontFamily: "inherit",
          cursor: status === "saving" ? "wait" : "pointer",
          minWidth: 160,
        }}
      >
        <option value={UNASSIGNED_VALUE}>— Unassigned —</option>
        {sectionOptions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {status === "saving" ? (
        <span
          data-nex-hq-category-move-indicator="saving"
          style={{ color: HQ.inkDim }}
        >
          Moving…
        </span>
      ) : null}
      {status === "saved" ? (
        <span
          data-nex-hq-category-move-indicator="saved"
          style={{ color: HQ.passFg, fontWeight: 700 }}
        >
          ✓ Moved
        </span>
      ) : null}
      {status === "error" ? (
        <span
          data-nex-hq-category-move-indicator="error"
          data-nex-hq-category-move-error={errorMessage ?? "unknown"}
          style={{ color: HQ.missingFg, fontWeight: 700 }}
        >
          Move failed · {errorMessage ?? "unknown"}
        </span>
      ) : null}
    </div>
  );
}
