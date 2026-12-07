// Account actions follow role permissions (docs/SCHOOL_SETUP.md).
import { describe, it, expect } from 'vitest';
import { permissionsForAction, canManageAccount } from './api/admin-update-account.js';
import { hasPerm } from './lib/auth.js';

describe('permissionsForAction', () => {
  it('maps each account action to its permission', () => {
    expect(permissionsForAction('suspend-account')).toEqual(['remove_members']);
    expect(permissionsForAction('delete-account')).toEqual(['remove_members']);
    expect(permissionsForAction('delete-account', { targetApproved: false })).toEqual(['approve_members']);
    expect(permissionsForAction('create-account')).toEqual(['approve_members']);
    expect(permissionsForAction('reset-password')).toEqual(['edit_members']);
    expect(permissionsForAction('mfa-enrolled')).toEqual([]);
  });
  it('asks for Assign roles and Approve new members only when needed', () => {
    expect(permissionsForAction('update-user-fields')).toEqual(['edit_members']);
    expect(permissionsForAction('update-user-fields', { roleChange: true, targetApproved: false }))
      .toEqual(['edit_members', 'assign_roles', 'approve_members']);
  });
});

describe('canManageAccount', () => {
  const s1 = { perms: ['approve_members', 'assign_roles', 'edit_members'], level: 70 };
  it('allows an action the role has, on someone below', () => {
    expect(canManageAccount(s1, 'cadet', true, ['edit_members']).allowed).toBe(true);
  });
  it('refuses an action the role lacks and names the permission', () => {
    const d = canManageAccount(s1, 'cadet', true, ['remove_members']);
    expect(d.allowed).toBe(false);
    expect(d.reason).toMatch(/Remove or suspend members/);
  });
  it('keeps the rank rule, except for pending accounts', () => {
    expect(canManageAccount(s1, 's2_intelligence', true, ['edit_members']).allowed).toBe(false);
    expect(canManageAccount(s1, 's2_intelligence', false, ['edit_members']).allowed).toBe(true);
  });
  it('Administrator means every permission', () => {
    expect(hasPerm(['administrator'], 'remove_members')).toBe(true);
    expect(canManageAccount({ perms: ['administrator'], level: 100 }, 'battalion_commander', true, ['remove_members']).allowed).toBe(true);
  });
});
