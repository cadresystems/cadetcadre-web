// src/lib/orgSwitch.js
//
// Rules for the portal's organization switcher (src/contexts/OrgContext.jsx).
// Kept free of React so they can be unit tested.

const STORAGE_PREFIX = 'cc.activeOrg.';

// Organizations the switcher offers: active memberships first (JROTC, then
// clubs by name), then pending requests, which show but can't be picked.
export function switchableOrgs(orgs = []) {
  const rank = (o) => (o.membershipStatus === 'active' ? 0 : 1);
  return orgs
    .filter((o) => o.membershipStatus === 'active' || o.membershipStatus === 'pending')
    .slice()
    .sort((a, b) =>
      rank(a) - rank(b)
      || (a.template === 'jrotc' ? -1 : 0) - (b.template === 'jrotc' ? -1 : 0)
      || String(a.name).localeCompare(String(b.name)));
}

export const canPick = (o) => !!o && o.membershipStatus === 'active';
export const isJrotc = (o) => o?.template === 'jrotc';

// The organization the portal is scoped to: the one the user picked last if
// they can still use it, else JROTC (for JROTC members), else their first club.
export function pickActiveOrg(orgs = [], storedId = null) {
  const usable = switchableOrgs(orgs).filter(canPick);
  return usable.find((o) => o.id === storedId)
    || usable.find(isJrotc)
    || usable[0]
    || null;
}

// The organization's home page in the portal.
export const orgHome = (o) => (isJrotc(o) ? '/admin/my' : '/admin/club');

// Pages that work for any organization: switching orgs keeps you on them.
const SHARED_PATHS = ['/admin/service-hours', '/admin/club/events', '/admin/organizations', '/admin/profile', '/admin/changelog'];

export const isSharedPath = (pathname) => SHARED_PATHS.includes(pathname);

// Where to go after picking an organization in the switcher, or null to stay.
export function pathAfterSwitch(pathname, org) {
  if (!org) return null;
  if (isSharedPath(pathname)) return null;
  const home = orgHome(org);
  return pathname === home ? null : home;
}

export function readStoredOrg(uid) {
  if (!uid) return null;
  try { return localStorage.getItem(STORAGE_PREFIX + uid); } catch { return null; }
}

export function storeOrg(uid, orgId) {
  if (!uid) return;
  try {
    if (orgId) localStorage.setItem(STORAGE_PREFIX + uid, orgId);
    else localStorage.removeItem(STORAGE_PREFIX + uid);
  } catch { /* private mode */ }
}
