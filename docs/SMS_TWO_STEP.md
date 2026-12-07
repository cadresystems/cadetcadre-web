# Text message codes for two-step verification

Staff (level 70 and up) must pass a second step after their password (or
Google / Microsoft). With this, the second step can be a 6-digit code we
**text to their phone**. The authenticator app stays as a backup, and the
dormant Face ID code (docs/PASSKEYS.md) is unchanged.

It uses Supabase MFA phone factors (`factor_type: "phone"`). A correct texted
code raises the session to `aal2`, exactly like an authenticator code, so the
database rule from PR #51 (staff need `aal2`) is satisfied the same way.

## Where it shows up

- **Log in page, second step** (`src/pages/AdminLogin.jsx`): accounts with a
  phone get a code texted as soon as the step opens, then type it into the six
  boxes. "Send a new code" unlocks after 30 seconds. "Use my authenticator app
  instead" appears if the account also has one. "Remember this device" works
  as before. This works for any account with a phone, whether or not
  `VITE_SMS_2FA` is set.
- **Welcome wizard** (`src/pages/AdminWelcome.jsx`): new staff add their
  mobile number (prefilled from their profile), get a code, type it in.
  "Use an authenticator app instead" switches to the QR code setup.
- **My Profile → Two-Factor Authentication** (`src/pages/MyProfile.jsx`): a
  "Text Message Codes" row to add or remove the phone, above the authenticator
  app row (now labelled as the backup). Staff can't remove their last method.

Instructors' **Reset 2FA** in Users already removes every factor, phones
included.

Code: `src/lib/smsTwoStep.js` (tests in `smsTwoStep.test.js`),
`src/components/SmsEnroll.jsx`.

## Turn it on (Arthuro)

Nothing changes on the live site until all of these are done.

1. **Twilio account** (https://www.twilio.com): create one, buy a phone
   number, and create a **Messaging Service** that uses it. Note the Account
   SID (`AC…`), Auth Token, and Messaging Service SID (`MG…`).
   - Texting US numbers from a normal 10-digit number needs **A2P 10DLC**
     registration in Twilio (brand + campaign, a few days). A toll-free number
     needs **toll-free verification** instead. Register as Cadre Systems once
     the LLC exists; the campaign type is "2FA / account notifications".
2. **Supabase add-on**: Dashboard → Project Settings → Add-ons →
   **Advanced MFA Phone**. It costs about **$75 a month** for the first
   project ($10 for each extra project), on the Pro plan or higher. Text
   messages themselves are billed by Twilio (about 1 cent each in the US).
3. **Supabase SMS provider**: Dashboard → Authentication → Sign In / Providers
   → **Phone**: choose **Twilio**, paste the SIDs and token, and save. Don't
   switch on phone sign-up: phones are only a second step here.
4. **Supabase MFA**: Dashboard → Authentication → Multi-Factor → **Phone**:
   enroll and verify both on. Keep **TOTP (App Authenticator)** on.
   Code length 6. Message: `Your CadetCadre sign-in code is {{ .Code }}. Don't share it with anyone.`
5. **GitHub**: repository → Settings → Secrets and variables → Actions →
   Variables → `VITE_SMS_2FA` = `on`.
6. Re-run the latest **Deploy** workflow on main so the site is rebuilt.
7. Test: log in as a staff account, open **My Profile → Text Message Codes →
   Add Phone**, enter your number, type the texted code. Log out, log in, and
   type the new code.

`supabase/config.toml` has the same settings under `[auth.mfa.phone]` (off
until the add-on exists) and a commented Twilio example under `[auth.sms]`.

## Things to know

- Text codes are weaker than an authenticator app or Face ID (a phone number
  can be stolen by a SIM swap), but they still count as two-step under NIST
  SP 800-63B AAL2 ("restricted" authenticator). Keeping the authenticator app
  as a backup is recommended, and the profile page says so.
- Each code we send costs money. Supabase limits how often a code can be sent
  to one phone (`max_frequency`, 30 s) and the log in page waits 30 s before
  "Send a new code" works. Only signed-in accounts can ask for a code.
- If the add-on or Twilio isn't set up, people see "Text message codes are
  not turned on yet" instead of a broken screen.
