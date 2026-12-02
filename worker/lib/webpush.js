// Web Push (RFC 8030) with VAPID (RFC 8292) and aes128gcm payload encryption
// (RFC 8291), using only Web Crypto so it runs in a Worker. Replaces FCM.
//
// Keys: VAPID_PUBLIC_KEY (65-byte uncompressed P-256 point, base64url) and
// VAPID_PRIVATE_KEY (32-byte private scalar, base64url), the format that
// `npx web-push generate-vapid-keys` prints. VAPID_SUBJECT is a mailto: or
// https: contact for the push services.

const enc = new TextEncoder();

export function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function bytesToB64url(bytes) {
  let bin = '';
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// Encrypts `payload` (string or bytes) for one subscription. Returns the body
// to POST, with Content-Encoding: aes128gcm.
export async function encryptPayload(payload, p256dh, authSecret, { salt, localKeys } = {}) {
  const plaintext = typeof payload === 'string' ? enc.encode(payload) : new Uint8Array(payload);
  const uaPublic = b64urlToBytes(p256dh);
  const auth = b64urlToBytes(authSecret);
  salt = salt || crypto.getRandomValues(new Uint8Array(16));

  const local = localKeys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(auth, ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const rs = 4096;
  if (plaintext.length + 17 > rs) throw new Error('Push payload too large');
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const padded = concat(plaintext, new Uint8Array([2])); // 0x02 = last record, no padding
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));

  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, rs);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, ciphertext);
}

const vapidCache = new Map();

// VAPID Authorization header for the push service at `endpoint`. Tokens are
// reused for an hour per push-service origin.
export async function vapidAuthorization(env, endpoint) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = env;
  if (!pub || !priv) throw new Error('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be set for the Worker.');
  const aud = new URL(endpoint).origin;
  const hit = vapidCache.get(aud);
  const now = Math.floor(Date.now() / 1000);
  if (hit && hit.exp - 3600 > now && hit.pub === pub) return hit.header;

  const pubBytes = b64urlToBytes(pub);
  const jwk = {
    kty: 'EC', crv: 'P-256', ext: true,
    x: bytesToB64url(pubBytes.slice(1, 33)),
    y: bytesToB64url(pubBytes.slice(33, 65)),
    d: priv,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const exp = now + 12 * 3600;
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = bytesToB64url(enc.encode(JSON.stringify({
    aud, exp, sub: env.VAPID_SUBJECT || 'mailto:support@cadetcadre.com',
  })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  const value = `vapid t=${header}.${claims}.${bytesToB64url(sig)}, k=${pub}`;
  vapidCache.set(aud, { header: value, exp, pub });
  return value;
}

// Sends one notification. `message` is { title, body, data?, tag? }.
// Returns { ok, status, gone } where gone means the subscription is dead and
// should be deleted (404/410).
export async function sendWebPush(env, subscription, message, { ttl = 86400, urgency = 'normal' } = {}) {
  try {
    const body = await encryptPayload(JSON.stringify(message), subscription.p256dh, subscription.auth);
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidAuthorization(env, subscription.endpoint),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: urgency,
      },
      body,
    });
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (err) {
    console.error('web push failed:', err?.message || err);
    return { ok: false, status: 0, gone: false };
  }
}
