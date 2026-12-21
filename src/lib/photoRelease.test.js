import { describe, expect, it } from 'vitest';
import { initialsOf, photoReleaseOf, PHOTO_RELEASE } from './photoRelease';

describe('photo release', () => {
  it('has the three form options, in order', () => {
    expect(PHOTO_RELEASE.map(o => o.value)).toEqual(['cleared', 'no_names', 'not_cleared']);
    expect(photoReleaseOf('no_names').label).toMatch(/without names/);
    expect(photoReleaseOf(null)).toBeNull();
  });
  it('makes initials from roster and plain names', () => {
    expect(initialsOf('DOE, JANE')).toBe('JD');
    expect(initialsOf('Jane Doe')).toBe('JD');
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('')).toBe('');
  });
});
