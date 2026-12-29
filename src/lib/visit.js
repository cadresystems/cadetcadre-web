// A district's staff visiting one of their schools: the school portal as its
// SAI sees it, view only. See docs/DISTRICT_PORTAL.md "Visiting a school".
//
// While a visit is on, every database request carries `x-visit-school`, and
// the database answers as that school's SAI in a read-only transaction
// (app.check_request() in 20261222203724_district_school_visit.sql, which also
// decides who may visit). This file only turns that header on and off, so
// nothing here is what keeps records safe.
//
// A visit lives in this tab. Starting and ending one loads the page afresh,
// so no list or setting of one school is left on screen for another.

const KEY = 'schoolVisit';
export const VISIT_ROLE = 'senior_army_instructor';
export const VIEW_ONLY = "You're visiting this school, so this is view only. Nothing was changed.";
const SCHOOLS_PATH = '/admin/district/schools';

// The school portal's own pages. The log in page, set up and the pages of the
// levels above a school are not part of a visit.
const OUTSIDE = ['/admin/district', '/admin/network', '/admin/platform', '/admin/welcome', '/admin/setup',
  '/admin/signup', '/admin/set-password'];
export function isVisitPath(path = '') {
  if (path === '/uniform-requests') return true;
  return path.startsWith('/admin/') && !OUTSIDE.some((p) => path === p || path.startsWith(`${p}/`));
}

function read() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (!v?.schoolId) return null;
    // Opening any other page (the district dashboard, a public site) ends it.
    if (isVisitPath(window.location.pathname)) return v;
    sessionStorage.removeItem(KEY);
  } catch { /* no storage, no visit */ }
  return null;
}

let current = typeof window === 'undefined' ? null : read();

// { schoolId, schoolName, networkName, userId } or null.
export const getVisit = () => current;

export function startVisit(visit) {
  sessionStorage.setItem(KEY, JSON.stringify(visit));
  window.location.assign('/admin/my');
}

export function clearVisit() {
  current = null;
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function endVisit(to = SCHOOLS_PATH) {
  clearVisit();
  window.location.assign(to);
}

// ── Requests ────────────────────────────────────────────────────────────────

const reply = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

// Tells the banner (components/VisitBanner.jsx) a change was turned down.
function viewOnly() {
  window.dispatchEvent(new CustomEvent('visit-view-only'));
}

const isRead = (method) => ['GET', 'HEAD', 'OPTIONS'].includes(String(method || 'GET').toUpperCase());

// Used by the Supabase client for all its requests (src/lib/supabase.js).
export async function visitFetch(input, init = {}) {
  const url = typeof input === 'string' ? input : input?.url || String(input);
  if (!current || !url.includes('/rest/v1/')) return fetch(input, init);
  const isRpc = url.includes('/rest/v1/rpc/');
  if (!isRpc && !isRead(init.method)) {
    viewOnly();
    return reply(403, { code: 'VISIT', message: VIEW_ONLY });
  }
  const headers = new Headers(init.headers);
  headers.set('x-visit-school', current.schoolId);
  const res = await fetch(input, { ...init, headers });
  if (res.ok) return res;
  const error = await res.clone().json().catch(() => null);
  // Read-only transaction: the function wanted to change something.
  if (error?.code === '25006') {
    viewOnly();
    return reply(403, { code: 'VISIT', message: VIEW_ONLY });
  }
  // 12 hours are up, or the school or the person left the district.
  if (error?.message === 'School visit not allowed' && current) endVisit(`${SCHOOLS_PATH}?visit=ended`);
  return res;
}

// The Worker's endpoints (/api/*) act as the signed-in person, not the SAI
// they're visiting as: no uploads, account changes, emails or pushes.
export function assertNotVisiting() {
  if (!current) return;
  viewOnly();
  throw new Error(VIEW_ONLY);
}

if (current) {
  const plainFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input?.url || String(input), window.location.href);
    const method = init.method || (typeof input === 'object' && input?.method);
    if (current && url.origin === window.location.origin && url.pathname.startsWith('/api/') && !isRead(method)) {
      viewOnly();
      return Promise.resolve(reply(403, { error: VIEW_ONLY }));
    }
    return plainFetch(input, init);
  };
}
