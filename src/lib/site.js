// Which site is this page showing?
//
//   cadetcadre.com, www., app.      -> the Cadet Cadre platform site (marketing,
//                                      central login, portal)
//   <slug>.cadetcadre.com           -> that school's public site
//
// Until cadetcadre.com is connected, the test hosts (workers.dev, localhost)
// show the platform site, and ?school=<slug> switches the tab to a school's
// public site (remembered for the tab; ?school= with no value switches back).
//
// Sign-in lives only on the platform site. A school subdomain sends /admin/*
// to the platform origin, because a Supabase session is stored per origin.

const ROOT_DOMAINS = ['cadetcadre.com', 'cadetcadre.org'];
const PLATFORM_SUBDOMAINS = new Set(['www', 'app']);
const STORAGE_KEY = 'siteSchool';

function compute() {
  if (typeof window === 'undefined') return { mode: 'platform', slug: null, realDomain: false, platformOrigin: '' };
  const { hostname, protocol, port } = window.location;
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
