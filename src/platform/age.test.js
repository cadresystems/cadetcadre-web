import { describe, it, expect } from 'vitest';
import { ageOn } from './age';

const today = new Date(2026, 11, 29); // Dec 29, 2026
describe('ageOn', () => {
  it('turns 13 on the birthday, not before', () => {
    expect(ageOn(2013, 12, 29, today)).toBe(13);
    expect(ageOn(2013, 12, 30, today)).toBe(12);
    expect(ageOn('2010', '1', '5', today)).toBe(16);
  });
  it('handles Feb 29 birthdays', () => {
    expect(ageOn(2012, 2, 29, new Date(2025, 1, 28))).toBe(12);
    expect(ageOn(2012, 2, 29, new Date(2025, 2, 1))).toBe(13);
  });
  it('refuses dates that do not exist, are missing or in the future', () => {
    expect(ageOn(2012, 2, 30, today)).toBe(null);
    expect(ageOn('', 2, 3, today)).toBe(null);
    expect(ageOn(2026, 12, 30, today)).toBe(null);
  });
});
