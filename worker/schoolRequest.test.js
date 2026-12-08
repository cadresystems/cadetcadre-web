// The password-free "Request your school" endpoint (/api/school-request) with
// a fake Supabase: a visitor starts a request, saves answers one at a time,
// and sends it; nobody else can change it.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker from './index.js';
import { cleanFields, missingForSubmit } from './api/school-request.js';

let env;
let leads;
beforeEach(() => {
  leads = new Map();
  env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', ASSETS: { fetch: async () => new Response('asset') } };
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = init.method || 'GET';
    if (url.pathname === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
    if (url.pathname === '/rest/v1/school_leads') {
      const id = (url.searchParams.get('id') || '').replace('eq.', '');
      if (method === 'POST') {
        const row = { id: crypto.randomUUID(), status: 'draft', ...JSON.parse(init.body) };
        leads.set(row.id, row);
        return Response.json({ id: row.id }, { status: 201 });
      }
      if (method === 'PATCH') {
        const row = leads.get(id);
        const want = (url.searchParams.get('status') || '').replace('eq.', '');
        if (row && (!want || row.status === want)) Object.assign(row, JSON.parse(init.body));
        return new Response(null, { status: 204 });
      }
      return Response.json(leads.get(id) || null);
    }
    if (url.pathname.endsWith('/jwks.json')) return Response.json({ keys: [] });
    if (url.pathname === '/auth/v1/user') return Response.json({ msg: 'bad' }, { status: 401 });
    throw new Error(`unexpected fetch ${method} ${url}`);
  });
});

const api = (body, headers = {}) => worker.fetch(new Request('https://site.test/api/school-request', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
}), env, { waitUntil() {} });

describe('school request', () => {
  it('cleans fields and lists what is missing', () => {
    expect(cleanFields({ branch: 'space' }).error).toBeTruthy();
    expect(cleanFields({ email: 'nope' }).error).toBeTruthy();
    expect(cleanFields({ email: ' Pat@School.EDU ', city: '  Lake  Worth ', password: 'x' }).row)
      .toEqual({ email: 'pat@school.edu', city: 'Lake Worth' });
    expect(missingForSubmit({ branch: 'army' })).toMatch(/school/);
  });

  it('saves answers one at a time without a password, then sends the request', async () => {
    const start = await api({ action: 'save', step: 'program', fields: { branch: 'navy' } });
    expect(start.status).toBe(200);
    const { id, token } = await start.json();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(leads.get(id).token_hash).not.toBe(token); // only the hash is stored
    expect(leads.get(id).branch).toBe('navy');

    expect((await api({ action: 'save', id, token: 'f'.repeat(64), fields: { city: 'X' } })).status).toBe(404);

    await api({ action: 'save', id, token, step: 'school', fields: { school_name: 'Lincoln High School', city: 'Springfield', state: 'IL' } });
    expect(leads.get(id).last_step).toBe('school');
    expect((await api({ action: 'submit', id, token, agree: true })).status).toBe(400); // no name or email yet

    await api({ action: 'save', id, token, step: 'you', fields: { first_name: 'Pat', last_name: 'Smith', title: 'SNSI' } });
    await api({ action: 'save', id, token, step: 'email', fields: { email: 'pat@lincoln.edu' } });
    expect((await api({ action: 'submit', id, token })).status).toBe(400); // must agree to the terms
    const sent = await api({ action: 'submit', id, token, agree: true, fields: { message: 'Hi' } });
    expect(sent.status).toBe(200);
    expect(leads.get(id)).toMatchObject({ status: 'submitted', message: 'Hi' });

    const late = await api({ action: 'save', id, token, fields: { city: 'Elsewhere' } });
    expect(late.status).toBe(409);
    expect(leads.get(id).city).toBe('Springfield');
  });

  it('keeps review and invite links behind their checks', async () => {
    const { id } = await (await api({ action: 'save', fields: { branch: 'army' } })).json();
    expect((await api({ action: 'approve', id, slug: 'lincoln' })).status).toBe(401);
    expect((await api({ action: 'accept', id, token: 'x' })).status).toBe(404); // not approved, no invite
    expect((await api({ action: 'nope' })).status).toBe(400);
  });
});
