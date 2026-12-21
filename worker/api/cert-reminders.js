// Certification reminder emails: 90 and 30 days before an instructor's
// First Aid / CPR / AED or Good Teacher Certificate expires, to the instructor
// AND the staff of their district (Commander, MPC, Staff).
//
// Runs every day from the Worker's cron trigger (worker/index.js). It can also
// be started by hand:
//   POST /api/cert-reminders  { secret: <CRON_SECRET>, today?: 'YYYY-MM-DD' }
//
// The database decides who is due (cert_reminders_due) and remembers what was
// sent (mark_cert_reminded), so each reminder goes out once. A reminder whose
// email fails is not marked and is tried again the next day.
// See supabase/migrations/20261221070000_district_certifications.sql.

import { appUrl, clientIp, escapeHtml, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { safeEqual } from '../lib/tokens.js';
import { adminClient } from '../lib/supabase.js';
import { ctaButton, emailLayout, sendEmail } from '../lib/email.js';

export const CERT_LABELS = {
  first_aid: 'First Aid / CPR / AED',
  good_teacher: 'Good Teacher Certificate',
};

const DISTRICT = { name: 'CadetCadre', branding: { tagline: 'District Portal' } };

const fmtDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function daysLeft(expiresOn, today) {
  return Math.round((Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

// The two emails for one due certificate: one to the instructor, one to the
// district's staff (when there are any). Exported for the tests.
export function reminderEmails(row, { base, today }) {
  const cert = CERT_LABELS[row.cert_type] || row.cert_type;
  const days = daysLeft(row.expires_on, today);
  const when = `${fmtDate(row.expires_on)} (${days === 0 ? 'today' : days === 1 ? 'in 1 day' : `in ${days} days`})`;
  const name = escapeHtml(row.full_name);
  const banner = `<p style="margin:0 0 16px; padding:12px 16px; border-radius:12px; background:${row.stage === 30 ? '#fef2f2' : '#fffbeb'}; color:${row.stage === 30 ? '#991b1b' : '#92400e'}; font-size:14px; font-weight:700;">${escapeHtml(cert)} expires ${escapeHtml(when)}</p>`;
  const school = row.school_name ? ` at ${escapeHtml(row.school_name)}` : '';

  const out = [];
  if (row.email) {
    out.push({
      to: [row.email],
      subject: `Your ${cert} expires ${fmtDate(row.expires_on)}`,
      html: emailLayout({
        school: DISTRICT,
        heading: `Time to renew your ${escapeHtml(cert)}`,
        banner,
        message: `<p style="margin:0 0 24px; font-size:14px; line-height:1.6; color:#334155;">Hi ${name}, your ${escapeHtml(cert)} on file expires ${escapeHtml(when)}. Once you've renewed it, upload the new certificate so your district has it on record.</p>`,
        cta: ctaButton(`${base}/admin/certifications`, 'Upload new certificate'),
        footnote: `Your district's staff got a copy of this reminder.${row.stage === 90 ? ' You\'ll get one more reminder 30 days before it expires.' : ''}`,
      }),
    });
  }
  const staff = (row.district_emails || []).filter((e) => e && e.toLowerCase() !== row.email?.toLowerCase());
  if (staff.length) {
    out.push({
      to: staff,
      subject: `${row.full_name}'s ${cert} expires ${fmtDate(row.expires_on)}`,
      html: emailLayout({
        school: DISTRICT,
        heading: `${name}'s ${escapeHtml(cert)} is expiring`,
        banner,
        message: `<p style="margin:0 0 24px; font-size:14px; line-height:1.6; color:#334155;">${name}${school} has a ${escapeHtml(cert)} on file that expires ${escapeHtml(when)}. They got a reminder too.</p>`,
        cta: ctaButton(`${base}/admin/district/certifications`, 'Open certifications'),
        footnote: 'You get this because you are on the staff of their district.',
      }),
    });
  }
  return out;
}

export async function runCertReminders(env, { now = new Date(), today, base } = {}) {
  const day = today || now.toISOString().slice(0, 10);
  const db = adminClient(env);
  const { data: due, error } = await db.rpc('cert_reminders_due', { p_today: day });
  if (error) throw new Error(error.message);
  const link = base || appUrl(env);

  let sent = 0, failed = 0;
  for (const row of due || []) {
    try {
      const emails = reminderEmails(row, { base: link, today: day });
      for (const e of emails) await sendEmail(env, { ...e, fromName: 'CadetCadre Certifications' });
      const { error: markError } = await db.rpc('mark_cert_reminded', { p_id: row.cert_id, p_stage: row.stage });
      if (markError) throw new Error(markError.message);
      sent += 1;
    } catch (err) {
      failed += 1;
      console.error(`[cert-reminders] ${row.cert_id} failed:`, err?.message || err);
    }
  }
  return { today: day, due: (due || []).length, sent, failed };
}

export default async function certReminders(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const rl = await checkRateLimit(env, `cert-reminders:${clientIp(request)}`, 10, 300);
  if (!rl.allowed) return fail(429, 'Too many requests');
  const body = await readJson(request);
  if (!env.CRON_SECRET || !(await safeEqual(body.secret || '', env.CRON_SECRET))) return fail(401, 'Unauthorized');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || '') ? body.today : undefined;
  return json({ ok: true, ...(await runCertReminders(env, { today, base: appUrl(env, request) })) });
}
