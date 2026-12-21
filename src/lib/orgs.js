// src/lib/orgs.js
//
// Organizations (JROTC, NHS, Key Club…) the signed-in user belongs to.
// See docs/ORGANIZATIONS.md. Levels use the same scale as ROLE_HIERARCHY:
// 70+ leaders run membership and review hours, 80+ edit the organization.

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { live } from './db';
import { useAuth } from '../contexts/AuthContext';

export const isJrotc = (o) => o?.template === 'jrotc';

// Who opens Unit Settings: the "Manage settings" box on their JROTC role
// (name, yearly hours goal), or instructors 95+ (the brigade link).
export const canManageUnit = (unit) => !!unit && (
  (unit.perms || []).some(p => p === 'administrator' || p === 'manage_settings') || (unit.level || 0) >= 95);

export const LEADER_LEVEL = 70;
export const ORG_ADMIN_LEVEL = 80;

// Permissions that open an organization's Manage panel (members, settings).
export const ORG_MANAGE_PERMS = ['approve_members', 'assign_roles', 'remove_members', 'edit_members', 'manage_settings'];
// o is a row from useMyOrganizations (perms = the role's ticked boxes).
export const managesOrg = (o) => !!o && (o.perms || []).some(p => p === 'administrator' || ORG_MANAGE_PERMS.includes(p));

// Service-hours rules for an organization (defaults match the database).
export function hoursRules(org) {
  const s = org?.settings?.service_hours || {};
  const num = (v) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
  return {
    required: num(s.required),
    yearStart: s.year_start || '08-01',
    submitLevel: num(s.submit_level) ?? (org?.template === 'jrotc' ? 45 : 1),
    approveLevel: num(s.approve_level) ?? 70,
  };
}

// Club calendar rules (defaults match app.events_level in the database):
// leaders at manageLevel add events and take attendance.
export function eventsRules(org) {
  const v = org?.settings?.events?.manage_level;
  const n = v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v);
  return { manageLevel: n ?? LEADER_LEVEL };
}

// Start of the current hours year (yearStart is "MM-DD").
export function hoursYearStart(yearStart = '08-01') {
  const now = new Date();
  const [m, d] = yearStart.split('-').map(Number);
  const start = new Date(now.getFullYear(), (m || 8) - 1, d || 1);
  if (start > now) start.setFullYear(start.getFullYear() - 1);
  return start.toISOString().slice(0, 10);
}

// Live list from my_organizations(): { id, name, template, role, roleLabel,
// level, membershipStatus, terminology, modules, settings, ... }.
const toOrg = (r) => ({
  id: r.id, schoolId: r.school_id, template: r.template, name: r.name, shortName: r.short_name,
  slug: r.slug, role: r.role, roleLabel: r.role_label, level: r.level || 0,
  membershipStatus: r.membership_status, title: r.title,
  terminology: r.terminology || {}, modules: r.modules || [], settings: r.settings || {},
  perms: r.permissions || [],
});

export function useMyOrganizations() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [state, setState] = useState({ uid: null, orgs: [] });
  useEffect(() => {
    if (!uid) return undefined;
    return live(
      () => supabase.rpc('my_organizations'),
      ['memberships', 'organizations', 'organization_roles'],
      (rows) => setState({ uid, orgs: (rows || []).map(toOrg) }),
      () => setState({ uid, orgs: [] }),
    );
  }, [uid]);
  const ready = !!uid && state.uid === uid;
  return { orgs: ready ? state.orgs : [], loading: !!uid && !ready };
}

export function useIsSchoolAdmin() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [state, setState] = useState({ uid: null, value: false });
  useEffect(() => {
    let alive = true;
    if (!uid) return undefined;
    supabase.rpc('is_school_admin').then(({ data }) => { if (alive) setState({ uid, value: !!data }); });
    return () => { alive = false; };
  }, [uid]);
  return !!uid && state.uid === uid && state.value;
}

// Every organization's own roles at the school (organization_roles: each
// organization's copy of its template's roles plus its custom ones, with
// names, levels, permissions and on/off), for role pickers. Live.
export function useOrgRoles() {
  const [roles, setRoles] = useState([]);
  useEffect(() => live(
    () => supabase.from('organization_roles').select('*').order('level', { ascending: false }).order('sort'),
    ['organization_roles'],
    (data) => setRoles(data || []),
    () => setRoles([]),
  ), []);
  return roles;
}

// Turns rows into a CSV file download.
export function downloadCsv(filename, header, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
