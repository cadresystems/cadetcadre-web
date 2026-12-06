// src/lib/passkeys.js
//
// Face ID / Touch ID / Windows Hello / security keys as the SECOND sign-in
// step. People still log in with their password (or Google / Microsoft); then,
// instead of typing the 6-digit code from an authenticator app, they confirm
// with Face ID. Built on Supabase MFA WebAuthn factors (factor_type
// "webauthn"), so a Face ID check raises the session to aal2 exactly like a
// verified authenticator code. Setup and policy notes: docs/PASSKEYS.md.
//
// Configuration (build-time, public values):
//   VITE_PASSKEYS        "on" shows the Face ID options. Unset hides them, so
//                        nothing appears until WebAuthn MFA is on in Supabase.
//   VITE_PASSKEY_RP_ID   The domain the Face ID keys belong to. Default
//                        cadetcadre.com, so one key works on every subdomain.
//                        Pages on other hosts (workers.dev, localhost) hide
//                        Face ID, since the browser would refuse it there.
//
// The iPhone app uses the same factors through supabase-swift
// (mfa.enrollWebAuthn, and challenge + verify at sign-in) once its Associated
// Domains include cadetcadre.com.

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

// "Face ID", "Touch ID", "Windows Hello", or "a passkey" when we can't tell.
export function faceIdLabel(ua) {
  return unlockMethodName(ua) || 'a passkey';
}

// Short name for this device, used to name a new Face ID factor.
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
// action: 'verify' (second step at log in) or 'register' (adding Face ID).
// hasCode: the account also has an authenticator app to fall back on.
export function passkeyErrorMessage(err, { action = 'verify', hasCode = true } = {}) {
  if (!err || isPasskeyCancel(err)) return null;
  const code = err.code || err.error_code || '';
  const fallback = hasCode ? ' Use your authenticator app.' : ' Ask your instructors to reset your two-step verification.';
  switch (code) {
    case 'mfa_webauthn_enroll_not_enabled':
    case 'mfa_webauthn_verify_not_enabled':
      return `Face ID two-step is not turned on yet.${action === 'register' ? '' : fallback}`;
    case 'mfa_challenge_expired':
      return 'That took too long. Try again.';
    case 'mfa_verification_failed':
    case 'mfa_verification_rejected':
      return action === 'register'
        ? 'Face ID could not be confirmed. Try again.'
        : `Face ID could not be confirmed. Try again.${hasCode ? ' Or use your authenticator app.' : ''}`;
    case 'mfa_factor_not_found':
      return `That Face ID key is no longer on your account.${fallback}`;
    case 'mfa_factor_name_conflict':
      return 'A two-step method with that name already exists. Try again.';
    case 'too_many_enrolled_mfa_factors':
      return 'Your account has the most two-step methods allowed. Remove one you no longer use first.';
    case 'insufficient_aal':
      return 'For security, log out and back in with your current two-step method first, then try again.';
    case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
      return 'This device is already set up for your account.';
    case 'over_request_rate_limit':
      return 'Too many attempts. Try again in a few minutes.';
    case 'ERROR_INVALID_DOMAIN':
    case 'ERROR_INVALID_RP_ID':
      return 'Face ID only works on cadetcadre.com.';
    default:
      if (err.status === 429) return 'Too many attempts. Try again in a few minutes.';
      return action === 'register'
        ? 'Could not set up Face ID. Try again.'
        : `Face ID did not work. Try again.${hasCode ? ' Or use your authenticator app.' : ''}`;
  }
}

// ── Supabase calls, shared by the login page, My Profile and the wizard ────

const webauthnOptions = () => ({
  rpId: PASSKEY_RP_ID,
  rpOrigins: typeof window !== 'undefined' ? [window.location.origin] : undefined,
});

// Verified Face ID / passkey factors on the signed-in account.
export function faceIdFactors(factors) {
  return (factors || []).filter((f) => f.factor_type === 'webauthn' && f.status === 'verified');
}

// The second-step factors a signed-in (aal1) account can use, or null when it
// needs no second step. { totp, webauthn } hold the first verified factor of
// each kind.
export async function secondStepFactors() {
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!aal || aal.nextLevel !== 'aal2' || aal.currentLevel === 'aal2') return null;
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.all || []).filter((f) => f.status === 'verified');
  const totp = verified.find((f) => f.factor_type === 'totp') || null;
  const webauthn = verified.find((f) => f.factor_type === 'webauthn') || null;
  if (!totp && !webauthn) return null;
  return { totp, webauthn };
}

// Second step: confirm with Face ID. Raises the session to aal2.
export async function verifyWithFaceId(factorId) {
  const { data, error } = await supabase.auth.mfa.webauthn.authenticate({ factorId, webauthn: webauthnOptions() });
  if (error) throw error;
  return data;
}

// Adds Face ID (this device's passkey) as a two-step method.
export async function addFaceId(friendlyName = defaultFactorName()) {
  // Supabase refuses a second unverified factor with the same name, so clear
  // half-finished attempts first.
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all || []) {
    if (f.factor_type === 'webauthn' && f.status !== 'verified') {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.webauthn.register({ friendlyName, webauthn: webauthnOptions() });
  if (error) throw error;
  await supabase.auth.refreshSession().catch(() => {});
  return data;
}

export async function removeFactor(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
  await supabase.auth.refreshSession().catch(() => {});
}

// "iPhone Face ID, Dec 6, 2026, 9:41 PM": unique, so a second device or a
// re-added key never clashes with an existing name.
export function defaultFactorName(ua, now = new Date()) {
  const method = unlockMethodName(ua) || 'passkey';
  const when = now.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `${deviceName(ua)} ${method}, ${when}`;
}
