// Read-only verification of X-Rated Tool Belts wiring in nexapp sandbox.
// Owner correction 2026-11-28: ensure account→business→product→chat chain is
// correct, distinct from nex-99901, and that no plaintext chat is stored.
//
// Hard refusal · do not run against production.
import { createClient } from "@supabase/supabase-js";

const SANDBOX = "kdstoyyeygcopkogqsyv";
const PROD = "ijvqdvsvwtwxzcqmoqit";

const url = process.env.SANDBOX_SUPABASE_URL ?? process.env.NEXT_PUBLIC_NEX_SUPABASE_URL;
const key = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEX_SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("missing env"); process.exit(1); }
if (!url.includes(SANDBOX)) { console.error("refusing · not sandbox", url); process.exit(2); }
if (url.includes(PROD)) { console.error("refusing · prod"); process.exit(2); }

const sb = createClient(url, key, { auth: { persistSession: false } });

const BUSINESS_ID = "22222222-2222-4222-8222-222222299902";
const OWNER_ACCOUNT_ID = "11111111-1111-4111-8111-111111111112";
const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

async function section(title, fn) {
  console.log(`\n=== ${title} ===`);
  try { await fn(); } catch (e) { console.log("err", e.message); }
}

await section("owner account", async () => {
  const { data } = await sb.from("nex_account").select("*").eq("id", OWNER_ACCOUNT_ID).maybeSingle();
  console.log(data || "NOT FOUND");
});

await section("account using handle 'xratedtrades'", async () => {
  const { data } = await sb.from("nex_account").select("*").eq("nex_handle", "xratedtrades").maybeSingle();
  console.log(data || "NOT FOUND");
});

await section("accounts with handles containing 'xrated' or 'philip'", async () => {
  const { data } = await sb.from("nex_account").select("id,nex_handle,display_name,is_mock_persona")
    .or("nex_handle.ilike.%xrated%,nex_handle.ilike.%philip%,display_name.ilike.%xrated%,display_name.ilike.%philip%").limit(20);
  console.log(JSON.stringify(data, null, 2));
});

await section("business row", async () => {
  const { data } = await sb.from("nex_business").select("*").eq("id", BUSINESS_ID).maybeSingle();
  console.log(data || "NOT FOUND");
});

await section("business owner matches", async () => {
  const { data } = await sb.from("nex_business").select("id,slug,display_name,owner_account_id,status").eq("slug", "x-rated-tool-belts");
  console.log(JSON.stringify(data, null, 2));
});

await section("products belonging to X-Rated", async () => {
  const { data } = await sb.from("nex_product").select("id,name,status,image_url,gallery_urls,section_id").eq("business_id", BUSINESS_ID);
  console.log(JSON.stringify(data, null, 2));
});

await section("product 7fe7b701 full row", async () => {
  const { data } = await sb.from("nex_product").select("*").eq("id", PRODUCT_ID).maybeSingle();
  console.log(data || "NOT FOUND");
});

await section("nex_product columns present (background_* etc.)", async () => {
  const { data } = await sb.from("nex_product").select("*").limit(1);
  console.log("cols:", data && data[0] ? Object.keys(data[0]) : "(empty)");
});

await section("conversations attached to X-Rated owner", async () => {
  // Try multiple candidate tables
  for (const t of ["nex_conversation", "nex_business_conversation", "nex_chat_conversation"]) {
    const { data, error } = await sb.from(t).select("*").limit(1);
    if (!error) {
      const { data: convs } = await sb.from(t).select("*").or(`owner_account_id.eq.${OWNER_ACCOUNT_ID},business_id.eq.${BUSINESS_ID}`).limit(10);
      console.log(`  [${t}] count:`, convs?.length ?? 0);
      if (convs?.length) console.log(JSON.stringify(convs, null, 2));
    }
  }
});

await section("nex_message plaintext leak probe (schema only)", async () => {
  const { data } = await sb.from("nex_message").select("*").limit(1);
  const cols = data && data[0] ? Object.keys(data[0]) : [];
  console.log("cols:", cols);
  const plaintextFlags = cols.filter((c) => /body|content|text|plaintext/i.test(c) && !/ciphertext/i.test(c));
  console.log("suspicious plaintext-ish columns:", plaintextFlags);
});

await section("device_key presence on owner account", async () => {
  const { data } = await sb.from("nex_account").select("id,nex_handle,device_key").eq("id", OWNER_ACCOUNT_ID).maybeSingle();
  console.log(data || "NOT FOUND");
});
