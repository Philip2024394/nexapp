"use client";

// src/components/nex-native/hq/quality-gate-ribbon.tsx
//
// Owner directive 2026-12-02 Cycle 3 + Cycle 4 · HQ product-card
// quality-gate ribbon. Cycle 4 restyles the ribbon in premium dark
// charcoal so it visually matches the surrounding product card. No
// behavioural change · still display-only, still shows the sealed
// disclaimer that PASS does NOT promote a product to QUALITY APPROVED.
//
// Shows the machine-readable assessment for an X-Rated product:
//   · Current category tag (admin-set, stored at spec.__xrated_category)
//   · PASS / MISSING / INVALID / REQUIRES REVIEW counts
//   · Expandable detail list · one row per rule
//   · A "Set category" control when no tag is stored
//
// The ribbon is DISPLAY-ONLY. Owner directive: showing PASS must not
// automatically promote a product to QUALITY APPROVED. Category rules
// are awaiting owner review — the ribbon surfaces an explicit
// "Informational only" disclaimer so no HQ admin mistakes an auto-pass
// for formal approval.

import * as React from "react";
import { assessCategory } from "@/lib/nex-native/xrated-quality-gates/assess";
import { ALL_CATEGORY_KEYS, QUALITY_GATES } from "@/lib/nex-native/xrated-quality-gates/rules";
import type {
  CategoryAssessment,
  RuleOutcome,
  XratedCategoryKey,
} from "@/lib/nex-native/xrated-quality-gates/types";
import { setXratedCategoryAction } from "@/app/nex-native/hq/_actions/set-xrated-category";
import { HQ } from "./hq-palette";

const STATUS_STYLE: Record<
  RuleOutcome["status"],
  { bg: string; fg: string; border: string; label: string; priority: number }
> = {
  pass: {
    bg: HQ.passBg,
    fg: HQ.passFg,
    border: HQ.passBorder,
    label: "PASS",
    priority: 0,
  },
  requires_review: {
    bg: HQ.reviewBg,
    fg: HQ.reviewFg,
    border: HQ.reviewBorder,
    label: "REQUIRES REVIEW",
    priority: 1,
  },
  missing: {
    bg: HQ.missingBg,
    fg: HQ.missingFg,
    border: HQ.missingBorder,
    label: "MISSING",
    priority: 2,
  },
  invalid: {
    bg: HQ.invalidBg,
    fg: HQ.invalidFg,
    border: HQ.invalidBorder,
    label: "INVALID",
    priority: 3,
  },
};

export interface QualityGateRibbonProps {
  readonly productId: string;
  readonly spec: Record<string, unknown> | null;
  readonly category: XratedCategoryKey | null;
  readonly revalidatePath: string;
}

interface Counts {
  readonly pass: number;
  readonly requiresReview: number;
  readonly missing: number;
  readonly invalid: number;
}

function countOutcomes(assessment: CategoryAssessment): Counts {
  let pass = 0;
  let requiresReview = 0;
  let missing = 0;
  let invalid = 0;
  for (const o of assessment.outcomes) {
    if (o.status === "pass") pass += 1;
    else if (o.status === "requires_review") requiresReview += 1;
    else if (o.status === "missing") missing += 1;
    else if (o.status === "invalid") invalid += 1;
  }
  return { pass, requiresReview, missing, invalid };
}

export function QualityGateRibbon({
  productId,
  spec,
  category,
  revalidatePath,
}: QualityGateRibbonProps): React.JSX.Element {
  const [expanded, setExpanded] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Owner directive · a product without an admin-set category must NOT
  // be auto-assessed against the wrong rule table. The ribbon shows a
  // "Set category" dropdown in that case, nothing else.
  if (category === null) {
    return (
      <div
        data-nex-hq-quality-gate-ribbon
        data-nex-hq-quality-gate-unset="1"
        style={{
          marginTop: 6,
          padding: "8px 12px",
          borderRadius: 8,
          border: `1px dashed ${HQ.borderStrong}`,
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
            color: HQ.accent,
          }}
        >
          Quality gate · category unset
        </span>
        <label
          htmlFor={`qg-set-cat-${productId}`}
          style={{ color: HQ.inkDim, fontSize: 11 }}
        >
          Pick the rule table that applies to this product:
        </label>
        <select
          id={`qg-set-cat-${productId}`}
          data-nex-hq-quality-gate-set-category
          disabled={saving}
          defaultValue=""
          onChange={async (ev) => {
            const next = ev.currentTarget.value as XratedCategoryKey | "";
            if (next === "") return;
            setSaving(true);
            setError(null);
            const result = await setXratedCategoryAction({
              productId,
              category: next,
              revalidatePath,
            });
            setSaving(false);
            if (!result.ok) {
              setError(result.error);
            }
          }}
          style={{
            padding: "4px 10px",
            borderRadius: 6,
            border: `1px solid ${HQ.borderStrong}`,
            background: HQ.bgInput,
            color: HQ.inkPrimary,
            fontSize: 11,
            fontFamily: "inherit",
            cursor: saving ? "wait" : "pointer",
          }}
        >
          <option value="" disabled>
            Select category…
          </option>
          {ALL_CATEGORY_KEYS.map((k) => (
            <option key={k} value={k}>
              {QUALITY_GATES[k].displayName}
            </option>
          ))}
        </select>
        {saving ? (
          <span style={{ color: HQ.inkDim, fontSize: 10 }}>Saving…</span>
        ) : null}
        {error ? (
          <span
            data-nex-hq-quality-gate-error
            style={{ color: HQ.missingFg, fontSize: 10 }}
          >
            Error: {error}
          </span>
        ) : null}
      </div>
    );
  }

  const assessment = assessCategory(category, spec);
  const counts = countOutcomes(assessment);
  const gate = QUALITY_GATES[category];
  const overallBlocking = assessment.blockingRuleIds.length > 0;

  return (
    <div
      data-nex-hq-quality-gate-ribbon
      data-nex-hq-quality-gate-category={category}
      data-nex-hq-quality-gate-blocking={overallBlocking ? "1" : "0"}
      style={{
        marginTop: 6,
        padding: "8px 12px",
        borderRadius: 8,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontSize: 11,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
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
          Quality gate · {gate.displayName}
        </span>
        <CountPill label="PASS" value={counts.pass} status="pass" />
        <CountPill
          label="REQUIRES REVIEW"
          value={counts.requiresReview}
          status="requires_review"
        />
        <CountPill label="MISSING" value={counts.missing} status="missing" />
        <CountPill label="INVALID" value={counts.invalid} status="invalid" />
        <button
          type="button"
          data-nex-hq-quality-gate-toggle
          onClick={() => setExpanded((v) => !v)}
          style={{
            marginLeft: "auto",
            padding: "3px 12px",
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            background: HQ.accentSoftBg,
            color: HQ.accent,
            border: `1px solid ${HQ.accentSoftBorder}`,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          {expanded ? "Hide detail" : "Show detail"}
        </button>
      </div>

      {expanded ? (
        <ul
          data-nex-hq-quality-gate-detail
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          {assessment.outcomes.map((o) => {
            const rule = gate.rules.find((r) => r.id === o.ruleId);
            if (rule === undefined) return null;
            const style = STATUS_STYLE[o.status];
            const reason =
              o.status === "pass" ? "" : (o as { reason?: string }).reason ?? "";
            return (
              <li
                key={o.ruleId}
                data-nex-hq-quality-gate-rule={o.ruleId}
                data-nex-hq-quality-gate-rule-status={o.status}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "3px 8px",
                  borderRadius: 6,
                  border: `1px solid ${style.border}`,
                  background: style.bg,
                }}
              >
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: style.fg,
                    minWidth: 110,
                  }}
                >
                  {style.label}
                </span>
                <span style={{ color: HQ.inkPrimary, fontSize: 11 }}>
                  {rule.humanLabel}
                </span>
                {reason ? (
                  <span
                    style={{
                      color: HQ.inkDim,
                      fontSize: 10.5,
                      marginLeft: "auto",
                    }}
                  >
                    {reason}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <div
        data-nex-hq-quality-gate-disclaimer
        style={{
          fontSize: 9.5,
          color: HQ.inkMuted,
          borderTop: `1px dashed ${HQ.borderSoft}`,
          paddingTop: 4,
        }}
      >
        Informational only. Category rules are awaiting owner review —
        showing PASS does NOT promote this product to QUALITY APPROVED.
        Physical sample checks and trademark reviews remain gated on
        explicit admin sign-off recorded under{" "}
        <code
          style={{
            fontFamily: "ui-monospace, Menlo, monospace",
            fontSize: 9.5,
            color: HQ.inkDim,
          }}
        >
          spec.__quality_evidence.*
        </code>
        .
      </div>
    </div>
  );
}

function CountPill({
  label,
  value,
  status,
}: {
  label: string;
  value: number;
  status: RuleOutcome["status"];
}): React.JSX.Element {
  const s = STATUS_STYLE[status];
  return (
    <span
      data-nex-hq-quality-gate-count={status}
      data-nex-hq-quality-gate-count-value={value}
      style={{
        padding: "2px 7px",
        borderRadius: 999,
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: "0.08em",
        background: s.bg,
        color: s.fg,
        border: `1px solid ${s.border}`,
      }}
      title={`${label}: ${value}`}
    >
      {label} · {value}
    </span>
  );
}
