// Builds the branded Supabase Auth emails in supabase/templates/ from one
// shared layout, so every email looks the same. Run after changing anything:
//
//   node scripts/build-email-templates.mjs
//
// The output files are what Supabase uses: config.toml points at them
// ([auth.email.template.*] and [auth.email.notification.*]), and their HTML
// can be pasted into Dashboard -> Authentication -> Emails.
//
// Email-client rules followed here: tables for layout, inline styles only,
// no SVG/web fonts required (Rajdhani/Inter fall back to Arial), a PNG logo
// with alt text, and a plain link under every button.
// {{ ... }} is Supabase's Go template syntax and is left as-is.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'templates');

const C = {
  navy: '#0D1B2A', blue: '#1B6CA8', steel: '#4A90D9', brass: '#C9A84C',
  field: '#F4F6F9', ink: '#0D1B2A', body: '#33475B', muted: '#6B7C8F', line: '#DDE3EA',
};
const HEAD = "Rajdhani, 'Segoe UI', Arial, Helvetica, sans-serif";
const SANS = "Inter, 'Segoe UI', Arial, Helvetica, sans-serif";
const MONO = "'SFMono-Regular', Consolas, 'Courier New', monospace";

const p = (html) =>
  `<p style="margin:0 0 16px; font-family:${SANS}; font-size:16px; line-height:1.6; color:${C.body};">${html}</p>`;

const button = (label, href = '{{ .ConfirmationURL }}') => `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
                <tr>
                  <td align="center" bgcolor="${C.blue}" style="border-radius:8px; background-color:${C.blue};">
                    <a href="${href}" target="_blank" style="display:inline-block; padding:14px 28px; font-family:${SANS}; font-size:16px; font-weight:700; line-height:1; color:#FFFFFF; text-decoration:none; border-radius:8px;">${label}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 4px; font-family:${SANS}; font-size:13px; line-height:1.5; color:${C.muted};">Button not working? Copy this link into your browser:</p>
              <p style="margin:0 0 24px; font-family:${SANS}; font-size:13px; line-height:1.5; word-break:break-all;"><a href="${href}" target="_blank" style="color:${C.blue}; text-decoration:underline;">${href}</a></p>`;

const code = (token = '{{ .Token }}') => `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
                <tr>
                  <td align="center" style="background-color:${C.field}; border:1px solid ${C.line}; border-left:4px solid ${C.brass}; border-radius:8px; padding:16px 28px;">
                    <span style="font-family:${MONO}; font-size:30px; font-weight:700; letter-spacing:8px; color:${C.ink};">${token}</span>
                  </td>
                </tr>
              </table>`;

function layout({ title, preheader, kicker, heading, body, footnote }) {
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${title}</title>
</head>
<body style="margin:0; padding:0; background-color:${C.field}; -webkit-text-size-adjust:100%;">
  <div style="display:none; max-height:0; max-width:0; overflow:hidden; opacity:0; mso-hide:all;">${preheader}&#8202;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.field}" style="background-color:${C.field};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:560px;">

          <!-- Header: mark + wordmark on Command Navy -->
          <tr>
            <td bgcolor="${C.navy}" style="background-color:${C.navy}; border-radius:12px 12px 0 0; padding:22px 32px; border-bottom:3px solid ${C.brass};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" style="padding-right:12px;">
                    <img src="{{ .SiteURL }}/email/cadetcadre-mark.png" width="36" height="36" alt="" style="display:block; width:36px; height:36px; border:0; outline:none;">
                  </td>
                  <td valign="middle" style="font-family:${HEAD}; font-size:22px; font-weight:700; letter-spacing:2px; color:#FFFFFF; line-height:1;">
                    CADET<span style="color:${C.brass};">CADRE</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF; padding:36px 32px 12px; border-left:1px solid ${C.line}; border-right:1px solid ${C.line};">
              <p style="margin:0 0 8px; font-family:${HEAD}; font-size:13px; font-weight:700; letter-spacing:2px; text-transform:uppercase; color:${C.blue};">${kicker}</p>
              <h1 style="margin:0 0 20px; font-family:${HEAD}; font-size:28px; font-weight:700; line-height:1.2; color:${C.ink};">${heading}</h1>
${body}
            </td>
          </tr>

          <!-- Footnote -->
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF; padding:0 32px 32px; border-left:1px solid ${C.line}; border-right:1px solid ${C.line}; border-bottom:1px solid ${C.line}; border-radius:0 0 12px 12px;">
              <p style="margin:0; padding-top:20px; border-top:1px solid ${C.line}; font-family:${SANS}; font-size:13px; line-height:1.6; color:${C.muted};">${footnote}</p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:24px 16px 0;">
              <p style="margin:0 0 6px; font-family:${HEAD}; font-size:13px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase; color:${C.navy};">CadetCadre &middot; <span style="color:${C.muted};">A Cadre Systems product</span></p>
              <p style="margin:0; font-family:${SANS}; font-size:12px; line-height:1.5; color:${C.muted};">This is an automated account email. Replies to this address aren't read.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

// Supabase gives the provider id (google, azure); show the name people know.
const PROVIDER = '{{ if eq .Provider "google" }}Google{{ else if eq .Provider "azure" }}Microsoft{{ else }}{{ .Provider }}{{ end }}';

// FactorType is totp / webauthn / phone; show what people call it.
const FACTOR = '{{ if eq .FactorType "totp" }}An authenticator app{{ else if eq .FactorType "webauthn" }}A passkey (Face ID, Touch ID or security key){{ else if eq .FactorType "phone" }}Text-message verification{{ else }}A new method{{ end }}';

const NOT_YOU = "Didn't ask for this? You can ignore this email. Nothing changes on your account until the link is used.";
const SECURITY = 'If this wasn\'t you, reset your password right away and tell your instructor, adviser or CadetCadre admin.';

// subject goes in config.toml (and the dashboard's Subject field).
const EMAILS = {
  // ---- Action emails (Authentication -> Emails -> Templates) ----
  confirmation: {
    kind: 'template', dashboard: 'Confirm sign up',
    subject: 'Confirm your CadetCadre account',
    preheader: 'One click to confirm your email and finish signing up.',
    kicker: 'Welcome aboard', heading: 'Confirm your email',
    body: p('Thanks for signing up for CadetCadre. Confirm that <strong style="color:#0D1B2A;">{{ .Email }}</strong> is your email address to finish creating your account.') + button('Confirm my email') +
      p('After you confirm, your program\'s staff still approves new accounts before you get full access.'),
    footnote: "Didn't sign up for CadetCadre? You can ignore this email and no account will be made.",
  },
  invite: {
    kind: 'template', dashboard: 'Invite user',
    subject: "You're invited to CadetCadre",
    preheader: 'You have been invited to CadetCadre. Accept to set up your account.',
    kicker: "You're invited", heading: 'Join your program on CadetCadre',
    body: p('You\'ve been invited to join CadetCadre as <strong style="color:#0D1B2A;">{{ .Email }}</strong>. It\'s where your program runs its roster, calendar, announcements and more.') + button('Accept invite') +
      p("You'll pick a password when you open the link."),
    footnote: "Weren't expecting this? You can ignore this email. No account is active until the invite is accepted.",
  },
  magic_link: {
    kind: 'template', dashboard: 'Magic link',
    subject: 'Your CadetCadre sign-in link',
    preheader: 'Use this link to sign in to CadetCadre. It works once and expires soon.',
    kicker: 'Sign in', heading: 'Your sign-in link',
    body: p('Use the button below to sign in to CadetCadre as <strong style="color:#0D1B2A;">{{ .Email }}</strong>. The link works once and expires soon.') + button('Sign in to CadetCadre'),
    footnote: "Didn't try to sign in? You can ignore this email. Nobody can get in without this link.",
  },
  email_change: {
    kind: 'template', dashboard: 'Change email address',
    subject: 'Confirm your new CadetCadre email',
    preheader: 'Confirm the change of your CadetCadre sign-in email.',
    kicker: 'Account update', heading: 'Confirm your new email',
    body: p('Someone asked to change the sign-in email on a CadetCadre account from <strong style="color:#0D1B2A;">{{ .Email }}</strong> to <strong style="color:#0D1B2A;">{{ .NewEmail }}</strong>.') + button('Confirm the change') +
      p('Your sign-in email stays the same until this is confirmed.'),
    footnote: NOT_YOU + ' ' + SECURITY,
  },
  recovery: {
    kind: 'template', dashboard: 'Reset password',
    subject: 'Reset your CadetCadre password',
    preheader: 'Use this link to choose a new CadetCadre password.',
    kicker: 'Password reset', heading: 'Reset your password',
    body: p('We got a request to reset the password for <strong style="color:#0D1B2A;">{{ .Email }}</strong>. Choose a new one with the button below. The link works once and expires soon.') + button('Choose a new password') +
      p('Your new password needs at least 12 characters, with at least one letter and one number.'),
    footnote: "Didn't ask to reset your password? You can ignore this email. Your current password still works.",
  },
  reauthentication: {
    kind: 'template', dashboard: 'Reauthentication',
    subject: 'Your CadetCadre verification code',
    preheader: 'Enter this code in CadetCadre to confirm it is you.',
    kicker: 'Verification', heading: 'Confirm it\'s you',
    body: p('Enter this code in CadetCadre to finish what you were doing. It expires soon.') + code(),
    footnote: "Didn't ask for a code? Someone may know your password. " + SECURITY,
  },

  // ---- Security notifications (Authentication -> Emails -> Security) ----
  password_changed: {
    kind: 'notification', dashboard: 'Password changed',
    subject: 'Your CadetCadre password was changed',
    preheader: 'The password on your CadetCadre account was just changed.',
    kicker: 'Security notice', heading: 'Your password was changed',
    body: p('The password for <strong style="color:#0D1B2A;">{{ .Email }}</strong> was just changed. If you did this, there\'s nothing else to do.'),
    footnote: SECURITY,
  },
  email_changed: {
    kind: 'notification', dashboard: 'Email address changed',
    subject: 'Your CadetCadre email was changed',
    preheader: 'The sign-in email on your CadetCadre account was changed.',
    kicker: 'Security notice', heading: 'Your sign-in email was changed',
    body: p('The sign-in email on your CadetCadre account was changed from <strong style="color:#0D1B2A;">{{ .OldEmail }}</strong> to <strong style="color:#0D1B2A;">{{ .Email }}</strong>. If you did this, there\'s nothing else to do.'),
    footnote: "If this wasn't you, contact your instructor, adviser or CadetCadre admin right away so they can lock the account.",
  },
  identity_linked: {
    kind: 'notification', dashboard: 'Identity linked',
    subject: 'A sign-in method was added to your CadetCadre account',
    preheader: 'A new way to sign in was added to your CadetCadre account.',
    kicker: 'Security notice', heading: 'New sign-in method added',
    body: p('<strong style="color:#0D1B2A;">' + PROVIDER + '</strong> sign-in was just connected to the CadetCadre account for <strong style="color:#0D1B2A;">{{ .Email }}</strong>. You can now use it to sign in.'),
    footnote: SECURITY,
  },
  identity_unlinked: {
    kind: 'notification', dashboard: 'Identity unlinked',
    subject: 'A sign-in method was removed from your CadetCadre account',
    preheader: 'A sign-in method was removed from your CadetCadre account.',
    kicker: 'Security notice', heading: 'Sign-in method removed',
    body: p('<strong style="color:#0D1B2A;">' + PROVIDER + '</strong> sign-in was just disconnected from the CadetCadre account for <strong style="color:#0D1B2A;">{{ .Email }}</strong>.'),
    footnote: SECURITY,
  },
  mfa_factor_enrolled: {
    kind: 'notification', dashboard: 'MFA method added',
    subject: 'Two-step verification was added to your CadetCadre account',
    preheader: 'A two-step verification method was added to your CadetCadre account.',
    kicker: 'Security notice', heading: 'Two-step verification added',
    body: p(FACTOR + ' was just set up for two-step verification on the CadetCadre account for <strong style="color:#0D1B2A;">{{ .Email }}</strong>. You\'ll use it when you sign in.'),
    footnote: SECURITY,
  },
  mfa_factor_unenrolled: {
    kind: 'notification', dashboard: 'MFA method removed',
    subject: 'Two-step verification was removed from your CadetCadre account',
    preheader: 'A two-step verification method was removed from your CadetCadre account.',
    kicker: 'Security notice', heading: 'Two-step verification removed',
    body: p(FACTOR + ' was just removed from two-step verification on the CadetCadre account for <strong style="color:#0D1B2A;">{{ .Email }}</strong>.'),
    footnote: SECURITY,
  },
};

mkdirSync(OUT, { recursive: true });
for (const [name, e] of Object.entries(EMAILS)) {
  const html = layout({ title: e.subject, ...e });
  writeFileSync(join(OUT, `${name}.html`), html);
}

// Print the config.toml block so it can be checked against supabase/config.toml.
if (process.argv.includes('--toml')) {
  for (const [name, e] of Object.entries(EMAILS)) {
    console.log(`\n[auth.email.${e.kind}.${name}]`);
    if (e.kind === 'notification') console.log('enabled = true');
    console.log(`subject = ${JSON.stringify(e.subject)}`);
    console.log(`content_path = "./supabase/templates/${name}.html"`);
  }
}
export { EMAILS };
