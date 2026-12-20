// Emails sent when someone fills in a public form:
//   - the Contact form (/api/contact, also the cadresystems.org and
//     clubcadre.com forms, which forward to it), and
//   - the "Request your school" form (/api/school-request, on submit).
//
// Each sends two emails through Resend: a confirmation to the person who filled
// it in, and a notification with every answer to the Cadre Systems admin
// (ADMIN_NOTIFY_EMAIL, see wrangler.jsonc). The notification's Reply-To is the
// person, so the admin can answer straight from their inbox.
//
// The confirmation goes to an address a stranger typed, so it never repeats
// their message or other free text (only their first name and, for a school
// request, the school's name). Otherwise the form could be used to send any
// text to anyone from our domain.
//
// Sending never fails the form: errors are logged and the answers are already
// saved for /admin/platform.

import { escapeHtml } from './http.js';
import { ctaButton, emailLayout, sendEmail } from './email.js';

export const DEFAULT_ADMIN_EMAIL = 'arthuro.cadresystems@gmail.com';

const BRANDS = {
  cadetcadre: { name: 'CadetCadre', tagline: 'JROTC unit management', site: 'cadetcadre.com' },
  clubcadre: { name: 'ClubCadre', tagline: 'Club management by Cadre Systems', site: 'clubcadre.com' },
  cadresystems: { name: 'Cadre Systems', tagline: 'Makers of CadetCadre and ClubCadre', site: 'cadresystems.org' },
};

const TOPIC_LABELS = {
  general: 'General question',
  school: 'Bringing my school on',
  district: 'District plans',
  pricing: 'Pricing',
  support: 'Help with my account',
  other: 'Something else',
  clubcadre: 'ClubCadre early access',
};

const BRANCH_LABELS = { army: 'Army JROTC', air_force: 'Air Force JROTC', navy: 'Navy JROTC', marine_corps: 'Marine Corps JROTC' };
const RANGE_LABELS = { under_50: 'Under 50', '50_100': '50 to 100', '100_200': '100 to 200', '200_plus': 'More than 200' };

const FOOTER = 'Sent by Cadre Systems. Replies to this address are not read.';
const adminFooter = (email) => `Sent by Cadre Systems. Replying goes to ${escapeHtml(email)}.`;

// Which site a contact message came from, for the confirmation's branding.
export function contactBrand(msg) {
  if (msg.topic === 'clubcadre') return BRANDS.clubcadre;
  if (msg.updates_product === 'cadresystems' || String(msg.message || '').startsWith('[cadresystems.org]')) return BRANDS.cadresystems;
  return BRANDS.cadetcadre;
}

export function adminEmail(env) {
  return String(env.ADMIN_NOTIFY_EMAIL || DEFAULT_ADMIN_EMAIL).trim();
}

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
// Subjects are plain text: no line breaks, kept short.
const subjectText = (s, n = 80) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
const p = (h) => `<p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">${h}</p>`;

// A two-column table of answers. Values are escaped here; line breaks kept.
export function detailsTable(rows) {
  const cells = rows
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => `
      <tr>
        <td style="padding:8px 12px 8px 0; vertical-align:top; font-size:12px; font-weight:700; color:#64748b; white-space:nowrap;">${escapeHtml(k)}</td>
        <td style="padding:8px 0; vertical-align:top; font-size:14px; line-height:1.5; color:#0f172a;">${escapeHtml(v).replace(/\n/g, '<br>')}</td>
      </tr>`).join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%; margin:0 0 16px; border-top:1px solid #e2e8f0;">${cells}</table>`;
}

// ---- Contact form ---------------------------------------------------------

export function contactConfirmation(msg) {
  const brand = contactBrand(msg);
  const name = escapeHtml(firstName(msg.name));
  const early = msg.topic === 'clubcadre';
  const heading = early ? 'You\'re on the early access list' : 'We got your message';
  const message = early
    ? p(`Hi ${name},`)
      + p('Thanks for signing up for ClubCadre early access. You\'re on the list, and Cadre Systems will email you when ClubCadre is ready for your clubs.')
    : p(`Hi ${name},`)
      + p(`Thanks for reaching out to ${escapeHtml(brand.name)}. Your message reached our team, and someone from Cadre Systems will follow up by email at <b>${escapeHtml(msg.email)}</b>.`)
      + p('You don\'t need to do anything else. If you think of something to add, send another message from the contact page.');
  return {
    to: msg.email,
    subject: early ? 'You\'re on the ClubCadre early access list' : `We got your message to ${brand.name}`,
    fromName: brand.name,
    html: emailLayout({
      school: { name: brand.name, branding: { tagline: brand.tagline } },
      heading,
      message,
      footnote: `You're getting this because this address was entered on the ${escapeHtml(brand.site)} contact form. If that wasn't you, you can ignore this email.`,
      footer: FOOTER,
    }),
  };
}

export function contactNotification(msg, env) {
  const brand = contactBrand(msg);
  const topic = TOPIC_LABELS[msg.topic] || msg.topic;
  return {
    to: adminEmail(env),
    replyTo: msg.email,
    subject: subjectText(`New contact message (${brand.site}): ${msg.name} – ${topic}`, 120),
    fromName: 'Cadre Systems forms',
    html: emailLayout({
      school: { name: 'Cadre Systems', branding: { tagline: 'Form notification' } },
      heading: 'New contact message',
      message: p(`Someone filled in the contact form on <b>${escapeHtml(brand.site)}</b>. Reply to this email to answer them.`)
        + detailsTable([
          ['Name', msg.name],
          ['Email', msg.email],
          ['School or district', msg.school],
          ['Role', msg.role],
          ['Topic', topic],
          ['Keep me updated', msg.updates_opt_in ? `Yes (${msg.updates_product})` : 'No'],
          ['Message', msg.message],
        ]),
      footnote: 'Every message is also saved on the Contact tab of the CadetCadre admin page (/admin/platform).',
      footer: adminFooter(msg.email),
    }),
  };
}

// ---- Request your school ----------------------------------------------------

export function schoolRequestConfirmation(lead) {
  const name = escapeHtml(firstName(lead.first_name));
  const school = escapeHtml(lead.school_name);
  return {
    to: lead.email,
    subject: subjectText(`We got your request for ${lead.school_name}`),
    fromName: 'CadetCadre',
    html: emailLayout({
      school: { name: 'CadetCadre', branding: { tagline: 'JROTC unit management' } },
      heading: 'We got your request',
      message: p(`Hi ${name},`)
        + p(`Thanks for asking to bring <b>${school}</b> to CadetCadre. Cadre Systems is reviewing your request and will follow up by email.`)
        + p('Once your unit is approved, we\'ll send a link to this address to choose a password and set up your unit. There\'s nothing else you need to do until then.'),
      footnote: 'You\'re getting this because this address was entered on the CadetCadre "Request your school" form. If that wasn\'t you, you can ignore this email.',
      footer: FOOTER,
    }),
  };
}

export function schoolRequestNotification(lead, env, adminUrl) {
  const place = [lead.city, lead.state].filter(Boolean).join(', ');
  return {
    to: adminEmail(env),
    replyTo: lead.email,
    subject: subjectText(`New school request: ${lead.school_name}${place ? ` (${place})` : ''}`, 120),
    fromName: 'Cadre Systems forms',
    html: emailLayout({
      school: { name: 'Cadre Systems', branding: { tagline: 'Form notification' } },
      heading: 'New school request',
      message: p(`<b>${escapeHtml(lead.first_name)} ${escapeHtml(lead.last_name)}</b> asked to bring <b>${escapeHtml(lead.school_name)}</b> to CadetCadre. Approve or decline it on the admin page. Reply to this email to reach them.`)
        + detailsTable([
          ['Program', BRANCH_LABELS[lead.branch] || lead.branch],
          ['School', lead.school_name],
          ['City and state', place],
          ['District', lead.district_name],
          ['Cadets', RANGE_LABELS[lead.cadet_range] || lead.cadet_range],
          ['Name', `${lead.first_name || ''} ${lead.last_name || ''}`.trim()],
          ['Role', lead.title],
          ['Email', lead.email],
          ['Phone', lead.phone],
          ['Notes', lead.message],
        ]),
      cta: adminUrl
        ? `<p style="margin:0 0 16px;"><a href="${escapeHtml(adminUrl)}" style="color:#2563eb; font-weight:700;">Review it on the admin page</a></p>`
        : '',
      footer: adminFooter(lead.email),
    }),
  };
}

// ---- Admin to a school (from /admin/platform) --------------------------------

// A message the admin typed on a school request. Free text, but only a
// platform admin can send it. Replies go to the admin inbox.
export function leadReplyEmail(lead, { subject, body }, env) {
  const text = escapeHtml(String(body || '').trim()).replace(/\n/g, '<br>');
  return {
    to: lead.email,
    replyTo: adminEmail(env),
    subject: subjectText(subject || `About ${lead.school_name || 'your CadetCadre request'}`, 120),
    fromName: 'CadetCadre',
    html: emailLayout({
      school: { name: 'CadetCadre', branding: { tagline: 'JROTC unit management' } },
      heading: lead.school_name ? escapeHtml(lead.school_name) : 'Your CadetCadre request',
      message: `<p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">${text}</p>`,
      footnote: 'Reply to this email to answer Cadre Systems directly.',
      footer: adminFooter(adminEmail(env)),
    }),
  };
}

// "Let them set it up": a link to the request form with every answer filled in.
export function leadSetupLinkEmail(lead, link, env) {
  const name = escapeHtml(firstName(lead.first_name));
  const school = lead.school_name ? `<b>${escapeHtml(lead.school_name)}</b>` : 'your school';
  return {
    to: lead.email,
    replyTo: adminEmail(env),
    subject: subjectText(`Check your details for ${lead.school_name || 'CadetCadre'}`),
    fromName: 'CadetCadre',
    html: emailLayout({
      school: { name: 'CadetCadre', branding: { tagline: 'JROTC unit management' } },
      heading: 'Your request is ready to check',
      message: p(`Hi ${name},`)
        + p(`We filled in the request to bring ${school} to CadetCadre for you. Open it, check that each answer is right (change anything that isn't), and press <b>Send request</b>.`)
        + p('It takes about a minute. Once it\'s in, we\'ll email you a link to choose a password and set up your unit.'),
      cta: ctaButton(link, 'Check my details', '#3b82f6', '#ffffff'),
      footnote: 'Questions? Reply to this email. If you didn\'t expect this, you can ignore it.',
      footer: adminFooter(adminEmail(env)),
    }),
  };
}

// Sends each email, logging (never throwing) failures. Returns how many went.
export async function sendFormEmails(env, emails, label) {
  if (!env.RESEND_API_KEY) {
    console.warn(`${label}: RESEND_API_KEY is not set, so no form emails were sent.`);
    return 0;
  }
  const results = await Promise.allSettled(emails.map((e) => sendEmail(env, e)));
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error(`${label} email ${i + 1} failed:`, r.reason?.message || r.reason);
  });
  return results.filter((r) => r.status === 'fulfilled').length;
}

// Runs the sends after the response when the Worker gives us ctx, so the
// visitor isn't kept waiting on Resend.
export function sendInBackground(ctx, promise) {
  if (ctx?.waitUntil) ctx.waitUntil(promise);
  return promise;
}
