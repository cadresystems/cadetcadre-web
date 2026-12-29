import { Buffer } from 'node:buffer';
import { describe, it, expect } from 'vitest';
import { findSecrets } from './find-secrets.mjs';

// Made-up keys, joined here so scanners don't flag this file.
const x = (n) => 'aB3'.repeat(20).slice(0, n);
const jwt = (role) => [{ alg: 'HS256', typ: 'JWT' }, { role, iss: 'supabase' }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.' + x(30);

describe('findSecrets', () => {
  it('finds private keys', () => {
    for (const key of ['sb_secret_' + x(24), 're_' + x(8) + '_' + x(24), '0x4AAAA' + x(28), 'sk_live_' + x(24), jwt('service_role')]) {
      expect(findSecrets(`const k="${key}";`), key.slice(0, 8)).toHaveLength(1);
    }
  });
  it('ignores the values that are meant to be public', () => {
    for (const key of ['sb_publishable_' + x(24), '0x4AAAA' + x(17), jwt('anon'), 'sb_secret_']) {
      expect(findSecrets(`const k="${key}";`), key.slice(0, 8)).toEqual([]);
    }
  });
});
