# Requesting a school (no password)

`cadetcadre.com/request` asks six short questions, one at a time:
program, school (name, city, state, district), about how many cadets, who
leads the unit, where to send the approval (email, optional phone), and
anything else. **No password and no account** until the school is approved.

## How it works

1. Each answer is saved as the visitor moves on: `POST /api/school-request`
   (`worker/api/school-request.js`) writes a `draft` row in
   `public.school_leads`. The first save is Turnstile-checked and returns
   `{ id, token }`; the browser keeps them in localStorage
   (`cc-school-request`) and resumes there on a later visit. Only the token's
   SHA-256 is stored.
2. **Send request** marks the lead `submitted`.
3. A platform admin opens **/admin/platform → Waiting**, picks the school's
   address (prefilled from its name) and presses **Approve and email
   invite**. The Worker creates the login with no password (or reuses an
   existing login for that email with no school), runs
   `approve_school_lead()` (active school, requester = approved senior
   instructor, history row in `school_requests`) and emails a
   "Set up your account" link through Resend.
4. The link (`/request/accept?id=…&t=…`) lasts **14 days**. Opening it asks
   the Worker for a fresh one-time Supabase sign-in link that lands on
   `/admin/set-password`, then two-step setup and the setup wizard.
   If the email didn't go out (no `RESEND_API_KEY`), the admin page shows the
   link to send by hand; **Send the invite again** makes a new one.

**Unfinished** lists people who stopped partway, with whatever they gave, for
follow-up. **Decline / Dismiss** calls `decline_school_lead()`.

Requests made with the old account-first form still show and are reviewed as
before (`review_school_request()`).
