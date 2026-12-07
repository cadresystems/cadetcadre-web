import { describe, it, expect } from 'vitest';
import worker from '../index.js';
import { securityTxt, SECURITY_EXPIRES } from './securityTxt.js';

const env = { ASSETS: { fetch: () => new Response('spa') } };
const get = (url, init) => worker.fetch(new Request(url, init), env, { waitUntil() {} });

describe('security.txt', () => {
  it('serves the RFC 9116 fields on every domain, with that domain as Canonical', async () => {
    for (const host of ['cadetcadre.com', 'pbhs.cadetcadre.com', 'clubcadre.com', 'cadresystems.org']) {
      const res = await get(`https://${host}/.well-known/security.txt`);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
      const body = await res.text();
      expect(body).toContain('Contact: mailto:security@cadetcadre.com\n');
      expect(body).toContain(`Expires: ${SECURITY_EXPIRES}\n`);
      expect(body).toContain('Policy: https://cadetcadre.com/security\n');
      expect(body).toContain('Preferred-Languages: en\n');
      expect(body).toContain(`Canonical: https://${host}/.well-known/security.txt\n`);
    }
  });

  it('leaves Canonical off hosts that are not ours (workers.dev, local)', () => {
    expect(securityTxt('cadetcadre-web.example.workers.dev')).not.toContain('Canonical');
    expect(securityTxt('evilcadetcadre.com')).not.toContain('Canonical');
  });

  it('keeps Expires in the future and under ~1 year after launch', () => {
    const exp = Date.parse(SECURITY_EXPIRES);
    expect(exp).toBeGreaterThan(Date.parse('2027-01-01T00:00:00Z'));
    expect(exp - Date.parse('2027-01-01T00:00:00Z')).toBeLessThanOrEqual(366 * 864e5);
  });

  it('redirects /security.txt and answers HEAD without a body', async () => {
    const r = await get('https://clubcadre.com/security.txt');
    expect(r.status).toBe(301);
    expect(r.headers.get('Location')).toBe('https://clubcadre.com/.well-known/security.txt');
    const h = await get('https://cadetcadre.com/.well-known/security.txt', { method: 'HEAD' });
    expect(h.status).toBe(200);
    expect(await h.text()).toBe('');
    const p = await get('https://cadetcadre.com/.well-known/security.txt', { method: 'POST' });
    expect(p.status).toBe(405);
  });

  it('passes other paths through to the site', async () => {
    expect(await (await get('https://cadetcadre.com/security')).text()).toBe('spa');
  });
});
