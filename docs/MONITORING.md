# Monitoring: Sentry (errors) and PostHog (analytics + session replay)

Both are **off until their keys are set**. With no keys the build leaves the
code out, so nothing changes for users.

| Tool | What it does | When it runs |
|---|---|---|
| Sentry (browser) | Crash and error reports from the site and portal | Always, once `VITE_SENTRY_DSN` is set. Sets no cookies. |
| Sentry (Worker) | Errors from `/api/*`, file downloads and the daily digest cron | Once the Worker secret `SENTRY_DSN` is set |
| PostHog | Page views, clicks, session recordings | Only after the visitor clicks **Accept** on the cookie notice |

Code: `src/lib/monitoring.js` (browser), `worker/lib/sentry.js` (Worker),
`src/components/ErrorBoundary.jsx` (app root + every portal page),
`src/components/CookieConsent.jsx` + `src/lib/analytics.js` (consent).

## Privacy rules (why it's set up this way)

CadetCadre holds student records, many of them for minors, so monitoring must
never send names, emails or what's on a cadet's screen.

- **Nobody is identified by name or email.** Sentry and PostHog only get the
  Supabase user id (a random UUID). Sentry's `sendDefaultPii` is off, so no IP
  addresses either.
- **No tokens.** Everything after `?` or `#` is cut from every URL sent to
  either tool (invite links, password resets, school-request links, signed
  file URLs). The Worker also drops request bodies, cookies and every header
  except content type, user agent and `cf-ray`.
- **No console output.** Sentry doesn't attach console logs;
  PostHog has `enable_recording_console_log: false`.
- **Nothing typed is recorded.** PostHog autocapture records clicks, never
  input values, and replays mask every input (`maskAllInputs`). Autocapture
  also drops element text and attributes (`mask_all_text`,
  `mask_all_element_attributes`).
- **Portal replays show layout only.** On `/admin/*` and `/uniform-requests`
  every word on screen is replaced with `*` in recordings. Images, video,
  canvases and iframes are blocked from recordings everywhere (cadet photos,
  uploaded documents). To hide anything else, add `data-ph-no-capture` to it.
- **Consent first.** `posthog-js` isn't even downloaded until Accept. It then
  starts opted-out (`opt_out_capturing_by_default`) and opts in. Decline calls
  `opt_out_capturing()`, clears PostHog's cookie and reloads the page if it had
  been running. Do Not Track is respected.
- **No third-party scripts.** The PostHog replay recorder is bundled
  (`disable_external_dependency_loading`), so the CSP in `public/_headers`
  only needs `connect-src` for `*.sentry.io` and `*.posthog.com`.

Expected errors (wrong password, expired code, 4xx from our API, offline,
closed Face ID prompt) aren't reported; see `isExpectedError`. Report a
handled error with `reportError(err, 'area.action')`.

## Setup (Arthuro)

### 1. Sentry

1. Create an account at sentry.io (choose the **US** data region) and an
   organization (e.g. `cadre-systems`).
2. Create a project, platform **React**, named `cadetcadre-web`. One project
   covers both the site and the Worker (they're tagged apart).
3. In the project: **Settings → Data Scrubbing**: leave "Data Scrubber" and
   "Use Default Scrubbers" on, and turn on **Prevent Storing of IP Addresses**.
4. Copy the DSN (**Settings → Client Keys (DSN)**).
5. GitHub → repository → Settings → Secrets and variables → Actions:
   - Variable `VITE_SENTRY_DSN` = the DSN
   - Variable `SENTRY_ORG` = your org slug, `SENTRY_PROJECT` = `cadetcadre-web`
   - Secret `SENTRY_AUTH_TOKEN` = Sentry → Settings → Auth Tokens → Create
     (organization token). Optional: makes stack traces readable by
     uploading source maps on each deploy (they're deleted from the site
     afterwards, never served).
6. Cloudflare → Workers & Pages → cadetcadre-web → Settings → Variables and
   Secrets → Add, type **Secret**: `SENTRY_DSN` = the same DSN.

### 2. PostHog

1. Create an account at posthog.com, **US Cloud**, and a project
   `CadetCadre`.
2. Project settings → **Session replay**: turn recordings on. Leave "Mask all
   inputs" on. Under **IP data capture**, turn on "Discard client IP data".
3. Copy the **Project API key** (starts with `phc_`) and the host.
4. GitHub repository variables:
   - `VITE_POSTHOG_KEY` = the `phc_...` key (public by design)
   - `VITE_POSTHOG_HOST` = `https://us.i.posthog.com` (the default if unset;
     `https://eu.i.posthog.com` for EU Cloud)

### 3. Deploy

Merge or push to `main`. The deploy workflow passes the variables to the
build, tags each release with the commit, and the "Check Worker secrets" step
notes if `SENTRY_DSN` is missing.

### 4. Check it works

- Sentry: open the site, then in the browser console run
  `setTimeout(() => { throw new Error('Sentry test') })`. It shows up under
  Issues within a minute.
- PostHog: accept the cookie notice, click around, then look in Activity and
  Replay. Open a portal page and confirm the replay shows `***` instead of text.

## Before launch

- Sign Sentry's and PostHog's DPAs (both offer one in their settings) and keep
  copies with the school DPA.
- The Privacy Policy (`src/platform/legal/privacy.js`) lists both as service
  providers; keep the Claude Doc version in sync.
- A school's DPA may limit vendors: if a district objects to session replay,
  turn it off for everyone in PostHog project settings (no deploy needed).
