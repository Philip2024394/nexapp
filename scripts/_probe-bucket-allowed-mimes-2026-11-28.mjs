// Read the bucket policy from storage.buckets to see which MIME
// types are permitted for nex-business-assets. Sandbox only.
import { readFileSync } from "node:fs";
import pg from "pg";
function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}
const url = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!url || !url.includes("kdstoyyeygcopkogqsyv")) { console.error("not sandbox"); process.exit(2); }
const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  const r = await c.query(
    `SELECT id, name, public, file_size_limit, allowed_mime_types
       FROM storage.buckets
      WHERE id IN ('nex-business-assets', 'nex-product-media', 'nex-themes')
         OR name IN ('nex-business-assets', 'nex-product-media', 'nex-themes')`,
  );
  for (const row of r.rows) {
    console.log(row);
  }
} finally {
  await c.end();
}
