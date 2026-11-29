// Owner directive 2026-11-28 (video-verification cycle): the product
// gallery MUST accept video peers (sealed owner directive). The
// bucket `nex-business-assets` is currently MIME-locked to images
// (png/jpeg/webp) and size-capped at 2 MB. Extend it (sandbox only)
// to accept the same video MIMEs as nex-peer-chat-attachments, and
// raise the size cap to 25 MB (matches the peer-chat ceiling · gives
// headroom for a short product demo clip).
//
// This is NOT a schema migration · it is a bucket-policy row update
// in storage.buckets. Sandbox-only · refuses prod outright.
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
if (!url || !url.includes("kdstoyyeygcopkogqsyv")) {
  console.error("not sandbox · refuse");
  process.exit(2);
}
if (url.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("prod · refuse");
  process.exit(3);
}

const BUCKET = "nex-business-assets";
const NEW_MIMES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
];
const NEW_LIMIT = 26214400; // 25 MB · matches nex-peer-chat-attachments

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  const before = await c.query(
    `SELECT id, file_size_limit, allowed_mime_types
       FROM storage.buckets WHERE id = $1`,
    [BUCKET],
  );
  console.log("before:", before.rows[0]);

  await c.query(
    `UPDATE storage.buckets
        SET allowed_mime_types = $2,
            file_size_limit = $3
      WHERE id = $1`,
    [BUCKET, NEW_MIMES, NEW_LIMIT],
  );

  const after = await c.query(
    `SELECT id, file_size_limit, allowed_mime_types
       FROM storage.buckets WHERE id = $1`,
    [BUCKET],
  );
  console.log("after :", after.rows[0]);

  if (!after.rows[0].allowed_mime_types.includes("video/mp4"))
    throw new Error("video/mp4 not added");
  if (after.rows[0].file_size_limit !== String(NEW_LIMIT) && after.rows[0].file_size_limit !== NEW_LIMIT)
    throw new Error("file_size_limit did not update");
  console.log("OK · bucket extended · ready for product-gallery video");
} finally {
  await c.end();
}
