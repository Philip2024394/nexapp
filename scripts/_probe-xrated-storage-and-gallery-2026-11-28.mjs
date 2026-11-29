// Readonly · list objects in nex-business-assets/x-rated-tool-belts
// and show current gallery_urls for product 7fe7b701.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}
const url = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const key = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? readEnv("SANDBOX_SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key || !url.includes("kdstoyyeygcopkogqsyv")) { console.error("not sandbox"); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false } });

for (const prefix of ["x-rated-tool-belts", "x-rated-tool-belts/products", "x-rated-tool-belts/video", "x-rated-tool-belts/videos"]) {
  const { data, error } = await sb.storage.from("nex-business-assets").list(prefix, { limit: 100 });
  console.log("---", prefix, "---");
  if (error) console.log("err:", error.message);
  else console.log(data?.map((o) => `${o.name} (${o.metadata?.size ?? "?"} B, ${o.metadata?.mimetype ?? "?"})`).join("\n"));
}

const { data: prod } = await sb.from("nex_product").select("image_url, gallery_urls").eq("id", "7fe7b701-11b3-4949-a43a-47c7570998f7").maybeSingle();
console.log("--- product 7fe7b701 current media ---");
console.log(prod);
