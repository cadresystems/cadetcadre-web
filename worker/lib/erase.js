// Deletes a person for good: their data through erase_person() in the
// database (one transaction), then their files in R2.
//
// Each erasure is also written to R2 at erasures/<user id>.json, with random
// ids and no names or emails. It lives outside the database on purpose: when
// a database backup is restored, the people deleted since then come back with
// it, and this list is what replayErasures() uses to delete them again. It
// also holds the files still to delete if R2 failed halfway; the daily cron
// finishes those. /files/ never serves this folder.
// See docs/ACCOUNT_DELETION.md.

import { adminClient, must } from './supabase.js';

const LEDGER = 'erasures/';
const PROBE = 'erasure-check.json';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const decodeKey = (k) => { try { return k.split('/').map(decodeURIComponent).join('/'); } catch { return k; } };

async function deletePrefix(files, prefix) {
  let cursor;
  do {
    const page = await files.list({ prefix, cursor });
    if (page.objects.length) await files.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

const saveEntry = (env, entry) => env.FILES.put(`${LEDGER}${entry.userId}.json`, JSON.stringify(entry), {
  httpMetadata: { contentType: 'application/json' },
});

// Deletes the files an entry still lists, then saves it without them.
async function finishFiles(env, entry) {
  await deletePrefix(env.FILES, `private/${entry.userId}/`);
  if (entry.schoolId) await deletePrefix(env.FILES, `${entry.schoolId}/cadet-documents/${entry.userId}/`);
  if (entry.files.length) await env.FILES.delete(entry.files);
  await saveEntry(env, { ...entry, files: [], pending: false });
}

// records: also erase the school's records about them (roster entry,
// attendance, awards...). The caller must already have checked permission.
// Returns { found, nameShared, filesPending }.
export async function erasePerson(env, { userId, records = false, by = null, rosterIds = [] }) {
  if (!UUID.test(userId)) throw new Error('Invalid account id');
  if (!env.FILES) throw new Error('File storage is not configured, so nothing was deleted.');
  // If storage is down the list of files to delete would be lost, so find out
  // before touching the database.
  await env.FILES.put(PROBE, '{}', { httpMetadata: { contentType: 'application/json' } });
  const res = must(await adminClient(env).rpc('erase_person', {
    p_user: userId, p_records: records, p_by: by, p_roster: rosterIds,
  }));
  if (!res?.found) return { found: false, nameShared: false, filesPending: false };

  const entry = {
    userId,
    schoolId: res.schoolId || null,
    records,
    // Only needed to find the roster entry again when it was erased too.
    rosterIds: records ? [...new Set([...rosterIds, ...(res.rosterIds || [])])] : [],
    erasedAt: new Date().toISOString(),
    files: (res.files || []).map(decodeKey).filter((k) => res.schoolId && k.startsWith(`${res.schoolId}/`)),
    pending: true,
  };
  // The data is gone at this point: a storage problem must be reported, not
  // turned into "nothing happened".
  let filesPending = false;
  try {
    await saveEntry(env, entry);
    await finishFiles(env, entry);
  } catch (e) {
    console.error('erase: files not finished', e);
    filesPending = true;
  }
  return { found: true, nameShared: !!res.nameShared, filesPending };
}

async function* ledger(env) {
  let cursor;
  do {
    const page = await env.FILES.list({ prefix: LEDGER, cursor });
    for (const { key } of page.objects) {
      const obj = await env.FILES.get(key);
      if (obj) yield JSON.parse(await new Response(obj.body).text());
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

// Daily: delete files an earlier erasure couldn't.
export async function finishPendingErasures(env) {
  if (!env.FILES) return { finished: 0 };
  let finished = 0;
  for await (const entry of ledger(env)) {
    if (!entry.pending) continue;
    await finishFiles(env, entry);
    finished += 1;
  }
  return { finished };
}

// After restoring a database backup: erase again everyone who came back.
// Returns { checked, erased, failed }.
export async function replayErasures(env, by = null) {
  if (!env.FILES) throw new Error('File storage is not configured.');
  const entries = [];
  for await (const e of ledger(env)) entries.push(e);
  let erased = 0, failed = 0;
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100);
    const back = new Set(must(await adminClient(env).rpc('erased_still_present', {
      p_users: chunk.map((e) => e.userId), p_roster: chunk.flatMap((e) => e.rosterIds || []),
    })) || []);
    for (const e of chunk) {
      if (!back.has(e.userId) && !(e.rosterIds || []).some((r) => back.has(r))) continue;
      try {
        await erasePerson(env, { userId: e.userId, records: e.records, by, rosterIds: e.rosterIds || [] });
        erased += 1;
      } catch (err) {
        console.error(`erase: repeat failed for ${e.userId}`, err);
        failed += 1;
      }
    }
  }
  return { checked: entries.length, erased, failed };
}
