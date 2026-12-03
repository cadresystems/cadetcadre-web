// Field checks shared by the sign-up and request-your-school forms. Each
// returns an error message, or '' when the value is fine. Forms show the
// message once the field has been left (blur) so people fix problems as they
// go instead of at the end.

// Military roster convention: "LASTNAME, FIRSTNAME" (each side may be several
// words, e.g. "DE ALMEIDA, ARTHURO").
const ROSTER_NAME = /^[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*,\s*[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*$/;
const PLAIN_NAME = /^[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*)+$/;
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

export function checkRosterName(v) {
  const s = v.trim();
  if (!s) return 'Enter your name.';
  if (!s.includes(',')) return 'Put your last name first, then a comma: LASTNAME, FIRSTNAME.';
  if (!ROSTER_NAME.test(s)) return 'Use letters only, as LASTNAME, FIRSTNAME.';
  const [last, first] = s.split(',').map(p => p.trim());
  if (last.length < 2 || first.length < 2 || isRepeat(last) || isRepeat(first)) return 'Enter your real last and first name.';
  return '';
}

export function checkPlainName(v) {
  const s = v.trim();
  if (!s) return 'Enter your name.';
  if (!PLAIN_NAME.test(s)) return 'Enter your first and last name.';
  if (s.split(/\s+/).some(p => isRepeat(p) && p.length > 1)) return 'Enter your real name.';
  return '';
}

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

export function formatPhone(v) {
  const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (d.length !== 10) return v;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export const passwordRules = (pw) => [
  { key: 'len', label: '8 or more characters', ok: pw.length >= 8 },
  { key: 'letter', label: 'A letter', ok: /[A-Za-z]/.test(pw) },
  { key: 'number', label: 'A number', ok: /[0-9]/.test(pw) },
];

export const isStrongPassword = (pw) => passwordRules(pw).every(r => r.ok);

export function checkConfirm(pw, confirm) {
  if (!confirm) return 'Type your password again.';
  return pw === confirm ? '' : 'The passwords don\'t match.';
}

export const checkRequired = (v, msg) => (String(v ?? '').trim() ? '' : msg);
