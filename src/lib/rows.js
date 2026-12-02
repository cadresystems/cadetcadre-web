// src/lib/rows.js
//
// Row helpers for the Logistics & teams pages. They wrap fromRow/toRow from
// db.js with the two renames the porting guide asks for, so page code can keep
// its Firestore field names:
//   linkedUid  <-> linked_user_id
//   Firestore Timestamp fields <-> timestamptz (asTimestamp keeps .toDate()).

import { fromRow, toRow, asTimestamp } from './db';

// Row from the database -> object shaped like the old Firestore document.
// `timestamps` names camelCase fields to wrap with asTimestamp.
export function rowToDoc(row, timestamps = []) {
  if (!row) return row;
  const out = fromRow(row);
  if ('linkedUserId' in out) out.linkedUid = out.linkedUserId;
  for (const f of timestamps) if (f in out) out[f] = asTimestamp(out[f]);
  return out;
}

export const rowsToDocs = (rows, timestamps) => (rows || []).map((r) => rowToDoc(r, timestamps));

// Object -> row for insert/update. Only `fields` are kept (so stray keys never
// reach PostgREST as unknown columns). Dates and Timestamps become ISO strings.
export function docToRow(obj, fields) {
  const src = {};
  for (const f of fields) if (obj && obj[f] !== undefined) src[f] = obj[f];
  const out = toRow(src, []);
  if ('linked_uid' in out) { out.linked_user_id = out.linked_uid || null; delete out.linked_uid; }
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Date) out[k] = v.toISOString();
    else if (v && typeof v.toDate === 'function') out[k] = v.toDate().toISOString();
  }
  return out;
}

export const nowIso = () => new Date().toISOString();

// Firestore setDoc(..., { merge: true }) on a document with a meaningful id:
// update the row with that `key`, or insert it when there is none. `extra` is
// only written on insert (for example the company a status row belongs to).
export async function mergeByKey(supabase, table, key, row, extra = {}) {
  const { data, error } = await supabase.from(table).update(row).eq('key', key).select('id');
  if (error) throw error;
  if (data?.length) return data[0];
  const ins = await supabase.from(table).insert({ ...extra, ...row, key }).select('id').single();
  if (ins.error) throw ins.error;
  return ins.data;
}
