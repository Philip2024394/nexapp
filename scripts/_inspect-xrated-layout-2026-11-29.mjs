// Read-only inspection · sandbox-only.
import { readFileSync } from "node:fs";
import pg from "pg";
function readEnv(k){for(const l of readFileSync(".env.local","utf8").split(/\r?\n/)){const m=l.match(/^([A-Z0-9_]+)=(.*)$/);if(m&&m[1]===k)return m[2];}return null;}
const PG_URL = readEnv("SANDBOX_DATABASE_URL");
if(!PG_URL||!PG_URL.includes("kdstoyyeygcopkogqsyv")){console.error("not sandbox");process.exit(2);}
const c = new pg.Client({connectionString: PG_URL});
await c.connect();
const { rows } = await c.query(
  "SELECT slug, display_name, cover_layout_id, shop_cover_image_url, shop_cover_tint_hex FROM nex_business WHERE slug = 'x-rated-tool-belts'"
);
console.log(rows[0]);
await c.end();
