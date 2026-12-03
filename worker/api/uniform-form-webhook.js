// /api/uniform-form-webhook
//
// POST ?school=<slug>  { secret, responses, submittedAt }
//   From Google Apps Script on a school's uniform request Google Form. Stores
//   the answers in uniform_form_requests, linked to the matching roster cadet
//   ("Last, First" name, company and LET level) when there is one.
// GET ?action=secret  (signed in, staff 70+ or S4)
//   Returns { url, secret } for the caller's school to paste into Apps Script.
//
// Each school's secret is derived from APP_SECRET (worker/lib/tokens.js).
//
// Apps Script (onFormSubmit trigger on the form's spreadsheet):
//   function onFormSubmit(e) {
//     UrlFetchApp.fetch('<url>', { method: 'post', contentType: 'application/json',
//       payload: JSON.stringify({ secret: '<secret>', responses: e.namedValues,
//         submittedAt: new Date().toISOString() }), muteHttpExceptions: true });
//   }

import { requireUser } from '../lib/auth.js';
import { appUrl, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';
import { safeEqual, schoolToken } from '../lib/tokens.js';

export default async function uniformFormWebhook(request, env) {
  const params = new URL(request.url).searchParams;

  if (request.method === 'GET' && params.get('action') === 'secret') {
    const { profile } = await requireUser(request, env);
    if (profile.level < 70 && !(profile.level >= 1 && profile.role === 'company_s4_assistant')) {
      return fail(403, 'Insufficient permission');
    }
    const { data: school } = await adminClient(env).from('schools').select('slug').eq('id', profile.school_id).maybeSingle();
    return json({
      url: `${appUrl(env, request)}/api/uniform-form-webhook?school=${encodeURIComponent(school?.slug || '')}`,
      secret: await schoolToken(env, 'uniform-form', profile.school_id),
    });
  }
  if (request.method !== 'POST') return methodNotAllowed('GET, POST');
  if (!env.APP_SECRET) return fail(500, 'Webhook secret not configured');

  const db = adminClient(env);
  const { data: school } = await db.from('schools').select('id').eq('slug', params.get('school') || '')
    .eq('status', 'active').maybeSingle();
  // Same reply for an unknown school as for a wrong secret.
  const { secret, responses, submittedAt } = await readJson(request);
  if (!school || !(await safeEqual(secret || '', await schoolToken(env, 'uniform-form', school.id)))) {
    return fail(401, 'Invalid secret');
  }

  const rl = await checkRateLimit(env, `uniform-form-webhook:${school.id}`, 50, 300);
  if (!rl.allowed) return json({ ok: false, skipped: true, reason: 'rate_limited' });

  if (!responses || typeof responses !== 'object') return fail(400, 'Missing or invalid responses');
  const answers = {};
  for (const [q, a] of Object.entries(responses)) answers[q] = Array.isArray(a) && a.length === 1 ? a[0] : a;

  const findKey = (word) => Object.keys(answers).find((k) => k.toLowerCase().includes(word));
  const nameKey = findKey('name');
  const companyKey = findKey('company');
  const letKey = findKey('let');
  const match = nameKey
    ? await findRosterEntry(db, school.id, answers[nameKey], companyKey ? answers[companyKey] : null, letKey ? answers[letKey] : null)
    : null;

  // Double-submits within 30 minutes are acknowledged but not stored again.
  if (match?.rosterName) {
    const since = new Date(Date.now() - 30 * 60000).toISOString();
    const { data: dupe } = await db.from('uniform_form_requests').select('id')
      .eq('school_id', school.id).eq('roster_name', match.rosterName).gte('created_at', since).limit(1);
    if (dupe?.length) return json({ ok: false, skipped: true, reason: 'duplicate' });
  }

  const { error } = await db.from('uniform_form_requests').insert({
    school_id: school.id,
    responses: answers,
    submitted_at: submittedAt && !Number.isNaN(Date.parse(submittedAt)) ? submittedAt : new Date().toISOString(),
    status: 'new',
    source: 'google-form',
    roster_id: match?.rosterId ?? null,
    linked_user_id: match?.linkedUserId ?? null,
    roster_name: match?.rosterName ?? null,
    roster_company: match?.rosterCompany ?? null,
    roster_rank: match?.rosterRank ?? null,
    match_confidence: match?.matchConfidence ?? null,
  });
  if (error) {
    console.error('uniform-form-webhook write failed:', error.message);
    return fail(500, 'Failed to store submission');
  }
  return json({ ok: true });
}

async function findRosterEntry(db, schoolId, nameLastFirst, company, letLevel) {
  if (typeof nameLastFirst !== 'string') return null;
  const i = nameLastFirst.indexOf(',');
  if (i === -1) return null;
  const last = nameLastFirst.slice(0, i).trim();
  const first = nameLastFirst.slice(i + 1).trim();
  if (!first || !last) return null;
  const fullName = `${first} ${last}`;

  const base = () => db.from('roster').select('id, full_name, company, rank, let_level, linked_user_id')
    .eq('school_id', schoolId).ilike('full_name', fullName.replace(/[%_\\]/g, '\\$&')).limit(1);
  let row = null;
  let confidence = 'medium';
  if (company) {
    const { data } = await base().eq('company', company);
    row = data?.[0] || null;
    if (row) confidence = 'high';
  }
  if (!row) {
    const { data } = await base();
    row = data?.[0] || null;
  }
  if (!row) return null;
  if (confidence === 'high' && letLevel && row.let_level
      && String(letLevel).replace(/\D/g, '') !== String(row.let_level).replace(/\D/g, '')) {
    confidence = 'medium';
  }
  return {
    rosterId: row.id, linkedUserId: row.linked_user_id || null, rosterName: row.full_name || fullName,
    rosterCompany: row.company || null, rosterRank: row.rank || null, matchConfidence: confidence,
  };
}
