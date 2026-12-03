// Checks the Web Push encryption against an independent decryption written
// with Node's crypto module (RFC 8291 steps), and the VAPID token against jose.
import { describe, it, expect } from 'vitest';
import nodeCrypto from 'node:crypto';
import { importJWK, jwtVerify } from 'jose';
import { encryptPayload, vapidAuthorization, b64urlToBytes, bytesToB64url } from './webpush.js';

function decrypt(body, uaEcdh, uaPublic, auth) {
  const buf = Buffer.from(body);
  const salt = buf.subarray(0, 16);
  const rs = buf.readUInt32BE(16);
  const idlen = buf[20];
  const asPublic = buf.subarray(21, 21 + idlen);
  const ciphertext = buf.subarray(21 + idlen);
  expect(rs).toBe(4096);
  const ecdhSecret = uaEcdh.computeSecret(asPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(nodeCrypto.hkdfSync('sha256', ecdhSecret, auth, keyInfo, 32));
  const cek = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = nodeCrypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const plain = Buffer.concat([d.update(ciphertext.subarray(0, ciphertext.length - 16)), d.final()]);
  expect(plain[plain.length - 1]).toBe(2);
  return plain.subarray(0, plain.length - 1).toString('utf8');
}

describe('web push', () => {
  it('encrypts a payload the browser can decrypt', async () => {
    const ua = nodeCrypto.createECDH('prime256v1');
    ua.generateKeys();
    const uaPublic = ua.getPublicKey();
    const auth = nodeCrypto.randomBytes(16);
    const message = JSON.stringify({ title: 'Formation', body: 'Moved to 0700 ✓' });
    const body = await encryptPayload(message, bytesToB64url(uaPublic), bytesToB64url(auth));
    expect(decrypt(body, ua, uaPublic, auth)).toBe(message);
  });

  it('signs a VAPID token for the push service origin', async () => {
    const { publicKey, privateKey } = nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const jwk = privateKey.export({ format: 'jwk' });
    const pubRaw = Buffer.concat([Buffer.from([4]), b64urlToBytes(jwk.x), b64urlToBytes(jwk.y)]);
    const env = { VAPID_PUBLIC_KEY: bytesToB64url(pubRaw), VAPID_PRIVATE_KEY: jwk.d, VAPID_SUBJECT: 'mailto:test@example.com' };
    const header = await vapidAuthorization(env, 'https://fcm.googleapis.com/fcm/send/abc');
    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
    expect(k).toBe(env.VAPID_PUBLIC_KEY);
    const key = await importJWK(publicKey.export({ format: 'jwk' }), 'ES256');
    const { payload } = await jwtVerify(token, key, { audience: 'https://fcm.googleapis.com' });
    expect(payload.sub).toBe('mailto:test@example.com');
  });
});
