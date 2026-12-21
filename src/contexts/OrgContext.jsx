// src/contexts/OrgContext.jsx
//
// The organizations the signed-in user belongs to, and the one the portal is
// scoped to. In CadetCadre that is always the school's JROTC unit: clubs are
// a separate product (ClubCadre), so there is no organization switcher here.
// The organizations tables still hold clubs for ClubCadre. See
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
  const value = useMemo(() => ({ orgs, activeOrg, loading }), [orgs, activeOrg, loading]);
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
};

const NONE = { orgs: [], activeOrg: null, loading: false };

// Outside the provider (public pages) there is no organization.
export const useActiveOrg = () => useContext(OrgContext) || NONE;
