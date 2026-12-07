// src/app/nex-native/hq/contact-register/_batch-copy.tsx
//
// Owner directive 2026-12-08 · "the email list must allow me select a
// country and only copy the email batches like i would enter into
// email for sending out bulk emails ... founder must copy and paste
// to email in gmail and be able to just press send".
//
// Client-side batch-copy tool. The server component on this folder
// ships ALL filtered emails (not just the 200 displayed rows) into
// this component; the component slices into batches sized for Gmail
// recipient caps and offers one-click copy per batch.
//
// Separator choice:
//   - Gmail accepts comma OR semicolon OR newline in To/CC/BCC fields
//   - whitespace alone is NOT accepted by Gmail; a space-only button
//     is provided for owner's "some clients need space" workflow
//
// Gmail recipient caps (owner's "just press send" workflow):
//   - gmail.com free account: 100 recipients per message
//   - Google Workspace: 500 recipients per message / 2000 per day
//   - Workspace with SMTP relay: higher
// Default batch = 500 (Workspace); 100 and 50 also offered.
//
// Compliance notice:
//   - This UI does NOT bypass the marketing-eligibility gate; it ONLY
//     renders raw addresses that already live in the register
//   - A visible notice reminds the operator that every row is
//     marketing_eligibility='not_eligible_pending_review' and that
//     sending must be done under a documented lawful basis
//   - The copy action is a client-side navigator.clipboard.writeText
//     call; nothing is sent, nothing is logged, no server mutation

"use client";

import { useMemo, useState } from "react";

const INK = "#F2F5F8";
const INK_DIM = "#B5C3D6";
const INK_MUTED = "#7D9BC0";
const ACCENT = "#16D66B";
const WARN = "#F6B01E";
const DANGER = "#FF6060";
const BORDER = "rgba(22,214,107,0.18)";
const SURFACE = "#071A12";
const WARN_SURFACE = "rgba(246,176,30,0.08)";

type Separator = "comma" | "comma_space" | "semicolon" | "newline" | "space";

const SEP_CHAR: Record<Separator, string> = {
  comma: ",",
  comma_space: ", ",
  semicolon: "; ",
  newline: "\n",
  space: " ",
};

const SEP_LABEL: Record<Separator, string> = {
  comma_space: "Comma + space ,␣ (Gmail default)",
  comma: "Comma , (tight)",
  semicolon: "Semicolon ; (Outlook / some clients)",
  newline: "One per line (BCC paste)",
  space: "Space only (legacy clients)",
};

const BATCH_SIZES = [50, 100, 250, 500, 1000] as const;

export function BatchCopyTool({
  emails,
  filterSummary,
}: {
  readonly emails: ReadonlyArray<string>;
  readonly filterSummary: string;
}): React.JSX.Element {
  const [sep, setSep] = useState<Separator>("comma_space");
  const [batchSize, setBatchSize] = useState<number>(500);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const batches = useMemo(() => {
    const out: string[][] = [];
    for (let i = 0; i < emails.length; i += batchSize) {
      out.push(emails.slice(i, i + batchSize));
    }
    return out;
  }, [emails, batchSize]);

  async function copyBatch(batch: ReadonlyArray<string>, idx: number): Promise<void> {
    try {
      const text = batch.join(SEP_CHAR[sep]);
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 2500);
    } catch {
      // Clipboard permission denied — fall back to inline selection
      const ta = document.getElementById(`batch-ta-${idx}`) as HTMLTextAreaElement | null;
      if (ta) {
        ta.select();
        try { document.execCommand("copy"); } catch {}
      }
    }
  }

  return (
    <section
      aria-label="Batch copy for bulk email paste"
      style={{
        background: SURFACE,
        border: `1px solid ${BORDER}`,
        borderRadius: 14,
        padding: "14px 16px",
        marginBottom: 18,
      }}
    >
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
        <div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 800,
              color: INK_MUTED,
              textTransform: "uppercase",
              letterSpacing: "0.14em",
            }}
          >
            Batch copy · paste directly to Gmail
          </div>
          <div style={{ fontSize: 13, color: INK, marginTop: 4 }}>
            <b style={{ color: ACCENT }}>{emails.length.toLocaleString("en-GB")}</b>
            {" "}addresses · {filterSummary}
          </div>
        </div>
      </header>

      {/* Compliance reminder — intentionally not a blocker, just a visible note */}
      <div
        role="note"
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          background: WARN_SURFACE,
          border: `1px solid ${WARN}44`,
          color: INK_DIM,
          fontSize: 12,
          lineHeight: 1.55,
          marginBottom: 12,
        }}
      >
        <b style={{ color: INK }}>Lawful-basis reminder.</b>
        {" "}Every row in the register carries
        {" "}<code style={{ color: WARN }}>marketing_eligibility = not_eligible_pending_review</code>.
        {" "}Copying the list here does <b>not</b> record consent or a
        lawful basis. The founder decides what to do with the batch
        in their mail client &mdash; UK PECR / EU GDPR / CAN-SPAM /
        CASL / Spam Act obligations still apply per recipient
        jurisdiction.
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: 10,
          alignItems: "end",
          marginBottom: 12,
        }}
      >
        <Field label="Separator">
          <select
            value={sep}
            onChange={(e) => setSep(e.target.value as Separator)}
            style={inputStyle()}
          >
            {(Object.keys(SEP_LABEL) as ReadonlyArray<Separator>).map((k) => (
              <option key={k} value={k}>{SEP_LABEL[k]}</option>
            ))}
          </select>
        </Field>
        <Field label="Batch size">
          <select
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
            style={inputStyle()}
          >
            {BATCH_SIZES.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("en-GB")}
                {n === 100 ? " · Gmail free cap" : ""}
                {n === 500 ? " · Workspace cap" : ""}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {emails.length === 0 ? (
        <div style={{ color: INK_DIM, padding: 20, textAlign: "center", fontSize: 13 }}>
          No addresses match the current filter.
        </div>
      ) : (
        <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
          {batches.map((batch, idx) => {
            const text = batch.join(SEP_CHAR[sep]);
            const isCopied = copiedIdx === idx;
            return (
              <li
                key={idx}
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "#0B2316",
                  border: `1px solid ${BORDER}`,
                }}
              >
                <header
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ fontSize: 12, color: INK }}>
                    <b>Batch {idx + 1}</b>
                    <span style={{ color: INK_MUTED, marginLeft: 8, fontSize: 11 }}>
                      {batch.length.toLocaleString("en-GB")} addresses ·{" "}
                      rows {idx * batchSize + 1}&ndash;{idx * batchSize + batch.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyBatch(batch, idx)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 8,
                      border: `1px solid ${isCopied ? ACCENT : BORDER}`,
                      background: isCopied ? ACCENT : "transparent",
                      color: isCopied ? "#031309" : ACCENT,
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: "pointer",
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                    }}
                  >
                    {isCopied ? "Copied ✓" : "Copy batch"}
                  </button>
                </header>
                <textarea
                  id={`batch-ta-${idx}`}
                  readOnly
                  value={text}
                  onFocus={(e) => e.currentTarget.select()}
                  style={{
                    width: "100%",
                    minHeight: 72,
                    maxHeight: 220,
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${BORDER}`,
                    background: "#031309",
                    color: INK,
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    fontSize: 11.5,
                    lineHeight: 1.5,
                    resize: "vertical",
                    whiteSpace: sep === "newline" ? "pre" : "pre-wrap",
                    wordBreak: "break-all",
                  }}
                />
              </li>
            );
          })}
        </ol>
      )}

      <div style={{ marginTop: 12, fontSize: 11.5, color: INK_MUTED, lineHeight: 1.6 }}>
        <b style={{ color: INK_DIM }}>Workflow:</b> pick a country or
        jurisdiction above &rarr; pick a separator + batch size here
        &rarr; click <i>Copy batch</i> &rarr; in Gmail, click <b>Compose</b>,
        click <b>Bcc</b> (recommended &mdash; the recipients never see each
        other), paste &rarr; write your subject + body &rarr; Send.
        {" "}<span style={{ color: DANGER }}>Never paste a batch into
        the <b>To</b> field for marketing sends</span> &mdash; use Bcc.
      </div>
    </section>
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
