import { describe, it, expect } from 'vitest';
import { US_STATES, toStateCode, roleOptions, roleChoiceFor, OTHER_ROLE } from './requestOptions';

describe('request form options', () => {
  it('lists all 50 states plus DC', () => {
    expect(US_STATES).toHaveLength(51);
    expect(new Set(US_STATES.map((s) => s.value)).size).toBe(51);
  });

  it('turns old typed states into codes', () => {
    expect(toStateCode('Florida')).toBe('FL');
    expect(toStateCode(' fl ')).toBe('FL');
    expect(toStateCode('Puerto Rico')).toBe('PR');
    expect(toStateCode('Flordia')).toBe('');
    expect(toStateCode('')).toBe('');
  });

  it('offers program instructor roles first and shared roles after', () => {
    expect(roleOptions('navy')[0]).toMatch(/Senior Naval Science Instructor/);
    expect(roleOptions('army')).toContain('District staff');
    expect(roleOptions('unknown')[0]).toMatch(/Senior Army Instructor/);
  });

  it('maps a saved title back to its dropdown entry', () => {
    expect(roleChoiceFor('', 'army')).toBe('');
    expect(roleChoiceFor('Cadet', 'army')).toBe('Cadet');
    expect(roleChoiceFor('JROTC coordinator', 'army')).toBe(OTHER_ROLE);
    expect(roleChoiceFor('Senior Army Instructor (SAI)', 'navy')).toBe(OTHER_ROLE);
  });
});
