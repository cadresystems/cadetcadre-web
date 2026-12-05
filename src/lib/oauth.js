// src/lib/oauth.js
//
// "Continue with Google / Microsoft" (Supabase OAuth). Setup steps for the
// Google Cloud and Microsoft Entra apps and the Supabase provider settings are
// in docs/OAUTH.md.
//
// Configuration (build-time, public values):
//   VITE_AUTH_PROVIDERS        Which buttons to show: "google,azure". Empty or
//                              unset shows none, so the buttons only appear once
//                              the providers are switched on in Supabase.
//   VITE_AUTH_REDIRECT_ORIGIN  Optional. Where Google/Microsoft send people back
//                              to (e.g. https://cadetcadre.com). Defaults to the
//                              platform site the page is on (workers.dev while
//                              testing, cadetcadre.com once connected). Every
//                              origin used must be in Supabase's Redirect URLs.

import { supabase } from './supabase';
import { platformUrl } from './site';

export const PROVIDERS = {
  google: { label: 'Google' },
  azure: { label: 'Microsoft' },
};

export const enabledProviders = (import.meta.env.VITE_AUTH_PROVIDERS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(p => p in PROVIDERS);

export function authRedirectUrl(path) {
  const origin = (import.meta.env.VITE_AUTH_REDIRECT_ORIGIN || '').trim().replace(/\/+$/, '');
  return origin ? `${origin}${path}` : platformUrl(path);
}

// Set before leaving for Google/Microsoft, so the page we come back to knows
// the session is a fresh sign-in (for the login log).
export const OAUTH_PENDING_KEY = 'oauthPending';

export async function signInWithProvider(provider, returnPath) {
  sessionStorage.setItem(OAUTH_PENDING_KEY, provider);
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: authRedirectUrl(returnPath),
      // Microsoft only returns an email address when asked for it.
      scopes: provider === 'azure' ? 'email' : undefined,
      // Shared school computers: always let the person pick the account.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) {
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
    throw error;
  }
}

// When Google/Microsoft or Supabase refuse a sign-in they send the person back
// with ?error=...&error_description=... (or the same in the #hash). Returns a
// message to show, or '' if there was no error, and cleans the address bar.
export function takeOAuthError() {
  if (typeof window === 'undefined') return '';
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const desc = q.get('error_description') || h.get('error_description') || '';
  const code = q.get('error') || h.get('error') || '';
  if (!code && !desc) return '';
  sessionStorage.removeItem(OAUTH_PENDING_KEY);
  ['error', 'error_code', 'error_description'].forEach(k => q.delete(k));
  const search = q.toString();
  window.history.replaceState(null, '', window.location.pathname + (search ? `?${search}` : ''));
  return oauthErrorMessage(code, desc);
}

export function oauthErrorMessage(code, desc = '') {
  const d = desc.toLowerCase();
  if (d.includes('email') && (d.includes('missing') || d.includes('external provider')))
    return 'Your Microsoft or Google account did not share an email address, so we could not sign you in. Use your school email account, or log in with your password.';
  if (d.includes('signups not allowed') || d.includes('signup is disabled'))
    return 'New accounts are not open right now. Log in with an existing account.';
  if (d.includes('admin') || d.includes('consent') || d.includes('approval'))
    return 'Your school has not approved Cadet Cadre for Google or Microsoft sign-in yet. Ask your school\'s IT team, or log in with your password.';
  if (code === 'access_denied' && !d.includes('database')) return 'Sign-in was cancelled.';
  return 'Google or Microsoft sign-in did not work. Try again, or log in with your email and password.';
}

// Where a signed-in person should land: their school portal if they have a
// profile, the network dashboard if they run a brigade/district/national
// network or the platform, otherwise the sign-up page to finish their account
// (someone new who just signed in with Google or Microsoft).
export async function destinationAfterSignIn(userId) {
  const { data: prof } = await supabase.from('profiles').select('user_id').eq('user_id', userId).maybeSingle();
  if (prof) return '/admin/dashboard';
  const [n, p] = await Promise.all([supabase.rpc('my_networks'), supabase.rpc('is_platform_admin')]);
  if ((n.data || []).length > 0 || p.data) return '/admin/network';
  return '/admin/signup';
}

// Names offered by Google ("given_name"/"family_name") or Microsoft ("name").
export function providerNames(user) {
  const m = user?.user_metadata || {};
  if (m.given_name || m.family_name) return { first: m.given_name || '', last: m.family_name || '' };
  const full = (m.full_name || m.name || '').trim();
  if (!full || full.includes('@')) return { first: '', last: '' };
  if (full.includes(',')) {
    const [last, first] = full.split(',').map(s => s.trim());
    return { first: first || '', last: last || '' };
  }
  const parts = full.split(/\s+/);
  return parts.length > 1 ? { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] } : { first: full, last: '' };
}
