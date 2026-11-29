// Readonly: find next free nex-999NN handle in sandbox.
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
const r = await c.query(
  "SELECT nex_handle FROM nex_account WHERE nex_handle ~ '^nex-999[0-9][0-9]$' ORDER BY nex_handle",
);
console.log(r.rows.map((x) => x.nex_handle).join(", "));
await c.end();
