// src/lib/comms.js
//
// Shared helpers for the Communication & calendar pages (announcements,
// calendar, logs, newsletters, documents). Table rules are in
// supabase/migrations/*_communication_calendar.sql.

import { supabase } from './supabase';
import { fromRow, fromRows, getCurrentSchoolId, asTimestamp } from './db';

// Runs build(schoolId) for the school being viewed. Public tables
// (announcements, events, documents, newsletters) are readable for every
// active school, and district or platform accounts can read several, so
// every list is filtered to the current school.
export async function schoolQuery(build) {
  const sid = await getCurrentSchoolId();
  if (!sid) return { data: [], error: null };
  return build(sid);
}

// announcements / company_announcements rows -> the shape the pages used:
// `timestamp` behaves like a Firestore Timestamp and `expiresAt` is unix ms.
export function announcementFromRow(row) {
  const a = fromRow(row);
  if (!a) return a;
  a.timestamp = asTimestamp(a.timestamp);
  a.expiresAt = a.expiresAt ? new Date(a.expiresAt).getTime() : null;
  return a;
}
export const announcementsFromRows = (rows) => (rows || []).map(announcementFromRow);

// True when an announcement is still showing (no expiry, or not yet expired).
export const notExpired = (a, now = Date.now()) => !a.expiresAt || a.expiresAt > now;

// Converts the named fields to Firestore-like Timestamps on every row.
export function rowsWithTimestamps(rows, fields) {
  return fromRows(rows).map((r) => {
    for (const f of fields) if (f in r) r[f] = asTimestamp(r[f]);
    return r;
  });
}

// Date columns reject '', which the forms use for "no date".
export function blankToNull(obj, fields) {
  const out = { ...obj };
  for (const f of fields) if (out[f] === '') out[f] = null;
  return out;
}

// Current user id (for creator/issuer columns that RLS checks).
export async function currentUserId() {
  return (await supabase.auth.getUser()).data.user?.id || null;
}
