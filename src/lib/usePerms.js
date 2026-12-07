// src/lib/usePerms.js
//
// What the signed-in user's JROTC role may do: the role's permission
// checkboxes (organization_roles, edited at /admin/roles), read with the
// organization list. Mirrors app.can() / app.can_in() in the database
// (supabase/migrations/20261207160000_enforce_permissions.sql); the database
// has the final say, this only decides what the portal shows.
//
//   can('manage_events')            the role has it (Administrator = all)
//   canAny('view_attendance', ...)  any of them
//   canIn('post_announcements', co) has it, and is battalion level (70+) or
//                                   co is the user's own company
//
// See docs/SCHOOL_SETUP.md "What each permission opens".

import { useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useActiveOrg } from '../contexts/OrgContext';
import { isJrotc } from './orgSwitch';
import { hasPermission } from './permissions';
import { ROLE_HIERARCHY, STAFF_LEVEL } from '../constants';

// Pure version for tests and non-React callers.
export function permChecks({ perms = [], level = 0, company = null } = {}) {
  const can = (key) => hasPermission(perms, key);
  const canAny = (...keys) => keys.flat().some(can);
  const battalion = level >= STAFF_LEVEL;
  const canIn = (key, co) => can(key) && (battalion
    || (!!co && !!company && String(co).toLowerCase() === String(company).toLowerCase()));
  return { perms, can, canAny, canIn, battalion };
}

export function usePerms() {
  const { role, userData } = useAuth();
  const { orgs, loading } = useActiveOrg();
  const jrotc = orgs.find(o => isJrotc(o) && o.membershipStatus === 'active');
  const perms = jrotc?.perms;
  const level = ROLE_HIERARCHY[role] || 0;
  const company = userData?.company || null;
  return useMemo(
    () => ({ ...permChecks({ perms: perms || [], level, company }), loading }),
    [perms, level, company, loading],
  );
}
