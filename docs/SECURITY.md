# Security

What protects school data, how to check it still works, and the settings that
live in dashboards instead of this repository.

## Who can read what (database)

The browser talks to Supabase with a public key, so the database rules are the
real lock, not the pages.

- Every table in `public` has row-level security on. Never turn it off to fix
  an error; add or fix a policy.
- Every table also has four restrictive `require_two_step_*` policies: an
  account that has two-step on, or must have it, gets nothing until the second
  step is done.
- Functions that run as the owner (`security definer`) set `search_path` and
  check the caller themselves.
- New tables give nothing to `anon` or `authenticated` by default. Grant only
  what a policy allows, column by column where some columns are private.
- School and club access codes: 30 wrong tries per address and school in 15
  minutes, then the check stops answering.

`supabase/tests/run.sh` runs every database test. Two guard the rules above:

- `school_isolation_sweep_test.sql` puts a School B row in every table, then
  tries to read and delete it as a visitor, a School A instructor, a School A
  cadet and someone who only passed the password. A new table without rules
  fails here.
- `security_hardening_test.sql` covers private events, leader emails, access
  code guessing and the grants.

## Accounts (`worker/api/admin-update-account.js`)

- School staff can manage accounts ranked below them, except the login of
  someone who is also a CadetCadre admin, district or brigade staff, or a
  school admin. Only a CadetCadre admin can change those.
- Changing your own login email always needs a click in the inbox. Keep
  "Secure email change" on in Supabase, so both inboxes must confirm.

## Uploads (`worker/lib/files.js`, `worker/lib/cleanImage.js`)

- The type is read from the file's bytes and must be on the folder's list.
- Names like `.php`, `.jsp`, `.html`, `.svg` and `.exe` are refused, also as
  `photo.php.jpg`.
- Every file gets a random name. Use the `storagePath` the upload returns.
- Files go to R2, which only hands bytes back. Nothing there can run.
- Images are taken apart and rebuilt without GPS, camera details, comments or
  anything glued on the end. Pages also redraw most photos in the browser
  first. The Worker copies the pixels instead of recompressing them.
- Slides with macros are refused (`.pptx`). Old `.ppt` files can't be checked
  that way, so they only ever download.
- Files uploaded before 2026-12-29 keep their old names and metadata.

## Text from people

React escapes everything it shows. ESLint stops `dangerouslySetInnerHTML`,
`innerHTML`, `document.write` and `eval` in `src/`. The one print window that
builds HTML (`S1PromotionBoard.jsx`) escapes each value. Spreadsheet exports
turn formulas into plain text (`src/utils/exportCSV.js`).

## Keys

Everything in a `VITE_` variable ends up in the public build. Private keys
belong in Cloudflare Worker secrets only (`docs/WORKER.md`). `npm run build`
fails if a private key is in the build (`scripts/find-secrets.mjs`). If that
happens, remove the value **and** replace the key at its provider.

## Rate limits

| What | Limit | Where |
| --- | --- | --- |
| Password sign-in, sign-up, reset | Supabase's own, per address | Supabase → Authentication → Rate Limits |
| Bots trying passwords | Turnstile check on every sign-in | Supabase → Authentication → Attack Protection |
| Any `/api/*` endpoint | 300 a minute per address and endpoint | `wrangler.jsonc` `API_LIMITER` |
| Uploads, emails, account changes | per person, tighter | `checkRateLimit` in each endpoint |
| Access codes | 30 wrong tries in 15 minutes | database |

Sign-in goes from the browser straight to Supabase, so a Cloudflare rule for
`/auth/*` on cadetcadre.com would never see it. That is why the Turnstile check
has to be on in Supabase.

## Spending limits

No AI provider is used. These are the services that can bill:

| Service | What to set |
| --- | --- |
| Supabase | Organization → Billing → Cost Control: keep the spend cap on |
| Cloudflare (Workers, R2) | Billing → notifications: email alert for usage-based billing. There is no hard cap |
| Resend | Stay on a plan with a fixed monthly amount; leave overage off |
| Twilio (when text codes go live) | Prepaid balance with auto-recharge off, Geo Permissions: United States only |
| Sentry, PostHog | On-demand / billing limit at $0 |
