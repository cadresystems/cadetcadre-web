import { describe, expect, it } from 'vitest';
import { getVisit, isVisitPath } from './visit';

describe('isVisitPath', () => {
  it('covers the school portal', () => {
    for (const p of ['/admin/my', '/admin/personnel/abc', '/admin/staff', '/uniform-requests']) expect(isVisitPath(p)).toBe(true);
  });
  it('ends outside it', () => {
    for (const p of ['/', '/admin', '/admin/district', '/admin/district/schools', '/admin/network', '/admin/platform/setup', '/club']) {
      expect(isVisitPath(p)).toBe(false);
    }
  });
  it('starts with no visit', () => expect(getVisit()).toBe(null));
});
