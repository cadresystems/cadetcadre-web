// Email through Resend (RESEND_API_KEY), branded with the sending school's name.
//
// EMAIL_FROM is the sending address, e.g. "CadetCadre <noreply@cadetcadre.com>";
// its domain must be verified in Resend. The display name is replaced with the
// school's name so cadets see who the message is from.

import { adminClient } from './supabase.js';
import { escapeHtml } from './http.js';

const DEFAULT_FROM = 'CadetCadre <noreply@cadetcadre.com>';

const schoolCache = new Map();

// The schools row (id, slug, name, short_name, branding), cached per isolate
// for five minutes. Returns a placeholder when the id is unknown.
export async function getSchool(env, schoolId) {
  const hit = schoolCache.get(schoolId);
  if (hit && hit.at > Date.now() - 300_000) return hit.school;
  let school = null;
  if (schoolId) {
    const { data } = await adminClient(env)
      .from('schools').select('id, slug, name, short_name, status, branding').eq('id', schoolId).maybeSingle();
    school = data || null;
  }
  school = school || { id: schoolId, slug: '', name: 'CadetCadre', short_name: null, branding: {} };
  schoolCache.set(schoolId, { school, at: Date.now() });
  return school;
}

export function schoolLabel(school) {
  return school?.short_name || school?.name || 'CadetCadre';
}

function fromAddress(env, displayName) {
  const from = env.EMAIL_FROM || DEFAULT_FROM;
  const m = from.match(/<([^>]+)>/);
  const address = m ? m[1] : from.trim();
  if (!displayName) return from;
  return `${String(displayName).replace(/[<>"\r\n]/g, '').slice(0, 60)} <${address}>`;
}

// fromName is the display name; pass schoolId instead to use the school's name.
// replyTo (optional) is where a reply goes instead of the no-reply sender.
export async function sendEmail(env, { to, subject, html, fromName, schoolId, replyTo }) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set for the Worker.');
  if (!fromName && schoolId) fromName = schoolLabel(await getSchool(env, schoolId));
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: fromAddress(env, fromName), to: Array.isArray(to) ? to : [to], subject, html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend send failed: ${await res.text()}`);
}

// Sends up to 100 emails per request. Throws { code: 'email_daily_limit' }
// when Resend's quota is used up. Returns { sent, failed }.
export async function sendEmailBatch(env, emails, fromName) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set for the Worker.');
  let sent = 0, failed = 0;
  for (let i = 0; i < emails.length; i += 100) {
    const chunk = emails.slice(i, i + 100).map((e) => ({ from: fromAddress(env, fromName), ...e }));
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      sent += Array.isArray(data?.data) ? data.data.length : chunk.length;
    } else if (res.status === 429) {
      const data = await res.json().catch(() => ({}));
      const err = new Error('Resend daily email limit reached');
      err.code = 'email_daily_limit';
      err.resendMessage = data?.message || 'Daily sending limit reached';
      throw err;
    } else {
      console.error(`Resend batch failed (chunk ${i / 100 + 1}): ${await res.text()}`);
      failed += chunk.length;
    }
  }
  return { sent, failed };
}

// The standard light email: dark header with the school name, white body,
// footer. heading/banner/message/cta/footnote are HTML the caller built
// (escape any user text with escapeHtml first).
// footer overrides the "automated message from the Command Portal" line.
export function emailLayout({ school, heading, banner = '', message = '', cta = '', footnote = '', footer = '' }) {
  const name = escapeHtml(school?.name || 'CadetCadre');
  const tagline = escapeHtml(school?.branding?.tagline || 'Command Portal');
  const address = school?.branding?.address ? `${name} · ${escapeHtml(school.branding.address)}` : name;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${heading}</title>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%; background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%; max-width:560px;">
          <tr>
            <td style="background-color:#0f172a; border-radius:16px 16px 0 0; padding:24px 32px; text-align:center;">
              <p style="margin:0; font-size:11px; font-weight:900; letter-spacing:2px; text-transform:uppercase; color:#eab308;">${name}</p>
              <p style="margin:4px 0 0; font-size:10px; letter-spacing:1px; text-transform:uppercase; color:#64748b;">${tagline}</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff; padding:32px;">
              <h1 style="margin:0 0 24px; font-size:20px; font-weight:900; color:#0f172a; letter-spacing:-0.3px;">${heading}</h1>
              ${banner}
              ${message}
              ${cta}
              ${footnote ? `<p style="margin:24px 0 0; font-size:11px; line-height:1.6; color:#94a3b8;">${footnote}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc; border-top:1px solid #e2e8f0; border-radius:0 0 16px 16px; padding:20px 32px; text-align:center;">
              <p style="margin:0; font-size:10px; color:#94a3b8;">${address}</p>
              <p style="margin:4px 0 0; font-size:10px; color:#94a3b8;">${footer || 'This is an automated message from the Command Portal. Please do not reply to this email.'}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// A yellow call-to-action button.
export function ctaButton(href, label, color = '#eab308', textColor = '#0f172a') {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
    <tr>
      <td style="border-radius:14px; background-color:${color};">
        <a href="${escapeHtml(href)}" target="_blank"
           style="display:inline-block; padding:16px 32px; font-size:13px; font-weight:900; letter-spacing:1px; text-transform:uppercase; color:${textColor}; text-decoration:none; border-radius:14px;">
          ${label}
        </a>
      </td>
    </tr>
  </table>`;
}

// Approved members of a school, optionally limited to some roles or a company.
// Returns [{ user_id, email, full_name, role, company, extra }] with an email.
export async function schoolMembers(env, schoolId, { roles, company } = {}) {
  let q = adminClient(env)
    .from('profiles')
    .select('user_id, email, full_name, role, company, extra')
    .eq('school_id', schoolId).eq('approved', true).eq('suspended', false);
  if (roles?.length) q = q.in('role', roles);
  if (company) q = q.eq('company', company);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []).filter((p) => p.email);
}

export function uniqueByEmail(people) {
  return [...new Map(people.filter((p) => p?.email).map((p) => [p.email.toLowerCase(), p])).values()];
}
