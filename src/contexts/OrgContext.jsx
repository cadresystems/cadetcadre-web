// src/contexts/OrgContext.jsx
//
// The organization the portal is scoped to (JROTC, NHS, Key Club…). A student
// in JROTC and in clubs flips between them with the switcher in the sidebar;
// the nav and organization pages follow the choice. The choice is saved per
// account on this device. See docs/ORGANIZATIONS.md.
//
// This only picks what the screens show. What a person can read is still
// decided by the database (row-level security), so picking a club never
// opens JROTC records and the other way round.

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { useMyOrganizations } from '../lib/orgs';
import { pickActiveOrg, readStoredOrg, storeOrg, switchableOrgs, canPick } from '../lib/orgSwitch';

const OrgContext = createContext(null);

export const OrgProvider = ({ children }) => {
  const { user } = useAuth();
  const uid = user?.uid;
  const { orgs, loading } = useMyOrganizations();
  // Picked id per account; read from storage until the user picks again.
  const [picked, setPicked] = useState({ uid: null, id: null });
  const storedId = picked.uid === uid ? picked.id : readStoredOrg(uid);

  const activeOrg = useMemo(() => pickActiveOrg(orgs, storedId), [orgs, storedId]);

  const setActiveOrg = useCallback((id) => {
    const org = orgs.find((o) => o.id === id);
    if (!canPick(org)) return;
    storeOrg(uid, id);
    setPicked({ uid, id });
  }, [orgs, uid]);

  const value = useMemo(() => ({
    orgs,
    switchable: switchableOrgs(orgs),
    activeOrg,
    setActiveOrg,
    loading,
  }), [orgs, activeOrg, setActiveOrg, loading]);

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
};

const NONE = { orgs: [], switchable: [], activeOrg: null, setActiveOrg: () => {}, loading: false };

// Outside the provider (public pages) there is no active organization.
export const useActiveOrg = () => useContext(OrgContext) || NONE;
