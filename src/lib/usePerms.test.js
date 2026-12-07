import { describe, it, expect, vi } from 'vitest';

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({}) }));
vi.mock('../contexts/OrgContext', () => ({ useActiveOrg: () => ({ orgs: [] }) }));
vi.mock('./supabase', () => ({ supabase: { auth: { onAuthStateChange: () => {} } } }));
vi.mock('./db', () => ({ live: () => () => {} }));

const { permChecks } = await import('./usePerms');
const { PERSONNEL_PERMS, PUBLISHING_PERMS, PERSONNEL_TABS, PUBLISHING_TABS } = await import('./hubPerms');
const { PERMISSIONS } = await import('./permissions');
const { managesOrg } = await import('./orgs');

describe('permChecks', () => {
  it('grants only ticked permissions', () => {
    const p = permChecks({ perms: ['take_attendance'], level: 50, company: 'Alpha' });
    expect(p.can('take_attendance')).toBe(true);
    expect(p.can('manage_events')).toBe(false);
    expect(p.canAny('manage_events', 'take_attendance')).toBe(true);
    expect(p.canAny(['manage_events'])).toBe(false);
  });

  it('administrator means every permission', () => {
    const p = permChecks({ perms: ['administrator'], level: 100 });
    expect(p.can('manage_supply')).toBe(true);
  });

  it('canIn limits company-level roles to their own company', () => {
    const co = permChecks({ perms: ['post_announcements'], level: 50, company: 'Alpha' });
    expect(co.canIn('post_announcements', 'alpha')).toBe(true);
    expect(co.canIn('post_announcements', 'Bravo')).toBe(false);
    expect(co.canIn('post_announcements', null)).toBe(false);
    const bn = permChecks({ perms: ['post_announcements'], level: 70 });
    expect(bn.battalion).toBe(true);
    expect(bn.canIn('post_announcements', null)).toBe(true);
  });

  it('gives nothing with no permissions', () => {
    const p = permChecks();
    expect(p.can('view_roster')).toBe(false);
    expect(p.canIn('edit_members', 'Alpha')).toBe(false);
  });
});

describe('hub permissions', () => {
  const keys = new Set(PERMISSIONS.map(p => p.key));
  it('only uses real permission keys', () => {
    for (const k of [...PERSONNEL_PERMS, ...PUBLISHING_PERMS]) expect(keys.has(k)).toBe(true);
  });
  it('hub routes open when any tab opens', () => {
    for (const list of Object.values(PERSONNEL_TABS)) for (const k of list) expect(PERSONNEL_PERMS).toContain(k);
    for (const list of Object.values(PUBLISHING_TABS)) for (const k of list) expect(PUBLISHING_PERMS).toContain(k);
  });
});

describe('managesOrg', () => {
  it('needs a member or settings permission', () => {
    expect(managesOrg({ perms: ['manage_events'] })).toBe(false);
    expect(managesOrg({ perms: ['approve_members'] })).toBe(true);
    expect(managesOrg({ perms: ['administrator'] })).toBe(true);
    expect(managesOrg(null)).toBe(false);
  });
});
