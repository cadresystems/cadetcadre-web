// Which site is this page showing?
//
//   cadetcadre.com, www., app.      -> the CadetCadre platform site (marketing,
//                                      central login, portal)
//   <slug>.cadetcadre.com           -> that school's public site
//
//   app.clubcadre.com               -> the ClubCadre portal (src/clubcadre); its
//                                      links to the platform go to cadetcadre.com
//
// The test hosts (workers.dev, localhost) show the platform site, and ?school=<slug> switches the tab to a school's
// public site (remembered for the tab; ?school= with no value switches back).
//
// Sign-in lives only on the platform site. A school subdomain sends /admin/*
// to the platform origin, because a Supabase session is stored per origin.

const ROOT_DOMAINS = ['cadetcadre.com'];
const CLUB_APP_HOST = 'app.clubcadre.com';  // src/clubcadre/product.js
const PLATFORM_SUBDOMAINS = new Set(['www', 'app']);
const STORAGE_KEY = 'siteSchool';

function compute() {
  if (typeof window === 'undefined') return { mode: 'platform', slug: null, realDomain: false, platformOrigin: '' };
  const { hostname, protocol, port } = window.location;
  if (hostname === CLUB_APP_HOST) {
    return { mode: 'club', slug: null, realDomain: true, platformOrigin: `https://${ROOT_DOMAINS[0]}` };
  }
  const root = ROOT_DOMAINS.find(d => hostname === d || hostname.endsWith(`.${d}`));

  if (root) {
    const platformOrigin = `${protocol}//${root}${port ? `:${port}` : ''}`;
    const sub = hostname === root ? null : hostname.slice(0, -(root.length + 1));
    if (!sub || PLATFORM_SUBDOMAINS.has(sub)) return { mode: 'platform', slug: null, realDomain: true, platformOrigin };
    return { mode: 'school', slug: sub, realDomain: true, platformOrigin };
  }

  // Test hosts: ?school=<slug> preview.
  const platformOrigin = window.location.origin;
  const params = new URLSearchParams(window.location.search);
  let slug = null;
  try {
    if (params.has('school')) {
      slug = (params.get('school') || '').trim().toLowerCase() || null;
      if (slug) sessionStorage.setItem(STORAGE_KEY, slug);
      else sessionStorage.removeItem(STORAGE_KEY);
    } else {
      slug = sessionStorage.getItem(STORAGE_KEY);
    }
  } catch {
    slug = (params.get('school') || '').trim().toLowerCase() || null;
  }
  return slug
    ? { mode: 'school', slug, realDomain: false, platformOrigin }
    : { mode: 'platform', slug: null, realDomain: false, platformOrigin };
}

let cached = null;
export function getSite() {
  if (!cached) cached = compute();
  return cached;
}

// Absolute link to a page on the platform site (central login, sign-up...).
export function platformUrl(path = '/') {
  const { platformOrigin } = getSite();
  return `${platformOrigin}${path}`;
}

// Link to a school's public site.
export function schoolSiteUrl(slug) {
  const { realDomain, platformOrigin } = getSite();
  if (realDomain) {
    const u = new URL(platformOrigin);
    return `${u.protocol}//${slug}.${u.host}/`;
  }
  return `${platformOrigin}/?school=${encodeURIComponent(slug)}`;
}

// Words that can never be a school's subdomain. Keep in sync with
// app.slug_is_reserved() in supabase/migrations.
export const RESERVED_SLUGS = [
  'www', 'app', 'api', 'admin', 'login', 'signup', 'auth', 'mail', 'email', 'smtp',
  'help', 'support', 'status', 'docs', 'blog', 'news', 'about', 'pricing', 'contact',
  'district', 'districts', 'school', 'schools', 'demo', 'test', 'dev', 'staging',
  'cdn', 'static', 'assets', 'files', 'portal', 'dashboard', 'cadetcadre', 'cadre',
];

// The live platform site. Links in account emails (confirm, reset, invite) and
// Google/Microsoft sign-in always come back here, even when the request was
// made on workers.dev, so nobody lands on the test address. Local dev keeps its
// own origin so sign-in still works there. VITE_AUTH_REDIRECT_ORIGIN overrides
// both. Every origin used must be in Supabase's Redirect URLs.
export const LIVE_ORIGIN = `https://${ROOT_DOMAINS[0]}`;

export function authRedirectUrl(path = '/admin') {
  const override = (import.meta.env.VITE_AUTH_REDIRECT_ORIGIN || '').trim().replace(/\/+$/, '');
  if (override) return `${override}${path}`;
  if (typeof window === 'undefined') return `${LIVE_ORIGIN}${path}`;
  const { realDomain, mode } = getSite();
  // ClubCadre's own address signs in on itself.
  if (mode === 'club') return `${window.location.origin}${path}`;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  return realDomain || local ? platformUrl(path) : `${LIVE_ORIGIN}${path}`;
}

// On the workers.dev test address, the same page on the live site (or null).
// ?school=<slug>, the test-host school preview, becomes that school's own
// subdomain. Called once at startup (src/main.jsx), so old links and bookmarks
// land on cadetcadre.com. Set VITE_KEEP_TEST_HOST=1 at build time to stay.
export function liveSiteRedirectUrl(loc = typeof window === 'undefined' ? null : window.location) {
  if (!loc || !loc.hostname.endsWith('.workers.dev') || import.meta.env.VITE_KEEP_TEST_HOST) return null;
  const target = new URL(loc.pathname + loc.search + loc.hash, LIVE_ORIGIN);
  const slug = (target.searchParams.get('school') || '').trim().toLowerCase();
  target.searchParams.delete('school');
  if (/^[a-z0-9-]+$/.test(slug)) target.hostname = `${slug}.${target.hostname}`;
  return target.toString();
}
