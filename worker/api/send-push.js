// POST /api/send-push  (also /api/send-message-push for the iOS app)
//
// Three modes, as before:
// 1. Broadcast push: title + body → Web Push to every approved member of the
//    caller's school (staff 70+).
// 2. Announcement email: announcementType 'global' | 'company' → email
//    (global: staff 70+; company: command 45+, own company unless 70+).
// 3. Message push: conversationId → Web Push to the conversation's other
//    participants (any approved member of the same school).
//
// The access token can come in the Authorization header or as idToken in the
// body (older callers).

import { requireUser, hasPerm } from '../lib/auth.js';
import { appUrl, clientIp, escapeHtml, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';
import { getSchool, schoolLabel, schoolMembers, sendEmailBatch } from '../lib/email.js';
import { pushToSchool } from '../lib/push.js';

export default async function sendPush(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');

  const burst = await checkRateLimit(env, `send-push:${clientIp(request)}`, 10, 60);
  if (!burst.allowed) return fail(429, 'Too many requests');

  const body = await readJson(request);
  const { idToken, title, announcementType, content, company, pdfUrl: rawPdfUrl, pdfFileName,
    conversationId, messageText } = body;
  const pushBody = body.body;

  const doPush = !!(title && pushBody);
  const doEmail = !!announcementType;
  const doMessage = !!conversationId;

  const { user, profile } = await requireUser(request, env, { token: idToken, withPermissions: !conversationId });
  const sid = profile.school_id;

  // ── Message push ──────────────────────────────────────────────────────────
  if (doMessage) {
    if (!messageText) return fail(400, 'Missing required fields');
    if (profile.level < 1) return fail(403, 'Account not approved');
    const { data: conv } = await adminClient(env)
      .from('conversations').select('*').eq('id', conversationId).eq('school_id', sid).maybeSingle();
    if (!conv) return fail(404, 'Conversation not found');
    const participants = conv.participant_user_ids || [];
    if (!participants.includes(user.id)) return fail(403, 'Not a participant');
    const recipients = participants.filter((u) => u && u !== user.id);
    if (!recipients.length) return json({ sent: 0 });
    // The sender's own name, never one from the request.
    const from = profile.full_name || 'New message';
    const text = String(messageText);
    const preview = text.length > 100 ? `${text.slice(0, 97)}…` : text;
    const r = await pushToSchool(env, { schoolId: sid, userIds: recipients },
      { title: String(from).slice(0, 80), body: preview, tag: `conv-${conversationId}`, url: '/admin/messages' });
    return json({ sent: r.sent, ...(r.devices === 0 ? { noTokens: true } : {}) });
  }

  // ── Broadcast push / announcement email ───────────────────────────────────
  if (!doPush && !doEmail) return fail(400, 'Missing title/body or announcementType');
  if (doEmail && !content) return fail(400, 'Missing content for announcement email');
  if (doEmail && !['global', 'company'].includes(announcementType)) return fail(400, 'Invalid announcementType');
  if (doEmail && announcementType === 'company' && !company) return fail(400, 'Missing company for company announcement');

  // Broadcasts need the role's "Post announcements" permission: school-wide
  // ones at battalion level (70+), company ones for your own company.
  const level = profile.level;
  const canPost = hasPerm(profile.perms, 'post_announcements');
  if ((doPush || doEmail) && !canPost) return fail(403, 'Your role needs the "Post announcements" permission');
  if (doPush && level < 70) return fail(403, 'Staff level (70+) required for push');
  if (doEmail && announcementType === 'global' && level < 70) return fail(403, 'Staff level (70+) required for global email');
  if (doEmail && announcementType === 'company' && level < 70
      && (profile.company || '').toLowerCase() !== String(company).toLowerCase()) {
    return fail(403, 'You can only send company announcements to your own company.');
  }

  const issuer = profile.full_name || 'Unknown';

  let pdfUrl = null;
  if (rawPdfUrl) {
    try {
      const parsed = new URL(rawPdfUrl, appUrl(env, request));
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') throw new Error('non-https');
      pdfUrl = parsed.href;
    } catch {
      return fail(400, 'pdfUrl must be a valid https:// URL');
    }
  }

  if (doEmail) {
    const cooldown = await checkRateLimit(env, `announ:cool:${user.id}`, 1, 600);
    if (!cooldown.allowed) {
      const secs = cooldown.ttl || 600;
      const mins = Math.ceil(secs / 60);
      return json({
        error: 'cooldown',
        message: `Please wait ${mins} more minute${mins !== 1 ? 's' : ''} before sending another announcement.`,
        retryAfterSeconds: secs,
      }, 429);
    }
  }

  const result = { ok: true };

  if (doPush) {
    const r = await pushToSchool(env, { schoolId: sid }, { title, body: pushBody, url: '/announcements' });
    result.pushSent = r.sent;
    result.pushFailed = r.failed;
  }

  if (doEmail) {
    const school = await getSchool(env, sid);
    const members = await schoolMembers(env, sid, announcementType === 'company' ? { company } : {});
    const optedOut = members.filter((m) => (m.extra || {}).emailAnnouncements === false).length;
    const recipients = members.filter((m) => (m.extra || {}).emailAnnouncements !== false);
    result.emailStats = { approved: members.length, noEmail: 0, optedOut, willReceive: recipients.length };

    if (recipients.length) {
      const label = schoolLabel(school);
      const subject = announcementType === 'company'
        ? `${company} Company Announcement — ${label}`
        : `Battalion-Wide Broadcast — ${label}`;
      const html = buildAnnouncementEmail({
        school, base: appUrl(env, request), type: announcementType, company, issuer, content, pdfUrl, pdfFileName,
      });
      try {
        const { sent, failed } = await sendEmailBatch(env, recipients.map((u) => ({ to: [u.email], subject, html })), label);
        result.emailSent = sent;
        result.emailFailed = failed;
      } catch (err) {
        if (err.code === 'email_daily_limit') {
          return json({
            error: 'email_daily_limit',
            message: 'Daily email limit reached — email notifications will resume tomorrow. The announcement was still posted.',
          }, 429);
        }
        throw err;
      }
    } else {
      result.emailSent = 0;
      result.emailFailed = 0;
    }
  }

  return json(result);
}

function buildAnnouncementEmail({ school, base, type, company, issuer, content, pdfFileName, pdfUrl }) {
  const isCompany = type === 'company';
  const name = escapeHtml(school?.name || 'CadetCadre');
  const headerLabel = isCompany ? `${escapeHtml(company)} Company Announcement` : 'Battalion-Wide Broadcast';
  const tagColor = isCompany ? '#3b82f6' : '#eab308';
  const tagBg = isCompany ? '#1e3a5f' : '#422006';
  const link = `${base}/announcements`;
  const pdfBlock = pdfUrl ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 0;">
      <tr><td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px;">
        <a href="${escapeHtml(link)}" style="text-decoration:none;color:#0f172a;">
          <span style="font-size:20px;">📎</span>
          <span style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(pdfFileName) || 'Attached PDF'}</span>
          <span style="font-size:11px;color:#94a3b8;font-weight:700;margin-left:4px;">View on portal ↗</span>
        </a>
      </td></tr>
    </table>` : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${headerLabel}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#f1f5f9;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;">
  <tr><td style="background:#0f172a;border-radius:16px 16px 0 0;padding:28px 32px;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">
      <tr>
        <td>
          <p style="margin:0;font-size:11px;font-weight:900;letter-spacing:2px;text-transform:uppercase;color:#eab308;">${name}</p>
          <p style="margin:4px 0 0;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#64748b;">Command Portal</p>
        </td>
        <td align="right">
          <span style="display:inline-block;background:${tagBg};color:${tagColor};font-size:9px;font-weight:900;letter-spacing:1.5px;text-transform:uppercase;padding:4px 10px;border-radius:6px;border:1px solid ${tagColor}40;">
            ${isCompany ? `${escapeHtml(company)} Co.` : 'Global Broadcast'}
          </span>
        </td>
      </tr>
    </table>
  </td></tr>
  <tr><td style="background:#eab308;height:3px;"></td></tr>
  <tr><td style="background:#fff;padding:36px 32px;">
    <p style="margin:0 0 6px;font-size:10px;font-weight:900;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;">${headerLabel}</p>
    <h1 style="margin:0 0 24px;font-size:22px;font-weight:900;color:#0f172a;line-height:1.2;">New Announcement</h1>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 24px;">
      <tr><td style="background:#f8fafc;border-left:4px solid #eab308;border-radius:0 12px 12px 0;padding:20px 24px;">
        <p style="margin:0;font-size:15px;line-height:1.7;color:#1e293b;font-style:italic;">"${escapeHtml(content).replace(/\n/g, '<br>')}"</p>
      </td></tr>
    </table>
    <p style="margin:0;font-size:12px;color:#64748b;">Posted by <strong style="color:#0f172a;">${escapeHtml(issuer)}</strong></p>
    ${pdfBlock}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 0;">
      <tr><td style="background:#eab308;border-radius:10px;padding:0;">
        <a href="${escapeHtml(link)}" style="display:inline-block;padding:13px 28px;font-size:12px;font-weight:900;letter-spacing:1.5px;text-transform:uppercase;color:#0f172a;text-decoration:none;">View Announcement →</a>
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;border-radius:0 0 16px 16px;padding:20px 32px;">
    <p style="margin:0;font-size:10px;color:#94a3b8;text-align:center;">${name}</p>
    <p style="margin:6px 0 0;font-size:10px;color:#94a3b8;text-align:center;">
      To opt out of announcement emails, visit <a href="${escapeHtml(`${base}/admin/profile`)}" style="color:#eab308;">My Profile</a> in the Command Portal.
    </p>
  </td></tr>
</table></td></tr></table></body></html>`;
}
