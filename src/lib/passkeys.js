// src/lib/passkeys.js
//
// Passkeys: sign in with Face ID, Touch ID, Windows Hello, an Android
// fingerprint or a security key instead of typing a password. Built on
// Supabase Auth passkeys (beta; supabase-js 2.105+). Setup steps and how
// passkeys fit the staff two-step rule are in docs/PASSKEYS.md.
//
// A passkey replaces the PASSWORD, not the authenticator app. Signing in with
// one gives an ordinary first-step session (aal1), exactly like a password, so
// an account with an authenticator app still enters its 6-digit code after
// (AdminLogin checks getAuthenticatorAssuranceLevel the same way for both).
// Supabase's docs don't yet say which level a passkey session gets; the check
// follows whatever the server reports, so nothing here needs to change if
// Supabase later counts a passkey as the second step too.
//
// Configuration (build-time, public values):
//   VITE_PASSKEYS        "on" shows passkey sign-in and the My Profile
//                        passkey list. Unset hides them, so nothing appears
//                        until passkeys are switched on in Supabase.
//   VITE_PASSKEY_RP_ID   The domain passkeys belong to. Default cadetcadre.com.
//                        Must match Supabase's Relying Party ID. Pages on any
//                        other host (workers.dev, localhost) hide passkeys,
//                        since the browser would refuse them there.
//
// The iPhone app will call the same Supabase endpoints through supabase-swift
// (registerPasskey / signInWithPasskey); the passkeys people save on the web
// work in the app once its Associated Domains include cadetcadre.com.

import { supabase } from './supabase';

export const PASSKEY_RP_ID = (import.meta.env.VITE_PASSKEY_RP_ID || 'cadetcadre.com').trim().toLowerCase();
export const PASSKEYS_ON = /^(1|true|on|yes)$/i.test((import.meta.env.VITE_PASSKEYS || '').trim());

// True when a page on `host` may use passkeys for `rpId`: the same domain or
// one of its subdomains (WebAuthn's own rule).
export function hostMatchesRpId(host, rpId = PASSKEY_RP_ID) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  const r = String(rpId || '').toLowerCase();
  if (!h || !r) return false;
  return h === r || h.endsWith(`.${r}`);
}

// Whether this page should offer passkeys at all.
export function passkeysAvailable({ on = PASSKEYS_ON, win = typeof window !== 'undefined' ? window : undefined } = {}) {
  if (!on || !win) return false;
  if (typeof win.PublicKeyCredential === 'undefined') return false;
  return hostMatchesRpId(win.location?.hostname);
}

// Whether the browser can show saved passkeys in the email field's autofill
// list (WebAuthn conditional UI).
export async function conditionalUiAvailable(win = typeof window !== 'undefined' ? window : undefined) {
  try {
    return !!(await win?.PublicKeyCredential?.isConditionalMediationAvailable?.());
  } catch {
    return false;
  }
}

// What to call the device's built-in unlock, for button text. Falls back to
// the plain word "passkey" when we can't tell.
export function unlockMethodName(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const s = String(ua || '');
  if (/iPhone|iPad|iPod/.test(s)) return 'Face ID';
  // iPadOS reports itself as a Mac; a touch screen gives it away.
  if (/Macintosh/.test(s) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) return 'Face ID';
  if (/Macintosh|Mac OS X/.test(s)) return 'Touch ID';
  if (/Windows/.test(s)) return 'Windows Hello';
  return null;
}

// "Sign in with Face ID", "Sign in with Touch ID", ... or "Sign in with a passkey".
export function passkeyButtonLabel(verb = 'Sign in', ua) {
  const name = unlockMethodName(ua);
  return name ? `${verb} with ${name}` : `${verb} with a passkey`;
}

// Short name for this device, used when Supabase can't name a new passkey.
export function deviceName(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const s = String(ua || '');
  if (/iPhone/.test(s)) return 'iPhone';
  if (/iPad/.test(s)) return 'iPad';
  if (/Android/.test(s)) return 'Android device';
  if (/Macintosh|Mac OS X/.test(s)) return 'Mac';
  if (/Windows/.test(s)) return 'Windows PC';
  if (/CrOS/.test(s)) return 'Chromebook';
  return 'This device';
}

// True when the person closed or cancelled the Face ID / passkey prompt (or a
// newer request replaced this one). Those need no error message.
export function isPasskeyCancel(err) {
  if (!err) return false;
  if (err.code === 'ERROR_CEREMONY_ABORTED') return true;
  const name = err.name === 'NotAllowedError' ? err.name : err.cause?.name;
  return name === 'NotAllowedError' || name === 'AbortError';
}

// A sentence for the person, or null when nothing should be shown.
export function passkeyErrorMessage(err, { action = 'signin' } = {}) {
  if (!err || isPasskeyCancel(err)) return null;
  const code = err.code || err.error_code || '';
  switch (code) {
    case 'passkey_disabled':
      return 'Passkeys are not turned on yet. Use your email and password.';
    case 'webauthn_credential_not_found':
      return 'That passkey is no longer linked to a CadetCadre account. Log in with your password, then add a new passkey in My Profile.';
    case 'webauthn_challenge_expired':
    case 'webauthn_challenge_not_found':
      return 'That took too long. Try again.';
    case 'webauthn_credential_exists':
    case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
      return 'This device already has a passkey for your account.';
    case 'too_many_passkeys':
      return 'Your account has the most passkeys allowed. Remove one you no longer use first.';
    case 'email_not_confirmed':
      return 'Confirm your email first: check your inbox for the link we sent.';
    case 'user_banned':
      return "This account has been suspended. Contact your unit's instructors for details.";
    case 'over_request_rate_limit':
      return 'Too many attempts. Try again in a few minutes.';
    case 'ERROR_INVALID_DOMAIN':
    case 'ERROR_INVALID_RP_ID':
      return 'Passkeys only work on cadetcadre.com.';
    default:
      if (err.status === 429) return 'Too many attempts. Try again in a few minutes.';
      if (/sso/i.test(err.message || '') && action === 'register') {
        return 'Accounts that sign in through school single sign-on cannot add a passkey.';
      }
      return action === 'register'
        ? 'Could not add the passkey. Try again.'
        : 'Passkey sign-in failed. Try again, or use your email and password.';
  }
}

// ── Thin wrappers, so pages share one place that talks to Supabase ─────────

export async function signInWithPasskey({ captchaToken, conditional = false, signal } = {}) {
  const options = { captchaToken };
  if (conditional) options.mediation = 'conditional';
  if (signal) options.signal = signal;
  const { data, error } = await supabase.auth.signInWithPasskey({ options });
  if (error) throw error;
  return data; // { session, user }
}

export async function registerPasskey() {
  const { data, error } = await supabase.auth.registerPasskey();
  if (error) throw error;
  // Supabase names it from the authenticator (e.g. "iCloud Keychain"); when
  // it can't, name it after this device so the list stays readable.
  if (data && !data.friendly_name) {
    const name = deviceName();
    const { data: renamed } = await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: name });
    return renamed || { ...data, friendly_name: name };
  }
  return data; // { id, friendly_name?, created_at }
}

export async function listPasskeys() {
  const { data, error } = await supabase.auth.passkey.list();
  if (error) throw error;
  return [...(data || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function renamePasskey(passkeyId, friendlyName) {
  const name = String(friendlyName || '').trim().slice(0, 120);
  if (!name) throw new Error('Give the passkey a name.');
  const { data, error } = await supabase.auth.passkey.update({ passkeyId, friendlyName: name });
  if (error) throw error;
  return data;
}

export async function deletePasskey(passkeyId) {
  const { error } = await supabase.auth.passkey.delete({ passkeyId });
  if (error) throw error;
}
