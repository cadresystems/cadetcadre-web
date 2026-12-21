import { describe, expect, it } from 'vitest';
import { DEFAULT_LEADERSHIP_POSITIONS, mergeInstructors, shownPositions } from './leadership';

describe('leadership block', () => {
  it('shows the usual positions until the school picks its own', () => {
    expect(shownPositions({}).has('battalion_commander')).toBe(true);
    expect(shownPositions({}).has('squad_leader')).toBe(false);
    expect([...shownPositions({ positions: ['staff_s1'] })]).toEqual(['staff_s1']);
    expect(shownPositions({ positions: [] }).size).toBe(0);
    expect(DEFAULT_LEADERSHIP_POSITIONS).toContain('instructors');
  });
  it('adds typed-in instructors after the accounts, without repeats', () => {
    const accounts = [{ name: 'LTC Jane Smith', type: 'SAI', portrait: 'a.jpg' }];
    const typed = [{ name: 'ltc jane smith', title: 'SAI' }, { name: '1SG Bo Lee', title: 'AI', photo: 'b.jpg' }, { name: '  ' }];
    expect(mergeInstructors(accounts, typed)).toEqual([
      accounts[0],
      { name: '1SG Bo Lee', type: 'AI', portrait: 'b.jpg' },
    ]);
    expect(mergeInstructors([], undefined)).toEqual([]);
  });
});
