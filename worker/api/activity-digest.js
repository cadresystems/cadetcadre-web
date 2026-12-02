// Daily activity digest (and weekly on Mondays), one email per school.
//
// Runs from the Worker's cron trigger (wrangler.jsonc "triggers"), which calls
// runActivityDigest() from worker/index.js. It can also be started by hand:
//   POST /api/activity-digest  { secret: <CRON_SECRET>, period?: 'daily'|'weekly', schoolId? }
//
// For each active school it reads admin_log rows since the cutoff, flags
// hazards, and emails the school's instructors and battalion commander.

import { appUrl, clientIp, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { safeEqual } from '../lib/tokens.js';
import { adminClient } from '../lib/supabase.js';
import { schoolLabel, schoolMembers, sendEmail, uniqueByEmail } from '../lib/email.js';

const escHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const toCamel = (k) => k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

// Hazard detection: returns array of { level: 'critical'|'warning', message } objects
function detectHazards(entries) {
  const hazards = [];

  // Self-edit attempts
  const selfEdits = entries.filter(e => e.action === 'self_edit_blocked');
  if (selfEdits.length > 0) {
    hazards.push({
      level: 'critical',
      message: `${selfEdits.length} self-edit attempt${selfEdits.length > 1 ? 's' : ''} blocked — ${[...new Set(selfEdits.map(e => e.userFullName))].join(', ')}`,
    });
  }

  // Duplicate role assignments
  const dupeRoles = entries.filter(e => e.action === 'duplicate-role-warning');
  if (dupeRoles.length > 0) {
    hazards.push({ level: 'critical', message: `${dupeRoles.length} duplicate high-rank role assignment${dupeRoles.length > 1 ? 's' : ''} — review accounts page` });
  }

  // Roster deletions
  const deletions = entries.filter(e => e.action === 'delete' && e.type === 'roster');
  if (deletions.length > 0) {
    hazards.push({ level: 'warning', message: `${deletions.length} cadet${deletions.length > 1 ? 's' : ''} removed from roster — ${deletions.map(e => e.targetName).join(', ')}` });
  }

  // High-frequency changes by one person (more than 15 roster changes in period)
  const rosterEditors = {};
  entries.filter(e => e.type === 'roster').forEach(e => {
    rosterEditors[e.userFullName] = (rosterEditors[e.userFullName] || 0) + 1;
  });
  Object.entries(rosterEditors).forEach(([name, count]) => {
    if (count >= 15) {
      hazards.push({ level: 'warning', message: `${name} made ${count} roster changes in this period — verify intent` });
    }
  });

  // Role changes to high-level roles
  const highRoleChanges = entries.filter(e =>
    e.action === 'role_change' &&
    (e.description || '').match(/battalion_commander|battalion_xo|battalion_csm|senior_army_instructor|army_instructor/)
  );
  if (highRoleChanges.length > 0) {
    hazards.push({ level: 'warning', message: `${highRoleChanges.length} high-rank role change${highRoleChanges.length > 1 ? 's' : ''} — ${highRoleChanges.map(e => e.targetName).join(', ')}` });
  }

  // S1 adjutant rank/position changes flagged for BC/CSM review
  const s1RankChanges = entries.filter(e => e.action === 'rank_change_flagged');
  if (s1RankChanges.length > 0) {
    hazards.push({ level: 'warning', message: `${s1RankChanges.length} S1 adjutant rank/position change${s1RankChanges.length > 1 ? 's' : ''} pending BC/CSM review — ${s1RankChanges.map(e => e.targetName).join(', ')}` });
  }

  // Log noise / burst attack: any single user with 30+ total log entries in the
  // period regardless of type. Normal S4 data-entry for a full company runs
  // 20–25 entries; 30+ from one user in one day suggests either a loop/bot or
  // an intentional flood to bury other activity.
  const allEditors = {};
  entries.forEach(e => {
    if (e.userFullName) allEditors[e.userFullName] = (allEditors[e.userFullName] || 0) + 1;
  });
  Object.entries(allEditors).forEach(([name, count]) => {
    if (count >= 30) {
      hazards.push({ level: 'warning', message: `${name} generated ${count} log entries in this period — possible log flood or runaway process` });
    }
  });

  return hazards;
}

function groupEntries(entries) {
  const groups = {
    security:  entries.filter(e => e.category === 'security' || e.action === 'self_edit_blocked' || e.action === 'duplicate-role-warning'),
    accounts:  entries.filter(e => e.type === 'account' && e.category !== 'security'),
    roster:    entries.filter(e => e.type === 'roster' && e.category !== 'security'),
    uniform:   entries.filter(e => e.type === 'uniform'),
    forms:     entries.filter(e => e.type === 'form'),
    other:     entries.filter(e => !['account','roster','uniform','form'].includes(e.type) && e.category !== 'security'),
  };
  return groups;
}

function formatEntryRow(e, tz) {
  const time = e.timestamp ? new Date(e.timestamp).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', timeZone: tz,
  }) : '';
  return `<tr style="border-bottom:1px solid #1e2d40;">
    <td style="padding:6px 8px;font-size:11px;color:#64748b;white-space:nowrap;">${escHtml(time)}</td>
    <td style="padding:6px 8px;font-size:11px;color:#94a3b8;">${escHtml(e.userFullName)}</td>
    <td style="padding:6px 8px;font-size:12px;color:#cbd5e0;">${escHtml(e.description)}</td>
  </tr>`;
}

function buildDigestEmail({ school, base, period, dateRange, hazards, groups, totalCount }) {
  const hasHazards = hazards.length > 0;
  const tz = school.branding?.timezone || 'America/New_York';

  const hazardBlock = hasHazards ? `
    <div style="background:#1c0a0a;border:1px solid #e53e3e;border-radius:8px;padding:16px;margin-bottom:20px;">
      <div style="font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:0.2em;color:#e53e3e;margin-bottom:10px;">
        🚨 Potential Hazards (${hazards.length})
      </div>
      ${hazards.map(h => `
        <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:6px;">
          <span style="color:${h.level === 'critical' ? '#e53e3e' : '#f59e0b'};font-size:12px;flex-shrink:0;">${h.level === 'critical' ? '🚨' : '⚠️'}</span>
          <span style="font-size:12px;color:#e2e8f0;">${escHtml(h.message)}</span>
        </div>
      `).join('')}
    </div>
  ` : `
    <div style="background:#052e16;border:1px solid #10b981;border-radius:8px;padding:12px 16px;margin-bottom:20px;">
      <span style="font-size:12px;color:#34d399;">✓ No security hazards detected in this period.</span>
    </div>
  `;

  const sectionHtml = (title, entries, icon) => {
    if (!entries.length) return '';
    return `
      <div style="margin-bottom:20px;">
        <div style="font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;color:#64748b;margin-bottom:8px;">${icon} ${title} (${entries.length})</div>
        <table style="width:100%;border-collapse:collapse;background:#0d1017;border-radius:8px;overflow:hidden;">
          <thead>
            <tr style="background:#141a24;">
              <th style="padding:6px 8px;text-align:left;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#475569;white-space:nowrap;">Time</th>
              <th style="padding:6px 8px;text-align:left;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#475569;">Actor</th>
              <th style="padding:6px 8px;text-align:left;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#475569;">Activity</th>
            </tr>
          </thead>
          <tbody>
            ${entries.slice(0, 40).map((e) => formatEntryRow(e, tz)).join('')}
            ${entries.length > 40 ? `<tr><td colspan="3" style="padding:6px 8px;font-size:10px;color:#475569;font-style:italic;">+ ${entries.length - 40} more entries — view full log in the portal</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    `;
  };

  return `<!DOCTYPE html>
<html><body style="font-family:Arial,sans-serif;background:#0a0c12;margin:0;padding:40px 20px;">
  <div style="max-width:700px;margin:0 auto;background:#141a24;border:1px solid #1e2d40;border-radius:12px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#1e2d40,#0d1017);border-bottom:3px solid #f59e0b;padding:20px 24px;">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.2em;color:#64748b;">${escHtml(school.name)} Command Portal</div>
      <div style="font-size:20px;font-weight:900;color:#fff;margin:4px 0;">
        ${period === 'weekly' ? '📋 Weekly' : '📊 Daily'} Activity Digest
      </div>
      <div style="font-size:12px;color:#64748b;">${dateRange} · ${totalCount} total events</div>
    </div>

    <div style="padding:24px;">
      ${hazardBlock}
      ${sectionHtml('Security Events', groups.security, '🔐')}
      ${sectionHtml('Account Changes', groups.accounts, '👤')}
      ${sectionHtml('Roster Activity', groups.roster, '📋')}
      ${sectionHtml('Uniform Activity', groups.uniform, '👔')}
      ${sectionHtml('Form Submissions', groups.forms, '📝')}
      ${sectionHtml('Other', groups.other, '📌')}

      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #1e2d40;">
        <a href="${escHtml(base)}/admin/logs" style="display:inline-block;background:#f59e0b;color:#0a0c12;font-weight:900;font-size:11px;text-transform:uppercase;letter-spacing:0.15em;padding:10px 20px;border-radius:8px;text-decoration:none;margin-right:12px;">
          Full Activity Log →
        </a>
        <a href="${escHtml(base)}/admin/roster" style="display:inline-block;background:transparent;border:1px solid #334155;color:#94a3b8;font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;padding:10px 20px;border-radius:8px;text-decoration:none;">
          Manage Roster →
        </a>
      </div>
    </div>

    <div style="padding:12px 24px;border-top:1px solid #1e2d40;font-size:10px;color:#475569;text-align:center;">
      ${escHtml(school.name)} Command Portal · Automated ${period === 'weekly' ? 'Weekly' : 'Daily'} Digest
    </div>
  </div>
</body></html>`;
}

export default async function activityDigest(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const rl = await checkRateLimit(env, `activity-digest:${clientIp(request)}`, 10, 300);
  if (!rl.allowed) return fail(429, 'Too many requests');
  const body = await readJson(request);
  if (!(await safeEqual(body.secret || '', env.CRON_SECRET))) return fail(401, 'Unauthorized');
  try {
    const results = await runActivityDigest(env, { period: body.period, schoolId: body.schoolId, base: appUrl(env, request) });
    return json({ ok: true, results });
  } catch (err) {
    console.error('[activity-digest] error:', err);
    return fail(500, err.message);
  }
}

export async function runActivityDigest(env, { period: forced, schoolId, base, now = new Date() } = {}) {
  const db = adminClient(env);
  const period = forced === 'weekly' || forced === 'daily' ? forced : (now.getUTCDay() === 1 ? 'weekly' : 'daily');
  const since = new Date(now.getTime() - (period === 'weekly' ? 7 : 1) * 86400000);

  let q = db.from('schools').select('id, slug, name, short_name, branding').eq('status', 'active');
  if (schoolId) q = q.eq('id', schoolId);
  const { data: schools, error } = await q;
  if (error) throw new Error(error.message);

  const results = [];
  for (const school of schools || []) {
    try {
      results.push(await digestForSchool(env, db, school, { period, since, now, base: base || appUrl(env) }));
    } catch (err) {
      console.error(`[activity-digest] school ${school.id} failed:`, err?.message || err);
      results.push({ schoolId: school.id, error: err?.message || String(err) });
    }
  }
  return results;
}

async function digestForSchool(env, db, school, { period, since, now, base }) {
  const { data: rows, error } = await db.from('admin_log').select('*')
    .eq('school_id', school.id).gte('created_at', since.toISOString())
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const entries = (rows || []).map((r) => {
    const e = {};
    for (const [k, v] of Object.entries(r)) e[toCamel(k)] = v;
    e.timestamp = e.timestamp || e.createdAt;
    return e;
  });
  if (!entries.length) return { schoolId: school.id, skipped: true };

  const hazards = detectHazards(entries);
  const groups = groupEntries(entries);
  const tz = school.branding?.timezone || 'America/New_York';
  const dateRange = period === 'weekly'
    ? `${since.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz })} – ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz })}`
    : now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz });
  const html = buildDigestEmail({ school, base, period, dateRange, hazards, groups, totalCount: entries.length });

  const people = uniqueByEmail(await schoolMembers(env, school.id, {
    roles: ['senior_army_instructor', 'army_instructor', 'battalion_commander'],
  }));
  const label = schoolLabel(school);
  const subject = `[${label}] ${period === 'weekly' ? 'Weekly' : 'Daily'} Activity Digest — ${dateRange}${hazards.length ? ` ⚠️ ${hazards.length} Hazard${hazards.length > 1 ? 's' : ''}` : ''}`;
  await Promise.allSettled(people.map((p) => sendEmail(env, { to: p.email, subject, html, fromName: `${label} Activity Log` })));
  return { schoolId: school.id, period, entries: entries.length, hazards: hazards.length, recipients: people.length };
}
