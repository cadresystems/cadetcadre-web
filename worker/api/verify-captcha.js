// POST /api/verify-captcha  { token }
//
// Checks a Cloudflare Turnstile token (replaces reCAPTCHA Enterprise). Sign-up
// and sign-in pass their token straight to Supabase Auth, which checks it when
// Turnstile is turned on in Supabase; this endpoint is for any other form that
// needs a bot check. Fails open when TURNSTILE_SECRET_KEY is not set, like the
// old endpoint, so a missing key doesn't lock everyone out.

import { clientIp, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';

export default async function verifyCaptcha(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const ip = clientIp(request);
  const { allowed } = await checkRateLimit(env, `captcha:${ip}`, 10, 60);
  if (!allowed) return fail(429, 'Too many attempts. Try again in a minute.');

  const { token } = await readJson(request);
  if (!token) return fail(400, 'Missing CAPTCHA token');

  if (!env.TURNSTILE_SECRET_KEY) {
    console.error('TURNSTILE_SECRET_KEY is not set. Skipping CAPTCHA check.');
    return json({ success: true, skipped: true });
  }

  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', String(token));
  form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!data.success) {
    return fail(400, 'CAPTCHA verification failed', { reason: (data['error-codes'] || []).join(',') });
  }
  return json({ success: true });
}
