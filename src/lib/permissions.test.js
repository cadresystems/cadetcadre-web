import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import {
  PERMISSIONS, PERMISSION_GROUPS, permissionsFor, featuresFor, featureOn, hasPermission, roleLock, FEATURE_OF_PATH,
} from './permissions';

// The newest migration that defines app.permission_keys() wins.
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const keysRe = /create (?:or replace )?function app\.permission_keys\(\)[\s\S]*?select array\[[\s\S]*?\]/;
const sql = readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()
  .map(f => readFileSync(new URL(f, migrations), 'utf8')).filter(t => keysRe.test(t)).pop();
const setupSql = readFileSync(new URL('20261207040000_school_setup.sql', migrations), 'utf8');
const sqlKeys = [...sql.match(keysRe)[0].matchAll(/'([a-z_]+)'/g)].map(m => m[1]);

describe('permission catalog', () => {
  it('matches app.permission_keys() in the database', () => {
    expect(PERMISSIONS.map(p => p.key).sort()).toEqual([...sqlKeys].sort());
  });
  it('has the 28 permissions Arthuro approved, each in a known group', () => {
    expect(PERMISSIONS).toHaveLength(29);
    const groups = PERMISSION_GROUPS.map(g => g.key);
    for (const p of PERMISSIONS) expect(groups).toContain(p.group);
  });
  it('hides JROTC-only permissions from clubs', () => {
    const club = permissionsFor('club').map(p => p.key);
    expect(club).not.toContain('manage_supply');
    expect(club).not.toContain('edit_website');
    expect(club).toContain('administrator');
    expect(permissionsFor('jrotc')).toHaveLength(29);
  });
  it('every default permission in the database is a known key', () => {
    const block = setupSql.match(/create function app\.default_role_permissions[\s\S]*?\$\$;/)[0];
    const used = [...block.matchAll(/'([a-z_]+)'/g)].map(m => m[1]).filter(k => !['jrotc'].includes(k));
    const roleNames = new Set([...block.matchAll(/when '([a-z0-9_]+)'/g)].map(m => m[1]));
    for (const k of used) if (!roleNames.has(k)) expect(sqlKeys).toContain(k);
  });
});

describe('helpers', () => {
  it('administrator implies everything', () => {
    expect(hasPermission(['administrator'], 'edit_website')).toBe(true);
    expect(hasPermission(['view_roster'], 'edit_website')).toBe(false);
    expect(hasPermission(null, 'view_roster')).toBe(false);
  });
  it('features default to on', () => {
    expect(featureOn(undefined, 'teams')).toBe(true);
    expect(featureOn(['events'], undefined)).toBe(true);
    expect(featureOn(['events'], 'teams')).toBe(false);
    expect(featureOn(['teams'], 'teams')).toBe(true);
  });
  it('page features are real JROTC features', () => {
    const keys = featuresFor('jrotc').map(f => f.key);
    for (const f of Object.values(FEATURE_OF_PATH)) expect(keys).toContain(f);
  });
  it('locks the top roles and the base role, like app.role_locked()', () => {
    expect(roleLock({ builtin: true, level: 100, role: 'senior_army_instructor' }, 'jrotc')).toEqual({ noDisable: true, keepsAdmin: true });
    expect(roleLock({ builtin: true, level: 1, role: 'cadet' }, 'jrotc')).toEqual({ noDisable: true, keepsAdmin: false });
    expect(roleLock({ builtin: true, level: 1, role: 'member' }, 'club').noDisable).toBe(true);
    expect(roleLock({ builtin: true, level: 70, role: 'secretary' }, 'club').noDisable).toBe(false);
    expect(roleLock({ builtin: false, level: 99, role: 'custom_x' }, 'club').noDisable).toBe(false);
  });
});
