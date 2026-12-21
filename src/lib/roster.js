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
  const row = toRow(rest, ['id', 'schoolId', 'createdAt', 'updatedAt', 'cadetNumber', 'createdBy', 'photoReleaseAt', 'photoReleaseBy']);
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
// Both fill themselves: leadership from the roster, instructors from the
// SAI/AI accounts (20261221070000_leadership_auto_sync.sql).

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

// The public site's leadership: what the photo release allows (name hidden
// for "without names", photo only when cleared). Visitors can't read the
// leadership table itself; the database fills it from the roster.
export function livePublicLeadership(onData, onError) {
  let unsub = () => {};
  let stopped = false;
  getCurrentSchoolId().then((sid) => {
    if (stopped) return;
    if (!sid) { onData([]); return; }
    unsub = live(
      () => supabase.rpc('public_leadership', { p_school: sid }),
      ['leadership'],
      (rows) => onData((rows || []).map(fromRow)),
      onError,
    );
  });
  return () => { stopped = true; unsub(); };
}

// SAI first, then AI, by name.
export const liveInstructors = (onData, onError) =>
  liveForSchool('instructors', (q) => q.order('type', { ascending: false }).order('name'),
    (rows) => onData(rows.map(fromRow)), onError);

