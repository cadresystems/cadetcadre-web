// src/lib/roster.js
//
// Shared helpers for the roster & personnel tables (see
// supabase/migrations/*_roster_personnel.sql and docs/SUPABASE_PORTING.md).
// Pages written for Firestore read roster entries as { id, fullName,
// linkedUid, createdAt.toDate(), ... }. These keep that shape.

import { supabase } from './supabase';
import { fromRow, toRow, live, getCurrentSchoolId, asTimestamp } from './db';

// ── Roster ──────────────────────────────────────────────────────────────────

// roster row -> the object pages used with Firestore (linkedUid, Timestamps).
export function rosterFromRow(r) {
  if (!r) return r;
  const o = fromRow(r);
  o.linkedUid = r.linked_user_id || null;
  delete o.linkedUserId;
  o.createdAt = asTimestamp(r.created_at);
  o.updatedAt = asTimestamp(r.updated_at);
  return o;
}
export const rosterFromRows = (rows) => (rows || []).map(rosterFromRow);

// Page object -> roster columns. Server-owned columns are never sent.
export function rosterToRow(obj) {
  const { linkedUid, ...rest } = obj || {};
  const row = toRow(rest, ['id', 'schoolId', 'createdAt', 'updatedAt', 'cadetNumber', 'createdBy']);
  if (linkedUid !== undefined) row.linked_user_id = linkedUid || null;
  return row;
}

// Fields copied from a roster entry to its linked account (profiles).
export function profileSyncRow(entry) {
  const row = {
    full_name: entry.fullName,
    rank: entry.rank ?? null,
    position: entry.position ?? null,
    company: entry.company ?? null,
    let_level: entry.letLevel ?? null,
  };
  if (entry.platoon !== undefined) row.platoon = entry.platoon;
  if (entry.squad !== undefined) row.squad = entry.squad;
  if (entry.secondaryCompany !== undefined) row.secondary_company = entry.secondaryCompany;
  return row;
}

// ── Form tracker (S1) ───────────────────────────────────────────────────────

export function submissionFromRow(r) {
  if (!r) return r;
  const o = fromRow(r);
  o.rosterDocId = r.roster_id;
  o.linkedUid = r.linked_user_id || null;
  delete o.rosterId; delete o.linkedUserId;
  o.turnedInAt = asTimestamp(r.turned_in_at);
  o.createdAt = asTimestamp(r.created_at);
  return o;
}
export const submissionsFromRows = (rows) => (rows || []).map(submissionFromRow);

// Page-shaped submission -> form_submissions columns.
export function submissionToRow(s) {
  const { rosterDocId, linkedUid, ...rest } = s || {};
  const row = toRow(rest, ['id', 'schoolId', 'createdAt']);
  if (rosterDocId !== undefined) row.roster_id = rosterDocId || null;
  if (linkedUid !== undefined) row.linked_user_id = linkedUid || null;
  return row;
}

// A new pending submission for a roster entry.
export function newSubmissionFor(eventId, cadet) {
  return submissionToRow({
    eventId,
    rosterDocId:      cadet.id,
    linkedUid:        cadet.linkedUid || null,
    cadetName:        cadet.fullName || cadet.name || '',
    rank:             cadet.rank || '',
    company:          cadet.company || '',
    secondaryCompany: cadet.secondaryCompany || '',
    letLevel:         cadet.letLevel || '',
    status:           'pending',
    notes:            '',
  });
}

export function formEventFromRow(r) {
  if (!r) return r;
  const o = fromRow(r);
  o.dueDate = asTimestamp(r.due_date);
  o.createdAt = asTimestamp(r.created_at);
  return o;
}
export const formEventsFromRows = (rows) => (rows || []).map(formEventFromRow);

// ── Public chain of command: leadership and instructors ─────────────────────
// Readable without signing in, so the queries filter to the current school.

export function leadershipFromRow(r) {
  if (!r) return r;
  const o = fromRow(r);
  o._rosterSync = !!r.roster_sync;
  delete o.rosterSync;
  o.syncedAt = asTimestamp(r.synced_at);
  return o;
}
export const leadershipFromRows = (rows) => (rows || []).map(leadershipFromRow);

// Runs `build(query)` for `table`, limited to the current school, now and on
// every change. Returns an unsubscribe function, like onSnapshot.
export function liveForSchool(table, build, onData, onError) {
  let unsub = () => {};
  let stopped = false;
  getCurrentSchoolId().then((sid) => {
    if (stopped) return;
    if (!sid) { onData([]); return; }
    unsub = live(
      () => build(supabase.from(table).select('*').eq('school_id', sid)),
      [table],
      (rows) => onData(rows || []),
      onError,
    );
  });
  return () => { stopped = true; unsub(); };
}

export const liveLeadership = (onData, onError) =>
  liveForSchool('leadership', (q) => q.order('role'), (rows) => onData(leadershipFromRows(rows)), onError);

export const liveInstructors = (onData, onError) =>
  liveForSchool('instructors', (q) => q, (rows) => onData(rows.map(fromRow)), onError);

// setDoc(doc(db, 'leadership', key), data, { merge: true }): update the row
// with this key, or insert it. Only the given fields change.
export async function saveLeadership(key, data) {
  const row = toRow(data, ['id', 'schoolId', 'createdAt', '_rosterSync']);
  if ('_rosterSync' in (data || {})) row.roster_sync = !!data._rosterSync;
  row.updated_at = new Date().toISOString();
  const { data: updated, error } = await supabase.from('leadership').update(row).eq('key', key).select('id');
  if (error) throw error;
  if (updated?.length) return;
  const { error: insErr } = await supabase.from('leadership').insert({ key, ...row });
  if (insErr) throw insErr;
}

export async function deleteLeadership(key) {
  const { error } = await supabase.from('leadership').delete().eq('key', key);
  if (error) throw error;
}
