// POST /api/sync-meeting-logs  { idToken?, logs: [...] }
//
// Rewrites the school's linked Google Sheet with its meeting logs. Setup:
//   1. Worker secret GOOGLE_SERVICE_ACCOUNT = a Google service-account key
//      (JSON) with the Sheets API enabled.
//   2. Share the sheet with that service account's email as Editor.
//   3. Save the sheet id in the school's settings, key 'meetingLogsSheet',
//      value { "sheetId": "<id from the sheet URL>" }.
// Only battalion command and staff may sync.

import { importPKCS8, SignJWT } from 'jose';
import { requireUser } from '../lib/auth.js';
import { clientIp, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';

const ALLOWED = new Set([
  'senior_army_instructor', 'army_instructor', 'district_army_instructor',
  'battalion_commander', 'battalion_xo', 'battalion_csm', 'sergeant_major',
  's3_operations', 's6_technology',
]);
const HEADERS = ['Date', 'Meeting #', 'Meeting Name', 'Attendance', 'Agenda', 'Notes'];

// Stops spreadsheet formula injection.
const cell = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

let token = null;
async function sheetsToken(env) {
  if (token && token.expiresAt > Date.now() + 30_000) return token.value;
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
  const key = await importPKCS8(sa.private_key.replace(/\\n/g, '\n'), 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/spreadsheets' })
    .setProtectedHeader({ alg: 'RS256' }).setIssuedAt(now).setExpirationTime(now + 3600)
    .setIssuer(sa.client_email).setSubject(sa.client_email).setAudience('https://oauth2.googleapis.com/token')
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Token exchange failed: ${data.error_description || data.error}`);
  token = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return token.value;
}

export default async function syncMeetingLogs(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const rl = await checkRateLimit(env, `sync-meeting-logs:${clientIp(request)}`, 30, 60);
  if (!rl.allowed) return fail(429, 'Too many requests');

  const { idToken, logs = [] } = await readJson(request);
  const { profile } = await requireUser(request, env, { token: idToken });
  if (profile.level < 1 || !ALLOWED.has(profile.role)) {
    return fail(403, 'Only battalion command and staff can sync meeting logs.');
  }

  const { data: setting } = await adminClient(env).from('school_settings').select('value')
    .eq('school_id', profile.school_id).eq('key', 'meetingLogsSheet').maybeSingle();
  const sheetId = setting?.value?.sheetId;
  if (!sheetId || !env.GOOGLE_SERVICE_ACCOUNT) {
    return json({ ok: false, error: 'Google Sheets sync is not set up for this school.' }, 500);
  }
  if (!/^[a-zA-Z0-9_-]{20,100}$/.test(sheetId)) return json({ ok: false, error: 'Invalid sheet id in settings.' }, 500);
  if (!Array.isArray(logs) || logs.length > 999) return fail(400, 'logs must be an array of at most 999 rows');

  const rows = logs.map((l) => [
    cell(String(l.meetingDate || '')),
    l.meetingNumber != null ? l.meetingNumber : '',
    cell(String(l.meetingName || '')),
    cell(String(l.attendance || '')),
    cell((l.agendaItems || []).join('\n')),
    cell((l.noteItems || []).join('\n')),
  ]);

  try {
    const t = await sheetsToken(env);
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values`;
    const headers = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
    const clear = await fetch(`${base}/A1:F1000:clear`, { method: 'POST', headers });
    if (!clear.ok) throw new Error(`Sheets clear failed: ${await clear.text()}`);
    const all = [HEADERS, ...rows];
    const range = `A1:F${all.length}`;
    const write = await fetch(`${base}/${encodeURIComponent(range)}?valueInputOption=RAW`, {
      method: 'PUT', headers, body: JSON.stringify({ range, majorDimension: 'ROWS', values: all }),
    });
    if (!write.ok) throw new Error(`Sheets write failed: ${await write.text()}`);
    return json({ ok: true, rowsWritten: rows.length });
  } catch (err) {
    console.error('Sheets sync error:', err.message);
    return json({ ok: false, error: err.message }, 500);
  }
}
