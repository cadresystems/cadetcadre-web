// src/lib/permissions.js
//
// Role permissions (Discord-style) and the features a school can switch on or
// off. Every organization (the JROTC program, each club) has its own roles in
// organization_roles: name, level, permissions, on/off. "administrator" means
// every permission. Keep PERMISSIONS in sync with app.permission_keys() in
// the newest migration that defines it (20261221080000_army_compliance.sql). See docs/SCHOOL_SETUP.md.

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { live } from './db';

// templates: which kinds of organization show the permission.
const BOTH = ['jrotc', 'club'];
const JROTC = ['jrotc'];

export const PERMISSION_GROUPS = [
  { key: 'admin', label: 'Admin' },
  { key: 'people', label: 'People' },
  { key: 'communication', label: 'Communication' },
  { key: 'calendar', label: 'Calendar and attendance' },
  { key: 'programs', label: 'Programs and records' },
  { key: 'logistics', label: 'Logistics' },
  { key: 'website', label: 'Website and files' },
  { key: 'reports', label: 'Reports' },
];

export const PERMISSIONS = [
  { key: 'administrator', group: 'admin', templates: BOTH, label: 'Administrator',
    help: 'Every permission on this page. Give it only to the people who run the program.' },
  { key: 'manage_settings', group: 'admin', templates: BOTH, label: 'Manage settings',
    help: 'Change the name, logo, colors and which features are on.' },
  { key: 'manage_roles', group: 'admin', templates: BOTH, label: 'Manage roles and permissions',
    help: 'Add, rename and turn off roles below their own, and give permissions they have.' },
  { key: 'manage_clubs', group: 'admin', templates: JROTC, label: 'Manage companies',
    help: 'Add, rename and remove companies.' },
  { key: 'approve_members', group: 'admin', templates: BOTH, label: 'Approve new members',
    help: 'Let new sign-ups in.' },
  { key: 'assign_roles', group: 'admin', templates: BOTH, label: 'Assign roles and ranks',
    help: 'Give people roles below their own.' },
  { key: 'remove_members', group: 'admin', templates: BOTH, label: 'Remove or suspend members' },

  { key: 'view_roster', group: 'people', templates: BOTH, label: 'View the roster and member profiles' },
  { key: 'edit_members', group: 'people', templates: BOTH, label: 'Edit member records' },
  { key: 'view_private_info', group: 'people', templates: BOTH, label: 'View private info',
    help: 'Phone numbers, addresses and emergency contacts.' },

  { key: 'post_announcements', group: 'communication', templates: BOTH, label: 'Post announcements' },
  { key: 'send_messages', group: 'communication', templates: BOTH, label: 'Message everyone at once' },
  { key: 'publish_newsletters', group: 'communication', templates: JROTC, label: 'Publish newsletters' },

  { key: 'manage_events', group: 'calendar', templates: BOTH, label: 'Create and edit events' },
  { key: 'take_attendance', group: 'calendar', templates: BOTH, label: 'Take attendance' },
  { key: 'view_attendance', group: 'calendar', templates: BOTH, label: 'View attendance reports' },

  { key: 'manage_service_hours', group: 'programs', templates: BOTH, label: 'Log and approve service hours' },
  { key: 'manage_awards', group: 'programs', templates: JROTC, label: 'Manage awards and ribbons' },
  { key: 'run_boards', group: 'programs', templates: JROTC, label: 'Run promotion and scholarship boards' },
  { key: 'manage_teams', group: 'programs', templates: JROTC, label: 'Manage teams',
    help: 'Drill, Raiders, Color Guard and the rest.' },
  { key: 'write_logs', group: 'programs', templates: BOTH, label: 'Write meeting and after-action logs' },
  { key: 'work_compliance', group: 'programs', templates: JROTC, label: 'Work on the compliance checklist',
    help: 'Check off items on the Army annual compliance checklist for the district. Army units only.' },

  { key: 'manage_supply', group: 'logistics', templates: JROTC, label: 'Manage uniforms and supply requests' },
  { key: 'manage_fundraisers', group: 'logistics', templates: BOTH, label: 'Manage fundraisers and orders' },

  { key: 'edit_website', group: 'website', templates: JROTC, label: 'Edit the school website' },
  { key: 'manage_photos', group: 'website', templates: BOTH, label: 'Upload and manage photos' },
  { key: 'manage_documents', group: 'website', templates: BOTH, label: 'Manage shared documents' },

  { key: 'view_stats', group: 'reports', templates: BOTH, label: 'View stats and dashboards' },
  { key: 'view_activity_log', group: 'reports', templates: BOTH, label: 'View the activity log' },
];

export const permissionsFor = (template) =>
  PERMISSIONS.filter(p => p.templates.includes(template === 'jrotc' ? 'jrotc' : 'club'));

// Features (organizations.modules). JROTC features also show or hide portal
// pages (see FEATURE_OF_PATH).
export const FEATURES = {
  jrotc: [
    { key: 'announcements', label: 'Announcements', help: 'Unit-wide and company announcements.' },
    { key: 'events', label: 'Calendar', help: 'Events and the leadership calendar.' },
    { key: 'attendance', label: 'Attendance', help: 'Taking and reporting attendance.' },
    { key: 'messages', label: 'Messages', help: 'Messages to the unit.' },
    { key: 'documents', label: 'Documents', help: 'Shared forms, handbooks and regulations.' },
    { key: 'service_hours', label: 'Service hours', help: 'Cadets log hours; leaders approve them.' },
    { key: 'roster', label: 'Roster', help: 'Companies, platoons and squads.' },
    { key: 'awards', label: 'Awards and ribbons', help: 'Ribbon registry, awards and recommendations.' },
    { key: 'uniforms', label: 'Uniforms', help: 'Uniform sizes and uniform requests.' },
    { key: 'logistics', label: 'Logistics and fundraisers', help: 'Supply requests, fundraisers and orders.' },
    { key: 'teams', label: 'Teams', help: 'Drill, Raiders, Color Guard and other teams.' },
    { key: 'boards', label: 'Boards and scholarships', help: 'Promotion boards and scholarship tracking.' },
  ],
  club: [
    { key: 'announcements', label: 'Announcements', help: 'Posts to the club.' },
    { key: 'events', label: 'Calendar', help: 'Club meetings and events.' },
    { key: 'attendance', label: 'Attendance', help: 'Check-in codes and attendance rates.' },
    { key: 'messages', label: 'Messages', help: 'Messages to the club.' },
    { key: 'documents', label: 'Documents', help: 'Shared files for the club.' },
    { key: 'service_hours', label: 'Service hours', help: 'Members log hours; officers approve them.' },
  ],
};

export const featuresFor = (template) => FEATURES[template === 'jrotc' ? 'jrotc' : 'club'];

// JROTC portal pages that belong to a feature. Turning the feature off hides
// the page from the sidebar and sends people who open it back to My Record.
export const FEATURE_OF_PATH = {
  '/admin/announcements': 'announcements',
  '/admin/my/announcements': 'announcements',
  '/admin/events': 'events',
  '/admin/leadership-calendar': 'events',
  '/admin/attendance': 'attendance',
  '/admin/participation': 'attendance',
  '/admin/documents': 'documents',
  '/admin/roster': 'roster',
  '/admin/roster-hub': 'roster',
  '/admin/uniform-sizes': 'uniforms',
  '/uniform-requests': 'uniforms',
  '/admin/supply-requests': 'logistics',
  '/admin/fundraiser': 'logistics',
  '/admin/teams': 'teams',
  '/admin/teams-private': 'teams',
  '/admin/scholarships': 'boards',
  '/admin/service-hours': 'service_hours',
};

// True when the feature is on. Unknown features and a missing list count as on.
export function featureOn(modules, feature) {
  if (!feature || !Array.isArray(modules)) return true;
  return modules.includes(feature);
}

// Does a role with these permissions have this one?
export function hasPermission(perms, key) {
  const list = perms || [];
  return list.includes('administrator') || list.includes(key);
}

// Roles at 95+ (instructors, advisers) and the role new members get can't be
// turned off; 95+ always keep Administrator. Mirrors app.role_locked().
export const BASE_ROLE = { jrotc: 'cadet', club: 'member' };
export function roleLock(role, template) {
  if (!role?.builtin) return { noDisable: false, keepsAdmin: false };
  const base = BASE_ROLE[template === 'jrotc' ? 'jrotc' : 'club'];
  return { noDisable: role.level >= 95 || role.role === base, keepsAdmin: role.level >= 95 };
}

// The signed-in user's permissions in an organization, live.
export function useMyPermissions(orgId) {
  const [perms, setPerms] = useState({ orgId: null, list: [] });
  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.rpc('my_permissions', { p_org: orgId }),
      ['organization_roles', 'memberships'],
      (data) => setPerms({ orgId, list: data || [] }),
      () => setPerms({ orgId, list: [] }),
    );
  }, [orgId]);
  const ready = !!orgId && perms.orgId === orgId;
  return { perms: ready ? perms.list : [], loading: !!orgId && !ready, can: (k) => ready && hasPermission(perms.list, k) };
}

// One organization's roles, highest first, live.
export function useRolesOf(orgId) {
  const [state, setState] = useState({ orgId: null, rows: [] });
  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.from('organization_roles').select('*').eq('organization_id', orgId)
        .order('level', { ascending: false }).order('sort'),
      ['organization_roles'],
      (data) => setState({ orgId, rows: data || [] }),
      () => setState({ orgId, rows: [] }),
    );
  }, [orgId]);
  const ready = !!orgId && state.orgId === orgId;
  return { roles: ready ? state.rows : [], loading: !!orgId && !ready };
}

// ── Writes (database functions check who may do what) ───────────────────────

const call = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
};

export const saveRole = (orgId, role) => call('save_org_role', {
  p_org: orgId, p_role: role.role, p_label: role.label, p_permissions: role.permissions || [],
  p_enabled: !!role.enabled, p_level: role.builtin ? null : role.level,
});
export const addRole = (orgId, label, level, permissions = []) =>
  call('add_org_role', { p_org: orgId, p_label: label, p_level: level, p_permissions: permissions });
export const deleteRole = (orgId, role) => call('delete_org_role', { p_org: orgId, p_role: role });
