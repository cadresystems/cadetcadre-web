// Checks the caller's Supabase session and loads their profile.
//
//   const { user, profile } = await requireUser(request, env);
//
// The access token comes from `Authorization: Bearer <token>` (or, for the
// older endpoints that send it in the JSON body, pass { token }). The pages get
// it from useAuth().user.getIdToken(), which returns the Supabase access token.
//
// profile is the public.profiles row plus `level`: the role's level from
// ROLE_HIERARCHY, or 0 for an unapproved or suspended account (same as
// app.my_level() in SQL). On failure this throws a Response, so handlers can do
//   try { ... } catch (e) { if (e instanceof Response) return e; throw e; }
// or let the router turn it into the reply (worker/index.js does).

import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ROLE_HIERARCHY } from '../../src/constants.js';
import { adminClient } from './supabase.js';
import { bearerToken, fail } from './http.js';

export { ROLE_HIERARCHY };

export function roleLevel(role) {
  return ROLE_HIERARCHY[role] || 0;
}

export function profileLevel(p) {
  if (!p || !p.approved || p.suspended) return 0;
  return roleLevel(p.role);
}

let jwks = null;
function getJwks(env) {
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwks.url !== url) jwks = { url, set: createRemoteJWKSet(new URL(url)) };
  return jwks.set;
}

// Returns { id, email } for a valid access token, or null. Tries the project's
// public signing keys first (no round trip); falls back to asking Supabase Auth,
// which also covers projects still on the legacy shared-secret keys.
export async function verifyAccessToken(env, token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwks(env), {
      issuer: `${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1`,
      audience: 'authenticated',
    });
    if (payload.sub) return { id: payload.sub, email: payload.email || null };
  } catch (err) {
    if (err?.code === 'ERR_JWT_EXPIRED') return null;
  }
  try {
    const { data, error } = await adminClient(env).auth.getUser(token);
    if (error || !data?.user) return null;
    return { id: data.user.id, email: data.user.email || null };
  } catch {
    return null;
  }
}

export async function loadProfile(env, userId) {
  const { data, error } = await adminClient(env)
    .from('profiles').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...data, level: profileLevel(data) } : null;
}

// Options:
//   token         use this token instead of the Authorization header
//   allowNoProfile  return { user, profile: null } for accounts with no profile
//   minLevel      throw 403 unless profile.level >= minLevel
export async function requireUser(request, env, opts = {}) {
  const token = opts.token || bearerToken(request);
  if (!token) throw fail(401, 'Missing auth token');
  const user = await verifyAccessToken(env, token);
  if (!user) throw fail(401, 'Invalid or expired auth token');
  const profile = await loadProfile(env, user.id);
  if (!profile && !opts.allowNoProfile) throw fail(403, 'User not found');
  if (opts.minLevel && (profile?.level || 0) < opts.minLevel) throw fail(403, 'Insufficient permission');
  return { user, profile };
}
