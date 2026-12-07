// Checks the caller's Supabase session and loads their profile.
//
//   const { user, profile } = await requireUser(request, env);
//
// The access token comes from `Authorization: Bearer <token>` (or, for the
// older endpoints that send it in the JSON body, pass { token }). The pages get
// it from useAuth().user.getIdToken(), which returns the Supabase access token.
//
// profile is the public.profiles row plus `level`: the role's level from
// ROLE_HIERARCHY, or 0 for an unapproved or suspended account, or 1 for a
// staff-level (70+) account whose session hasn't passed two-step
// verification yet (same as app.my_level() in SQL — keep the two in step).
// On failure this throws a Response, so handlers can do
//   try { ... } catch (e) { if (e instanceof Response) return e; throw e; }
// or let the router turn it into the reply (worker/index.js does).

import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ROLE_HIERARCHY, STAFF_LEVEL } from '../../src/constants.js';
import { adminClient } from './supabase.js';
import { bearerToken, fail } from './http.js';

export { ROLE_HIERARCHY };

export function roleLevel(role) {
  return ROLE_HIERARCHY[role] || 0;
}

// aal2: whether this session passed two-step verification. Pass it in from
// the caller's JWT ('aal' claim); omitted/anything else is treated as aal1,
// so a session we can't read the claim for never gets staff-level access.
export function profileLevel(p, aal2 = false) {
  if (!p || !p.approved || p.suspended) return 0;
  const level = roleLevel(p.role);
  return level >= STAFF_LEVEL && !aal2 ? 1 : level;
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
    // aal2 only when the claim says so outright; anything else (missing,
    // aal1, an unexpected value) falls back to profileLevel()'s default.
    if (payload.sub) return { id: payload.sub, email: payload.email || null, aal2: payload.aal === 'aal2' };
  } catch (err) {
    if (err?.code === 'ERR_JWT_EXPIRED') return null;
  }
  try {
    const { data, error } = await adminClient(env).auth.getUser(token);
    if (error || !data?.user) return null;
    // The admin API doesn't return the session's aal, so this path (used
    // only when the project's signing keys reject the token outright) can't
    // tell: treat the caller as aal1, same as a missing claim above.
    return { id: data.user.id, email: data.user.email || null, aal2: false };
  } catch {
    return null;
  }
}

export async function loadProfile(env, userId, aal2 = false) {
  const { data, error } = await adminClient(env)
    .from('profiles').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...data, level: profileLevel(data, aal2) } : null;
}

// Options:
//   token         use this token instead of the Authorization header
//   allowNoProfile  return { user, profile: null } for accounts with no profile
//   minLevel      throw 403 unless profile.level >= minLevel
// The caller's JROTC role permissions (organization_roles, see
// docs/SCHOOL_SETUP.md), with the same two-step rule as app.my_level():
// staff-level roles (70+) get none until the session passed two-step.
export async function loadPermissions(env, profile, aal2 = false) {
  if (!profile?.school_id || !profile.approved || profile.suspended) return [];
  if (roleLevel(profile.role) >= STAFF_LEVEL && !aal2) return [];
  const db = adminClient(env);
  const { data: org, error: oErr } = await db.from('organizations').select('id')
    .eq('school_id', profile.school_id).eq('template', 'jrotc').maybeSingle();
  if (oErr) throw new Error(oErr.message);
  if (!org) return [];
  const { data, error } = await db.rpc('permissions_of', { p_user: profile.user_id, p_org: org.id });
  if (error) throw new Error(error.message);
  return data || [];
}

// Does this list of permissions include key? Administrator means all.
export function hasPerm(perms, key) {
  const list = perms || [];
  return list.includes('administrator') || list.includes(key);
}

export async function requireUser(request, env, opts = {}) {
  const token = opts.token || bearerToken(request);
  if (!token) throw fail(401, 'Missing auth token');
  const user = await verifyAccessToken(env, token);
  if (!user) throw fail(401, 'Invalid or expired auth token');
  const profile = await loadProfile(env, user.id, user.aal2);
  if (!profile && !opts.allowNoProfile) throw fail(403, 'User not found');
  if (opts.minLevel && (profile?.level || 0) < opts.minLevel) throw fail(403, 'Insufficient permission');
  if (opts.withPermissions && profile) profile.perms = await loadPermissions(env, profile, user.aal2);
  return { user, profile };
}
