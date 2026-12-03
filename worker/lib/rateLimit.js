// Fixed-window rate limits, counted in Postgres (public.api_rate_limit_hit in
// supabase/migrations/*_files_server.sql). Fails open: a database hiccup must
// not lock people out, because the auth and role checks are the real boundary.

import { adminClient } from './supabase.js';

export async function checkRateLimit(env, key, limit, windowSeconds) {
  try {
    const { data, error } = await adminClient(env)
      .rpc('api_rate_limit_hit', { p_key: key, p_window_seconds: windowSeconds });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    const count = Number(row?.hits ?? 0);
    const allowed = count <= limit;
    return { allowed, count, limit, ttl: allowed ? null : Number(row?.ttl ?? windowSeconds) };
  } catch (err) {
    console.error('Rate limit check failed, allowing request:', err?.message || err);
    return { allowed: true, count: 0, limit, ttl: 0 };
  }
}
