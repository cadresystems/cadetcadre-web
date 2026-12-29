import { describe, it, expect } from 'vitest';
import { AVATAR_COLORS, avatarColor } from './avatarColor';
import { contrastRatio, AA_TEXT } from './contrast';
import { getInitials, getUnitInitials } from '../utils/getInitials';

describe('avatar colors', () => {
  it('gives one person one color however the name is written', () => {
    expect(avatarColor('DOE, JANE')).toBe(avatarColor('Jane Doe'));
  });

  it('uses the whole palette', () => {
    const names = Array.from({ length: 300 }, (_, i) => `Cadet ${i.toString(36)} Smith`);
    expect(new Set(names.map(avatarColor)).size).toBe(AVATAR_COLORS.length);
  });

  it.each(AVATAR_COLORS.map(c => [c.bg, c.fg]))('initials on %s pass AA', (bg, fg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe('initials', () => {
  it('takes the first and last name of a person', () => {
    expect(getInitials('DOE, JANE M')).toBe('JD');
    expect(getInitials('Jane Marie Doe')).toBe('JD');
    expect(getInitials(null)).toBe('');
  });
  it('takes the first two words of a unit', () => {
    expect(getUnitInitials('Riverside High School JROTC')).toBe('RH');
  });
});
