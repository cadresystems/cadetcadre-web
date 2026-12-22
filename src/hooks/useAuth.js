import { useState, useEffect } from 'react';
import { supabase, profileToUserData, toAppUser } from '../lib/supabase';
import { isTwoStepSetupError } from '../lib/twoStepLock';
import { termsAcceptedFields } from '../lib/terms';
import { getVisit, clearVisit, VISIT_ROLE } from '../lib/visit';

// The session's assurance level from its access token ('aal1' or 'aal2').
export function sessionAal(session) {
  try {
    const part = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)).aal || 'aal1';
  } catch {
    return 'aal1';
  }
}

// One auth subscription for the whole app (shared through AuthContext).
// Returns the same { user, role, userData, loading } shape the pages used
// with Firebase, backed by Supabase Auth and the caller's profiles row, plus:
//   twoStepLocked    the account needs two-step and hasn't set it up: the
//                    database refuses everything, so App shows only the
//                    setup page (src/pages/TwoStepRequired.jsx)
//   twoStepRequired  the account needs two-step (it may not remove its last
//                    method); known once signed in, or from the lock
export const useAuthInternal = () => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [twoStepLocked, setTwoStepLocked] = useState(false);
  const [twoStepRequired, setTwoStepRequired] = useState(false);

  useEffect(() => {
    let channel = null;
    // user id + assurance level the profile was loaded for. Passing the
    // second step (aal1 -> aal2) keeps the same user but must load the
    // profile again: the database hides it until then (require_two_step).
    let currentKey = null;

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

    const watchProfile = async (authUser, key) => {
      if (channel) { supabase.removeChannel(channel); channel = null; }
      // Same user, new level (just passed the second step): hold the page
      // guards on "loading" until the profile is back, so they don't act on
      // the profile-less aal1 state and bounce the user.
      if (currentKey && currentKey.split(':')[0] === authUser.id) setLoading(true);
      currentKey = key;

      // Signed in with the password but the second step is still to come:
      // the database refuses the profile until then, so don't ask (it would
      // only log a 403). The login page asks for the code; once it's
      // verified the session turns aal2 and this runs again.
      const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (currentKey !== key) return;
      if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') {
        applyProfile(null);
        setLoading(false);
        return;
      }

      // District staff visiting a school: the portal opens as that school's
      // SAI. The person's own profile (if any) stays out of it.
      const visit = getVisit();
      if (visit && visit.userId === authUser.id) {
        setTwoStepLocked(false);
        setTwoStepRequired(true);
        setUserData({
          uid: authUser.id, schoolId: visit.schoolId, email: authUser.email,
          fullName: authUser.user_metadata?.profile?.full_name || authUser.email,
          role: VISIT_ROLE, approved: true, ...termsAcceptedFields(),
        });
        setRole(VISIT_ROLE);
        setLoading(false);
        return;
      }
      if (visit) clearVisit(); // someone else signed in on this tab

      const { data, error } = await supabase
        .from('profiles').select('*').eq('user_id', authUser.id).maybeSingle();
      if (currentKey !== key) return; // signed out, switched or stepped up meanwhile
      // Needs two-step and hasn't set it up: nothing else will load, so
      // hand over to the setup page. Setting it up turns the session aal2,
      // which runs this again.
      if (isTwoStepSetupError(error)) {
        setTwoStepLocked(true);
        setTwoStepRequired(true);
        applyProfile(null);
        setLoading(false);
        return;
      }
      if (error) console.warn('Profile load failed:', error.message);
      setTwoStepLocked(false);
      applyProfile(data);
      setLoading(false);
      supabase.rpc('my_two_step_required').then(({ data: req }) => {
        if (currentKey === key) setTwoStepRequired(req === true);
      });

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
        currentKey = null;
        clearVisit();
        setTwoStepLocked(false);
        setTwoStepRequired(false);
        setUser(null);
        setRole(null);
        setUserData(null);
        setLoading(false);
        return;
      }
      setUser(toAppUser(authUser));
      const key = `${authUser.id}:${sessionAal(session)}`;
      if (key !== currentKey) watchProfile(authUser, key);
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

  return { user, role, userData, loading, twoStepLocked, twoStepRequired };
};
