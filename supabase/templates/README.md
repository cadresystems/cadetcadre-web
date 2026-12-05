# Account emails

Branded HTML for every email Supabase Auth sends: six action emails and six
security notices. Don't edit these files by hand: change
`scripts/build-email-templates.mjs` and run

```
node scripts/build-email-templates.mjs
```

| File | Dashboard name | Sent when |
| --- | --- | --- |
| `confirmation.html` | Confirm sign up | Someone signs up |
| `invite.html` | Invite user | Staff add an account |
| `magic_link.html` | Magic link | Passwordless sign-in (not used yet) |
| `email_change.html` | Change email address | Someone changes their sign-in email |
| `recovery.html` | Reset password | "Forgot password" |
| `reauthentication.html` | Reauthentication | A code is needed to confirm a sensitive change |
| `password_changed.html` | Password changed (security) | After a password change |
| `email_changed.html` | Email address changed (security) | After an email change |
| `identity_linked.html` | Identity linked (security) | Google/Microsoft sign-in added |
| `identity_unlinked.html` | Identity unlinked (security) | Google/Microsoft sign-in removed |
| `mfa_factor_enrolled.html` | MFA method added (security) | Authenticator app (or passkey) set up |
| `mfa_factor_unenrolled.html` | MFA method removed (security) | Two-step verification removed |

Subjects are in `supabase/config.toml` under `[auth.email.template.*]` and
`[auth.email.notification.*]`.

## Putting them live

Paste by hand: Supabase Dashboard → Authentication → Emails. For each row above, open it, set
the Subject from `config.toml`, switch the body to Source, paste the whole
file, and Save. Security notices also need their toggle turned on.

(`supabase config push` can also upload them, but it pushes the rest of
`config.toml` too, including `site_url`, so check those values first.)

The logo is `public/email/cadetcadre-mark.png`, loaded from
`{{ .SiteURL }}/email/cadetcadre-mark.png`. Set Authentication → URL
Configuration → Site URL to the live site (`https://cadetcadre.com`) or the
logo shows as a blank square. Nothing in the
templates names a domain, so buying one needs no template change.

## Sender address

Supabase's built-in mailer sends from its own address, is rate-limited to a
couple of emails an hour, and is meant for testing. To send from
`no-reply@cadetcadre.com`: verify cadetcadre.com in Resend (the
same account the Worker uses), then in Supabase → Authentication → Emails →
SMTP Settings turn on custom SMTP with host `smtp.resend.com`, port 465,
user `resend`, password = a Resend API key, sender name `CadetCadre`.
