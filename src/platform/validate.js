// Field checks shared by the sign-up and request-your-school forms. Each
// returns an error message, or '' when the value is fine. Forms show the
// message once the field has been left (blur) so people fix problems as they
// go instead of at the end.

const NAME_PART = /^[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*)*$/;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

// Domains that are placeholders or throwaway inboxes, not a real person's mail.
const FAKE_DOMAINS = new Set([
  'example.com', 'example.org', 'example.net', 'test.com', 'email.com', 'domain.com',
  'mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org',
  'yopmail.com', 'sharklasers.com', 'trashmail.com', 'fakeinbox.com', 'dispostable.com',
]);

// Common typos of big providers, so we can suggest the fix.
const DOMAIN_TYPOS = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com',
  'gnail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
  'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'outlook.con': 'outlook.com',
  'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com',
};

const isRepeat = (s) => /^(.)\1+$/i.test(s.replace(/[\s,'-]/g, ''));

// One name box (first or last). Letters, spaces, apostrophes, hyphens and
// periods, e.g. "De Almeida", "O'Neil", "Smith-Jones".
export function checkNamePart(v, which) {
  const s = v.trim();
  if (!s) return `Enter your ${which} name.`;
  if (s.includes(',')) return `Only your ${which} name goes here.`;
  if (!NAME_PART.test(s)) return 'Use letters only.';
  if (s.replace(/[^A-Za-z]/g, '').length < 2 || isRepeat(s)) return `Enter your real ${which} name.`;
  return '';
}

// Roster display name, "LASTNAME, FIRSTNAME". The database also keeps first
// and last name in their own columns (see *_split_names.sql).
export const rosterName = (first, last) => `${last.trim().replace(/\s+/g, ' ')}, ${first.trim().replace(/\s+/g, ' ')}`.toUpperCase();

export function checkEmail(v) {
  const s = v.trim().toLowerCase();
  if (!s) return 'Enter your email.';
  if (!EMAIL.test(s) || s.includes('..')) return 'That doesn\'t look like an email address.';
  const domain = s.split('@')[1];
  if (DOMAIN_TYPOS[domain]) return `Did you mean ${s.split('@')[0]}@${DOMAIN_TYPOS[domain]}?`;
  if (FAKE_DOMAINS.has(domain)) return 'Use an email address you can open. We\'ll send a confirmation link.';
  return '';
}

// US numbers: 10 digits (an optional leading 1 is fine).
export function checkPhone(v, { required = true } = {}) {
  const digits = v.replace(/\D/g, '');
  if (!digits) return required ? 'Enter your phone number.' : '';
  const n = digits.length === 11 && digits[0] === '1' ? digits.slice(1) : digits;
  if (n.length !== 10) return 'Enter a 10-digit phone number.';
  if (/^[01]/.test(n) || /^(\d)\1{9}$/.test(n) || (n.slice(3, 6) === '555' && n.slice(6, 8) === '01')) return 'That phone number doesn\'t look real.';
  return '';
}

// Formats while typing: keeps digits only and lays them out as (561) 555-1234,
// so nobody has to add dashes or brackets themselves.
export function formatPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length > 10 && d[0] === '1') d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export const PASSWORD_MIN = 12;

export const passwordRules = (pw) => [
  { key: 'len', label: `${PASSWORD_MIN} or more characters`, ok: pw.length >= PASSWORD_MIN },
  { key: 'letter', label: 'A letter', ok: /[A-Za-z]/.test(pw) },
  { key: 'number', label: 'A number', ok: /[0-9]/.test(pw) },
];

export const isStrongPassword = (pw) => passwordRules(pw).every(r => r.ok);

// Checks the password against Have I Been Pwned's list of passwords from data
// breaches. Only the first 5 characters of its SHA-1 hash leave the browser
// (k-anonymity); the match happens here. Returns true (leaked), false (not
// found) or null (couldn't check: the form then relies on the other rules).
const leakCache = new Map();
export async function isLeakedPassword(pw) {
  if (!pw) return false;
  if (leakCache.has(pw)) return leakCache.get(pw);
  try {
    const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw));
    const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } });
    if (!res.ok) return null;
    const body = await res.text();
    const leaked = body.split('\n').some(line => {
      const [suffix, count] = line.trim().split(':');
      return suffix === hex.slice(5) && Number(count) > 0;
    });
    leakCache.set(pw, leaked);
    return leaked;
  } catch {
    return null;
  }
}

export const LEAKED_MSG = 'This password has shown up in a data breach. Pick a different one.';

export function checkConfirm(pw, confirm) {
  if (!confirm) return 'Type your password again.';
  return pw === confirm ? '' : 'The passwords don\'t match.';
}

export const checkRequired = (v, msg) => (String(v ?? '').trim() ? '' : msg);
