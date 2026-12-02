// src/lib/profiles.js
//
// Accounts (the old Firestore /users/{uid} docs) live in public.profiles.
// Known fields are columns. Any other field the pages store on a user
// (tosAccepted, accountType, ...) lives in profiles.extra, which
// profileToUserData spreads back onto the userData object, so pages read
// userData.tosAccepted exactly as before.

import { supabase, profileToUserData } from './supabase';
import { live, must } from './db';

// userData field -> profiles column
const COLUMNS = {
  fullName: 'full_name',
  email: 'email',
  phone: 'phone',
  role: 'role',
  approved: 'approved',
  suspended: 'suspended',
  company: 'company',
  secondaryCompany: 'secondary_company',
  platoon: 'platoon',
  squad: 'squad',
  rank: 'rank',
  position: 'position',
  letLevel: 'let_level',
  linkedUid: 'linked_user_id',
  portrait: 'portrait',
  portraitAssignedByStaff: 'portrait_assigned_by_staff',
  portraitPending: 'portrait_pending',
  portraitPendingAt: 'portrait_pending_at',
  bio: 'bio',
};

// Fields that can never be written from the client.
const READ_ONLY = new Set(['uid', 'schoolId', 'createdAt', 'updatedAt']);

// Pass DELETE as a value to remove an extra field (Firestore's deleteField()).
export const DELETE = Symbol('delete');

const toIso = (v) => (v && typeof v.toDate === 'function' ? v.toDate().toISOString()
  : v instanceof Date ? v.toISOString() : v);

// updateProfile(uid, { tosAccepted: true, phone: '...' }) — same as
// updateDoc(doc(db, 'users', uid), {...}). Row-level security and the
// profiles_guard trigger enforce who may change what.
export async function updateProfile(uid, patch) {
  const row = {};
  const extraPatch = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === undefined || READ_ONLY.has(k)) continue;
    if (k in COLUMNS) row[COLUMNS[k]] = v === DELETE ? null : toIso(v);
    else extraPatch[k] = v === DELETE ? DELETE : toIso(v);
  }
  if (Object.keys(extraPatch).length) {
    const current = must(await supabase.from('profiles').select('extra').eq('user_id', uid).single());
    const extra = { ...(current?.extra || {}) };
    for (const [k, v] of Object.entries(extraPatch)) {
      if (v === DELETE) delete extra[k]; else extra[k] = v;
    }
    row.extra = extra;
  }
  if (!Object.keys(row).length) return;
  const updated = must(await supabase.from('profiles').update(row).eq('user_id', uid).select('user_id'));
  if (!updated?.length) throw new Error('Profile not found or not allowed');
}

export async function getProfile(uid) {
  const p = must(await supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle());
  return profileToUserData(p);
}

// All profiles this account may read (own school, level 20+), as userData
// objects with an `id` (= uid) like Firestore docs had.
const withId = (p) => ({ id: p.user_id, ...profileToUserData(p) });

export async function listProfiles(build = (q) => q) {
  const rows = must(await build(supabase.from('profiles').select('*')));
  return (rows || []).map(withId);
}

// Same as onSnapshot(collection(db, 'users'), ...).
export function liveProfiles(onData, onError, build = (q) => q) {
  return live(() => build(supabase.from('profiles').select('*')), ['profiles'],
    (rows) => onData((rows || []).map(withId)), onError);
}
