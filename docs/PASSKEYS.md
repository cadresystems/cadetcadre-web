# Face ID two-step verification

People log in with their password (or Google / Microsoft) as always. Then,
instead of typing the 6-digit code from an authenticator app, they confirm
with Face ID, Touch ID, Windows Hello or a security key. Face ID replaces
the **code**, never the password.

It uses Supabase MFA WebAuthn factors (`factor_type: "webauthn"`). Passing
Face ID raises the session to `aal2`, exactly like a correct authenticator
code. Passwordless passkey sign-in (`[auth.passkey]`) stays off on purpose.

Where it shows up (all hidden until `VITE_PASSKEYS=on`, and only on
cadetcadre.com and its subdomains):

- **Log in page, second step** (`src/pages/AdminLogin.jsx`): accounts with
  Face ID get "Verify with Face ID" (Touch ID on a Mac, Windows Hello on
  Windows). If the account also has an authenticator app, "Use my
  authenticator app instead" switches to the code. "Remember this device"
  works for both.
- **My Profile → Face ID Two-Step** (`src/components/PasskeyManager.jsx`): add
  Face ID on this device, see each key with when it was added and last used,
  remove one.
- **Welcome wizard** (`src/pages/AdminWelcome.jsx`): staff can choose Face ID
  instead of an authenticator app when securing a new account.

Shared code: `src/lib/passkeys.js` (tests in `passkeys.test.js`).

## Staff two-step rule

Staff (level 70 and up) must have a two-step method. Face ID now counts:

- The App.jsx gate accepts any verified factor, so a staff account with Face
  ID and no authenticator app is allowed in.
- Staff can't remove their **last** method themselves (Face ID or
  authenticator app). With both, either one can be removed. Instructors can
  still reset all of an account's two-step methods from Users (`reset-mfa`
  removes every factor).
- We recommend keeping the authenticator app as a backup, so a lost phone
  doesn't lock anyone out. My Profile says so.

Why this is sound: a password plus a device-bound passkey unlocked with Face
ID is multi-factor authentication under NIST SP 800-63B (something you know +
something you have, unlocked by something you are), and it is
phishing-resistant, which a 6-digit code is not. Synced passkeys (iCloud
Keychain, Google Password Manager) meet NIST AAL2. Face data never leaves
the device; CadetCadre never sees it.

## Turn it on (Arthuro)

1. **Supabase**: Dashboard → **Authentication → Multi-Factor**
   (https://supabase.com/dashboard/project/uwvvrfopwfuoscdxipkw/auth/mfa).
   Turn on **WebAuthn** (both enroll and verify) if the page shows it. Keep
   **TOTP (App Authenticator)** on.
   - If the page has no WebAuthn switch yet, turn it on with the Management
     API instead. Make a personal access token at
     https://supabase.com/dashboard/account/tokens, then run:

     ```sh
     curl -X PATCH https://api.supabase.com/v1/projects/uwvvrfopwfuoscdxipkw/config/auth \
       -H "Authorization: Bearer YOUR_TOKEN" -H "Content-Type: application/json" \
       -d '{"mfa_web_authn_enroll_enabled": true, "mfa_web_authn_verify_enabled": true}'
     ```

     Delete the token afterwards.
   - If you turned on **Authentication → Passkeys** from the earlier version,
     turn it back **off**: that is passwordless log in, which we don't use.
2. **GitHub**: repository → Settings → Secrets and variables → Actions →
   Variables → `VITE_PASSKEYS` = `on` (skip if already set).
3. Re-run the latest **Deploy** workflow on main so the site is rebuilt.
4. Test on your iPhone at https://cadetcadre.com/admin: log in, open
   **My Profile → Face ID Two-Step → Add Face ID**, log out, log in with your
   password, and confirm with Face ID.

`supabase/config.toml` has the same settings under `[auth.mfa.*]` for local
Supabase and `supabase config push`.

Face ID is tied to the relying party ID `cadetcadre.com` (`VITE_PASSKEY_RP_ID`).
Don't change it later: every saved key belongs to it. It never shows on the
workers.dev test address.

## iPhone app (later)

The app uses the same Supabase project and the same factors:

- supabase-swift with `@_spi(Experimental) import Supabase`.
- Add Face ID: `try await supabase.auth.mfa.enrollWebAuthn(friendlyName:)`.
- At log in: after the password, if `mfa.getAuthenticatorAssuranceLevel()`
  says `nextLevel == aal2` and `currentLevel != aal2`, list factors; for a
  `webauthn` factor run the WebAuthn challenge + verify, else ask for the code.
- In Xcode, add **Associated Domains** with `webcredentials:cadetcadre.com`
  and serve `public/.well-known/apple-app-site-association`:

  ```json
  { "webcredentials": { "apps": ["<TEAMID>.<bundle id>"] } }
  ```

  (Add that file once the Apple Team ID and bundle id exist.) Then a Face ID
  key added on the website works in the app and the reverse, through iCloud
  Keychain.

## Enforced in the database, not just the login page (2026-12-06)

Before `20261206030000_require_two_step.sql`, only `AdminLogin.jsx` asked for
the second step. A session that had only passed the password (aal1) could
still read and write through the API and database directly until "Limit
duration of AAL1 sessions" (Supabase dashboard, on) ended it 15 minutes
later. Now the database itself refuses an aal1 session:

- Every table in `public` has a restrictive policy requiring `aal2` once the
  account has a verified two-step factor (any kind). A brand-new account
  with none set up is unaffected, same as today.
- `app.my_level()` / `app.my_role()` treat a staff-level (70+) account as a
  plain member (level 1) until its session reaches `aal2`, so staff powers
  need the second step even through a direct database call.
- `worker/lib/auth.js` does the same from the session's `aal` JWT claim, so
  the `/api/*` endpoints match.
- FERPA itself sets no specific technical control (it's about who may see a
  student's education record and under what agreement, not about login
  method), but this closes the gap between "the login page asks for 2FA"
  and "the system actually requires it," which is what a security review
  would look for.

## Limits

- Supabase marks WebAuthn MFA as experimental; the API may change.
- Removing Face ID here doesn't delete the passkey from the phone's password
  manager. It just stops working for CadetCadre.
- Adding a second method (or removing one) needs a session that already
  passed two-step verification. Someone who logged in before turning on
  two-step is told to log out and back in.
