// scripts/_inspect-mig-345-preflight-2026-11-29.mjs
//
// Read-only sandbox inspection to populate mig 345 preflight bundle.
// Hard-refuses production. Writes evidence JSON.
//
// Checks:
//   1. Which Supabase project we're pointed at (must be sandbox).
//   2. nex_migration_history · is version '345' applied?
//   3. nex_message · which columns actually exist?
//   4. nex_message · count rows + sample shape (any plaintext?).
//   5. nex_conversation · any business-scoped conversations today?
//   6. X-Rated Tool Belts (slug x-rated-tool-belts) owner handle + device keys.

import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const url = process.env.NEXT_PUBLIC_NEX_SUPABASE_URL;
const key = process.env.NEX_SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_NEX_SUPABASE_URL or NEX_SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}

// Hard-refuse production.
if (url.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · pointed at production Supabase. This script is sandbox-only.");
  process.exit(3);
}
const projectRef = (url.match(/https:\/\/([^.]+)\.supabase\.co/) ?? [])[1] ?? "unknown";
if (projectRef !== "kdstoyyeygcopkogqsyv") {
  console.error(`REFUSED · expected sandbox kdstoyyeygcopkogqsyv, got ${projectRef}`);
  process.exit(3);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const report = { project_ref: projectRef, generated_at: new Date().toISOString() };

// 1 · Migration history for 345.
{
  const { data, error } = await sb
    .from("nex_migration_history")
    .select("version, applied_at, description, notes")
    .eq("version", "345")
    .maybeSingle();
  report.mig_345_applied = { ok: !error, row: data, error: error?.message ?? null };
}

// 2 · Sample a nex_message row to see which columns exist.
{
  const { data, error } = await sb.from("nex_message").select("*").limit(1);
  report.nex_message_shape = {
    ok: !error,
    error: error?.message ?? null,
    columns: data && data[0] ? Object.keys(data[0]).sort() : [],
    sample: data?.[0] ?? null,
  };
}

// 3 · Count + classify rows on nex_message.
{
  const { count: total, error: totErr } = await sb
    .from("nex_message")
    .select("id", { count: "exact", head: true });
  report.nex_message_total_rows = { ok: !totErr, count: total, error: totErr?.message ?? null };

  // Try the encrypted column. If mig 345 is not applied, this will error.
  const { count: encCount, error: encErr } = await sb
    .from("nex_message")
    .select("id", { count: "exact", head: true })
    .eq("encrypted", true);
  report.nex_message_encrypted_rows = {
    ok: !encErr,
    count: encCount,
    error: encErr?.message ?? null,
  };
  const { count: plainCount, error: plainErr } = await sb
    .from("nex_message")
    .select("id", { count: "exact", head: true })
    .eq("encrypted", false);
  report.nex_message_plaintext_rows = {
    ok: !plainErr,
    count: plainCount,
    error: plainErr?.message ?? null,
  };
}

// 4 · nex_conversation count + X-Rated-scoped count.
{
  const { count, error } = await sb
    .from("nex_conversation")
    .select("id", { count: "exact", head: true });
  report.nex_conversation_total = { ok: !error, count, error: error?.message ?? null };
}

// 5 · X-Rated Tool Belts owner + device keys.
{
  const { data: biz } = await sb
    .from("nex_business")
    .select("id, slug, display_name, owner_account_id")
    .eq("slug", "x-rated-tool-belts")
    .maybeSingle();
  report.x_rated_business = biz;

  if (biz) {
    const { data: owner } = await sb
      .from("nex_account")
      .select("id, nex_handle, display_name, is_mock_persona")
      .eq("id", biz.owner_account_id)
      .maybeSingle();
    report.x_rated_owner = owner;

    const { data: keys } = await sb
      .from("nex_account_device_key")
      .select("id, account_id, device_id, created_at, last_seen_at")
      .eq("account_id", biz.owner_account_id);
    report.x_rated_owner_device_keys = { count: keys?.length ?? 0, rows: keys ?? [] };

    // Conversations pointed at this business.
    const { count: convCount, error: convErr } = await sb
      .from("nex_conversation")
      .select("id", { count: "exact", head: true })
      .eq("business_id", biz.id);
    report.x_rated_conversations = { ok: !convErr, count: convCount, error: convErr?.message ?? null };
  }
}

// 6 · Does nex_business_customer exist? (expected: NO)
{
  const { error } = await sb.from("nex_business_customer").select("*").limit(1);
  report.nex_business_customer_exists = !error;
  report.nex_business_customer_error = error?.message ?? null;
}

// 7 · Does nex_shop_enquiry exist? (expected: YES per mig 372)
{
  const { data, error } = await sb.from("nex_shop_enquiry").select("*").limit(1);
  report.nex_shop_enquiry_shape = {
    ok: !error,
    error: error?.message ?? null,
    columns: data && data[0] ? Object.keys(data[0]).sort() : [],
  };
}

const evidencePath = `evidence/mig-345-preflight/inspection-${report.generated_at.replace(/:/g, "-").replace(/\./g, "-")}.json`;
mkdirSync(dirname(evidencePath), { recursive: true });
writeFileSync(evidencePath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`\nWrote ${evidencePath}`);
