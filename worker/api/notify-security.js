// POST /api/notify-security
//
// Emails the school's instructors and battalion commander right away when a
// high-severity security event happens. Caller must be command tier (45+);
// the actor's name and role come from their profile, never the body.
// Body: { event: 'self_edit_attempt'|'duplicate_role'|'mass_changes', targetName, targetId, notes }

import { requireUser } from '../lib/auth.js';
import { appUrl, escapeHtml, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { getSchool, schoolLabel, schoolMembers, sendEmail, uniqueByEmail } from '../lib/email.js';

const EVENTS = new Set(['self_edit_attempt', 'duplicate_role', 'mass_changes']);

export default async function notifySecurity(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const { idToken, event, targetName, targetId, notes } = await readJson(request);
  if (!event) return fail(400, 'Missing required fields');
  if (!EVENTS.has(event)) return fail(400, 'Invalid event type');

  const { user, profile } = await requireUser(request, env, { token: idToken });
  const rl = await checkRateLimit(env, `security:${user.id}`, 10, 3600);
  if (!rl.allowed) return fail(429, 'Rate limited');
  if (profile.level < 45) return fail(403, 'Insufficient role to send security alerts');

  const school = await getSchool(env, profile.school_id);
  const people = uniqueByEmail(await schoolMembers(env, profile.school_id, {
    roles: ['senior_army_instructor', 'army_instructor', 'battalion_commander'],
  }));

  const actorName = profile.full_name || user.id;
  const timestamp = new Date().toLocaleString('en-US', {
    timeZone: school.branding?.timezone || 'America/New_York',
    weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  });
  const label = schoolLabel(school);
  const subject = `[${label} Security] ${
    event === 'self_edit_attempt' ? `Self-edit blocked: ${actorName}`
      : event === 'duplicate_role' ? `Duplicate role assigned: ${actorName}`
        : `Security event: ${event}`}`;
  const html = buildAlertEmail({
    school, base: appUrl(env, request), event, actorName, actorRole: profile.role, targetName, targetId, notes, timestamp,
  });
  await Promise.allSettled(people.map((p) => sendEmail(env, { to: p.email, subject, html, fromName: `${label} Security` })));
  return json({ ok: true, recipients: people.length });
}

function buildAlertEmail({ school, base, event, actorName, actorRole, targetName, targetId, notes, timestamp }) {
  const n = escapeHtml(actorName);
  const r = escapeHtml(actorRole).replace(/_/g, ' ');
  const tn = escapeHtml(targetName);
  const ti = escapeHtml(targetId);
  const no = escapeHtml(notes);
  const name = escapeHtml(school?.name || 'CadetCadre');
  const labels = {
    self_edit_attempt: '🚨 Self-Edit Attempt Blocked',
    duplicate_role: '⚠️ Duplicate High-Rank Role Assigned',
    mass_changes: '⚠️ Mass Roster Changes Detected',
  };
  const descriptions = {
    self_edit_attempt: `<strong>${n}</strong> (${r}) attempted to edit their own roster entry (<em>${tn}</em>). The action was blocked by the portal's self-edit protection.`,
    duplicate_role: `<strong>${n}</strong> was assigned a role that already has an existing holder: <em>${tn}</em>. Review the accounts page immediately.`,
    mass_changes: `<strong>${n}</strong> made a large number of roster changes in a short period. Review the activity log for details.`,
  };
  const cell = 'padding:8px 0;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;';
  return `<!DOCTYPE html>
<html><body style="font-family:Arial,sans-serif;background:#0a0c12;margin:0;padding:40px 20px;">
  <div style="max-width:580px;margin:0 auto;background:#141a24;border:1px solid #e53e3e;border-radius:12px;overflow:hidden;">
    <div style="background:#e53e3e;padding:16px 24px;">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.2em;color:#fff8f8;opacity:0.8">🔐 ${name} Portal — Security Alert</div>
      <div style="font-size:16px;font-weight:900;color:#fff;">${labels[event] || '⚠️ Security Event'}</div>
    </div>
    <div style="padding:24px;">
      <p style="color:#cbd5e0;font-size:14px;line-height:1.7;margin:0 0 16px;">${descriptions[event] || `Event: ${escapeHtml(event)}`}</p>
      <table style="width:100%;border-collapse:collapse;font-size:12px;color:#94a3b8;margin-bottom:20px;">
        <tr style="border-bottom:1px solid #1e2d40;"><td style="${cell}width:40%">Actor</td><td style="padding:8px 0;color:#f1f5f9;">${n} (${r})</td></tr>
        <tr style="border-bottom:1px solid #1e2d40;"><td style="${cell}">Target</td><td style="padding:8px 0;color:#f1f5f9;">${tn}${ti ? ` <span style="color:#64748b;font-size:10px;">(${ti})</span>` : ''}</td></tr>
        <tr style="border-bottom:1px solid #1e2d40;"><td style="${cell}">Time</td><td style="padding:8px 0;color:#f1f5f9;">${escapeHtml(timestamp)}</td></tr>
        ${no ? `<tr><td style="${cell}">Notes</td><td style="padding:8px 0;color:#f1f5f9;">${no}</td></tr>` : ''}
      </table>
      <a href="${escapeHtml(`${base}/admin/logs`)}" style="display:inline-block;background:#f59e0b;color:#0a0c12;font-weight:900;font-size:11px;text-transform:uppercase;letter-spacing:0.15em;padding:10px 20px;border-radius:8px;text-decoration:none;">View Activity Log →</a>
    </div>
    <div style="padding:12px 24px;border-top:1px solid #1e2d40;font-size:10px;color:#475569;text-align:center;">${name} Command Portal · Automated Security Notification</div>
  </div>
</body></html>`;
}
