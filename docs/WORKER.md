# The Worker: API, files, push and email

`worker/index.js` is the Cloudflare Worker that serves the site. It replaces
the Vercel functions in `api/`, Firebase Storage, Cloudinary and Firebase Cloud
Messaging.

| Path | What it does |
|---|---|
| `/api/<name>` | `worker/api/<name>.js`, default export `(request, env, ctx)` returning a Response. Add new endpoints to `ROUTES` in `worker/index.js`. |
| `/files/<school_id>/<path>` | Files in the R2 bucket `cadetcadre-files` |
| everything else | The Vite build in `dist/` (React Router handles unknown paths) |

Shared helpers in `worker/lib/`: `auth.js` (`requireUser(request, env)` →
`{ user, profile }` with `profile.level`), `supabase.js` (`adminClient(env)`,
service role: always scope queries to the caller's `school_id`), `email.js`
(Resend, per-school branding), `rateLimit.js`, `push.js` (Web Push),
`files.js` (upload rules per folder), `tokens.js` (per-school secrets).

## Files

Pages upload with the helpers in `src/utils/` (`uploadPdfToStorage`,
`uploadPhotoToStorage`, `uploadFileToPath`, `uploadToCloudinary`, ...), which
now `PUT /api/upload?path=<folder>/...`. The Worker stores the file at
`<school_id>/<path>`, with the file name replaced by a random one, and returns
`{ url, storagePath }`; keep that `storagePath` (not the path you sent) to
delete with `POST /api/storage-delete`. Folder rules (types, sizes, who may
delete, public or not) are in `worker/lib/files.js`. Files in private folders
need the `?t=` signature that is part of the returned URL.

## Push notifications

Browsers subscribe with the standard Push API (`src/lib/fcm.js`, same function
names as before) and `public/push-sw.js` shows the notifications.
Subscriptions are in `public.push_subscriptions`. Send from the Worker with
`pushToSchool(env, { schoolId, userIds }, { title, body, url })`.

## One-time setup

1. **Cloudflare Worker secrets** (dashboard → Workers & Pages → cadetcadre-web
   → Settings → Variables and Secrets → Add → type Secret):
   - `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → secret key
   - `APP_SECRET`: any long random string (e.g. `openssl rand -hex 32`); signs
     file URLs, calendar feeds and webhook secrets. Changing it breaks those links.
   - `RESEND_API_KEY`: Resend dashboard → API Keys
   - `VAPID_PRIVATE_KEY`: from `npx web-push generate-vapid-keys` (private key)
   - `TURNSTILE_SECRET_KEY`: Cloudflare → Turnstile → your widget → secret key
   - `CRON_SECRET`: any random string (only for starting the digest or the
     certification reminders by hand)
   - `GOOGLE_SERVICE_ACCOUNT` (optional): service-account JSON for the
     meeting-log Google Sheets sync
   - `SENTRY_DSN` (optional): Sentry → Settings → Projects → cadetcadre-web →
     Client Keys (DSN). Reports Worker errors; see `docs/MONITORING.md`.
   - Plain variable (optional) `APP_URL`, e.g. `https://cadetcadre.com`, so
     links in emails and file URLs use the public domain.
2. **GitHub repository variables** (Settings → Secrets and variables → Actions
   → Variables): `VAPID_PUBLIC_KEY` (public key from the same command),
   `VITE_TURNSTILE_SITE_KEY` (Turnstile site key; the deploy also hands it to
   the Worker, which only enforces the bot check on public forms once both
   this and `TURNSTILE_SECRET_KEY` are set). Monitoring (optional):
   `VITE_SENTRY_DSN`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `SENTRY_ORG`,
   `SENTRY_PROJECT`, and the secret `SENTRY_AUTH_TOKEN`; see `docs/MONITORING.md`.
3. **Supabase**: Authentication → Attack Protection → Enable CAPTCHA
   protection, provider Cloudflare Turnstile, with the Turnstile secret key.
   Do this after `VITE_TURNSTILE_SITE_KEY` is deployed, or sign-in will fail.
4. **Resend**: verify the domain in `EMAIL_FROM` (`wrangler.jsonc`), cadetcadre.com.
5. **R2**: the bucket `cadetcadre-files` must exist in the account.

## Form emails

When someone sends the Contact form (`/api/contact`, which the cadresystems.org
and clubcadre.com forms also use) or the "Request your school" form
(`/api/school-request`, on submit), the Worker sends two emails through Resend
from `EMAIL_FROM` (`worker/lib/formEmails.js`):

- a confirmation to the person who filled it in. It never repeats their
  message, so the form can't be used to send our email with someone else's text;
- a notification with every answer to `ADMIN_NOTIFY_EMAIL` (`wrangler.jsonc`),
  with Reply-To set to the person.

Sending runs after the response and never fails the form; without
`RESEND_API_KEY` nothing is sent and the answers are still saved for
`/admin/platform`.
