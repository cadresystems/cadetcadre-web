// src/lib/db.js
//
// Small helpers for porting pages from Firestore to Supabase. The rules and
// patterns that go with them are in docs/SUPABASE_PORTING.md.

import { supabase } from './supabase';
import { getSite } from './site';
import { getVisit } from './visit';
import { reportError } from './monitoring';
import { isRefused, loadFailed, loadOk } from './loadFailures';

// ── Row <-> object ──────────────────────────────────────────────────────────
// Tables use snake_case columns named after the old Firestore fields
// (fullName -> full_name). These convert one level of keys, so pages can keep
// their camelCase objects. Nested jsonb values are left as they are.

const toCamel = (k) => k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const toSnake = (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export function fromRow(row) {
  if (!row) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out;
}

export const fromRows = (rows) => (rows || []).map(fromRow);

// `omit` drops keys the client must never send (id, schoolId, createdAt...).
// organizationId is always dropped: the database sets it, and it can't be updated.
export function toRow(obj, omit = ['id', 'schoolId', 'createdAt']) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || omit.includes(k) || k === 'organizationId' || k === 'organization_id') continue;
    out[toSnake(k)] = v;
  }
  return out;
}

// ── Timestamps ──────────────────────────────────────────────────────────────
// Pages call .toDate(), .toMillis() and .seconds on Firestore Timestamps.
// asTimestamp wraps a timestamptz string (or Date/number) in the same shape so
// that code keeps working. Write timestamps as ISO strings or let the column
// default to now().

export function asTimestamp(value) {
  if (value == null || value === '') return null;
  if (typeof value?.toDate === 'function') return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const ms = d.getTime();
  return {
    toDate: () => new Date(ms),
    toMillis: () => ms,
    seconds: Math.floor(ms / 1000),
    nanoseconds: (ms % 1000) * 1e6,
    valueOf: () => ms,
    toJSON: () => d.toISOString(),
  };
}

// Converts the named fields of an object with asTimestamp.
export function withTimestamps(obj, fields) {
  if (!obj) return obj;
  const out = { ...obj };
  for (const f of fields) if (f in out) out[f] = asTimestamp(out[f]);
  return out;
}

// ── Errors ──────────────────────────────────────────────────────────────────
// supabase-js returns { data, error } instead of throwing. must() throws so
// existing try/catch blocks around Firestore calls keep working.

export function must({ data, error }) {
  if (error) throw error;
  return data;
}

// ── Live queries (replaces onSnapshot) ──────────────────────────────────────
// live(load, tables, onData, onError?) runs `load()` now and again whenever a
// row changes in any of `tables`, and returns an unsubscribe function, the
// same shape as onSnapshot. Each table must be in the supabase_realtime
// publication (add it in its migration). Row-level security still applies to
// what `load` returns; the change events only trigger a reload.
//
//   useEffect(() => live(
//     () => supabase.from('announcements').select('*').order('created_at', { ascending: false }),
//     ['announcements'],
//     rows => setItems(fromRows(rows)),
//   ), []);

// A load that fails, or is still going after SLOW_LOAD_MS, is also put on the
// page's "didn't load, try again" list (src/lib/loadFailures.js), so a page
// never needs its own retry button. Being refused (no permission) is left to
// a page that handles errors itself: trying again wouldn't change the answer.
// With no tables (`live(load, [], ...)`) it loads once and doesn't listen.

const SLOW_LOAD_MS = 20000;

let channelSeq = 0;

export function live(load, tables, onData, onError) {
  const id = ++channelSeq;
  const handle = onError || ((e) => { console.error(e); reportError(e, 'db.live'); });
  let stopped = false;
  let pending = null;
  const run = async () => {
    const slow = setTimeout(() => { if (!stopped) loadFailed(id, run); }, SLOW_LOAD_MS);
    const fail = (e) => {
      if (stopped) return;
      if (!(onError && isRefused(e))) loadFailed(id, run);
      handle(e);
    };
    try {
      const { data, error } = await load();
      if (stopped) return;
      if (error) { fail(error); return; }
      loadOk(id);
      onData(data);
    } catch (e) {
      fail(e);
    } finally {
      clearTimeout(slow);
    }
  };
  // Coalesce bursts of changes (a batch write) into one reload.
  const schedule = () => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; run(); }, 150);
  };
  run();
  const watched = [].concat(tables);
  const channel = watched.length ? supabase.channel(`live-${id}`) : null;
  for (const table of watched) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
  }
  channel?.subscribe();
  return () => {
    stopped = true;
    loadOk(id);
    if (pending) clearTimeout(pending);
    if (channel) supabase.removeChannel(channel);
  };
}

// ── Current school ──────────────────────────────────────────────────────────
// Signed-in users belong to one school (profiles.school_id), and inserts get
// school_id from the column default, so most code never needs this. Public
// pages (no sign-in) need to know which school's site they are showing:
//   1. the school site being shown (src/lib/site.js: <slug>.cadetcadre.com,
//      or ?school=<slug> on test hosts)
//   2. VITE_DEFAULT_SCHOOL_SLUG
//   3. the only active school, when there is exactly one
// The signed-in user's school wins over all of these.

let schoolPromise = null;

function slugFromLocation() {
  if (typeof window === 'undefined') return null;
  const site = getSite();
  if (site.mode === 'school') return site.slug;
  return import.meta.env.VITE_DEFAULT_SCHOOL_SLUG || null;
}

// A CadetCadre admin running a school's setup for it (/admin/platform/setup)
// works on that school instead of their own. See setSchoolOverride().
let overrideId = null;

async function resolveSchool() {
  // So does a district's staff member visiting one (src/lib/visit.js).
  const chosen = overrideId || getVisit()?.schoolId;
  if (chosen) {
    const { data } = await supabase.from('schools').select('*').eq('id', chosen).maybeSingle();
    return data || null;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    const { data } = await supabase.from('profiles').select('school_id').eq('user_id', session.user.id).maybeSingle();
    if (data?.school_id) {
      const { data: s } = await supabase.from('schools').select('*').eq('id', data.school_id).maybeSingle();
      if (s) return s;
    }
  }
  const slug = slugFromLocation();
  if (slug) {
    const { data } = await supabase.from('schools').select('*').eq('slug', slug).maybeSingle();
    if (data) return data;
  }
  const { data } = await supabase.from('schools').select('*').eq('status', 'active').limit(2);
  return data?.length === 1 ? data[0] : null;
}

// Resolves to the schools row (or null). Cached; call resetCurrentSchool() on
// sign-in or sign-out.
export function getCurrentSchool() {
  if (!schoolPromise) schoolPromise = resolveSchool().catch(() => null);
  return schoolPromise;
}

export function resetCurrentSchool() { schoolPromise = null; }

// Platform admins only (the database refuses everyone else): make every
// helper here (settings, current school) use this school until cleared.
export function setSchoolOverride(id) { overrideId = id || null; schoolPromise = null; }

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') overrideId = null;
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') resetCurrentSchool();
});

export async function getCurrentSchoolId() {
  return (await getCurrentSchool())?.id || null;
}

// ── Settings and page content ───────────────────────────────────────────────
// Firestore settings/{key} -> school_settings (key, value jsonb).
// Firestore pageContent/{key} -> page_content (key, value jsonb).
// `value` holds what the Firestore document's fields were.

async function readKeyed(table, key) {
  const sid = await getCurrentSchoolId();
  if (!sid) return null;
  const { data, error } = await supabase.from(table).select('value').eq('school_id', sid).eq('key', key).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}

async function writeKeyed(table, key, value, { merge = true } = {}) {
  const sid = await getCurrentSchoolId();
  if (!sid) throw new Error('No school selected');
  let next = value;
  if (merge) {
    const current = await readKeyed(table, key);
    next = { ...(current || {}), ...value };
  }
  // Update, then insert if there was no row. (An upsert would also try to
  // update school_id and key, which the column grants don't allow.)
  const updated = must(await supabase.from(table)
    .update({ value: next, updated_at: new Date().toISOString() })
    .eq('school_id', sid).eq('key', key).select('key'));
  if (!updated?.length) {
    must(await supabase.from(table).insert({ school_id: sid, key, value: next }));
  }
  return next;
}

function liveKeyed(table, key, onData, onError) {
  let unsub = () => {};
  let stopped = false;
  getCurrentSchoolId().then((sid) => {
    if (stopped) return;
    if (!sid) { onData(null); return; }
    unsub = live(
      () => supabase.from(table).select('value').eq('school_id', sid).eq('key', key).maybeSingle(),
      [table],
      (row) => onData(row?.value ?? null),
      onError,
    );
  });
  return () => { stopped = true; unsub(); };
}

export const getSetting = (key) => readKeyed('school_settings', key);
export const setSetting = (key, value, opts) => writeKeyed('school_settings', key, value, opts);
export const liveSetting = (key, onData, onError) => liveKeyed('school_settings', key, onData, onError);

export const getPageContent = (key) => readKeyed('page_content', key);
export const setPageContent = (key, value, opts) => writeKeyed('page_content', key, value, opts);
export const livePageContent = (key, onData, onError) => liveKeyed('page_content', key, onData, onError);
