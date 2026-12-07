// src/lib/smsTwoStep.js
//
// Text message (SMS) codes as the SECOND sign-in step for staff. People log in
// with their password (or Google / Microsoft), then type the 6-digit code we
// text to their phone. Built on Supabase MFA phone factors (factor_type
// "phone"): a verified text code raises the session to aal2 exactly like an
// authenticator-app code, which is what the database requires of staff (70+).
// Setup notes: docs/SMS_TWO_STEP.md.
//
// Configuration (build-time, public value):
//   VITE_SMS_2FA   "on" offers text message codes when staff set up two-step
//                  verification. Unset hides the setup, so nothing appears
//                  until the Supabase phone add-on and an SMS provider are on.
//                  The log in page always handles an account that already has
//                  a phone factor, whatever this says.

import { supabase } from './supabase';

export const SMS_2FA_ON = /^(1|true|on|yes)$/i.test((import.meta.env.VITE_SMS_2FA || '').trim());

// Seconds to wait before "Send a new code" works again. Keep at or above
// [auth.mfa.phone] max_frequency in supabase/config.toml.
export const RESEND_SECONDS = 30;

// "(561) 555-0123", "561.555.0123", "+1 561 555 0123" -> "+15615550123".
// Ten digits are taken as a US number. Returns null when it can't be a phone
// number (E.164 allows 8 to 15 digits after the +).
export function normalizePhone(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  let e164;
  if (raw.startsWith('+')) e164 = `+${digits}`;
  else if (digits.length === 10) e164 = `+1${digits}`;
  else if (digits.length === 11 && digits.startsWith('1')) e164 = `+${digits}`;
  else return null;
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) return null;
  // US / Canada numbers: area code and exchange can't start with 0 or 1.
  if (e164.startsWith('+1') && !/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(e164)) return null;
  return e164;
}

// "+15615550123" -> "(•••) •••-0123"; other countries "+44 •••• 0123".
// Supabase may return the number with or without the +.
export function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 4) return 'your phone';
  const last4 = digits.slice(-4);
  if (digits.length === 11 && digits.startsWith('1')) return `(•••) •••-${last4}`;
  const cc = digits.slice(0, Math.max(1, digits.length - 10));
  return `+${cc} •••• ${last4}`;
}

// A sentence for the person, or null when nothing should be shown.
// action: 'verify' (second step at log in), 'send' (texting the code) or
// 'enroll' (adding the phone). hasOther: the account has another two-step
// method (authenticator app) to fall back on.
export function smsErrorMessage(err, { action = 'verify', hasOther = false } = {}) {
  if (!err) return null;
  const code = err.code || err.error_code || '';
  const other = hasOther ? ' Or use your authenticator app.' : '';
  switch (code) {
    case 'mfa_phone_enroll_not_enabled':
    case 'mfa_phone_verify_not_enabled':
      return `Text message codes are not turned on yet.${action === 'enroll' ? ' Use an authenticator app for now.' : other}`;
    case 'sms_send_failed':
      return `We couldn't text that number. Check it and try again.${other}`;
    case 'validation_failed':
      return 'That phone number doesn\'t look right. Include the area code.';
    case 'phone_exists':
    case 'mfa_verified_factor_exists':
    case 'mfa_factor_name_conflict':
      return 'That phone number is already on your account.';
    case 'mfa_challenge_expired':
      return 'That code expired. Send a new one and try again.';
    case 'mfa_verification_failed':
    case 'mfa_verification_rejected':
      return 'That code didn\'t match. Check the newest text and try again.';
    case 'mfa_factor_not_found':
      return 'That phone is no longer on your account. Ask your instructors to reset your two-step verification.';
    case 'too_many_enrolled_mfa_factors':
      return 'Your account has the most two-step methods allowed. Remove one you no longer use first.';
    case 'insufficient_aal':
      return 'For security, log out and back in with your current two-step method first, then try again.';
    case 'over_sms_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many codes sent. Wait a minute and try again.';
    default:
      if (err.status === 429) return 'Too many codes sent. Wait a minute and try again.';
      if (action === 'send') return `We couldn't send a code right now. Try again in a minute.${other}`;
      if (action === 'enroll') return 'Could not add that phone. Try again.';
      return 'That code didn\'t work. Try again.';
  }
}

// Verified phone factors on the signed-in account.
export function phoneFactors(factors) {
  return (factors || []).filter((f) => f.factor_type === 'phone' && f.status === 'verified');
}

// The second-step factors a signed-in (aal1) account can use, or null when it
// needs no second step. { totp, webauthn, phone } hold the first verified
// factor of each kind. Replaces passkeys.js secondStepFactors on the log in
// page so phone-only accounts get their second step too.
export async function twoStepFactors() {
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!aal || aal.nextLevel !== 'aal2' || aal.currentLevel === 'aal2') return null;
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.all || []).filter((f) => f.status === 'verified');
  const pick = (type) => verified.find((f) => f.factor_type === type) || null;
  const found = { totp: pick('totp'), webauthn: pick('webauthn'), phone: pick('phone') };
  if (!found.totp && !found.webauthn && !found.phone) return null;
  return found;
}

// Texts a new code to the phone factor. Returns the challenge id that the
// code must be verified against.
export async function sendSmsCode(factorId) {
  const { data, error } = await supabase.auth.mfa.challenge({ factorId, channel: 'sms' });
  if (error) throw error;
  return data.id;
}

// Checks the texted code. For a new phone this also verifies the factor; at
// log in it raises the session to aal2.
export async function verifySmsCode(factorId, challengeId, code) {
  const { error } = await supabase.auth.mfa.verify({ factorId, challengeId, code });
  if (error) throw error;
  await supabase.auth.refreshSession().catch(() => {});
}

// Starts adding a phone: clears half-finished phone setups, enrolls the
// number and texts the first code. Returns { factorId, challengeId, phone }.
export async function startPhoneEnroll(phoneE164) {
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all || []) {
    if (f.factor_type === 'phone' && f.status !== 'verified') {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'phone',
    phone: phoneE164,
    friendlyName: `Phone ${maskPhone(phoneE164)}`,
  });
  if (error) throw error;
  const challengeId = await sendSmsCode(data.id);
  return { factorId: data.id, challengeId, phone: phoneE164 };
}
