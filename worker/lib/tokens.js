// Secrets derived per school from one Worker secret (APP_SECRET), so each school
// gets its own calendar-feed and webhook token without storing any of them.

const enc = new TextEncoder();

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

// Token for one school and one purpose ('leadership-calendar', 'uniform-form').
export async function schoolToken(env, purpose, schoolId) {
  if (!env.APP_SECRET) throw new Error('APP_SECRET is not set for the Worker.');
  return (await hmacHex(env.APP_SECRET, `${purpose}:${schoolId}`)).slice(0, 40);
}

// Constant-time comparison: hash both sides to equal length, then compare
// every byte.
export async function safeEqual(provided, expected) {
  if (!expected || typeof provided !== 'string') return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
