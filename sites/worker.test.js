// cadre-sites Worker: host routing, the holding/full flags, and the form
// forwarding to CadetCadre's /api/contact.
import { describe, it, expect, vi } from 'vitest';
import { FEATURES as CS_FEATURES } from './features/cadresystems.js';
import { FEATURES as CLUB_FEATURES } from './features/clubcadre.js';
import worker, { resolve, toContact, clubPortalPath } from './worker.js';

const HOLD = { CADRESYSTEMS_SITE: 'holding', CLUBCADRE_SITE: 'holding' };
const get = (url, env = HOLD, init) => worker.fetch(new Request(url, init), env);

describe('resolve', () => {
  it('maps the real domains to their site and flag', () => {
    expect(resolve(new URL('https://cadresystems.org/'), HOLD)).toMatchObject({ site: 'cadresystems', mode: 'holding', preview: false });
    expect(resolve(new URL('https://clubcadre.com/'), { CLUBCADRE_SITE: 'full' })).toMatchObject({ site: 'clubcadre', mode: 'full' });
    expect(resolve(new URL('https://clubcadre.com/'), {})).toMatchObject({ mode: 'holding' });
    expect(resolve(new URL('https://clubcadre.com/'), { CLUBCADRE_SITE: ' FULL ' }).mode).toBe('full');
  });
  it('previews the full sites on other hosts', () => {
    expect(resolve(new URL('https://cadre-sites.x.workers.dev/'), HOLD)).toMatchObject({ site: 'cadresystems', mode: 'full', preview: true });
    expect(resolve(new URL('https://x.workers.dev/?site=clubcadre&mode=holding'), HOLD)).toMatchObject({ site: 'clubcadre', mode: 'holding' });
  });
});

describe('ClubCadre portal links', () => {
  it('maps sign-in paths to the portal', () => {
    expect(clubPortalPath('/login')).toBe('/club/login');
    expect(clubPortalPath('/signin/')).toBe('/club/login');
    expect(clubPortalPath('/signup')).toBe('/club/signup');
    expect(clubPortalPath('/club/abc')).toBe('/club/abc');
    expect(clubPortalPath('/')).toBeNull();
    expect(clubPortalPath('/pricing')).toBeNull();
  });
  it('redirects clubcadre.com/login to app.clubcadre.com', async () => {
    const res = await get('https://clubcadre.com/login');
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://app.clubcadre.com/club/login');
  });
  it('leaves cadresystems.org/login alone', async () => {
    const res = await get('https://cadresystems.org/login');
    expect(res.headers.get('Location')).toBe('https://cadresystems.org/');
  });
});

describe('pages', () => {
  it('shows the holding page while the flag is holding', async () => {
    const res = await get('https://cadresystems.org/');
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('The company behind');
    expect(text).not.toContain('id="interest"');
    expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('X-Robots-Tag')).toBeNull();
  });
  it('shows the ClubCadre holding page', async () => {
    const text = await (await get('https://clubcadre.com/')).text();
    expect(text).toContain('Coming 2027');
    expect(text).not.toContain('Get early access');
  });
  it('shows the full sites once flipped', async () => {
    const env = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
    expect(await (await get('https://cadresystems.org/', env)).text()).toContain('Software that runs');
    const club = await (await get('https://clubcadre.com/', env)).text();
    expect(club).toContain('Get early access');
    expect(club).not.toMatch(/chain of command|battalion|cadets/i);
  });
  it('has a working club switcher and moving backgrounds on the full sites', async () => {
    const env = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
    const club = await (await get('https://clubcadre.com/', env)).text();
    expect(club.match(/role="menuitemradio"/g)).toHaveLength(5);
    expect(club).toContain('aria-controls="club-menu"');
    expect(club).toContain('class="orbs"');
    const cs = await (await get('https://cadresystems.org/', env)).text();
    expect(cs).toContain('class="orbs"');
  });
  it('uses the page nonce in the CSP and on every script and style', async () => {
    const res = await get('https://x.workers.dev/?site=clubcadre');
    const n = res.headers.get('Content-Security-Policy').match(/'nonce-([^']+)'/)[1];
    const text = await res.text();
    for (const tag of text.match(/<script[^>]*>/g)) expect(tag).toContain(`nonce="${n}"`);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
  });
  it('redirects www and stray paths', async () => {
    const w = await get('https://www.clubcadre.com/x?y=1');
    expect(w.status).toBe(301);
    expect(w.headers.get('Location')).toBe('https://clubcadre.com/x?y=1');
    const s = await get('https://clubcadre.com/about');
    expect(s.status).toBe(302);
    expect(s.headers.get('Location')).toBe('https://clubcadre.com/');
  });
  it('serves a favicon and robots.txt', async () => {
    expect((await get('https://clubcadre.com/favicon.svg')).headers.get('Content-Type')).toBe('image/svg+xml');
    expect(await (await get('https://clubcadre.com/robots.txt')).text()).toContain('Allow: /');
    expect(await (await get('https://x.workers.dev/robots.txt')).text()).toContain('Disallow: /');
  });
});

describe('search engines', () => {
  const FULL = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
  it.each([['cadresystems.org', 'Cadre Systems'], ['clubcadre.com', 'ClubCadre']])('%s has a sitemap and its site name', async (host, name) => {
    expect(await (await get(`https://${host}/robots.txt`)).text()).toContain(`Sitemap: https://${host}/sitemap.xml`);
    const map = await get(`https://${host}/sitemap.xml`, FULL);
    expect(map.headers.get('Content-Type')).toContain('application/xml');
    const urls = [...(await map.text()).matchAll(/<loc>([^<]+)/g)].map(m => m[1]);
    expect(urls).toEqual(expect.arrayContaining([`https://${host}/`, `https://${host}/privacy`, `https://${host}/terms`]));
    // Every feature page the home page links to is listed, and nothing else.
    const home = await (await get(`https://${host}/`, FULL)).text();
    const linked = new Set([...home.matchAll(/href="(\/features\/[a-z-]+)"/g)].map(m => `https://${host}${m[1]}`));
    expect(linked.size).toBeGreaterThan(0);
    expect(new Set(urls.filter(u => u.includes('/features/')))).toEqual(linked);
    expect(await (await get(`https://${host}/sitemap.xml`)).text()).not.toContain('/features/');
    for (const u of urls) expect((await get(u, FULL)).status).toBe(200);
    for (const env of [FULL, HOLD]) {
      const text = await (await get(`https://${host}/`, env)).text();
      const ld = JSON.parse(text.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/)[1]);
      expect(ld['@graph'].find(x => x['@type'] === 'WebSite')).toMatchObject({ name, url: `https://${host}/` });
    }
  });
});

describe('llms.txt', () => {
  const FULL = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
  it.each([['cadresystems.org', '# Cadre Systems', CS_FEATURES], ['clubcadre.com', '# ClubCadre', CLUB_FEATURES]])('%s describes itself in plain text', async (host, title, features) => {
    const res = await get(`https://${host}/llms.txt`, FULL);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/plain');
    const text = await res.text();
    expect(text.startsWith(`${title}\n`)).toBe(true);
    expect(text).toContain('2027');
    expect(text).not.toMatch(/undefined|<[a-z]|\$\d/);
    for (const f of features) expect(text).toContain(`(https://${host}/features/${f.slug})`);
    // Every link to this site opens a page.
    for (const [, url] of text.matchAll(/\((https:[^)]+)\)/g)) if (new URL(url).host === host) expect((await get(url, FULL)).status).toBe(200);
    // The holding page has no feature pages to list.
    expect(await (await get(`https://${host}/llms.txt`)).text()).not.toContain('/features/');
  });
  it('keeps previews out of search', async () => {
    expect((await get('https://x.workers.dev/llms.txt?site=clubcadre')).headers.get('X-Robots-Tag')).toBe('noindex');
  });
});

describe('headings', () => {
  const FULL = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
  const paths = (list) => ['/', '/privacy', '/terms', `/features/${list[0].slug}`];
  it.each([...paths(CS_FEATURES).map((p) => `https://cadresystems.org${p}`), ...paths(CLUB_FEATURES).map((p) => `https://clubcadre.com${p}`)])('%s never skips a level', async (url) => {
    const levels = [...(await (await get(url, FULL)).text()).matchAll(/<h([1-6])[ >]/g)].map((m) => +m[1]);
    expect(levels[0]).toBe(1);
    levels.forEach((l, i) => { if (i) expect(l - levels[i - 1]).toBeLessThanOrEqual(1); });
  });
});

describe.each(['cadresystems.org', 'clubcadre.com'])('%s layout', (host) => {
  const load = async () => (await get(`https://${host}/`, { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' })).text();
  it('points every in-page link and tab at something on the page', async () => {
    const text = await load();
    for (const [, id] of text.matchAll(/(?:href="#|aria-controls=")([^"]+)"/g)) expect(text).toContain(`id="${id}"`);
    expect(text.match(/role="tab"/g)).toHaveLength(3);
  });
  it('shows the statement and every FAQ group without JavaScript', async () => {
    const noScript = (await load()).replace(/<script[\s\S]*?<\/script>/g, '');
    expect(noScript).not.toMatch(/role="tabpanel"[^>]*hidden/);
    expect(noScript).not.toMatch(/<blockquote>[^<]*<span style/);
  });
  it('hides nothing for the scroll animation until the script runs', async () => {
    const text = await load();
    expect(text).toContain("classList.add('rise')");
    expect(text.replace(/<(script|style)[\s\S]*?<\/\1>/g, '')).not.toMatch(/class="[^"]*\brise\b/);
  });
  it('loads no analytics or ad trackers', async () => {
    expect(await load()).not.toMatch(/googletagmanager|google-analytics|connect\.facebook|fbq\(|posthog/i);
  });
});

describe('/api/interest', () => {
  const post = (url, body, env) => worker.fetch(new Request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9', Origin: new URL(url).origin }, body: JSON.stringify(body),
  }), env);

  it('is closed while the site is a holding page', async () => {
    expect((await post('https://clubcadre.com/api/interest', {}, HOLD)).status).toBe(404);
  });
  it('forwards a ClubCadre sign-up to /api/contact with the visitor IP', async () => {
    const APP = { fetch: vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })) };
    const res = await post('https://clubcadre.com/api/interest', { name: 'Ana', email: 'ana@school.org', school: 'Lincoln HS', role: 'Club advisor', message: 'NHS, Key Club' }, { CLUBCADRE_SITE: 'full', APP });
    expect(res.status).toBe(200);
    const req = APP.fetch.mock.calls[0][0];
    expect(new URL(req.url).pathname).toBe('/api/contact');
    expect(req.headers.get('CF-Connecting-IP')).toBe('203.0.113.9');
    const sent = await req.json();
    expect(sent).toMatchObject({ name: 'Ana', email: 'ana@school.org', school: 'Lincoln HS', role: 'Club advisor', topic: 'clubcadre' });
    expect(sent.message).toContain('Clubs: NHS, Key Club');
  });
  it('passes on errors from /api/contact', async () => {
    const APP = { fetch: async () => new Response(JSON.stringify({ error: 'Enter your name.' }), { status: 400 }) };
    const res = await post('https://cadresystems.org/api/interest', { email: 'a@b.co', message: 'hello' }, { CADRESYSTEMS_SITE: 'full', APP });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Enter your name.');
  });
  it('refuses cross-origin posts', async () => {
    const APP = { fetch: vi.fn() };
    const res = await worker.fetch(new Request('https://clubcadre.com/api/interest', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' }), { CLUBCADRE_SITE: 'full', APP });
    expect(res.status).toBe(403);
    expect(APP.fetch).not.toHaveBeenCalled();
  });
  it('maps the company form to the general topic', () => {
    expect(toContact({ name: 'A', email: 'a@b.co', message: 'Hi there' }, 'cadresystems')).toMatchObject({ topic: 'general', message: '[cadresystems.org] Hi there' });
  });
  it('passes the "Keep me updated" box only when ticked', () => {
    expect(toContact({ name: 'A', email: 'a@b.co' }, 'clubcadre')).toMatchObject({ updatesOptIn: false });
    expect(toContact({ name: 'A', email: 'a@b.co', updates: 'yes' }, 'clubcadre')).toMatchObject({ updatesOptIn: true, updatesProduct: 'clubcadre' });
    expect(toContact({ name: 'A', email: 'a@b.co', message: 'Hi', updates: 'yes' }, 'cadresystems')).toMatchObject({ updatesOptIn: true, updatesProduct: 'cadresystems' });
  });
  it('shows the "Keep me updated" box unticked on both full sites', async () => {
    for (const [url, product] of [['https://cadresystems.org/', 'Cadre Systems'], ['https://clubcadre.com/', 'ClubCadre']]) {
      const text = await (await get(url, { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' })).text();
      expect(text).toMatch(/<input type="checkbox" name="updates" value="yes"(?![^>]*checked)/);
      expect(text).toContain(`Keep me updated about ${product}`);
    }
  });
});

describe('holding page with animations off', () => {
  it('never hides content outside an animation (reduced motion turns animations off)', async () => {
    for (const site of ['cadresystems.org', 'clubcadre.com']) {
      const text = await (await worker.fetch(new Request(`https://${site}/`), { CADRESYSTEMS_SITE: 'holding', CLUBCADRE_SITE: 'holding' })).text();
      const css = text.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1].replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '');
      expect(css).not.toMatch(/opacity:0[;}]/);
    }
  });
});

describe('legal pages', () => {
  const FULL = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
  it('serves each site its own Terms and Privacy Policy, holding or full', async () => {
    for (const env of [HOLD, FULL]) {
      const club = await get('https://clubcadre.com/terms', env);
      expect(club.status).toBe(200);
      const ct = await club.text();
      expect(ct).toContain('Terms of Service · ClubCadre');
      expect(ct).toContain('about ClubCadre');
      expect(await (await get('https://clubcadre.com/privacy/', env)).text()).toContain('The early-access form');
      const cs = await (await get('https://cadresystems.org/terms', env)).text();
      expect(cs).toContain('Website Terms of Use');
      expect(await (await get('https://cadresystems.org/privacy', env)).text()).toContain('cadresystems.org (the &quot;Site&quot;)');
    }
  });
  it('links every footer to the site\'s own pages, not cadetcadre.com', async () => {
    for (const env of [HOLD, FULL]) {
      for (const host of ['clubcadre.com', 'cadresystems.org']) {
        const text = await (await get(`https://${host}/`, env)).text();
        expect(text).toContain('href="/privacy"');
        expect(text).toContain('href="/terms"');
        expect(text).not.toContain('cadetcadre.com/privacy');
        expect(text).not.toContain('cadetcadre.com/terms');
      }
    }
  });
  it('keeps ?site=clubcadre in links on preview hosts', async () => {
    const text = await (await get('https://x.workers.dev/?site=clubcadre')).text();
    expect(text).toContain('href="/privacy?site=clubcadre"');
    const legal = await get('https://x.workers.dev/terms?site=clubcadre');
    expect(legal.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await legal.text()).toContain('href="/privacy?site=clubcadre"');
  });
  it('escapes the text and uses the page nonce', async () => {
    const res = await get('https://clubcadre.com/privacy');
    const n = res.headers.get('Content-Security-Policy').match(/'nonce-([^']+)'/)[1];
    const text = await res.text();
    expect(text).toContain(`<style nonce="${n}">`);
    expect(text).not.toMatch(/<script/);
    expect(text).toContain('<table>');
  });
});

describe('fonts', () => {
  it('are served from here, with nothing loaded from Google', async () => {
    for (const u of ['https://cadresystems.org/', 'https://clubcadre.com/', 'https://clubcadre.com/privacy']) {
      const res = await get(u);
      expect(await res.text()).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
      expect(res.headers.get('Content-Security-Policy')).toContain("font-src 'self'");
    }
  });
});

describe.each([['cadresystems.org', CS_FEATURES], ['clubcadre.com', CLUB_FEATURES]])('%s feature pages', (host, features) => {
  const FULL = { CADRESYSTEMS_SITE: 'full', CLUBCADRE_SITE: 'full' };
  it('links every card in the fan to a page that explains it', async () => {
    const home = await (await get(`https://${host}/`, FULL)).text();
    const links = [...home.matchAll(/<a class="fan-card[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toHaveLength(8);
    expect(new Set(links).size).toBe(8);
    for (const [i, path] of links.entries()) {
      const res = await get(`https://${host}${path}`, FULL);
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain(`<h1>${features[i].title}</h1>`);
      expect(text).toContain('How it works');
      expect(text).toContain(`<link rel="canonical" href="https://${host}${path}">`);
      expect(text).not.toContain('undefined');
      if (host === 'clubcadre.com') expect(text).not.toMatch(/chain of command|battalion|cadets/i);
      // Every link to a home page section points at one that is there.
      expect(text).not.toMatch(/href="#/);
      for (const [, id] of text.matchAll(/href="\/#([^"]+)"/g)) expect(home).toContain(`id="${id}"`);
    }
  });
  it('sends unknown features, and any feature while on the holding page, home', async () => {
    expect((await get(`https://${host}/features/nope`, FULL)).headers.get('Location')).toBe(`https://${host}/`);
    expect((await get(`https://${host}/features/${features[0].slug}`, HOLD)).status).toBe(302);
  });
});

it('keeps ?site=clubcadre on feature links on preview hosts', async () => {
  const home = await (await get('https://x.workers.dev/?site=clubcadre')).text();
  expect(home).toContain('href="/features/check-in?site=clubcadre"');
  const text = await (await get('https://x.workers.dev/features/check-in?site=clubcadre')).text();
  expect(text).toContain('href="/?site=clubcadre#signup"');
});
