// Who may touch whose login (/api/admin-update-account), with a fake Supabase.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker from './index.js';

const id = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const SCHOOL = 'a0000000-0000-0000-0000-000000000000';
const STAFF = { user_id: id('01'), role: 's1_adjutant', email: 's1@school.test' };
const CADET = { user_id: id('02'), role: 'cadet', email: 'cadet@school.test' };
// Cadets at this school who are something else elsewhere.
const OUTSIDE = {
  platform_admins: { user_id: id('11'), role: 'cadet', email: 'admin@x.test' },
  network_members: { user_id: id('12'), role: 'cadet', email: 'brigade@x.test' },
  district_members: { user_id: id('13'), role: 'cadet', email: 'district@x.test' },
  school_admins: { user_id: id('14'), role: 'cadet', email: 'principal@x.test' },
};
const PEOPLE = [STAFF, CADET, ...Object.values(OUTSIDE)];
const token = (u, aal) => `x.${btoa(JSON.stringify({ sub: u.user_id, aal })).replace(/=+$/, '')}.y`;
const eq = (url, k) => (url.searchParams.get(k) || '').replace(/^i?(eq|like)\./, '');

let env; let changes; let emails; let needsTwoStep;
beforeEach(() => {
  env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', APP_SECRET: 's', RESEND_API_KEY: 're', APP_URL: 'https://site.test' };
  changes = []; emails = []; needsTwoStep = new Set([STAFF.user_id]);
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = init.method || 'GET';
    const p = url.pathname;
    const one = (row) => Response.json(new Headers(init.headers).get('Accept')?.includes('pgrst.object') ? row : (row ? [row] : []));
    if (url.hostname === 'api.resend.com') { emails.push(JSON.parse(init.body)); return Response.json({ id: 'e' }); }
    if (p.endsWith('/jwks.json')) return Response.json({ keys: [] });
    if (p === '/auth/v1/user') {
      const t = new Headers(init.headers).get('Authorization').slice(7);
      const u = PEOPLE.find((x) => token(x, 'aal1') === t || token(x, 'aal2') === t);
      return u ? Response.json({ id: u.user_id, email: u.email }) : Response.json({ msg: 'bad' }, { status: 401 });
    }
    if (p.startsWith('/auth/v1/admin/')) {
      if (method !== 'GET') changes.push(`${method} ${p}`);
      return Response.json(p.endsWith('/factors') ? [{ id: id('99'), factor_type: 'totp' }] : { id: id('02') });
    }
    if (p === '/rest/v1/rpc/two_step_required_of') return Response.json(needsTwoStep.has(JSON.parse(init.body).p_user));
    if (p === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
    if (p === '/rest/v1/organizations') return one({ id: id('50') });
    if (p === '/rest/v1/rpc/permissions_of') return Response.json(['administrator']);
    if (p === '/rest/v1/profiles') {
      if (method !== 'GET') { changes.push(`${method} profiles`); return new Response(null, { status: 204 }); }
      const u = PEOPLE.find((x) => (url.searchParams.has('user_id') ? x.user_id === eq(url, 'user_id') : x.email === eq(url, 'email').toLowerCase()));
      return one(u ? { ...u, school_id: SCHOOL, approved: true, suspended: false, full_name: u.email } : null);
    }
    const table = p.replace('/rest/v1/', '');
    if (OUTSIDE[table]) return one(eq(url, 'user_id') === OUTSIDE[table].user_id ? { user_id: eq(url, 'user_id') } : null);
    return one(null);
  });
});

const act = async (who, body, aal = 'aal2') => {
  const res = await worker.fetch(new Request('https://site.test/api/admin-update-account', {
    method: 'POST', headers: { Authorization: `Bearer ${token(who, aal)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), env, { waitUntil() {} });
  return { status: res.status, ...(await res.json()) };
};

describe('account takeover', () => {
  it('lets school staff manage a cadet', async () => {
    expect((await act(STAFF, { type: 'update-email', targetUid: CADET.user_id, newEmail: 'new@school.test' })).status).toBe(200);
    expect(changes.length).toBeGreaterThan(0);
  });

  for (const table of Object.keys(OUTSIDE)) {
    it(`stops school staff from taking over someone in ${table}`, async () => {
      const targetUid = OUTSIDE[table].user_id;
      for (const body of [{ type: 'update-email', newEmail: 'mine@evil.test' }, { type: 'reset-mfa' }, { type: 'suspend-account', suspend: true }, { type: 'delete-account' }]) {
        expect((await act(STAFF, { ...body, targetUid })).status, body.type).toBe(403);
      }
      expect(changes).toEqual([]);
    });
  }

  it('never confirms your own new address without a link', async () => {
    const res = await act(CADET, { type: 'update-email', targetUid: CADET.user_id, newEmail: 'someone.else@x.test' });
    expect(res.status).toBe(400);
    expect(changes).toEqual([]);
  });

  it('needs the second step before turning two-step off', async () => {
    needsTwoStep.add(CADET.user_id); // turned it on themselves
    for (const type of ['reset-mfa', 'delete-account']) {
      expect((await act(CADET, { type, targetUid: CADET.user_id }, 'aal1')).status, type).toBe(403);
    }
    expect(changes).toEqual([]);
  });

  it('sends uniform emails only to accounts at the school', async () => {
    const send = (toEmail) => act(STAFF, { type: 'notify-uniform-issued', targetUid: STAFF.user_id, toEmail, cadetName: 'Pat', item: 'Beret' });
    expect((await send('stranger@x.test')).status).toBe(403);
    expect(emails).toEqual([]);
    expect((await send('Cadet@school.test')).status).toBe(200);
    expect(emails).toHaveLength(1);
  });
});
