// POST /api/notify
//
// Notification email dispatcher. Body field `handler` selects:
//   'cycle' | 'forms' | 'supply' | 'uniform'  — signed-in staff; recipients are
//      looked up by role in the caller's own school only.
//   'recommend-ribbon' — public ribbon recommendation (no sign-in); stores a
//      pending row in ribbon_recommendations for the school named by
//      schoolId or schoolSlug.
// Token: Authorization header or idToken in the body.

import { requireUser, roleLevel } from '../lib/auth.js';
import { clientIp, escapeHtml, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';
import { emailLayout, getSchool, schoolLabel, schoolMembers, sendEmail, uniqueByEmail } from '../lib/email.js';

export default async function notify(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const body = await readJson(request);
  const sub = body.handler;

  if (sub === 'recommend-ribbon') return recommendRibbon(env, body, clientIp(request));

  const handlers = { cycle, forms, supply, uniform };
  if (!handlers[sub]) return fail(400, 'Missing or invalid handler field');

  const rl = await checkRateLimit(env, `notify-${sub}:${clientIp(request)}`, 10, 60);
  if (!rl.allowed) return fail(429, 'Too many requests');

  const { profile } = await requireUser(request, env, { token: body.idToken });
  if (profile.level < 1) return fail(403, 'Account pending approval');

  const school = await getSchool(env, profile.school_id);
  const ctx = {
    env, body, school,
    caller: { email: profile.email, fullName: profile.full_name || '', role: profile.role, company: profile.company || '', level: profile.level },
    byRole: (...roles) => schoolMembers(env, profile.school_id, { roles }).then((rows) => rows.map(toPerson)),
    send: (to, subject, message, footnote) => sendEmail(env, {
      to, subject, fromName: schoolLabel(school),
      html: emailLayout({ school, heading: subject, message, footnote }),
    }),
  };
  return handlers[sub](ctx);
}

const toPerson = (p) => ({ email: p.email, fullName: p.full_name || '', uid: p.user_id, company: p.company || '' });

const P = 'margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;';
const P24 = 'margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;';
const B = 'color:#0f172a;';

// ── cycle ───────────────────────────────────────────────────────────────────
// type 'finalize' | 'send-back' | 's6-reminder'
async function cycle({ body, caller, byRole, send }) {
  const { type, cycleNumber, company, submitterName, note, cartName } = body;
  if (!type) return fail(400, 'Missing type');
  const ROLES = new Set([
    'district_army_instructor', 'senior_army_instructor', 'army_instructor',
    'battalion_commander', 'battalion_xo', 'battalion_csm', 'sergeant_major',
    's1_adjutant', 's3_operations', 's6_technology',
    'company_commander', 'company_xo', 'company_1sg', 'company_master_sergeant',
    'company_s1_assistant', 'company_s3_assistant', 'company_s6_assistant',
  ]);
  if (!ROLES.has(caller.role)) return fail(403, 'Insufficient role to send cycle notifications');

  if (type === 'finalize') {
    if (!cycleNumber || !company) return fail(400, 'Missing cycleNumber or company');
    const people = uniqueByEmail([
      ...await byRole('s1_adjutant', 's3_operations', 'battalion_xo', 'battalion_commander'),
      { email: caller.email, fullName: caller.fullName },
    ]);
    const subject = `Cadet Challenge #${escapeHtml(cycleNumber)} Submitted — ${escapeHtml(company)} Company`;
    const message = `
      <p style="${P}"><strong style="${B}">${escapeHtml(submitterName || caller.fullName)}</strong> has finalized and submitted
        <strong style="${B}">Cadet Challenge #${escapeHtml(cycleNumber)}</strong> records for
        <strong style="${B}">${escapeHtml(company)} Company</strong>.</p>
      <p style="${P24}">Log in to the Command Portal to review the records. If corrections are needed,
        use the <em>Send Back</em> option on the Cadet Challenge page.</p>`;
    await Promise.allSettled(people.map((u) => send(u.email, subject, message)));
    return json({ ok: true, sent: people.length });
  }

  if (type === 'send-back') {
    if (!cycleNumber || !company) return fail(400, 'Missing cycleNumber or company');
    const targets = (await byRole('company_s1_assistant')).filter((u) => u.company === company);
    const subject = `Action Required: Cadet Challenge #${escapeHtml(cycleNumber)} Sent Back — ${escapeHtml(company)} Company`;
    const message = `
      <p style="${P}"><strong style="${B}">Battalion S1</strong> has returned
        <strong style="${B}">Cadet Challenge #${escapeHtml(cycleNumber)}</strong> for
        <strong style="${B}">${escapeHtml(company)} Company</strong> for corrections.</p>
      ${note ? `<div style="background:#fef9c3;border-left:4px solid #eab308;padding:12px 16px;border-radius:4px;margin:0 0 24px;">
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600;">Note from Battalion S1:</p>
        <p style="margin:8px 0 0;font-size:14px;color:#78350f;">${escapeHtml(note)}</p>
      </div>` : ''}
      <p style="${P24}">Please log in to the Command Portal, make the necessary corrections, and re-submit the cycle.</p>`;
    await Promise.allSettled(targets.map((u) => send(u.email, subject, message)));
    return json({ ok: true, sent: targets.length });
  }

  if (type === 's6-reminder') {
    const { assistantEmail } = body;
    if (!assistantEmail) return fail(400, 'Missing assistantEmail');
    // Only real S6 assistants in the caller's school can be emailed.
    const assistant = (await byRole('company_s6_assistant')).find((u) => u.email === assistantEmail);
    if (!assistant) return fail(403, 'Target is not a registered S6 assistant');
    const subject = `Reminder: S6 Checklist Incomplete — ${escapeHtml(cartName || 'Cart')}`;
    const message = `
      <p style="${P}">This is a reminder that the end-of-class checklist for
        <strong style="${B}">${escapeHtml(cartName || 'your assigned cart')}</strong> has not been submitted yet for today.</p>
      <p style="${P24}">Please log in to the Command Portal and complete the S6 checklist as soon as possible.</p>`;
    await send(assistant.email, subject, message);
    return json({ ok: true });
  }

  return fail(400, `Unknown type: ${type}`);
}

// ── forms ───────────────────────────────────────────────────────────────────
async function forms({ body, caller, byRole, send }) {
  const { eventTitle, eventScope, eventCompany, dueDate, pendingCadets = [] } = body;
  if (!eventTitle) return fail(400, 'Missing eventTitle');
  const ALLOWED = ['s1_adjutant', 'senior_army_instructor', 'army_instructor', 's3_operations',
    'battalion_commander', 'battalion_xo', 'battalion_csm', 'sergeant_major'];
  if (!ALLOWED.includes(caller.role)) return fail(403, 'Not authorized to send reminders');
  if (!Array.isArray(pendingCadets) || pendingCadets.length === 0) return fail(400, 'No pending cadets — nothing to send');
  if (pendingCadets.length > 500) return fail(400, 'pendingCadets exceeds maximum size (500)');

  const [s1s, allXOs] = await Promise.all([byRole('s1_adjutant'), byRole('company_xo')]);
  const companies = eventScope === 'company'
    ? [eventCompany]
    : [...new Set(pendingCadets.map((c) => c.company).filter(Boolean))];
  const xos = allXOs.filter((xo) => companies.includes(xo.company));

  const title = escapeHtml(eventTitle);
  const due = escapeHtml(dueDate);
  const scopeLabel = eventScope === 'battalion' ? 'Battalion-Wide' : `${eventCompany} Company`;
  const msg = (count, scope) => `
    <div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px 16px;border-radius:4px;margin:0 0 24px;">
      <p style="margin:0;font-size:13px;color:#991b1b;font-weight:700;">Form Past Due</p>
      <p style="margin:6px 0 0;font-size:14px;color:#7f1d1d;">
        <strong>${count} cadet${count !== 1 ? 's have' : ' has'} not yet turned in</strong>
        the <strong>${title}</strong> form (${escapeHtml(scope)}). The due date was <strong>${due}</strong>.
      </p>
    </div>
    <p style="${P24}">Log in to the Command Portal &#8594; <strong>S1 Tracker</strong> to view the full list of
      pending cadets, mark submissions as turned in, or attach proof of submission.</p>`;

  const byCompany = {};
  pendingCadets.forEach((c) => { const co = c.company || 'Unknown'; (byCompany[co] ||= []).push(c); });

  const tasks = [];
  for (const u of uniqueByEmail(s1s)) {
    const n = pendingCadets.length;
    tasks.push(send(u.email, `Overdue Form Reminder — ${title} (${n} cadet${n !== 1 ? 's' : ''} pending)`, msg(n, scopeLabel)));
  }
  for (const xo of uniqueByEmail(xos)) {
    if (s1s.some((s) => s.email === xo.email)) continue;
    const n = (byCompany[xo.company] || []).length;
    if (!n) continue;
    tasks.push(send(xo.email,
      `Overdue Form Reminder — ${title} (${n} cadet${n !== 1 ? 's' : ''} pending in ${escapeHtml(xo.company)} Co.)`,
      msg(n, `${xo.company} Company`)));
  }
  const results = await Promise.allSettled(tasks);
  const sent = results.filter((r) => r.status === 'fulfilled').length;
  const failed = results.length - sent;
  if (sent === 0) return json({ ok: false, error: 'All emails failed to send', failed }, 500);
  return json({ ok: true, sent, failed });
}

// ── supply ──────────────────────────────────────────────────────────────────
async function supply({ body, caller, byRole, send }) {
  const { category, item, quantity, unit, reason, priority } = body;
  if (!item || !quantity) return fail(400, 'Missing required fields');
  if (roleLevel(caller.role) < 45) return fail(403, 'Insufficient role to send supply notifications');

  const recipients = uniqueByEmail(await byRole('senior_army_instructor', 'army_instructor'));
  if (!recipients.length) return json({ ok: true, sent: 0, message: 'No instructor recipients found' });

  const safePriority = ['Low', 'Medium', 'Urgent'].includes(priority) ? priority : 'Low';
  const color = safePriority === 'Urgent' ? '#ef4444' : safePriority === 'Medium' ? '#eab308' : '#64748b';
  const subject = `${safePriority === 'Urgent' ? '🔴 URGENT — ' : ''}Supply Request: ${escapeHtml(item)} (${escapeHtml(caller.fullName)})`;
  const row = (label, value, shade) => `
      <tr${shade ? ' style="background:#f8fafc;"' : ''}>
        <td style="padding:10px 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#64748b;width:40%;">${label}</td>
        <td style="padding:10px 12px;font-size:14px;color:#0f172a;">${value}</td>
      </tr>`;
  const message = `
    <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.6;">A new supply request has been submitted and is awaiting your review.</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      ${row('Requested By', `${escapeHtml(caller.fullName)}${caller.company ? ` · ${escapeHtml(caller.company)} Co.` : ''}`, true)}
      ${row('Category', escapeHtml(category || '—'))}
      ${row('Item', escapeHtml(item), true)}
      ${row('Quantity', `${escapeHtml(String(quantity))} ${escapeHtml(unit || '')}`)}
      ${row('Priority', `<span style="font-size:11px;font-weight:900;text-transform:uppercase;color:${color};letter-spacing:1px;">${safePriority}</span>`, true)}
      ${row('Reason', `<em>"${escapeHtml(reason || '—')}"</em>`)}
    </table>
    <p style="margin:0;font-size:13px;color:#64748b;">Log in to the Command Portal to approve, deny, or request more information.</p>`;
  const results = await Promise.allSettled(recipients.map((u) => send(u.email, subject, message)));
  const failed = results.filter((r) => r.status === 'rejected').map((r) => r.reason?.message || 'Unknown');
  if (failed.length === results.length) return json({ ok: false, error: 'All emails failed', failed }, 500);
  return json({ ok: true, sent: results.length - failed.length, failed });
}

// ── uniform ─────────────────────────────────────────────────────────────────
// type 'submit' | 'pending' | 'item-request'
async function uniform({ body, caller, byRole, send }) {
  const { type, company, submitterName, recordCount, cadetName, editorName, item, detail, requesterName } = body;
  if (!type) return fail(400, 'Missing type');
  const ROLES = new Set([
    'district_army_instructor', 'senior_army_instructor', 'army_instructor',
    'battalion_commander', 'battalion_xo', 'battalion_csm', 'sergeant_major', 's4_logistics',
    'company_commander', 'company_xo', 'company_1sg', 'company_master_sergeant', 'company_s4_assistant',
  ]);
  if (!ROLES.has(caller.role)) return fail(403, 'Insufficient role to send uniform notifications');
  if (!company) return fail(400, 'Missing company');
  const co = escapeHtml(company);

  if (type === 'submit') {
    const people = uniqueByEmail([
      ...await byRole('s4_logistics', 'battalion_xo', 'battalion_commander'),
      { email: caller.email, fullName: caller.fullName },
    ]);
    const n = Number(recordCount) || 0;
    const subject = `Uniform Sizes Submitted — ${co} Company`;
    const message = `
      <p style="${P}"><strong style="${B}">${escapeHtml(submitterName || caller.fullName)}</strong> has submitted
        uniform size records for <strong style="${B}">${co} Company</strong> (${n} cadet${n !== 1 ? 's' : ''}).</p>
      <p style="${P24}">Log in to the Command Portal &#8594; Uniform Sizes to review the submitted records.</p>`;
    await Promise.allSettled(people.map((u) => send(u.email, subject, message)));
    return json({ ok: true, sent: people.length });
  }

  if (type === 'pending') {
    const s4 = uniqueByEmail(await byRole('s4_logistics'));
    const subject = `Uniform Sizes Updated — ${co} Company (Pending Review)`;
    const message = `
      <p style="${P}"><strong style="${B}">${escapeHtml(editorName || caller.fullName)}</strong> has updated
        the uniform sizes for <strong style="${B}">${escapeHtml(cadetName || 'a cadet')}</strong>
        in <strong style="${B}">${co} Company</strong> after the records were already submitted.</p>
      <div style="background:#fff7ed;border-left:4px solid #f97316;padding:12px 16px;border-radius:4px;margin:0 0 24px;">
        <p style="margin:0;font-size:13px;color:#9a3412;font-weight:600;">Action Required</p>
        <p style="margin:8px 0 0;font-size:14px;color:#7c2d12;">Log in to the Command Portal &#8594; Uniform Sizes, select
          <strong>${co} Company</strong>, and click <strong>Acknowledge</strong> to confirm you have reviewed the changes.</p>
      </div>`;
    await Promise.allSettled(s4.map((u) => send(u.email, subject, message)));
    return json({ ok: true, sent: s4.length });
  }

  if (type === 'item-request') {
    const s4 = uniqueByEmail(await byRole('s4_logistics'));
    const subject = `New Uniform Request — ${escapeHtml(cadetName || 'Unknown Cadet')} (${co} Company)`;
    const message = `
      <p style="${P}"><strong style="${B}">${escapeHtml(requesterName || caller.fullName)}</strong> has logged a
        new uniform item request that requires your review.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px 20px;margin:0 0 24px;">
        <p style="margin:0 0 8px;font-size:13px;color:#64748b;"><strong style="${B}">Cadet:</strong> ${escapeHtml(cadetName || '—')}</p>
        <p style="margin:0 0 8px;font-size:13px;color:#64748b;"><strong style="${B}">Company:</strong> ${co}</p>
        <p style="margin:0;font-size:13px;color:#64748b;"><strong style="${B}">Item:</strong> ${escapeHtml(item || '—')}${detail ? ` — ${escapeHtml(detail)}` : ''}</p>
      </div>
      <p style="${P24}">Log in to the Command Portal &#8594; Uniform Items to review and approve or deny this request.</p>`;
    await Promise.allSettled(s4.map((u) => send(u.email, subject, message)));
    return json({ ok: true, sent: s4.length });
  }

  return fail(400, `Unknown type: ${type}`);
}

// ── recommend-ribbon (public) ───────────────────────────────────────────────
async function recommendRibbon(env, body, ip) {
  const rl = await checkRateLimit(env, `ribbon-recommend:${ip}`, 10, 3600);
  if (!rl.allowed) return fail(429, 'Too many submissions — please try again later.', {}, { 'Retry-After': '3600' });

  const { cadetDisplayName, recommenderName, reason, ribbonTypeId, ribbonName, ribbonCode,
    recommenderEmail, recommenderRelation, rosterDocId, cadetCompany, schoolId, schoolSlug } = body;
  const str = (v, min, max, label) => {
    if (typeof v !== 'string' || v.trim().length < min) return `${label} required${min > 1 ? ` (min ${min} chars)` : ''}`;
    if (v.trim().length > max) return `${label} too long (max ${max} chars)`;
    return null;
  };
  const problem = str(cadetDisplayName, 2, 200, 'cadetDisplayName') || str(recommenderName, 2, 200, 'recommenderName')
    || str(reason, 10, 2000, 'reason') || str(ribbonTypeId, 1, 100, 'ribbonTypeId') || str(ribbonName, 1, 200, 'ribbonName');
  if (problem) return fail(400, problem);

  const db = adminClient(env);
  let q = db.from('schools').select('id').eq('status', 'active');
  if (schoolId) q = q.eq('id', schoolId);
  else if (schoolSlug) q = q.eq('slug', schoolSlug);
  else return fail(400, 'schoolId or schoolSlug required');
  const { data: school } = await q.maybeSingle();
  if (!school) return fail(404, 'School not found');

  const uuid = (v) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
  const { error } = await db.from('ribbon_recommendations').insert({
    school_id: school.id,
    roster_doc_id: uuid(rosterDocId),
    cadet_display_name: cadetDisplayName.trim(),
    cadet_company: String(cadetCompany || '').slice(0, 100),
    ribbon_type_id: uuid(ribbonTypeId),
    ribbon_name: String(ribbonName).slice(0, 200),
    ribbon_code: String(ribbonCode || '').slice(0, 50),
    reason: reason.trim(),
    recommender_name: recommenderName.trim(),
    recommender_email: String(recommenderEmail || '').trim().slice(0, 200),
    recommender_relation: String(recommenderRelation || '').slice(0, 100),
    source: 'public_form',
    status: 'pending',
  });
  if (error) {
    console.error('recommend-ribbon insert error:', error.message);
    return fail(502, 'Failed to submit recommendation');
  }
  return json({ success: true }, 201);
}
