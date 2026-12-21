// src/contexts/OrgContext.jsx
//
// The organizations the signed-in user belongs to, and the one the portal is
// scoped to. In CadetCadre that is always the school's JROTC unit: clubs are
// a separate product (ClubCadre), so the sidebar switcher only links clubs
// out to clubcadre.com. The organizations tables still hold clubs for ClubCadre. See
// docs/ORGANIZATIONS.md.
//
// What a person can read is decided by the database (row-level security),
// not by this context.

import React, { createContext, useContext, useMemo } from 'react';
import { useMyOrganizations, isJrotc } from '../lib/orgs';

const OrgContext = createContext(null);

export const OrgProvider = ({ children }) => {
  const { orgs, loading } = useMyOrganizations();
  const activeOrg = useMemo(
    () => orgs.find((o) => isJrotc(o) && o.membershipStatus === 'active') || null,
    [orgs],
  );
  // The user's clubs (active or requested), listed in the switcher as links to ClubCadre.
  const clubs = useMemo(
    () => orgs.filter((o) => !isJrotc(o) && ['active', 'pending'].includes(o.membershipStatus))
      .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [orgs],
  );
  const value = useMemo(() => ({ orgs, activeOrg, clubs, loading }), [orgs, activeOrg, clubs, loading]);
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
};

const NONE = { orgs: [], activeOrg: null, clubs: [], loading: false };

// Outside the provider (public pages) there is no organization.
export const useActiveOrg = () => useContext(OrgContext) || NONE;
