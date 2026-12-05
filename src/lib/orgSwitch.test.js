import { describe, it, expect, beforeEach } from 'vitest';
import {
  switchableOrgs, pickActiveOrg, pathAfterSwitch, orgHome, isSharedPath, readStoredOrg, storeOrg, canPick,
} from './orgSwitch';

const jrotc = { id: 'j', template: 'jrotc', name: 'PBHS JROTC', membershipStatus: 'active' };
const nhs = { id: 'n', template: 'club', name: 'NHS', membershipStatus: 'active' };
const key = { id: 'k', template: 'club', name: 'Key Club', membershipStatus: 'active' };
const robo = { id: 'r', template: 'club', name: 'Robotics', membershipStatus: 'pending' };
const left = { id: 'l', template: 'club', name: 'Art Club', membershipStatus: 'left' };
const susp = { id: 's', template: 'club', name: 'Chess', membershipStatus: 'suspended' };

describe('switchableOrgs', () => {
  it('lists JROTC first, then clubs by name, then pending requests', () => {
    expect(switchableOrgs([robo, nhs, key, jrotc]).map(o => o.id)).toEqual(['j', 'k', 'n', 'r']);
  });
  it('leaves out clubs the user left or is suspended from', () => {
    expect(switchableOrgs([left, susp, nhs]).map(o => o.id)).toEqual(['n']);
  });
  it('only lets active memberships be picked', () => {
    expect(canPick(nhs)).toBe(true);
    expect(canPick(robo)).toBe(false);
    expect(canPick(undefined)).toBe(false);
  });
});

describe('pickActiveOrg', () => {
  it('defaults to JROTC for a JROTC member', () => {
    expect(pickActiveOrg([nhs, jrotc])?.id).toBe('j');
  });
  it('keeps the organization picked last', () => {
    expect(pickActiveOrg([nhs, jrotc], 'n')?.id).toBe('n');
  });
  it('ignores a saved pick the user can no longer use', () => {
    expect(pickActiveOrg([jrotc, robo], 'r')?.id).toBe('j');
    expect(pickActiveOrg([jrotc, { ...nhs, membershipStatus: 'left' }], 'n')?.id).toBe('j');
    expect(pickActiveOrg([nhs], 'gone')?.id).toBe('n');
  });
  it('uses the first club for a club-only account', () => {
    expect(pickActiveOrg([nhs, key])?.id).toBe('k');
  });
  it('is empty while JROTC is still waiting for approval and there are no clubs', () => {
    expect(pickActiveOrg([{ ...jrotc, membershipStatus: 'pending' }])).toBeNull();
    expect(pickActiveOrg([])).toBeNull();
  });
});

describe('pathAfterSwitch', () => {
  it('goes to the organization home from an organization page', () => {
    expect(orgHome(jrotc)).toBe('/admin/my');
    expect(orgHome(nhs)).toBe('/admin/club');
    expect(pathAfterSwitch('/admin/personnel', nhs)).toBe('/admin/club');
    expect(pathAfterSwitch('/admin/club', jrotc)).toBe('/admin/my');
    expect(pathAfterSwitch('/admin/club/events', key)).toBe('/admin/club');
  });
  it('stays on pages that work for every organization', () => {
    for (const p of ['/admin/service-hours', '/admin/organizations', '/admin/profile', '/admin/changelog']) {
      expect(isSharedPath(p)).toBe(true);
      expect(pathAfterSwitch(p, nhs)).toBeNull();
    }
  });
  it('stays when already on the home page', () => {
    expect(pathAfterSwitch('/admin/club', key)).toBeNull();
  });
});

describe('stored pick', () => {
  beforeEach(() => {
    const m = new Map();
    globalThis.localStorage = {
      getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k),
    };
  });
  it('is kept per account', () => {
    storeOrg('u1', 'n');
    expect(readStoredOrg('u1')).toBe('n');
    expect(readStoredOrg('u2')).toBeNull();
    storeOrg('u1', null);
    expect(readStoredOrg('u1')).toBeNull();
    expect(readStoredOrg(null)).toBeNull();
  });
});
