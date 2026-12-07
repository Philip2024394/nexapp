// src/app/nex-native/hq/contact-register/imports/page.tsx
//
// Owner-authorised 2026-12-05 · HQ Import History (autonomous directive).
//
// Reads from nex_email_import. One row per import run · counts + status.
// Read-only surface. HQ auth required.

import { notFound } from "next/navigation";
import Link from "next/link";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";

export const dynamic = "force-dynamic";

const INK = "#F2F5F8";
const INK_DIM = "#B5C3D6";
const INK_MUTED = "#7D9BC0";
const ACCENT = "#16D66B";
const WARN = "#F6B01E";
const DANGER = "#FF6060";
const BORDER = "rgba(22,214,107,0.18)";
const SURFACE = "#071A12";

interface ImportRow {
  readonly id: string;
  readonly source_label: string;
  readonly source_file: string | null;
  readonly source_description: string | null;
  readonly status: string;
  readonly rows_submitted: number;
  readonly rows_inserted: number;
  readonly rows_updated: number;
  readonly rows_skipped_duplicate: number;
  readonly rows_skipped_invalid: number;
  readonly rows_suppressed_hit: number;
  readonly error_message: string | null;
  readonly imported_by: string | null;
  readonly started_at: string;
  readonly completed_at: string | null;
}

async function loadImports(): Promise<{ ok: boolean; error: string | null; rows: ReadonlyArray<ImportRow> }> {
  try {
    const res = await nexSupabaseAdmin
      .from("nex_email_import")
      .select("id,source_label,source_file,source_description,status,rows_submitted,rows_inserted,rows_updated,rows_skipped_duplicate,rows_skipped_invalid,rows_suppressed_hit,error_message,imported_by,started_at,completed_at")
      .order("started_at", { ascending: false })
      .limit(200);
    if (res.error) {
      return { ok: false, error: res.error.message, rows: [] };
    }
    return { ok: true, error: null, rows: (res.data ?? []) as ReadonlyArray<ImportRow> };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), rows: [] };
  }
}

export default async function HqContactRegisterImportsPage(): Promise<React.JSX.Element> {
  const session = await resolveSessionWithDevOverride();
  if (!session) notFound();
  const authorised = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  if (!authorised) notFound();

  const data = await loadImports();

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", color: INK }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: INK_MUTED, textTransform: "uppercase", letterSpacing: "0.18em" }}>
          HQ · Contact Register · Import history
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 900, margin: "6px 0 10px" }}>Import history</h1>
        <p style={{ fontSize: 13.5, color: INK_DIM, lineHeight: 1.6, maxWidth: 820, margin: 0 }}>
          Every bulk import run that has touched the contact register.
          Submitted / inserted / updated / duplicates / invalid are
          counted per run. Completed runs are stable records.
        </p>
      </header>

      <nav style={{ marginBottom: 18 }}>
        <Link href="/nex-native/hq/contact-register" style={{
          padding: "8px 12px",
          borderRadius: 999,
          border: `1px solid ${BORDER}`,
          background: "transparent",
          color: INK_DIM,
          fontSize: 12,
          textDecoration: "none",
        }}>
          &larr; Back to contact register
        </Link>
      </nav>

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
        style={{
          background: SURFACE,
          border: `1px solid ${BORDER}`,
          borderRadius: 14,
          overflow: "hidden",
        }}
      >
        {data.rows.length === 0 ? (
          <div style={{ padding: 24, color: INK_DIM, textAlign: "center" }}>
            No import runs recorded yet.
          </div>
        ) : (
          <ImportsTable rows={data.rows} />
        )}
      </section>
    </div>
  );
}

function ImportsTable({ rows }: { readonly rows: ReadonlyArray<ImportRow> }): React.JSX.Element {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: INK }}>
        <thead>
          <tr style={{ background: "rgba(255,255,255,0.02)" }}>
            <Th>Source</Th>
            <Th>Status</Th>
            <Th align="right">Submitted</Th>
            <Th align="right">Inserted</Th>
            <Th align="right">Updated</Th>
            <Th align="right">Dup sightings</Th>
            <Th align="right">Invalid</Th>
            <Th>Started</Th>
            <Th>Completed</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} style={{ borderTop: `1px solid ${BORDER}` }}>
              <Td>
                <div style={{ fontWeight: 700 }}>{r.source_label}</div>
                {r.source_description ? (
                  <div style={{ fontSize: 11, color: INK_MUTED, marginTop: 2 }}>{r.source_description}</div>
                ) : null}
                {r.source_file ? (
                  <code style={{ fontSize: 10.5, color: INK_MUTED, display: "block", marginTop: 4 }}>{r.source_file}</code>
                ) : null}
                {r.imported_by ? (
                  <div style={{ fontSize: 10.5, color: INK_MUTED, marginTop: 4 }}>by {r.imported_by}</div>
                ) : null}
                {r.error_message ? (
                  <div style={{ fontSize: 11, color: DANGER, marginTop: 6, maxWidth: 420, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                    {r.error_message}
                  </div>
                ) : null}
              </Td>
              <Td>
                <StatusChip status={r.status} />
              </Td>
              <Td align="right"><Num v={r.rows_submitted} /></Td>
              <Td align="right"><Num v={r.rows_inserted} accent /></Td>
              <Td align="right"><Num v={r.rows_updated} /></Td>
              <Td align="right"><Num v={r.rows_skipped_duplicate} /></Td>
              <Td align="right"><Num v={r.rows_skipped_invalid} warn={r.rows_skipped_invalid > 0} /></Td>
              <Td><TimeCell when={r.started_at} /></Td>
              <Td><TimeCell when={r.completed_at} /></Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusChip({ status }: { readonly status: string }): React.JSX.Element {
  const col =
    status === "completed" ? ACCENT :
    status === "failed"    ? DANGER :
    status === "partial"   ? WARN   :
    INK_MUTED;
  return (
    <span style={{
      padding: "2px 8px",
      borderRadius: 999,
      fontSize: 11,
      fontWeight: 800,
      background: `${col}22`,
      color: col,
      border: `1px solid ${col}66`,
      textTransform: "uppercase",
      letterSpacing: "0.06em",
    }}>
      {status}
    </span>
  );
}

function Num({ v, accent, warn }: { readonly v: number; readonly accent?: boolean; readonly warn?: boolean }): React.JSX.Element {
  const col = warn ? WARN : accent ? ACCENT : INK;
  return <span style={{ color: col, fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{v.toLocaleString("en-GB")}</span>;
}

function TimeCell({ when }: { readonly when: string | null }): React.JSX.Element {
  if (!when) return <span style={{ color: INK_MUTED }}>&mdash;</span>;
  const d = new Date(when);
  return (
    <span style={{ fontSize: 11, color: INK_MUTED }}>
      {d.toLocaleString("en-GB", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

function Th({
  children,
  align = "left",
}: {
  readonly children: React.ReactNode;
  readonly align?: "left" | "right";
}): React.JSX.Element {
  return (
    <th style={{
      textAlign: align,
      padding: "10px 14px",
      fontSize: 10.5,
      color: INK_MUTED,
      textTransform: "uppercase",
      letterSpacing: "0.12em",
      fontWeight: 800,
    }}>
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
    <td style={{ textAlign: align, padding: "10px 14px", verticalAlign: "top" }}>{children}</td>
  );
}
