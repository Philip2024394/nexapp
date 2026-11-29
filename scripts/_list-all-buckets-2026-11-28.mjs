// List every storage bucket in the sandbox so we can find one that
// accepts video/mp4 + size >11 MB.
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
    `SELECT id, public, file_size_limit, allowed_mime_types
       FROM storage.buckets ORDER BY id`,
  );
  for (const row of r.rows) {
    console.log(
      `${row.id} · pub=${row.public} · limit=${row.file_size_limit ?? "∞"} · mimes=${
        row.allowed_mime_types ? row.allowed_mime_types.join(",") : "any"
      }`,
    );
  }
} finally {
  await c.end();
}
