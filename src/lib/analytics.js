// src/lib/analytics.js
//
// Cloudflare Web Analytics (replaces Firebase/Google Analytics). It sets no
// cookies, but it still loads only after the visitor accepts the CookieConsent
// banner, as on PBHS. It never loads on /admin pages, so portal pages aren't
// counted. Turn it on by setting VITE_CF_ANALYTICS_TOKEN (the site token from
// Cloudflare dashboard > Analytics & Logs > Web Analytics).
//
// The same Accept also starts PostHog (usage analytics + session replay, see
// lib/monitoring.js), which unlike the beacon also runs in the portal.

import { startPosthog, stopPosthog } from './monitoring';

export const CONSENT_KEY = 'cookie-consent';

const token = import.meta.env.VITE_CF_ANALYTICS_TOKEN;
let loaded = false;
let adminMode = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

export function hasConsent() {
  try { return localStorage.getItem(CONSENT_KEY) === 'accepted'; } catch { return false; }
}

function load() {
  if (loaded || !token || adminMode || typeof document === 'undefined') return;
  loaded = true;
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: true }));
  document.head.appendChild(s);
}

// Called by CookieConsent when the visitor clicks Accept.
export function enableAnalytics() {
  try { localStorage.setItem(CONSENT_KEY, 'accepted'); } catch { /* private mode */ }
  load();
  startPosthog();
}

// Called by CookieConsent when the visitor clicks Decline.
export function disableAnalytics() {
  try { localStorage.setItem(CONSENT_KEY, 'declined'); } catch { /* private mode */ }
  stopPosthog();
}

// Called on every route change. The beacon can't be paused once loaded, so
// this only delays loading until the visitor reaches a public page.
export function setAnalyticsAdminMode(isAdmin) {
  adminMode = isAdmin;
  if (!isAdmin && hasConsent()) load();
}

if (hasConsent()) load();
