// The district staff portal's current district (/admin/district).
//
// Lists the JROTC districts and regiments the signed-in account reaches as a
// Commander, Military Property Custodian or Staff (network_members, plus the
// levels under a level they're on), picks one (?n=<id>, then the last one
// used, then the first), and says what the account may do there.
// See docs/DISTRICT_PORTAL.md.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { pickDistrict, districtsOf, STORE_KEY } from './districts';

const DistrictContext = createContext(null);

export function DistrictProvider({ children }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [all, setAll] = useState(null);
  const [error, setError] = useState('');
  const [chosenId, setChosenId] = useState(null);
  const wanted = params.get('n');

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    supabase.rpc('my_networks').then(({ data, error: e }) => {
      if (!alive) return;
      if (e) setError(e.message);
      setAll(districtsOf(data || []));
    });
    return () => { alive = false; };
  }, [user]);

  const choose = useCallback((id) => {
    setChosenId(id);
    try { localStorage.setItem(STORE_KEY, id); } catch { /* ignore */ }
    if (params.get('n')) { const p = new URLSearchParams(params); p.delete('n'); setParams(p, { replace: true }); }
  }, [params, setParams]);

  const value = useMemo(() => {
    let stored = null;
    try { stored = localStorage.getItem(STORE_KEY); } catch { /* ignore */ }
    const district = pickDistrict(all || [], wanted || chosenId || stored);
    const role = district?.role;
    return {
      districts: all,
      district,
      error,
      choose,
      loading: all === null,
      isCommander: role === 'network_admin',
      isMpc: role === 'network_mpc',
    };
  }, [all, wanted, chosenId, error, choose]);

  return <DistrictContext.Provider value={value}>{children}</DistrictContext.Provider>;
}

export const useDistrict = () => useContext(DistrictContext);
