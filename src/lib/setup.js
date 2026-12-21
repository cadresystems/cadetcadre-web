// src/lib/setup.js
//
// School setup status (public.school_setup_status()): whether the signed-in
// user's school has finished the setup wizard and whether this user runs it.
// { school_id, complete, completed_at, can_setup, jrotc_lead, school_admin, jrotc_org }

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../contexts/AuthContext';

// schoolId: only for CadetCadre admins setting a school up for it.
export async function fetchSetupStatus(schoolId) {
  const { data, error } = await supabase.rpc('school_setup_status', schoolId ? { p_school: schoolId } : {});
  if (error) throw error;
  return data || null;
}

export function useSetupStatus(schoolId) {
  const { user } = useAuth();
  const uid = user?.uid;
  const key = `${uid}:${schoolId || ''}`;
  const [state, setState] = useState({ key: null, status: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    if (!uid) return undefined;
    fetchSetupStatus(schoolId)
      .then(s => { if (alive) setState({ key, status: s }); })
      .catch(() => { if (alive) setState({ key, status: null }); });
    return () => { alive = false; };
  }, [uid, schoolId, key, tick]);
  const ready = !!uid && state.key === key;
  return { status: ready ? state.status : null, loading: !!uid && !ready, reload: () => setTick(t => t + 1) };
}

// Paths that stay open while a school is still being set up.
export const SETUP_OPEN_PATHS = ['/admin/setup', '/admin/welcome', '/admin/profile', '/admin/set-password'];
