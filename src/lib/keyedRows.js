// src/lib/keyedRows.js
//
// Replaces Firestore `setDoc(doc(db, 'x', someKey), data, { merge: true })`
// for tables that keep the old meaningful document id in a `key` column with
// unique (school_id, key). See docs/SUPABASE_PORTING.md ("key" columns).
//
// Updates the caller's row with that key, or inserts it when there is none.
// Row-level security keeps both to the caller's own school, and school_id is
// filled in by the column default. `insertOnly` holds columns sent only when
// the row is new (for example a status that a merge must not overwrite).
// Not a Postgres upsert, because that would also try to update `key`, which
// the column grants don't allow.

import { supabase } from './supabase';
import { must } from './db';

export async function saveByKey(table, key, values, { insertOnly = {} } = {}) {
  const update = () => supabase.from(table).update(values).eq('key', key).select('id');
  const updated = must(await update());
  if (updated.length) return updated[0];
  const res = await supabase.from(table).insert({ ...insertOnly, ...values, key }).select('id').single();
  // Someone else created it between our update and insert: update theirs.
  if (res.error?.code === '23505') {
    const again = must(await update());
    if (again.length) return again[0];
  }
  return must(res);
}
