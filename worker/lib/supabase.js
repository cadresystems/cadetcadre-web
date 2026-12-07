// Service-role Supabase client for the Worker. It bypasses row-level security,
// so every API module must check the caller (worker/lib/auth.js) and scope its
// queries to the caller's school itself.

import { createClient } from '@supabase/supabase-js';

let cached = null;

export function adminClient(env) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    // Name exactly what's missing, so the error in the browser says what to fix.
    const missing = [!url && 'SUPABASE_URL', !key && 'SUPABASE_SECRET_KEY'].filter(Boolean).join(' and ');
    throw new Error(`${missing} ${missing.includes(' and ') ? 'are' : 'is'} not set on the Worker (Cloudflare → Workers → cadetcadre-web → Settings → Variables and Secrets). See docs/WORKER.md.`);
  }
  if (cached && cached.url === url && cached.key === key) return cached.client;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  cached = { url, key, client };
  return client;
}

// supabase-js returns { data, error } instead of throwing.
export function must({ data, error }) {
  if (error) throw new Error(error.message || String(error));
  return data;
}
