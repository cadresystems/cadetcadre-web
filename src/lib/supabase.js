// src/lib/supabase.js
//
// The one Supabase client for the whole app. The URL and publishable key are
// public by design (row-level security in supabase/migrations protects the
// data); they come from VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.

import { visitFetch } from './visit';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.warn('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  // Adds the visited school to each request during a district visit.
  global: { fetch: visitFetch },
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

// Password-reset and invite links put the visitor on the new-password page.
// Supabase sends them to the redirectTo address only when it is on the
// project's Redirect URLs list; otherwise (and for resets sent from the
// Supabase dashboard) they land on the Site URL, the homepage, which would
// sign the visitor in and show nothing. So wherever such a link lands, move it
// to /admin/set-password once Supabase has stored the session (same tab, so
// the sessionStorage session carries over). An expired or used link goes
// there too, with ?expired=1, so the page can offer a fresh one.
export const SET_PASSWORD_PATH = '/admin/set-password';

export function authLinkTarget(loc) {
  if (!loc || loc.pathname === SET_PASSWORD_PATH) return null;
  const h = new URLSearchParams((loc.hash || '').replace(/^#/, ''));
  const q = new URLSearchParams(loc.search || '');
  const type = h.get('type') || q.get('type');
  const errorCode = h.get('error_code') || q.get('error_code');
  if (errorCode === 'otp_expired') return `${SET_PASSWORD_PATH}?expired=1`;
  if (type === 'recovery') return SET_PASSWORD_PATH;
  // Invites are only moved from the homepage: other invite flows choose
  // their own landing page (e.g. /request/accept).
  if (type === 'invite' && loc.pathname === '/') return SET_PASSWORD_PATH;
  return null;
}

if (typeof window !== 'undefined') {
  const target = authLinkTarget(window.location);
  if (target?.includes('expired')) {
    window.location.replace(target);
  } else if (target) {
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        setTimeout(() => window.location.replace(target), 0);
      }
    });
  }
}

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
