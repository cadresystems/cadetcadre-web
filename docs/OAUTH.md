# Google and Microsoft sign-in

The login and sign-up pages offer "Continue with Google" and "Continue with
Microsoft" (Supabase OAuth). The buttons stay hidden until the GitHub variable
`VITE_AUTH_PROVIDERS` lists them, so set up the providers first.

How it works:

- **Existing accounts** are matched by email. Supabase links a Google or
  Microsoft identity to the existing account with the same verified email, so
  the person keeps their profile, role and records. Password sign-in still works.
- **New people** who sign in with Google or Microsoft land on the sign-up page
  in "finish" mode: they pick their school, enter the unit (or club) code and
  their details. `public.complete_signup()` runs the same code check as email
  sign-up and creates the same unapproved profile. Staff approve as before.
- Accounts with an authenticator app still get the 2FA code step.
- Requesting a new school still uses the Request your school form (email + password).

Values used below:

| What | Value |
| --- | --- |
| Supabase callback | `https://uwvvrfopwfuoscdxipkw.supabase.co/auth/v1/callback` |
| Test site | `https://cadetcadre-web.arthuro-cadresystems.workers.dev` |
| Real site (later) | `https://cadetcadre.com` |

## 1. Google (Google Cloud console)

1. Go to https://console.cloud.google.com, create a project named **Cadet Cadre**.
2. Open **Google Auth Platform** and press **Get started**. App name *Cadet Cadre*,
   your support email, Audience **External**, your contact email. Create.
3. **Branding**: home page, privacy policy and terms links (the workers.dev
   address for now). Under **Authorized domains** add `supabase.co`
   (and `cadetcadre.com` once it is bought). Skip the logo for now: a logo
   makes Google review the app first.
4. **Data Access** > Add or remove scopes: tick `openid`, `.../auth/userinfo.email`
   and `.../auth/userinfo.profile`. Save. (These basic scopes need no Google review.)
5. **Clients** > Create client > **Web application**, name *Cadet Cadre web*.
   - Authorized JavaScript origins: the test site (later also the real site).
   - Authorized redirect URIs: the Supabase callback.
   - Create, then copy the **Client ID** and **Client secret**.
6. **Audience** > **Publish app** so it is "In production" (otherwise only test users can sign in).

## 2. Microsoft (Microsoft Entra admin center)

1. Go to https://entra.microsoft.com > **App registrations** > **New registration**.
   - Name *Cadet Cadre*.
   - Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**.
   - Redirect URI: platform **Web**, the Supabase callback. Register.
2. Copy the **Application (client) ID** from the Overview page.
3. **Certificates & secrets** > New client secret, 24 months. Copy the **Value**
   (not the Secret ID). Put a reminder in your calendar to renew it before it expires.
4. **Manifest**: replace the `optionalClaims` part with the block below and Save.
   It tells Supabase whether the email is verified (protects against account takeover).

   ```json
   "optionalClaims": {
     "idToken": [
       { "name": "xms_edov", "source": null, "essential": false, "additionalProperties": [] },
       { "name": "email", "source": null, "essential": false, "additionalProperties": [] }
     ],
     "accessToken": [
       { "name": "xms_edov", "source": null, "essential": false, "additionalProperties": [] }
     ],
     "saml2Token": []
   }
   ```

## 3. Supabase (dashboard, project cadetcadre-dev)

1. **Authentication** > **Sign In / Providers** > **Google**: turn on, paste the
   Google Client ID and Client secret. Save.
2. Same page, **Azure**: turn on, paste the Microsoft Application (client) ID and
   secret Value. Leave **Azure Tenant URL** empty (it then allows every school's
   Microsoft accounts). Save.
3. **Authentication** > **URL Configuration**:
   - Site URL: the test site.
   - Redirect URLs, add: `https://cadetcadre-web.arthuro-cadresystems.workers.dev/**`
     and `http://localhost:5173/**`. When cadetcadre.com is live add `https://cadetcadre.com/**`.
4. Check that **Allow new users to sign up** is on (Sign In / Providers, User Signups).
   New people still need a school code and staff approval before they see anything.

## 4. Turn the buttons on (GitHub)

Repository **Settings** > **Secrets and variables** > **Actions** > **Variables** >
New repository variable: `VITE_AUTH_PROVIDERS` = `google,azure`. The buttons
appear after the next deploy (any merge to main). To show only one, use `google`
or `azure`.

Optional: `VITE_AUTH_REDIRECT_ORIGIN` (e.g. `https://cadetcadre.com`) sends
people back to that address instead of the one they started on. Normally leave
it unset.

## 5. What each school's IT team may need to do

- **Google Workspace for Education**: Google blocks apps it has not been told
  about for students under 18. The school's admin opens the Admin console >
  Security > Access and data control > API controls > **Manage Third-Party App
  Access** > Configure new app, searches for the Cadet Cadre **Client ID**, and
  sets it to **Trusted** (or at least Limited) for students and staff.
- **Microsoft 365**: many school tenants stop users from approving apps
  themselves. A global admin of the school approves Cadet Cadre once by opening
  `https://login.microsoftonline.com/organizations/adminconsent?client_id=<Application (client) ID>`
  and pressing Accept.

If a school can't do this yet, its people can keep using email and password.
