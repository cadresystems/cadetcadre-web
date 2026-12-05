# Passkeys (Face ID / Touch ID sign-in)

People can log in with Face ID, Touch ID, Windows Hello, an Android
fingerprint or a security key instead of typing their password. It uses
Supabase Auth passkeys (beta, supabase-js 2.105+; we're on 2.120).

Where it shows up (all hidden until `VITE_PASSKEYS=on`):

- **Log in page** (`src/pages/AdminLogin.jsx`): a "Sign in with Face ID"
  button (Touch ID on a Mac, Windows Hello on Windows, "a passkey" elsewhere),
  and saved passkeys also appear in the email field's autofill list on Safari,
  Chrome and Edge.
- **My Profile → Passkeys** (`src/components/PasskeyManager.jsx`): add,
  rename and remove passkeys, with when each was added and last used.
- **Idle lock screen** (`src/components/SessionLockScreen.jsx`): "Continue
  with Face ID" next to the password. Picking a passkey for a different account
  signs out instead of unlocking.

Shared code: `src/lib/passkeys.js` (tests in `passkeys.test.js`).

## How passkeys fit the staff two-step rule

Staff (level 70 and up) must have an authenticator app. **That rule does not
change.** A passkey replaces the *password*, not the authenticator code:

1. The person picks their passkey and unlocks it with Face ID.
2. If the account has an authenticator app, the 6-digit code step follows,
   exactly as after a password. "Remember this device" works the same.
3. The App.jsx gate still sends staff without an authenticator app to My
   Profile to enroll one. A passkey does not satisfy that gate.

The login page decides whether the code step is needed by asking Supabase
(`getAuthenticatorAssuranceLevel`), the same check the password path uses.
Supabase's docs don't yet say which level a passkey session gets. If a later
Supabase release marks a passkey sign-in as already two-step (aal2), the code
step would be skipped for passkey sign-ins automatically. That would be a
reasonable outcome (a passkey is device + Face ID, and can't be phished), but
it would be a change to the staff rule, so check the Supabase changelog before
relying on it. If the instructors want the code step no matter what, the
login page can always ask for it after a passkey (a small change in
`AdminLogin.jsx`).

Possible later step, once the iPhone app exists: let staff use a passkey as
their second step instead of the authenticator app. That needs Supabase to
treat passkeys as an MFA factor, or our own check, and is a policy decision
for the instructors.

## Turn it on (Arthuro)

Passkeys only work on `cadetcadre.com` and its subdomains. They will never
show on the workers.dev test address, and they keep working if the address
of the site moves between `cadetcadre.com`, `www.` and `app.`.

1. **Supabase**: Dashboard → **Authentication → Passkeys**
   (https://supabase.com/dashboard/project/uwvvrfopwfuoscdxipkw/auth/passkeys).
   - Turn on **Enable Passkey authentication**.
   - **Relying Party Display Name**: `CadetCadre`
   - **Relying Party ID**: `cadetcadre.com` (no https, no slash). Don't change
     it later: every saved passkey belongs to this value.
   - **Relying Party Origins**: `https://cadetcadre.com,https://www.cadetcadre.com,https://app.cadetcadre.com`
   - Save.
2. **GitHub**: repository → Settings → Secrets and variables → Actions →
   Variables → **New repository variable**: name `VITE_PASSKEYS`, value `on`.
3. Re-run the latest **Deploy** workflow on main (or merge anything) so the
   site is rebuilt with the variable.
4. Test: log in at https://cadetcadre.com/admin with your password, open
   **My Profile → Passkeys → Add Face ID**, then log out and use
   **Sign in with Face ID**. A staff account should still be asked for its
   authenticator code.

`supabase/config.toml` has the same settings under `[auth.passkey]` and
`[auth.webauthn]` for local Supabase and `supabase config push`.

## iPhone app (later)

The app uses the same Supabase project and the same passkeys:

- supabase-swift 2.48+, iOS 16+. Add `@_spi(Experimental) import Supabase`
  in files that use passkeys.
- `try await supabase.auth.registerPasskey(presentationAnchor: window)` to add
  one, `try await supabase.auth.signInWithPasskey(presentationAnchor: window)`
  to sign in. `listPasskeys()`, `renamePasskey(id:friendlyName:)`,
  `deletePasskey(id:)` for a settings screen.
- After `signInWithPasskey`, run the same check the web does: if
  `mfa.getAuthenticatorAssuranceLevel()` says `nextLevel == aal2` and
  `currentLevel != aal2`, ask for the authenticator code.
- In Xcode, add the **Associated Domains** capability with
  `webcredentials:cadetcadre.com`, and serve
  `public/.well-known/apple-app-site-association` from the site:

  ```json
  { "webcredentials": { "apps": ["<TEAMID>.<bundle id>"] } }
  ```

  (Add that file once the Apple Team ID and bundle id exist. It must be served
  as JSON with no redirect.) Then passkeys made on the website work in the app
  and the reverse, synced through iCloud Keychain.
- An Android app would add `android:apk-key-hash:<hash>` to the Relying Party
  Origins.

## Limits (Supabase beta)

- The API may change; supabase-js marks it experimental.
- People who sign in through school SSO (SAML) can't add passkeys.
- An email must be confirmed before a passkey can sign in.
- Removing a passkey here doesn't delete it from the phone's password manager;
  the app tells the person they can delete it there too.
- Instructors can't yet remove another person's passkeys from the app.
  Supabase has a server-side admin API (`auth.admin.passkey.deletePasskey`)
  for that if it's needed.
