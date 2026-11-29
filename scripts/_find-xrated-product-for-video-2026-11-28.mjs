// Read-only · find which X-Rated Tool Belts product best fits the
// scaffolders / belt-making video so we can attach the uploaded video
// to the correct product.gallery_urls.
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
    `SELECT id, name,
            image_url IS NOT NULL AS has_image,
            COALESCE(array_length(gallery_urls, 1), 0) AS gallery_count,
            gallery_urls
     FROM nex_product
     WHERE business_id = '22222222-2222-4222-8222-222222299902'
     ORDER BY name`,
  );
  for (const row of r.rows) {
    console.log(
      `${row.id.slice(0, 8)} · ${row.name} · img=${row.has_image} · gallery=${row.gallery_count}`,
    );
    if (row.gallery_count > 0)
      console.log("    urls:", row.gallery_urls);
  }
} finally {
  await c.end();
}
