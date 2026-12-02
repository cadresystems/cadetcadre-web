import { useState, useEffect } from 'react';
import { supabase, profileToUserData, toAppUser } from '../lib/supabase';

// One auth subscription for the whole app (shared through AuthContext).
// Returns the same { user, role, userData, loading } shape the pages used
// with Firebase, backed by Supabase Auth and the caller's profiles row.
export const useAuthInternal = () => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let channel = null;
    let currentId = null;

    const applyProfile = (row) => {
      if (!row) {
        setUserData(null);
        setRole('guest');
        return;
      }
      // A suspension takes effect immediately, even mid-session.
      if (row.suspended) {
        sessionStorage.setItem('accountSuspended', '1');
        supabase.auth.signOut();
        return;
      }
      setUserData(profileToUserData(row));
      setRole(row.role || 'cadet');
    };

    const watchProfile = async (authUser) => {
      if (channel) { supabase.removeChannel(channel); channel = null; }
      currentId = authUser.id;

      const { data, error } = await supabase
        .from('profiles').select('*').eq('user_id', authUser.id).maybeSingle();
      if (currentId !== authUser.id) return; // signed out or switched meanwhile
      if (error) console.warn('Profile load failed:', error.message);
      applyProfile(data);
      setLoading(false);

      // Live updates: approval, role changes and suspension apply without a reload.
      channel = supabase
        .channel(`profile:${authUser.id}`)
        .on('postgres_changes',
          { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${authUser.id}` },
          (payload) => applyProfile(payload.eventType === 'DELETE' ? null : payload.new))
        .subscribe();
    };

    const handleSession = (session) => {
      const authUser = session?.user || null;
      if (!authUser) {
        if (channel) { supabase.removeChannel(channel); channel = null; }
        currentId = null;
        setUser(null);
        setRole(null);
        setUserData(null);
        setLoading(false);
        return;
      }
      setUser(toAppUser(authUser));
      if (authUser.id !== currentId) watchProfile(authUser);
    };

    supabase.auth.getSession().then(({ data }) => handleSession(data.session));
    // Supabase warns against awaiting inside this callback, so defer the work.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => handleSession(session), 0);
    });

    return () => {
      sub.subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return { user, role, userData, loading };
};
