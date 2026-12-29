// CadetCadre Worker: serves the built site (dist/) and runs the server code
// that used to be Vercel functions in api/.
//
//   /api/<name>   → worker/api/<name>.js (default export (request, env, ctx))
//   /files/<key>  → a file from R2 (worker/lib/files.js)
//   anything else → the static site; unknown paths fall back to index.html
//
// The cron trigger in wrangler.jsonc runs the daily activity digest and the
// certification reminder emails, and finishes file deletions of erased accounts.

import * as Sentry from '@sentry/cloudflare';
import { fail } from './lib/http.js';
import { sentryOptions } from './lib/sentry.js';
import { serveFile } from './lib/files.js';
import { finishPendingErasures } from './lib/erase.js';
import activityDigest, { runActivityDigest } from './api/activity-digest.js';
import adminUpdateAccount from './api/admin-update-account.js';
import calendarIcs from './api/calendar.ics.js';
import certReminders, { runCertReminders } from './api/cert-reminders.js';
import cloudinarySign from './api/cloudinary-sign.js';
import leadershipCalendar from './api/leadership-calendar.ics.js';
import notify from './api/notify.js';
import notifySecurity from './api/notify-security.js';
import pushKey from './api/push-key.js';
import sendPush from './api/send-push.js';
import storageDelete from './api/storage-delete.js';
import syncMeetingLogs from './api/sync-meeting-logs.js';
import uniformFormWebhook from './api/uniform-form-webhook.js';
import upload from './api/upload.js';
import privateFile from './api/private-file.js';
import verifyCaptcha from './api/verify-captcha.js';
import contact from './api/contact.js';
import schoolRequest from './api/school-request.js';

export const ROUTES = {
  'activity-digest': activityDigest,
  'admin-update-account': adminUpdateAccount,
  'calendar.ics': calendarIcs,
  'cert-reminders': certReminders,
  'cloudinary-sign': cloudinarySign,
  contact,
  'leadership-calendar.ics': leadershipCalendar,
  notify,
  'notify-security': notifySecurity,
  'private-file': privateFile,
  'push-key': pushKey,
  'school-request': schoolRequest,
  'send-push': sendPush,
  'send-message-push': sendPush, // old name the iOS app still calls
  'storage-delete': storageDelete,
  'sync-meeting-logs': syncMeetingLogs,
  'uniform-form-webhook': uniformFormWebhook,
  upload,
  'verify-captcha': verifyCaptcha,
};

async function handleApi(request, env, ctx, name) {
  const handler = ROUTES[name];
  if (!handler) return fail(404, 'Not found');
  if (request.method === 'OPTIONS') {
    // Same-origin only; answer preflights without granting cross-origin access.
    return new Response(null, { status: 204, headers: { Allow: 'GET, HEAD, POST, PUT, OPTIONS' } });
  }
  if (await overLimit(request, env, name)) {
    return fail(429, 'Too many requests. Wait a minute and try again.', {}, { 'Retry-After': '60' });
  }
  try {
    return await handler(request, env, ctx);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error(`/api/${name} failed:`, err?.stack || err);
    Sentry.withScope((scope) => {
      scope.setTag('api', name);
      Sentry.captureException(err);
    });
    return fail(500, err?.message || 'Unexpected server error');
  }
}

// Cloudflare's own counter (API_LIMITER in wrangler.jsonc). Doesn't touch the
// database, so a flood is turned away before it costs anything.
async function overLimit(request, env, name) {
  if (!env.API_LIMITER) return false;
  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.API_LIMITER.limit({ key: `${ip}:${name}` });
    return !success;
  } catch (err) {
    console.error('API_LIMITER failed, allowing request:', err?.message || err);
    return false;
  }
}

function withApiHeaders(res) {
  const out = new Response(res.body, res);
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!out.headers.has('Cache-Control')) out.headers.set('Cache-Control', 'no-store');
  return out;
}

export const handler = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).replace(/\/+$/, '');
      return withApiHeaders(await handleApi(request, env, ctx, name));
    }
    if (url.pathname.startsWith('/files/')) return serveFile(request, env);
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runActivityDigest(env, { now: new Date(event.scheduledTime) }).then(
      (r) => console.log('activity digest:', JSON.stringify(r)),
      (err) => {
        console.error('activity digest failed:', err?.stack || err);
        Sentry.captureException(err, { tags: { cron: 'activity-digest' } });
      },
    ));
    ctx.waitUntil(runCertReminders(env, { now: new Date(event.scheduledTime) }).then(
      (r) => console.log('cert reminders:', JSON.stringify(r)),
      (err) => {
        console.error('cert reminders failed:', err?.stack || err);
        Sentry.captureException(err, { tags: { cron: 'cert-reminders' } });
      },
    ));
    ctx.waitUntil(finishPendingErasures(env).then(
      (r) => console.log('pending erasures:', JSON.stringify(r)),
      (err) => {
        console.error('pending erasures failed:', err?.stack || err);
        Sentry.captureException(err, { tags: { cron: 'pending-erasures' } });
      },
    ));
  },
};

// Sentry reports uncaught errors and /api failures when the SENTRY_DSN
// secret is set; without it this is the plain handler. See docs/MONITORING.md.
export default Sentry.withSentry(sentryOptions, handler);
