// src/lib/setup.js
//
// School setup status (public.school_setup_status()): whether the signed-in
// user's school has finished the setup wizard and whether this user runs it.
// { school_id, complete, completed_at, can_setup, jrotc_lead, school_admin, jrotc_org }

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../contexts/AuthContext';

export async function fetchSetupStatus() {
  const { data, error } = await supabase.rpc('school_setup_status');
  if (error) throw error;
  return data || null;
}

export function useSetupStatus() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [state, setState] = useState({ uid: null, status: null });
  useEffect(() => {
    let alive = true;
    if (!uid) return undefined;
    fetchSetupStatus()
      .then(s => { if (alive) setState({ uid, status: s }); })
      .catch(() => { if (alive) setState({ uid, status: null }); });
    return () => { alive = false; };
  }, [uid]);
  const ready = !!uid && state.uid === uid;
  return { status: ready ? state.status : null, loading: !!uid && !ready };
}

// Paths that stay open while a school is still being set up.
export const SETUP_OPEN_PATHS = ['/admin/setup', '/admin/welcome', '/admin/profile', '/admin/set-password'];
