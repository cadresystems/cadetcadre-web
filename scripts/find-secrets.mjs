import { Buffer } from 'node:buffer';

// Finds private keys in text. Reports the kind of key, never the key itself.
const PATTERNS = [
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{16,}/],
  ['Resend API key', /\bre_[A-Za-z0-9]{6,12}_[A-Za-z0-9]{16,}/],
  ['Turnstile secret key (a site key is 24 characters, this is longer)', /\b0x4AAAA[A-Za-z0-9_-]{26,}/],
  ['Stripe secret key', /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/],
  ['webhook signing secret', /\bwhsec_[A-Za-z0-9+/=]{16,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})/],
  ['Anthropic or OpenAI key', /\bsk-(ant|proj)-[A-Za-z0-9_-]{20,}/],
  ['private key', /-----BEGIN (RSA |EC )?PRIVATE KEY-----\s*[A-Za-z0-9+/\\]{20,}/],
];

export function findSecrets(text) {
  const found = PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
  // Old-style Supabase keys are tokens that say which role they are.
  for (const [jwt] of text.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      if (JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).role === 'service_role') found.push('Supabase service_role key');
    } catch { /* not a token */ }
  }
  return found;
}
