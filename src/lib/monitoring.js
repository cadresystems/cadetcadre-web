// src/lib/monitoring.js
//
// Error tracking (Sentry) and product analytics with session replay
// (PostHog). Both are off until their keys are set at build time; see
// docs/MONITORING.md.
//
// Sentry: errors only (no tracing, no Sentry replay). It sets no cookies and
// runs for everyone, because crash reports are how we keep the Service working.
// It never gets names or emails: the user is tagged by Supabase user id only,
// query strings and #fragments (invite and reset tokens) are cut from every
// URL, and console output is not attached.
//
// PostHog: loads only after the visitor clicks Accept on the cookie notice
// (CookieConsent.jsx). Before that, posthog-js isn't even downloaded. Typed
// values are never recorded (maskAllInputs), every bit of text inside the
// portal is masked in replays, images and video are blocked from replays,
// and console logs are not recorded. Users are identified by Supabase user
// id only.

import * as Sentry from '@sentry/react';
import { supabase } from './supabase';

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';
const ENVIRONMENT = import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE;
const RELEASE = import.meta.env.VITE_RELEASE || undefined;

export const sentryEnabled = !!SENTRY_DSN;
export const posthogEnabled = !!POSTHOG_KEY;

// Same test as App.jsx uses for "this is the portal".
export function inPortal(pathname = typeof window !== 'undefined' ? window.location.pathname : '') {
  return pathname.startsWith('/admin') || pathname === '/uniform-requests';
}

// Drops ?query and #fragment: they carry invite, reset and request tokens,
// and sometimes an email address.
export function scrubUrl(url) {
  if (typeof url !== 'string' || !url) return url;
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

// A deploy replaced the lazy chunks of an open tab; ErrorBoundary and
// main.jsx reload for these, so they aren't bugs.
const STALE_CHUNK = /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload CSS/i;

export function scrubSentryEvent(event) {
  if (event.request) {
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    if (event.request.headers) {
      delete event.request.headers.Referer;
      delete event.request.headers.referer;
    }
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  for (const b of event.breadcrumbs || []) {
    if (b.data?.url) b.data.url = scrubUrl(b.data.url);
    if (b.data?.from) b.data.from = scrubUrl(b.data.from);
    if (b.data?.to) b.data.to = scrubUrl(b.data.to);
  }
  return event;
}

export function initSentry() {
  if (!sentryEnabled) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: ENVIRONMENT,
    release: RELEASE,
    sendDefaultPii: false,
    // Console output can contain names and emails; keep clicks and navigation.
    integrations: [Sentry.breadcrumbsIntegration({ console: false })],
    ignoreErrors: [
      STALE_CHUNK,
      // Browser extensions and benign layout noise.
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
    ],
    denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-web-extension:\/\//],
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb(crumb) {
      if (crumb.data?.url) crumb.data.url = scrubUrl(crumb.data.url);
      if (crumb.data?.from) crumb.data.from = scrubUrl(crumb.data.from);
      if (crumb.data?.to) crumb.data.to = scrubUrl(crumb.data.to);
      return crumb;
    },
  });
}

// Errors people cause on purpose or that aren't ours to fix: wrong password,
// expired code, rate limits, signed out. Reporting them would bury real bugs.
const EXPECTED_CODES = new Set([
  'invalid_credentials', 'email_not_confirmed', 'user_not_found', 'otp_expired',
  'mfa_verification_failed', 'mfa_challenge_expired', 'over_request_rate_limit',
  'over_email_send_rate_limit', 'over_sms_send_rate_limit', 'weak_password',
  'user_already_exists', 'email_exists', 'session_not_found', 'refresh_token_not_found',
  'captcha_failed', 'same_password', 'validation_failed',
  // WebAuthn: the person closed the Face ID / passkey prompt.
  'NotAllowedError', 'AbortError',
]);

export function isExpectedError(err) {
  if (!err) return true;
  if (EXPECTED_CODES.has(err.code) || EXPECTED_CODES.has(err.name)) return true;
  const status = Number(err.status);
  // 4xx from our API or Supabase means the request was refused on purpose
  // (signed out, no permission, rate limited, bad input), not a crash.
  if (status >= 400 && status < 500) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

// Report a caught error that the page handled (showed a message for) but we
// still want to know about. `where` names the flow, e.g. 'auth.login'.
export function reportError(err, where, extra) {
  if (!sentryEnabled || isExpectedError(err)) return;
  const error = err instanceof Error ? err : Object.assign(new Error(err?.message || String(err)), {
    name: err?.name || 'Error',
  });
  Sentry.withScope((scope) => {
    if (where) scope.setTag('flow', where);
    if (err?.code) scope.setTag('error_code', String(err.code));
    if (err?.status) scope.setTag('status', String(err.status));
    if (extra) scope.setContext('details', extra);
    Sentry.captureException(error);
  });
}

// ── PostHog ────────────────────────────────────────────────────────────────

let posthogPromise = null;

function maskForReplay(text) {
  // Every text node goes through here (maskTextSelector '*'). Public pages
  // are public; in the portal nothing readable leaves the browser.
  return inPortal() ? text.replace(/\S/g, '*') : text;
}

function scrubPosthogEvent(event) {
  if (!event?.properties) return event;
  for (const key of ['$current_url', '$referrer', '$initial_current_url', '$initial_referrer', '$prev_pageview_pathname']) {
    if (typeof event.properties[key] === 'string') event.properties[key] = scrubUrl(event.properties[key]);
  }
  return event;
}

// Called once the visitor has accepted cookies (now or on an earlier visit).
export function startPosthog() {
  if (!posthogEnabled || typeof window === 'undefined') return Promise.resolve(null);
  if (posthogPromise) return posthogPromise;
  posthogPromise = import('posthog-js').then(async ({ default: posthog }) => {
    // Bundle the replay recorder so nothing loads from PostHog's servers
    // (keeps script-src 'self' in public/_headers).
    await import('posthog-js/dist/recorder');
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      // Nothing is captured until opt_in_capturing() below; a later Decline
      // calls opt_out_capturing().
      opt_out_capturing_by_default: true,
      disable_external_dependency_loading: true,
      person_profiles: 'identified_only',
      capture_pageview: 'history_change',
      capture_pageleave: true,
      respect_dnt: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      // Autocapture records clicks, never what was typed; also drop button
      // text and element attributes, which can hold names.
      mask_all_text: true,
      mask_all_element_attributes: true,
      mask_personal_data_properties: true,
      enable_recording_console_log: false,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: '*',
        maskTextFn: maskForReplay,
        // Cadet photos, uploaded documents.
        blockSelector: 'img, video, picture, canvas, iframe, [data-ph-no-capture]',
        recordCrossOriginIframes: false,
      },
      before_send: scrubPosthogEvent,
    });
    posthog.opt_in_capturing();
    identifyCurrentUser(posthog);
    return posthog;
  }).catch((err) => {
    console.warn('PostHog failed to load:', err?.message || err);
    posthogPromise = null;
    return null;
  });
  return posthogPromise;
}

// The visitor changed their mind: stop, and take back the cookie and saved
// data too. Resolves to true when PostHog had been running (the page then
// reloads, so its script is gone as well).
export async function stopPosthog() {
  if (!posthogPromise) return false;
  const posthog = await posthogPromise;
  if (!posthog) return false;
  posthog.opt_out_capturing();
  posthog.stopSessionRecording?.();
  posthog.reset();
  posthog.set_config({ disable_persistence: true }); // removes its cookie and storage
  return true;
}

async function identifyCurrentUser(posthog) {
  try {
    const { data } = await supabase.auth.getSession();
    const id = data.session?.user?.id;
    if (id) posthog.identify(id);
  } catch { /* not signed in */ }
}

// ── Who is signed in (id only) ─────────────────────────────────────────────

let lastUserId = null;

function setMonitoringUser(id) {
  if (id === lastUserId) return;
  const signedOut = lastUserId && !id;
  lastUserId = id;
  if (sentryEnabled) Sentry.setUser(id ? { id } : null);
  if (posthogPromise) {
    posthogPromise.then((posthog) => {
      if (!posthog) return;
      if (id) posthog.identify(id);
      else if (signedOut) posthog.reset();
    });
  }
}

export function initMonitoring({ hasConsent }) {
  initSentry();
  if (sentryEnabled || posthogEnabled) {
    supabase.auth.onAuthStateChange((_event, session) => {
      setMonitoringUser(session?.user?.id || null);
    });
  }
  if (hasConsent) startPosthog();
}

export { Sentry };
