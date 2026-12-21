import { describe, it, expect } from 'vitest';
import { isInstructorRole } from './instructors';

describe('isInstructorRole', () => {
  it('is true for SAI and AI', () => {
    expect(isInstructorRole('senior_army_instructor')).toBe(true);
    expect(isInstructorRole('army_instructor')).toBe(true);
  });
  it('is false for cadet officers and cadets', () => {
    for (const r of ['battalion_commander', 'battalion_xo', 'company_commander', 'cadet', null, undefined]) {
      expect(isInstructorRole(r)).toBe(false);
    }
  });
});
