// POST /api/school-request
//
// The "Request your school" form, which asks one question at a time and saves
// each answer as it goes, so nobody needs a password (or an account) just to
// ask. Rows live in public.school_leads (see the *_school_leads.sql migration).
//
// Visitor actions (no sign-in; the browser keeps { id, token } for its lead):
//   { action: 'save', id?, token?, step, fields, captchaToken?, website? }
//       No id: starts a lead (Turnstile-checked) and returns { id, token }.
//       With id + token: saves more answers to that lead while it's a draft.
//   { action: 'submit', id, token, fields? }
//       Saves the last answers, checks everything needed is there, and sends
//       the request for review. Emails a confirmation to the requester and
//       the full request to the Cadre Systems admin (worker/lib/formEmails.js).
//   { action: 'accept', id, token }
//       The "set up your account" link from the approval email. Returns a
//       fresh one-time Supabase sign-in link that lands on /admin/set-password.
//       Our link lasts INVITE_DAYS, so it still works days later, while
//       Supabase's own links expire within the hour.
//
//   { action: 'load', id, token }
//       The "check your details" link an admin sent (/request?lead=&t=).
//       Returns the saved answers so the form opens filled in.
//
// Platform admin actions (Authorization: Bearer <access token>):
//   { action: 'approve', id?, fields?, slug, note?, district_id?, network_id? }
//       Create the login + school and email the "set up your account" invite.
//       With fields, the admin's edits are saved to the request first. With
//       no id, the admin is setting up a school that never sent a request:
//       the answers are saved as a new lead (source 'admin') and approved.
//       district_id / network_id place the school under its district and a
//       regiment or brigade (place_school()).
//   { action: 'send_setup', id?, fields?, note?, district_id?, network_id? }
//       "Let them set it up": saves the admin's answers (a new lead when no
//       id), puts the request back to draft and emails the school a link to
//       the request form with every answer filled in, to check and send.
//   { action: 'reply', id, body, subject? }
//       Emails the requester (Reply-To = the admin inbox) and keeps the
//       message in public.school_lead_messages.
//   { action: 'log_reply', id, body }
//       Keeps a reply the school sent to the admin inbox with the request.
//   { action: 'resend', id }                 new invite link, emailed again
// Declining needs no email, so the admin page calls decline_school_lead().

import { requireUser } from '../lib/auth.js';
import { adminClient, must } from '../lib/supabase.js';
import { appUrl, clientIp, escapeHtml, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { ctaButton, emailLayout, sendEmail } from '../lib/email.js';
import { turnstileOk } from '../lib/turnstile.js';
import {
  leadReplyEmail, leadSetupLinkEmail, schoolRequestConfirmation, schoolRequestNotification, sendFormEmails, sendInBackground,
} from '../lib/formEmails.js';

export const INVITE_DAYS = 14;
const BRANCHES = ['army', 'air_force', 'navy', 'marine_corps'];
const CADET_RANGES = ['under_50', '50_100', '100_200', '200_plus'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STEP_RE = /^[a-z_]{1,40}$/;

// Text fields a visitor may set, with their length limits.
const TEXT = {
  school_name: 120, city: 80, state: 40, district_name: 120,
  first_name: 60, last_name: 60, title: 80, email: 254, phone: 40, message: 2000,
};

const clip = (v, n) => String(v ?? '').replace(/\s+/g, (m) => (m.includes('\n') ? m : ' ')).trim().slice(0, n);

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Constant-time compare of two hex strings.
function sameHash(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Cleans what the visitor sent: only known fields, trimmed and clipped.
// Returns { row } or { error }.
export function cleanFields(fields = {}) {
  const row = {};
  for (const [k, n] of Object.entries(TEXT)) {
    if (k in fields) row[k] = clip(fields[k], n) || null;
  }
  if (row.email) {
    row.email = row.email.toLowerCase();
    if (!EMAIL_RE.test(row.email)) return { error: 'Enter a valid email address.' };
  }
  if ('branch' in fields) {
    if (!BRANCHES.includes(fields.branch)) return { error: 'Pick your program.' };
    row.branch = fields.branch;
  }
  if ('cadet_range' in fields) {
    if (fields.cadet_range && !CADET_RANGES.includes(fields.cadet_range)) return { error: 'Pick about how many cadets.' };
    row.cadet_range = fields.cadet_range || null;
  }
  return { row };
}

// What a lead needs before it can be sent for review. Returns a message or ''.
export function missingForSubmit(l) {
  if (!l.branch) return 'Pick your program.';
  if (!l.school_name || l.school_name.length < 3) return 'Enter your school\'s full name.';
  if (!l.city || !l.state) return 'Enter your school\'s city and state.';
  if (!l.first_name || !l.last_name) return 'Enter your first and last name.';
  if (!l.title) return 'Enter your role, like Senior Army Instructor.';
  if (!l.email || !EMAIL_RE.test(l.email)) return 'Enter your school email.';
  return '';
}

// What the admin must fill in to set up a school. Role, city and state help
// but aren't needed to create the account.
export function missingForApprove(l) {
  if (!l.branch) return 'Pick the program.';
  if (!l.school_name || l.school_name.length < 3) return 'Enter the school\'s full name.';
  if (!l.first_name || !l.last_name) return 'Enter the contact\'s first and last name.';
  if (!l.email || !EMAIL_RE.test(l.email)) return 'Enter the contact\'s email.';
  return '';
}

async function loadLead(db, id) {
  if (!ID_RE.test(String(id || ''))) return null;
  const { data, error } = await db.from('school_leads').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// The visitor's own token, or the one in a "check your details" link.
async function ownLead(db, body) {
  const lead = await loadLead(db, body.id);
  const hash = body.token ? await sha256(String(body.token)) : null;
  if (!lead || !hash || !(sameHash(lead.token_hash, hash) || sameHash(lead.setup_hash, hash))) {
    throw fail(404, 'We couldn\'t find your request. Start again from the first question.', { code: 'lost' });
  }
  return lead;
}

async function save(request, env, body, db) {
  const ip = clientIp(request);
  const { allowed } = await checkRateLimit(env, `school-request:${ip}`, 120, 3600);
  if (!allowed) return fail(429, 'Too many changes. Try again later.');

  const { row, error } = cleanFields(body.fields);
  if (error) return fail(400, error);
  if (body.step && STEP_RE.test(body.step)) row.last_step = body.step;
  row.updated_at = new Date().toISOString();

  if (!body.id) {
    if (body.website) return json({ ok: true, id: crypto.randomUUID(), token: newToken() }); // honeypot
    const started = await checkRateLimit(env, `school-request-new:${ip}`, 10, 3600);
    if (!started.allowed) return fail(429, 'Too many requests from this network. Try again later.');
    if (!(await turnstileOk(env, body.captchaToken, ip))) return fail(400, 'The bot check failed. Reload the page and try again.');
    const token = newToken();
    const created = must(await db.from('school_leads')
      .insert({ ...row, token_hash: await sha256(token) }).select('id').single());
    return json({ ok: true, id: created.id, token });
  }

  const lead = await ownLead(db, body);
  if (lead.status !== 'draft') return fail(409, 'Your request was already sent. We\'ll email you once it\'s reviewed.', { code: 'sent' });
  must(await db.from('school_leads').update(row).eq('id', lead.id));
  return json({ ok: true, id: lead.id });
}

async function submit(request, env, body, db, ctx) {
  const lead = await ownLead(db, body);
  if (lead.status !== 'draft') return json({ ok: true, email: lead.email, already: true });
  const { row, error } = cleanFields(body.fields);
  if (error) return fail(400, error);
  const merged = { ...lead, ...row };
  const missing = missingForSubmit(merged);
  if (missing) return fail(400, missing);
  if (!body.agree) return fail(400, 'Confirm you are an instructor or administrator for this program.');
  const now = new Date().toISOString();
  must(await db.from('school_leads').update({
    ...row, status: 'submitted', submitted_at: now, agreed_at: now, updated_at: now, last_step: 'sent',
  }).eq('id', lead.id).eq('status', 'draft'));
  const sent = { ...merged, submitted_at: now };
  sendInBackground(ctx, sendFormEmails(env, [
    schoolRequestConfirmation(sent),
    schoolRequestNotification(sent, env, `${appUrl(env, request)}/admin/platform`),
  ], 'school request'));
  return json({ ok: true, email: merged.email });
}

// The fields a visitor's form fills in, for the "check your details" link.
const FORM_FIELDS = ['branch', 'cadet_range', ...Object.keys(TEXT)];

async function loadForVisitor(request, env, body, db) {
  const ip = clientIp(request);
  const { allowed } = await checkRateLimit(env, `school-request-load:${ip}`, 30, 3600);
  if (!allowed) return fail(429, 'Too many tries. Try again later.');
  const lead = await ownLead(db, body);
  if (lead.status !== 'draft') {
    return fail(409, 'This request was already sent. We\'ll email you once it\'s reviewed.', { code: 'sent', email: lead.email });
  }
  const fields = Object.fromEntries(FORM_FIELDS.map((k) => [k, lead[k] ?? '']));
  return json({ ok: true, id: lead.id, fields, filledByAdmin: lead.source === 'admin' || !!lead.setup_sent_at });
}

function inviteEmail(lead, school, link) {
  const first = escapeHtml(lead.first_name || '');
  const name = escapeHtml(school.name);
  const p = (h) => `<p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">${h}</p>`;
  return emailLayout({
    school: { name: 'CadetCadre', branding: { tagline: 'JROTC unit management' } },
    heading: `${name} is approved`,
    message: p(`Hi ${first},`)
      + p(`Good news: your request to bring <b>${name}</b> to CadetCadre is approved. Your unit's site will live at <b>${escapeHtml(school.slug)}.cadetcadre.com</b>.`)
      + p('The last step is yours: choose a password, turn on two-step verification, and walk through a short setup of your unit (companies, roles and features). It takes about ten minutes.'),
    cta: ctaButton(link, 'Set up your account', '#3b82f6', '#ffffff'),
    footnote: `This link works for ${INVITE_DAYS} days. If you didn't ask to bring your school to CadetCadre, you can ignore this email.`,
  });
}

async function sendInvite(env, request, db, lead, school) {
  const token = newToken();
  const now = new Date().toISOString();
  must(await db.from('school_leads').update({ invite_hash: await sha256(token), invited_at: now, updated_at: now }).eq('id', lead.id));
  const link = `${appUrl(env, request)}/request/accept?id=${lead.id}&t=${token}`;
  let emailed = false;
  let emailError = null;
  try {
    await sendEmail(env, {
      to: lead.email,
      subject: `${school.name} is approved: set up your CadetCadre account`,
      html: inviteEmail(lead, school, link),
      fromName: 'CadetCadre',
    });
    emailed = true;
  } catch (err) {
    emailError = err?.message || String(err);
    console.error('school invite email failed:', emailError);
  }
  // The admin gets the link too, to send by hand if the email didn't go out.
  return { emailed, emailError, link };
}

async function requirePlatformAdmin(request, env, db) {
  const { user } = await requireUser(request, env, { allowNoProfile: true });
  const { data, error } = await db.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw fail(403, 'Only CadetCadre admins can review school requests.');
  return user;
}

// Where the admin places the school: a district and a JROTC level above it
// (a regiment or brigade). Admin-only, so not in cleanFields. New ones are
// made on the admin page first (create_district() / create_network()).
// Returns { row } or { error }.
export function cleanPlacement(body = {}) {
  const row = {};
  for (const k of ['district_id', 'network_id']) {
    if (!(k in body)) continue;
    const v = body[k] || null;
    if (v && !ID_RE.test(String(v))) return { error: 'Pick the district and command from the lists.' };
    row[k] = v;
  }
  return { row };
}

// Checks the admin's placement. Returns the columns to save on the lead.
async function placementFor(db, body, branch) {
  const { row, error } = cleanPlacement(body);
  if (error) throw fail(400, error);
  if (row.district_id) {
    const { data: d, error: dErr } = await db.from('districts').select('id').eq('id', row.district_id).maybeSingle();
    if (dErr) throw new Error(dErr.message);
    if (!d) throw fail(400, 'That district no longer exists. Pick another.');
  }
  if (row.network_id) {
    const { data: n, error: nErr } = await db.from('networks').select('id, kind, branch, status').eq('id', row.network_id).maybeSingle();
    if (nErr) throw new Error(nErr.message);
    if (!n || n.status !== 'active' || n.kind !== 'jrotc_command') throw fail(400, 'Pick an active regiment or brigade.');
    if (branch && n.branch && n.branch !== branch) throw fail(400, 'That regiment or brigade is for another branch. Pick one for this school\'s program.');
  }
  return row;
}

// Saves the admin's answers: updates the lead, or (no id) starts one for a
// school that never sent a request. Returns the lead as it now stands.
async function adminLead(db, admin, body, extra = {}) {
  const { row, error } = cleanFields(body.fields || {});
  if (error) throw fail(400, error);
  const now = new Date().toISOString();
  if (!body.id) {
    const created = must(await db.from('school_leads').insert({
      ...row, ...extra, source: 'admin', created_by: admin.id, last_step: 'admin',
      token_hash: await sha256(newToken()), // nobody holds this one; the setup link adds its own
      created_at: now, updated_at: now,
    }).select('*').single());
    return created;
  }
  const lead = await loadLead(db, body.id);
  if (!lead) throw fail(404, 'Request not found.');
  if (lead.status === 'approved') throw fail(409, 'That school is already set up.');
  if (Object.keys(row).length || Object.keys(extra).length) {
    must(await db.from('school_leads').update({ ...row, ...extra, updated_at: now }).eq('id', lead.id));
  }
  return { ...lead, ...row, ...extra };
}

async function approve(request, env, body, db) {
  const admin = await requirePlatformAdmin(request, env, db);
  const slug = String(body.slug || '').trim().toLowerCase();
  const { data: free, error: slugErr } = await db.rpc('school_slug_available', { p_slug: slug });
  if (slugErr) throw new Error(slugErr.message);
  if (!free) return fail(400, `${slug || 'That address'} is not available. Pick another address.`);

  // Check the answers (the request's, with the admin's edits) before saving.
  if (body.id) {
    const current = await loadLead(db, body.id);
    if (!current) return fail(404, 'Request not found.');
    if (current.status === 'approved') return fail(409, 'That school is already set up.');
    const { row, error } = cleanFields(body.fields || {});
    if (error) return fail(400, error);
    const missing = missingForApprove({ ...current, ...row });
    if (missing) return fail(400, missing);
  } else {
    const { row, error } = cleanFields(body.fields || {});
    if (error) return fail(400, error);
    const missing = missingForApprove(row);
    if (missing) return fail(400, missing);
  }
  // approve_school_lead() reviews 'submitted' requests: an admin can also set
  // up a school from an unfinished (or declined) one, so mark it submitted.
  const now = new Date().toISOString();
  const branch = cleanFields(body.fields || {}).row.branch || (body.id ? (await loadLead(db, body.id))?.branch : null);
  const placement = await placementFor(db, body, branch);
  const lead = await adminLead(db, admin, body, { status: 'submitted', ...placement });
  if (!lead.submitted_at) {
    must(await db.from('school_leads').update({ submitted_at: now }).eq('id', lead.id));
    lead.submitted_at = now;
  }

  // The login: an existing account with this email (and no school yet), or a
  // new one with no password. The person sets the password from the email.
  let userId = must(await db.rpc('school_lead_user', { p_email: lead.email }));
  let created = false;
  if (!userId) {
    const { data, error } = await db.auth.admin.createUser({ email: lead.email, email_confirm: true });
    if (error) throw new Error(error.message);
    userId = data.user.id;
    created = true;
  }
  const { data: schoolId, error } = await db.rpc('approve_school_lead', {
    p_lead: lead.id, p_slug: slug, p_user: userId, p_reviewer: admin.id, p_note: body.note ? String(body.note).slice(0, 2000) : null,
  });
  if (error) {
    if (created) await db.auth.admin.deleteUser(userId).catch(() => {});
    return fail(400, error.message, { id: lead.id });
  }
  // Its district and command, if the admin picked them. The school exists
  // by now, so a problem here is reported but doesn't undo the setup.
  let placeError = null;
  if (lead.district_id || lead.network_id) {
    const { error: pErr } = await db.rpc('place_school', {
      p_school: schoolId, p_admin: admin.id, p_district: lead.district_id || null, p_network: lead.network_id || null,
    });
    if (pErr) { placeError = pErr.message; console.error('place_school failed:', placeError); }
  }
  const school = { id: schoolId, slug, name: lead.school_name };
  const sent = await sendInvite(env, request, db, { ...lead, user_id: userId }, school);
  return json({ ok: true, id: lead.id, schoolId, placeError, ...sent });
}

// "Let them set it up": the school checks the filled-in form and sends it.
async function sendSetup(request, env, body, db) {
  const admin = await requirePlatformAdmin(request, env, db);
  const { row, error } = cleanFields(body.fields || {});
  if (error) return fail(400, error);
  if (body.id) {
    const current = await loadLead(db, body.id);
    if (!current) return fail(404, 'Request not found.');
    if (!(row.email || current.email)) return fail(400, 'Add the contact\'s email first.');
  } else if (!row.email) {
    return fail(400, 'Enter the contact\'s email.');
  }
  const branch = row.branch || (body.id ? (await loadLead(db, body.id))?.branch : null);
  const placement = await placementFor(db, body, branch);
  const token = newToken();
  const now = new Date().toISOString();
  const lead = await adminLead(db, admin, body, {
    ...placement,
    status: 'draft', submitted_at: null, agreed_at: null, reviewed_at: null, reviewed_by: null,
    setup_hash: await sha256(token), setup_sent_at: now,
    ...(body.note ? { decision_note: String(body.note).slice(0, 2000) } : {}),
  });
  const link = `${appUrl(env, request)}/request?lead=${lead.id}&t=${token}`;
  const email = leadSetupLinkEmail(lead, link, env);
  let emailed = false;
  let emailError = null;
  try {
    await sendEmail(env, email);
    emailed = true;
  } catch (err) {
    emailError = err?.message || String(err);
    console.error('school setup link email failed:', emailError);
  }
  await db.from('school_lead_messages').insert({
    lead_id: lead.id, direction: 'outbound', subject: email.subject, sent_by: admin.id, emailed,
    email_error: emailError ? emailError.slice(0, 500) : null,
    body: 'Sent the request form to check, with every answer filled in.',
  });
  return json({ ok: true, id: lead.id, emailed, emailError, link, setup: true });
}

async function reply(request, env, body, db) {
  const admin = await requirePlatformAdmin(request, env, db);
  const lead = await loadLead(db, body.id);
  if (!lead) return fail(404, 'Request not found.');
  if (!lead.email) return fail(400, 'This request has no email address yet.');
  const text = String(body.body || '').trim().slice(0, 10000);
  if (!text) return fail(400, 'Write a message first.');
  const email = leadReplyEmail(lead, { subject: body.subject, body: text }, env);
  let emailed = false;
  let emailError = null;
  try {
    await sendEmail(env, email);
    emailed = true;
  } catch (err) {
    emailError = err?.message || String(err);
    console.error('school request reply failed:', emailError);
  }
  const message = must(await db.from('school_lead_messages').insert({
    lead_id: lead.id, direction: 'outbound', subject: email.subject, body: text, sent_by: admin.id,
    emailed, email_error: emailError ? emailError.slice(0, 500) : null,
  }).select('*').single());
  return json({ ok: true, emailed, emailError, message });
}

async function logReply(request, env, body, db) {
  const admin = await requirePlatformAdmin(request, env, db);
  const lead = await loadLead(db, body.id);
  if (!lead) return fail(404, 'Request not found.');
  const text = String(body.body || '').trim().slice(0, 10000);
  if (!text) return fail(400, 'Paste their reply first.');
  const message = must(await db.from('school_lead_messages').insert({
    lead_id: lead.id, direction: 'inbound', body: text, sent_by: admin.id,
  }).select('*').single());
  return json({ ok: true, message });
}

async function resend(request, env, body, db) {
  await requirePlatformAdmin(request, env, db);
  const lead = await loadLead(db, body.id);
  if (!lead || lead.status !== 'approved' || !lead.school_id) return fail(409, 'Only approved requests have an invite.');
  const { data: school, error } = await db.from('schools').select('id, slug, name').eq('id', lead.school_id).single();
  if (error) throw new Error(error.message);
  return json({ ok: true, ...(await sendInvite(env, request, db, lead, school)) });
}

async function accept(request, env, body, db) {
  const ip = clientIp(request);
  const { allowed } = await checkRateLimit(env, `school-accept:${ip}`, 20, 3600);
  if (!allowed) return fail(429, 'Too many tries. Try again later.');
  const lead = await loadLead(db, body.id);
  const ok = lead && lead.status === 'approved' && lead.invite_hash && body.token
    && sameHash(lead.invite_hash, await sha256(String(body.token)));
  if (!ok) return fail(404, 'This link is not valid. Use the newest email we sent, or contact CadetCadre.', { code: 'invalid' });
  if (Date.now() - new Date(lead.invited_at).getTime() > INVITE_DAYS * 86400_000) {
    return fail(410, 'This link has expired. Contact CadetCadre and we\'ll send a new one.', { code: 'expired' });
  }
  const { data: user, error: uErr } = await db.auth.admin.getUserById(lead.user_id);
  if (uErr || !user?.user?.email) return fail(404, 'Your account could not be found. Contact CadetCadre.');
  const { data, error } = await db.auth.admin.generateLink({
    type: 'recovery', email: user.user.email, options: { redirectTo: `${appUrl(env, request)}/admin/set-password` },
  });
  if (error) throw new Error(error.message);
  if (!lead.accepted_at) {
    await db.from('school_leads').update({ accepted_at: new Date().toISOString() }).eq('id', lead.id);
  }
  return json({ ok: true, link: data.properties.action_link, school: lead.school_name });
}

export default async function schoolRequest(request, env, ctx) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const body = await readJson(request);
  const db = adminClient(env);
  switch (body.action) {
    case 'save': return save(request, env, body, db);
    case 'submit': return submit(request, env, body, db, ctx);
    case 'accept': return accept(request, env, body, db);
    case 'load': return loadForVisitor(request, env, body, db);
    case 'approve': return approve(request, env, body, db);
    case 'send_setup': return sendSetup(request, env, body, db);
    case 'reply': return reply(request, env, body, db);
    case 'log_reply': return logReply(request, env, body, db);
    case 'resend': return resend(request, env, body, db);
    default: return fail(400, 'Unknown action.');
  }
}
