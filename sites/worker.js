// cadre-sites Worker: serves cadresystems.org (the Cadre Systems company site)
// and clubcadre.com (the ClubCadre product site). Kept apart from the
// cadetcadre-web Worker so a problem with these domains can never take the
// CadetCadre app down, and so the app's static assets keep skipping the Worker.
//
// Which page a domain shows is set per site in sites/wrangler.jsonc:
//   CADRESYSTEMS_SITE = "holding" | "full"
//   CLUBCADRE_SITE    = "holding" | "full"
// Anything other than "full" (or no value) shows the holding page.
//
// Preview hosts (the workers.dev address, localhost) show the full sites so
// they can be reviewed before launch, never indexed:
//   ?site=cadresystems | clubcadre   (default cadresystems)
//   ?mode=holding | full             (default full)
//
// POST /api/interest forwards the contact / early-access form to CadetCadre's
// /api/contact through the APP service binding, so messages land in the
// platform admin inbox (/admin/platform, Messages tab).

import { favicon } from './lib/brand.js';
import { holdingPage } from './pages/holding.js';
import { cadreSystemsFeature, cadreSystemsPage } from './pages/cadresystems.js';
import { clubCadreFeature, clubCadrePage } from './pages/clubcadre.js';
import { legalPage } from './lib/legal.js';
import { sitemap } from './lib/search.js';
import { llmsTxt } from './lib/llms.js';
import { featurePath } from './lib/feature.js';
import { FEATURES as CLUB_FEATURES } from './features/clubcadre.js';
import { FEATURES as COMPANY_FEATURES } from './features/cadresystems.js';

const HOSTS = {
  'cadresystems.org': 'cadresystems',
  'clubcadre.com': 'clubcadre',
};
const LOWER = { cadresystems: '#4A90D9', clubcadre: '#3FB68B' };

// The ClubCadre portal (src/clubcadre in the cadetcadre-web Worker).
const CLUB_PORTAL = 'https://app.clubcadre.com';
export function clubPortalPath(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/login' || p === '/signin' || p === '/sign-in') return '/club/login';
  if (p === '/signup' || p === '/sign-up' || p === '/join') return '/club/signup';
  if (p === '/club' || p.startsWith('/club/')) return p;
  return null;
}

// Which site and mode a request gets.
export function resolve(url, env) {
  const host = url.hostname.toLowerCase();
  const bare = host.startsWith('www.') ? host.slice(4) : host;
  const site = HOSTS[bare];
  if (site) {
    const flag = site === 'cadresystems' ? env.CADRESYSTEMS_SITE : env.CLUBCADRE_SITE;
    return { site, mode: String(flag || '').trim().toLowerCase() === 'full' ? 'full' : 'holding', preview: false, www: host !== bare, bare };
  }
  const q = url.searchParams;
  return {
    site: q.get('site') === 'clubcadre' ? 'clubcadre' : 'cadresystems',
    mode: q.get('mode') === 'holding' ? 'holding' : 'full',
    preview: true,
    www: false,
  };
}

function nonce() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, '');
}

function securityHeaders(h, n, preview) {
  h.set('Content-Security-Policy', [
    "default-src 'none'",
    `script-src 'nonce-${n}' https://challenges.cloudflare.com`,
    "style-src 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self' https://challenges.cloudflare.com",
    'frame-src https://challenges.cloudflare.com',
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (!preview) h.set('Strict-Transport-Security', 'max-age=63072000');
  if (preview) h.set('X-Robots-Tag', 'noindex');
  return h;
}

function html(body, n, preview, status = 200) {
  const h = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  return new Response(body, { status, headers: securityHeaders(h, n, preview) });
}

const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

const clip = (v, n) => String(v ?? '').trim().slice(0, n);

// Turn the form into the body /api/contact takes (worker/api/contact.js).
export function toContact(body, site) {
  const kind = site === 'clubcadre' ? 'clubcadre' : 'company';
  const base = {
    name: clip(body.name, 120),
    email: clip(body.email, 254),
    school: clip(body.school, 160),
    website: clip(body.website, 200),
    captchaToken: clip(body.captchaToken, 4096),
    // The optional "Keep me updated" box (unticked unless the visitor ticks it).
    updatesOptIn: body.updates === 'yes',
    updatesProduct: kind === 'clubcadre' ? 'clubcadre' : 'cadresystems',
  };
  if (kind === 'clubcadre') {
    const clubs = clip(body.message, 2000);
    return {
      ...base,
      role: clip(body.role, 80),
      topic: 'clubcadre',
      message: `ClubCadre early access sign-up (clubcadre.com).${clubs ? `\nClubs: ${clubs}` : ''}`,
    };
  }
  return { ...base, topic: 'general', message: `[cadresystems.org] ${clip(body.message, 4900)}` };
}

async function interest(request, env, site) {
  if (request.method !== 'POST') return jsonRes({ error: 'Use POST.' }, 405);
  // Same-origin only: the form posts from the page it sits on.
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return jsonRes({ error: 'Not allowed.' }, 403);
  if (!env.APP) return jsonRes({ error: 'Sign-ups are not open yet.' }, 503);
  let body;
  try { body = await request.json(); } catch { return jsonRes({ error: 'Bad request.' }, 400); }
  const headers = new Headers({ 'Content-Type': 'application/json' });
  for (const k of ['CF-Connecting-IP', 'X-Forwarded-For', 'User-Agent']) {
    const v = request.headers.get(k);
    if (v) headers.set(k, v);
  }
  const res = await env.APP.fetch(new Request('https://cadetcadre.com/api/contact', {
    method: 'POST', headers, body: JSON.stringify(toContact(body, site)),
  }));
  const data = await res.json().catch(() => ({}));
  return res.ok ? jsonRes({ ok: true }) : jsonRes({ error: data.error || 'Something went wrong. Try again in a minute.' }, res.status);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const r = resolve(url, env);

    if (r.www) return Response.redirect(`https://${r.bare}${url.pathname}${url.search}`, 301);

    if (url.pathname === '/api/interest') {
      // The form exists only on the full sites.
      if (r.mode !== 'full') return jsonRes({ error: 'Not found.' }, 404);
      return interest(request, env, r.site);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });

    if (url.pathname === '/favicon.svg' || url.pathname === '/favicon.ico') {
      return new Response(favicon(LOWER[r.site]), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
    }
    if (url.pathname === '/robots.txt') {
      const body = r.preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: https://${r.bare}/sitemap.xml\n`;
      return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
    }
    const features = r.mode === 'full' ? (r.site === 'clubcadre' ? CLUB_FEATURES : COMPANY_FEATURES) : [];
    if (url.pathname === '/sitemap.xml' && !r.preview) {
      return new Response(sitemap(`https://${r.bare}`, features.map(featurePath)), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
    }
    // For AI assistants. Previews show it too, with the real domain's links.
    if (url.pathname === '/llms.txt') {
      const origin = r.site === 'clubcadre' ? 'https://clubcadre.com' : 'https://cadresystems.org';
      const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' };
      if (r.preview) headers['X-Robots-Tag'] = 'noindex';
      return new Response(llmsTxt(r.site, origin, features), { headers });
    }
    // clubcadre.com/login (and /signin, /signup, /club...) open the ClubCadre
    // portal, which runs in the CadetCadre app at app.clubcadre.com.
    const portal = r.site === 'clubcadre' ? clubPortalPath(url.pathname) : null;
    if (portal) return Response.redirect(`${CLUB_PORTAL}${portal}`, 302);
    // Each site's own Terms and Privacy Policy (sites/legal/), shown on the
    // holding page and the full site alike. Preview hosts keep ?site= in links.
    const link = (p) => (r.preview && r.site === 'clubcadre' ? `${p}?site=clubcadre` : p);
    const legal = url.pathname.replace(/\/+$/, '');
    if (legal === '/terms' || legal === '/privacy') {
      const n = nonce();
      return html(legalPage(r.site, legal.slice(1), { nonce: n, noindex: r.preview, link }), n, r.preview);
    }
    // The page behind each card in the hero fan (full sites only).
    const slug = r.mode === 'full' && url.pathname.match(/^\/features\/([a-z-]+)\/?$/)?.[1];
    if (slug) {
      const n = nonce();
      const feature = (r.site === 'clubcadre' ? clubCadreFeature : cadreSystemsFeature)(slug, { nonce: n, noindex: r.preview, link });
      if (feature) return html(feature, n, r.preview);
    }
    if (url.pathname !== '/' && url.pathname !== '/index.html') {
      // Send stray paths home (keeps preview params).
      return Response.redirect(`${url.origin}/${url.search}`, 302);
    }

    const n = nonce();
    const turnstileKey = env.TURNSTILE_SITE_KEY || '';
    const opts = { nonce: n, noindex: r.preview, turnstileKey, link };
    let body;
    if (r.mode === 'holding') body = holdingPage(r.site, opts);
    else if (r.site === 'clubcadre') body = clubCadrePage(opts);
    else body = cadreSystemsPage(opts);
    return html(body, n, r.preview);
  },
};
