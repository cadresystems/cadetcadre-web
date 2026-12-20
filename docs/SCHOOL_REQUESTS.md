# Requesting a school (no password)

`cadetcadre.com/request` asks six short questions, one at a time:
program, school (name, city, state, district), about how many cadets, who
leads the unit, where to send the approval (email, optional phone), and
anything else. **No password and no account** until the school is approved.

State is a dropdown (50 states, DC, territories and DoDEA overseas) that
saves the USPS code, like `FL`. "Your role" is a dropdown of the program's
instructor titles plus school administrator, district staff and cadet; "Other"
opens a text box. Either way the role is saved as text in `title`. The
"request received" screen has no "request another school" button, to keep
one browser from sending request after request. Lists: `src/platform/requestOptions.js`.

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

## Admin-side setup (`/admin/platform`)

The admin can do the whole setup for a school, with or without a request.
Every action below goes through the Worker (`/api/school-request`, platform
admins only) and uses the same email look as the form emails
(`worker/lib/formEmails.js`).

- **New school** (above the lists): one form with the request's questions
  plus the school's address. For a school that never filled in the form.
  Only program, school name, contact name and email are required.
- **Accept and set up** (on a waiting request) / **Set up school** (on an
  unfinished one): the same form, filled in with what the school sent. Change
  anything you agreed on, pick the address, then **Set up school and email
  invite**: the login, the school and the 14-day "set up your account" email,
  exactly like approving.
- **Part of** (in the form): the school's district and the regiment or
  brigade above it. A district the school typed is picked for you when one
  with that name exists. "+ New district…" and "+ New regiment or brigade…"
  make one right there (or use the **Districts & networks** tab). On setup
  the school gets `schools.district_id`, and its JROTC unit gets an active,
  totals-only link to the regiment (`place_school()`); a brigade above the
  regiment sees it too. The school can share names or leave from its own
  settings. The choice is kept on the request (`school_leads.district_id`,
  `network_id`), so it survives "Let them set it up".
- **Let them set it up** (on a request), or **Let them check it instead** (in
  the form): saves the answers, puts the request back to Unfinished, and
  emails the school a link, `/request?lead=<id>&t=<token>`. It opens the
  usual six questions with every answer filled in; a "Skip to what's missing"
  button jumps ahead. They check, press **Send request**, and it comes back to
  Waiting. Only the token's SHA-256 is stored (`setup_hash`); the link keeps
  working until they send it, and sending the form again makes a new link.
- **Reply**: type a message; it goes to the school as a CadetCadre email with
  Reply-To set to `ADMIN_NOTIFY_EMAIL`, so their answer lands in your inbox.
  Each message is saved in `public.school_lead_messages` and shown on the
  request as a conversation. **Add their reply** pastes an answer from your
  inbox into the conversation (nothing is emailed).

If `RESEND_API_KEY` isn't set or Resend fails, the page shows the link to send
by hand, and the conversation marks the message "not sent".

Migrations: `20261220190000_setup_placement.sql` (`networks.level`,
`create_district()`, `create_network(..., p_level)`, `place_school()`), and
`20261220180000_admin_school_setup.sql` (`school_leads.source`,
`created_by`, `setup_hash`, `setup_sent_at`; table `school_lead_messages`).

**Unfinished** lists people who stopped partway, with whatever they gave, for
follow-up. **Decline / Dismiss** calls `decline_school_lead()`.

Requests made with the old account-first form still show and are reviewed as
before (`review_school_request()`).
