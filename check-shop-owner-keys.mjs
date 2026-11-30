import { createClient } from '@supabase/supabase-js';
const sb = createClient(
  process.env.NEXT_PUBLIC_NEX_SUPABASE_URL,
  process.env.NEX_SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

// Find shop + owner account
const { data: biz } = await sb
  .from('nex_business')
  .select('id, slug, display_name, owner_account_id')
  .eq('slug', 'x-rated-tool-belts')
  .single();
console.log('Business:', biz);

if (!biz) process.exit(0);

const { data: owner } = await sb
  .from('nex_account')
  .select('id, nex_handle, display_name, is_mock_persona')
  .eq('id', biz.owner_account_id)
  .single();
console.log('Owner account:', owner);

// Find device-keys tables by listing tables
const { data: devtables, error: terr } = await sb.rpc('exec_sql', {
  sql: `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name ILIKE '%device%'`
}).catch(() => ({ data: null, error: 'rpc unavailable' }));
console.log('Device tables via RPC:', devtables, terr);
