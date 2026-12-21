import { describe, it, expect } from 'vitest';
import { districtsOf, pickDistrict, nextGroupName, attendanceSummary, roleName } from './districts';

describe('district portal helpers', () => {
  const rows = [
    { id: 'b', kind: 'jrotc_command', level: 'brigade', name: '6th Brigade' },
    { id: 'r', kind: 'jrotc_command', level: 'regiment', name: 'Palm Regiment' },
    { id: 'd', kind: 'jrotc_command', level: 'district', name: 'Broward District' },
    { id: 'n', kind: 'national_org', level: null, name: 'Honor Society' },
    { id: 'x', kind: 'district', level: null, name: 'Old district' },
  ];

  it('serves JROTC districts and regiments only, by name', () => {
    expect(districtsOf(rows).map((d) => d.id)).toEqual(['d', 'r']);
  });

  it('picks the wanted district, else the first', () => {
    const list = districtsOf(rows);
    expect(pickDistrict(list, 'r').id).toBe('r');
    expect(pickDistrict(list, 'b').id).toBe('d');
    expect(pickDistrict([], 'd')).toBeNull();
  });

  it('suggests the next free group letter', () => {
    expect(nextGroupName([])).toBe('Group A');
    expect(nextGroupName(['Group A', 'group b'])).toBe('Group C');
    const all = Array.from({ length: 26 }, (_, i) => `Group ${String.fromCharCode(65 + i)}`);
    expect(nextGroupName(all)).toBe('Group 27');
  });

  it('counts attendance', () => {
    const people = [{ user_id: '1' }, { user_id: '2' }, { user_id: '3' }];
    expect(attendanceSummary(people, { 1: 'present', 2: 'excused' }))
      .toEqual({ present: 1, absent: 0, excused: 1, unmarked: 1 });
  });

  it('names roles', () => {
    expect(roleName('network_admin', 'district')).toBe('Commander');
    expect(roleName('network_staff', 'regiment')).toBe('Regiment Staff');
    expect(roleName('network_staff', 'district')).toBe('District Staff');
  });
});
