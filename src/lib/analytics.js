// src/lib/analytics.js
//
// Cloudflare Web Analytics (replaces Firebase/Google Analytics), plus the
// visitor's cookie choice from the CookieConsent banner. The beacon sets no
// cookies, but it still loads only after the visitor allows analytics. It
// never loads on /admin pages, so portal pages aren't counted. Turn it on by
// setting VITE_CF_ANALYTICS_TOKEN (the site token from Cloudflare dashboard >
// Analytics & Logs > Web Analytics). Any future analytics or third-party
// script must check hasConsent() first.
//
// The choice is kept in localStorage (per site address: a school subdomain
// asks once on its own) as { v, analytics, at }. Bump CONSENT_VERSION when
// what we ask permission for changes, and everyone is asked again.
//
// The same choice starts and stops PostHog (usage analytics + session replay,
// see lib/monitoring.js), which unlike the beacon also runs in the portal.

import { startPosthog, stopPosthog } from './monitoring';

export const CONSENT_KEY = 'cookie-consent';
export const CONSENT_VERSION = 1;
export const COOKIE_SETTINGS_EVENT = 'cc:cookie-settings';

const token = import.meta.env.VITE_CF_ANALYTICS_TOKEN;
let loaded = false;
let adminMode = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

// The stored choice: { analytics: boolean, at: ISO string } or null when the
// visitor hasn't chosen yet (or chose under an older CONSENT_VERSION).
export function readConsent() {
  let raw;
  try { raw = localStorage.getItem(CONSENT_KEY); } catch { return null; }
  if (!raw) return null;
  // Before version 1 the banner stored a bare 'accepted' or 'declined'.
  if (raw === 'accepted' || raw === 'declined') return { analytics: raw === 'accepted', at: null };
  try {
    const c = JSON.parse(raw);
    if (c?.v !== CONSENT_VERSION || typeof c.analytics !== 'boolean') return null;
    return { analytics: c.analytics, at: c.at || null };
  } catch {
    return null;
  }
}

export const hasConsent = () => readConsent()?.analytics === true;

function load() {
  if (loaded || !token || adminMode || typeof document === 'undefined') return;
  loaded = true;
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: true }));
  document.head.appendChild(s);
}

function saveConsent(analytics) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, analytics, at: new Date().toISOString() }));
  } catch { /* private mode: the banner shows again next visit */ }
}

// Called by CookieConsent when the visitor clicks Allow analytics.
export function enableAnalytics() {
  saveConsent(true);
  load();
  startPosthog();
}

// Called by CookieConsent when the visitor clicks Essential only. Stops
// PostHog and removes its cookie; resolves to true when the page must reload
// to take back a script that already ran.
export async function disableAnalytics() {
  saveConsent(false);
  const wasRunning = await stopPosthog();
  return loaded || wasRunning;
}

// "Cookie settings" links in the footers open the banner again.
export function openCookieSettings() {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

// Called on every route change. The beacon can't be paused once loaded, so
// this only delays loading until the visitor reaches a public page.
export function setAnalyticsAdminMode(isAdmin) {
  adminMode = isAdmin;
  if (!isAdmin && hasConsent()) load();
}

if (hasConsent()) load();
