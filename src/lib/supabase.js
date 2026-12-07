// src/lib/supabase.js
//
// The one Supabase client for the whole app. The URL and publishable key are
// public by design (row-level security in supabase/migrations protects the
// data); they come from VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.

import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.warn('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // Same as the PBHS site: a session ends when the browser tab closes.
    // A new tab only carries the session when it's opened from a page of
    // ours without 'noopener' (see onPreview in src/pages/SiteBuilder.jsx);
    // a plain link with rel="noopener" opens signed out.
    storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
  },
});

// Maps a profiles row (snake_case) to the userData shape the pages already use
// (camelCase, as the old Firestore /users doc had).
export function profileToUserData(p) {
  if (!p) return null;
  return {
    ...(p.extra || {}),
    uid: p.user_id,
    schoolId: p.school_id,
    fullName: p.full_name,
    email: p.email,
    phone: p.phone,
    role: p.role,
    approved: p.approved,
    suspended: p.suspended,
    company: p.company,
    secondaryCompany: p.secondary_company,
    platoon: p.platoon,
    squad: p.squad,
    rank: p.rank,
    position: p.position,
    letLevel: p.let_level,
    linkedUid: p.linked_user_id,
    portrait: p.portrait,
    portraitAssignedByStaff: p.portrait_assigned_by_staff,
    portraitPending: p.portrait_pending,
    portraitPendingAt: p.portrait_pending_at,
    bio: p.bio,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };
}

// The app reads user.uid / user.email / user.getIdToken() in many places
// (written for Firebase). This wraps a Supabase user in the same shape.
export function toAppUser(u) {
  if (!u) return null;
  return {
    ...u,
    uid: u.id,
    email: u.email,
    emailVerified: !!u.email_confirmed_at,
    displayName: u.user_metadata?.profile?.full_name || u.email,
    getIdToken: async () => (await supabase.auth.getSession()).data.session?.access_token || null,
  };
}
