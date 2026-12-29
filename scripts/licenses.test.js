import { describe, it, expect } from 'vitest';
import { allowed, shippedPackages } from './licenses.mjs';

describe('license check', () => {
  it('lets permissive licenses through and stops the rest', () => {
    for (const ok of ['MIT', '(MPL-2.0 OR Apache-2.0)', '(MIT AND Zlib)']) expect(allowed(ok)).toBe(true);
    for (const no of ['GPL-3.0', 'AGPL-3.0-only', '(MIT AND GPL-2.0)', 'UNLICENSED', '', undefined]) expect(allowed(no)).toBe(false);
  });
  it('looks only at what we ship', () => {
    expect(shippedPackages({ packages: { '': {}, 'node_modules/a': { version: '1', license: 'MIT' }, 'node_modules/b': { dev: true } } }).map((p) => p.name)).toEqual(['a']);
  });
});
