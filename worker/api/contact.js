// POST /api/contact  { name, email, school, role, topic, message, captchaToken, website,
//                     updatesOptIn, updatesProduct }
//
// The public Contact page. Rate-limited per IP, checks Turnstile (skipped when
// TURNSTILE_SECRET_KEY is not set, like /api/verify-captcha), then stores the
// message in public.contact_messages for CadetCadre platform admins, who read
// it at /admin/platform. `website` is a hidden honeypot field: bots fill it.
// updatesOptIn is the optional "Keep me updated" box: it only records consent
// (nothing sends marketing email yet), for the product named in updatesProduct.
// Once saved, it emails a confirmation to the sender and the full message to
// the Cadre Systems admin (worker/lib/formEmails.js).

import { clientIp, fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient, must } from '../lib/supabase.js';
import { turnstileOk } from '../lib/turnstile.js';
import { contactConfirmation, contactNotification, sendFormEmails, sendInBackground } from '../lib/formEmails.js';

// 'clubcadre': early-access sign-ups from clubcadre.com (sites/worker.js).
const TOPICS = ['general', 'school', 'district', 'pricing', 'support', 'other', 'clubcadre'];
const PRODUCTS = ['cadetcadre', 'clubcadre', 'cadresystems'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export default async function contact(request, env, ctx) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const ip = clientIp(request);
  const { allowed } = await checkRateLimit(env, `contact:${ip}`, 5, 3600);
  if (!allowed) return fail(429, 'Too many messages. Try again later.');

  const body = await readJson(request);
  if (body.website) return json({ ok: true }); // honeypot: pretend it worked

  const msg = {
    name: clip(body.name, 120),
    email: clip(body.email, 254).toLowerCase(),
    school: clip(body.school, 160) || null,
    role: clip(body.role, 80) || null,
    topic: TOPICS.includes(body.topic) ? body.topic : 'general',
    message: clip(body.message, 5000),
    updates_opt_in: body.updatesOptIn === true,
    updates_product: null,
  };
  if (msg.updates_opt_in) msg.updates_product = PRODUCTS.includes(body.updatesProduct) ? body.updatesProduct : 'cadetcadre';
  if (!msg.name) return fail(400, 'Enter your name.');
  if (!EMAIL_RE.test(msg.email)) return fail(400, 'Enter a valid email address.');
  if (msg.message.length < 5) return fail(400, 'Write a short message.');

  if (!(await turnstileOk(env, body.captchaToken, ip))) return fail(400, 'The bot check failed. Reload the page and try again.');

  must(await adminClient(env).from('contact_messages').insert(msg));
  sendInBackground(ctx, sendFormEmails(env, [contactConfirmation(msg), contactNotification(msg, env)], 'contact'));
  return json({ ok: true });
}
