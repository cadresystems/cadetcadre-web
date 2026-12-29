// End-to-end checks of the Worker router with a fake R2 bucket and a fake
// Supabase (fetch is stubbed): auth, uploads, file serving and deletes.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import worker from './index.js';
import { cleanPath, sniffMatches } from './lib/files.js';

// A real key pair, so verifyAccessToken's primary path (JWKS verification)
// runs end to end, the same as it does against a real Supabase project —
// including the 'aal' claim, which only that path carries (see auth.js).
const { privateKey, publicKey } = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), alg: 'RS256', use: 'sig', kid: 'test' };
const signToken = (sub, aal = 'aal2') => new SignJWT({ email: 'x@example.com', aal })
  .setProtectedHeader({ alg: 'RS256', kid: 'test' })
  .setIssuer('https://proj.supabase.co/auth/v1').setAudience('authenticated')
  .setSubject(sub).setExpirationTime('1h').sign(privateKey);

const SCHOOL = 'a0000000-0000-0000-0000-000000000000';
const USERS = {
  'tok-cadet': { id: '00000000-0000-0000-0000-0000000000a1', role: 'cadet', approved: true },
  'tok-staff': { id: '00000000-0000-0000-0000-0000000000a2', role: 's1_adjutant', approved: true },
  'tok-pending': { id: '00000000-0000-0000-0000-0000000000a3', role: 'cadet', approved: false },
  // A CadetCadre admin with no school profile (platform_admins only).
  'tok-platform': { id: '00000000-0000-0000-0000-0000000000a4', noProfile: true },
};
const OTHER_SCHOOL = 'b0000000-0000-0000-0000-000000000000';
// Real signed JWTs (see signToken above), so staff tokens carry a verified
// 'aal2' claim, same as a real two-step sign-in. tok-staff-aal1 is the same
// account before its second step (still needs to exist for any test of that).
const TOKENS = {};
for (const [name, u] of Object.entries(USERS)) TOKENS[name] = await signToken(u.id);
TOKENS['tok-staff-aal1'] = await signToken(USERS['tok-staff'].id, 'aal1');
USERS['tok-staff-aal1'] = USERS['tok-staff'];
TOKENS['tok-cadet-aal1'] = await signToken(USERS['tok-cadet'].id, 'aal1');
// Accounts that need two-step (app.two_step_required_of): staff here.
const NEEDS_TWO_STEP = new Set([USERS['tok-staff'].id]);

function fakeBucket() {
  const store = new Map();
  return {
    store,
    async put(key, bytes, opts) { store.set(key, { bytes: new Uint8Array(bytes), ...opts }); },
    async delete(key) { store.delete(key); },
    async get(key) {
      const o = store.get(key);
      if (!o) return null;
      return {
        body: new Blob([o.bytes]).stream(), size: o.bytes.length, httpEtag: '"e"', customMetadata: o.customMetadata,
        writeHttpMetadata(h) { h.set('Content-Type', o.httpMetadata.contentType); },
      };
    },
  };
}

let env;
beforeEach(() => {
  env = {
    SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', APP_SECRET: 'secret',
    FILES: fakeBucket(), ASSETS: { fetch: async () => new Response('asset') },
  };
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.pathname.endsWith('/jwks.json')) return Response.json({ keys: [jwk] });
    if (url.pathname === '/auth/v1/user') {
      // Only reached for a token that fails JWKS verification (none here).
      return Response.json({ msg: 'bad' }, { status: 401 });
    }
    if (url.pathname === '/rest/v1/profiles') {
      const id = (url.searchParams.get('user_id') || '').replace('eq.', '');
      const u = Object.values(USERS).find((x) => x.id === id && !x.noProfile);
      return Response.json(u ? { user_id: u.id, school_id: SCHOOL, role: u.role, approved: u.approved, suspended: false } : null);
    }
    if (url.pathname === '/rest/v1/platform_admins') {
      const id = (url.searchParams.get('user_id') || '').replace('eq.', '');
      return Response.json(id === USERS['tok-platform'].id ? { user_id: id } : null);
    }
    if (url.pathname === '/rest/v1/schools') {
      const id = (url.searchParams.get('id') || '').replace('eq.', '');
      return Response.json([SCHOOL, OTHER_SCHOOL].includes(id) ? { id } : null);
    }
    if (url.pathname === '/rest/v1/rpc/two_step_required_of') {
      return Response.json(NEEDS_TWO_STEP.has(JSON.parse(init.body).p_user));
    }
    // Real tokens, signed above, never need the admin fallback below it.
    if (url.pathname === '/rest/v1/rpc/take_private_file_ticket') {
      const { p_token } = JSON.parse(init.body);
      const row = env.tickets?.[p_token];
      if (env.tickets) delete env.tickets[p_token];
      return Response.json(row ? [row] : []);
    }
    if (url.pathname === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
    if (url.pathname === '/rest/v1/contact_messages' && init.method === 'POST') {
      env.contactRows = [...(env.contactRows || []), JSON.parse(init.body)];
      return new Response(null, { status: 201 });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});

// A real 1x1 picture: uploads are taken apart and rebuilt.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}';
const PDF = new TextEncoder().encode('%PDF-1.7 test');
const call = (path, init) => worker.fetch(new Request(`https://site.test${path}`, init), env, { waitUntil() {} });
const put = (path, body, type, token = 'tok-cadet') => call(`/api/upload?path=${encodeURIComponent(path)}`, {
  method: 'PUT', body, headers: { Authorization: `Bearer ${TOKENS[token] || token}`, 'Content-Type': type },
});

describe('worker', () => {
  it('serves the site for non-API paths and 404s unknown API routes', async () => {
    expect(await (await call('/admin/roster')).text()).toBe('asset');
    expect((await call('/api/nope')).status).toBe(404);
  });

  it('requires sign-in and approval to upload', async () => {
    expect((await put('s2-inspections/1_a.png', PNG, 'image/png', 'bad')).status).toBe(401);
    expect((await put('s2-inspections/1_a.png', PNG, 'image/png', 'tok-pending')).status).toBe(403);
  });

  it('refuses accounts that need two-step until the session passed it', async () => {
    const res = await put(`${SCHOOL}/x/a.png`, PNG, 'image/png', 'tok-staff-aal1');
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Two-step verification setup required');
    // A plain cadet doesn't need it, so a password-only session still works.
    expect((await put(`${SCHOOL}/x/b.png`, PNG, 'image/png', 'tok-cadet-aal1')).status).not.toBe(403);
  });

  it('lets a CadetCadre admin upload for a school with ?school=', async () => {
    const forSchool = (school, token) => call(
      `/api/upload?path=${encodeURIComponent('media/branding/logo.png')}&school=${school}`,
      { method: 'PUT', body: PNG, headers: { Authorization: `Bearer ${TOKENS[token]}`, 'Content-Type': 'image/png' } },
    );
    const ok = await forSchool(OTHER_SCHOOL, 'tok-platform');
    expect(ok.status).toBe(200);
    expect([...env.FILES.store.keys()][0]).toMatch(new RegExp(`^${OTHER_SCHOOL}/media/branding/${UUID}\\.png$`));
    expect((await forSchool('c0000000-0000-0000-0000-000000000000', 'tok-platform')).status).toBe(404);
    // Anyone else can't pick the school, and an admin without ?school= has no school.
    expect((await forSchool(OTHER_SCHOOL, 'tok-cadet')).status).toBe(403);
    expect((await put('media/branding/logo.png', PNG, 'image/png', 'tok-platform')).status).toBe(403);
  });

  it('checks folder, type and contents', async () => {
    expect((await put('../x/a.png', PNG, 'image/png')).status).toBe(400);
    expect((await put('secret/a.png', PNG, 'image/png')).status).toBe(400);
    expect((await put('s2-inspections/a.pdf', PDF, 'application/pdf')).status).toBe(415);
    expect((await put('s2-inspections/a.png', PDF, 'image/png')).status).toBe(415);
    expect((await put('media/x/a.pdf', PDF, 'application/pdf')).status).toBe(403); // PDFs in media need 45+
  });

  it('stores under the school, serves with the signature, and limits deletes', async () => {
    const res = await put('form-submissions/evt/sub_1.png', PNG, 'image/png');
    expect(res.status).toBe(200);
    const body = await res.json();
    // The page's folders, the Worker's own random name.
    expect(body.storagePath).toMatch(new RegExp(`^form-submissions/evt/${UUID}\\.png$`));
    expect(env.FILES.store.has(`${SCHOOL}/${body.storagePath}`)).toBe(true);

    const u = new URL(body.url);
    const got = await call(u.pathname + u.search);
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('image/png');
    expect(got.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect((await call(u.pathname)).status).toBe(404); // private folder needs ?t=

    const del = (token) => call('/api/storage-delete', {
      method: 'POST', headers: { Authorization: `Bearer ${TOKENS[token] || token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ storagePath: body.storagePath }),
    });
    expect((await del('tok-cadet')).status).toBe(403); // staff (70+) only
    expect((await del('tok-staff-aal1')).status).toBe(403); // not two-step verified yet
    expect((await del('tok-staff')).status).toBe(200);
    expect(env.FILES.store.size).toBe(0);
  });

  it('never overwrites: the same name twice makes two files', async () => {
    await put('media/x/a.png', PNG, 'image/png');
    await put('media/x/a.png', PNG, 'image/png');
    expect(env.FILES.store.size).toBe(2);
  });

  it('refuses .php and .jsp, and code dressed up as a picture', async () => {
    expect((await put('media/x/shell.php', PNG, 'image/png')).status).toBe(415);
    expect((await put('media/x/shell.jsp', PNG, 'image/png')).status).toBe(415);
    expect((await put('media/x/shell.php.png', PNG, 'image/png')).status).toBe(415);
    const named = await call('/api/upload?path=media/x/a.png', { method: 'PUT', body: PNG,
      headers: { Authorization: `Bearer ${TOKENS['tok-cadet']}`, 'Content-Type': 'image/png', 'X-File-Name': 'shell.php' } });
    expect(named.status).toBe(415);
    const php = new TextEncoder().encode('<?php system($_GET["c"]); ?>');
    expect((await put('media/x/a.png', new Uint8Array([...PNG.slice(0, 8), ...php]), 'image/png')).status).toBe(415);
    expect(env.FILES.store.size).toBe(0);
    // Glued on the end of a real picture: the picture is kept, the code isn't.
    expect((await put('media/x/a.png', new Uint8Array([...PNG, ...php]), 'image/png')).status).toBe(200);
    expect([...env.FILES.store.values()][0].bytes).toEqual(PNG);
  });

  it('stops a flood from one address before it reaches the database', async () => {
    let left = 2;
    const keys = [];
    env.API_LIMITER = { limit: async ({ key }) => { keys.push(key); return { success: left-- > 0 }; } };
    const hit = () => call('/api/push-key', { headers: { 'CF-Connecting-IP': '203.0.113.9' } });
    expect((await hit()).status).not.toBe(429);
    expect((await hit()).status).not.toBe(429);
    const res = await hit();
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(keys[0]).toBe('203.0.113.9:push-key');
    // A broken counter never locks people out.
    env.API_LIMITER = { limit: async () => { throw new Error('down'); } };
    expect((await hit()).status).not.toBe(429);
  });

  it('serves public documents without a signature', async () => {
    const body = await (await put('documents/newsletters/1_n.pdf', PDF, 'application/pdf')).json();
    const res = await call(new URL(body.url).pathname + '?download=1');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment/);
  });

  it('redirects old document download links to the file', async () => {
    const res = await call(`/api/cloudinary-sign?download=1&url=${encodeURIComponent('https://site.test/files/a/documents/x.pdf')}`);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/files/a/documents/x.pdf?download=1');
  });
});

describe('file helpers', () => {
  it('cleans paths', () => {
    expect(cleanPath('documents/news/1_a b.pdf')).toBe('documents/news/1_a b.pdf');
    expect(cleanPath('documents/x/<script>.pdf')).toBe('documents/x/_script_.pdf');
    expect(cleanPath('documents')).toBe(null);
    expect(cleanPath('/etc/passwd')).toBe(null);
  });
  it('sniffs types', () => {
    expect(sniffMatches(PNG.buffer, 'image/png')).toBe(true);
    expect(sniffMatches(PDF.buffer, 'image/png')).toBe(false);
  });

  it('stores contact messages and checks them first', async () => {
    const send = (b) => call('/api/contact', { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'application/json' } });
    expect((await send({ name: '', email: 'a@b.co', message: 'Hello there' })).status).toBe(400);
    expect((await send({ name: 'Pat', email: 'nope', message: 'Hello there' })).status).toBe(400);
    expect((await send({ name: 'Pat', email: 'a@b.co', message: 'hi' })).status).toBe(400);
    expect((await send({ name: 'Bot', email: 'a@b.co', message: 'Buy now!!', website: 'x' })).status).toBe(200);
    expect(env.contactRows).toBeUndefined(); // honeypot stored nothing
    const res = await send({ name: 'Pat', email: 'Pat@B.co', topic: 'pricing', message: 'How much for 3 schools?' });
    expect(res.status).toBe(200);
    expect(env.contactRows).toHaveLength(1);
    expect(env.contactRows[0]).toMatchObject({ name: 'Pat', email: 'pat@b.co', topic: 'pricing' });
    expect((await call('/api/contact')).status).toBe(405);
  });

  it('stores private files under the uploader and opens them only with a one-time ticket', async () => {
    const up = (kind, body, type, token = 'tok-cadet') => call(`/api/private-file?kind=${kind}`, {
      method: 'PUT', body, headers: { Authorization: `Bearer ${TOKENS[token] || token}`, 'Content-Type': type, 'X-File-Name': 'My%20DD3200.pdf' },
    });
    expect((await up('dd3200', PDF, 'application/pdf', 'bad')).status).toBe(401);
    expect((await up('secret', PDF, 'application/pdf')).status).toBe(400);
    expect((await up('dd3200', PNG, 'application/pdf')).status).toBe(415);
    // District documents are PDF only.
    const img = await up('district_doc', PNG, 'image/png');
    expect(img.status).toBe(415);
    expect((await img.json()).error).toBe('Upload a PDF.');
    expect((await up('district_doc', PDF, 'application/pdf')).status).toBe(200);
    const res = await up('dd3200', PDF, 'application/pdf');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.fileKey).toMatch(new RegExp(`^private/${USERS['tok-cadet'].id}/dd3200/[0-9a-f-]{36}\\.pdf$`));
    expect(body.fileName).toBe('My DD3200.pdf');
    expect(env.FILES.store.has(body.fileKey)).toBe(true);

    // Never through /files/, signed or not.
    expect((await call(`/files/${body.fileKey}`)).status).toBe(404);

    const ticket = 'a'.repeat(64);
    env.tickets = { [ticket]: { file_key: body.fileKey, file_name: 'My DD3200.pdf' } };
    const got = await call(`/api/private-file?t=${ticket}`);
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('application/pdf');
    expect(got.headers.get('Cache-Control')).toBe('private, no-store');
    expect(got.headers.get('Content-Disposition')).toContain('inline');
    expect((await call(`/api/private-file?t=${ticket}`)).status).toBe(404); // used up
    expect((await call('/api/private-file?t=nope')).status).toBe(404);
  });
});

describe('deleting an account', () => {
  const JANE = '00000000-0000-0000-0000-0000000000b1';
  const store = () => env.FILES.store;
  let rpcs, back;
  const act = (body, token) => call('/api/admin-update-account', {
    method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${TOKENS[token]}`, 'Content-Type': 'application/json' },
  });
  beforeEach(() => {
    rpcs = []; back = [];
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (input, init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.pathname === '/rest/v1/rpc/erase_person') {
        rpcs.push(JSON.parse(init.body));
        return Response.json({ found: true, schoolId: SCHOOL, rosterIds: ['r1'], nameShared: false,
          files: [`${SCHOOL}/media/photos/jane%20d.png`, `${OTHER_SCHOOL}/media/x.png`] });
      }
      if (url.pathname === '/rest/v1/organizations') return Response.json({ id: 'c0000000-0000-0000-0000-000000000000' });
      if (url.pathname === '/rest/v1/rpc/permissions_of') return Response.json([]);
      if (url.pathname === '/rest/v1/rpc/erased_still_present') return Response.json(back);
      if (url.pathname === '/rest/v1/deletion_requests') return Response.json([]);
      if (url.pathname === '/rest/v1/profiles' && url.searchParams.get('user_id') === `eq.${JANE}`) {
        return Response.json({ user_id: JANE, school_id: SCHOOL, role: 'cadet', approved: true, email: 'jane@example.com' });
      }
      return base(input, init);
    });
    env.FILES.list = async ({ prefix }) => ({ objects: [...store().keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false });
    env.FILES.delete = async (k) => { for (const x of [k].flat()) store().delete(x); };
    const base_put = env.FILES.put;
    env.FILES.put = (k, v, o) => base_put(k, typeof v === 'string' ? new TextEncoder().encode(v) : v, o);
    for (const k of [`${SCHOOL}/media/photos/jane d.png`, `private/${JANE}/cert/a.pdf`, `${SCHOOL}/cadet-documents/${JANE}/b.pdf`,
      `${OTHER_SCHOOL}/media/x.png`, `private/${USERS['tok-cadet'].id}/cert/c.pdf`]) store().set(k, { bytes: PNG, httpMetadata: { contentType: 'image/png' } });
  });

  it('erases the data, then only that person\'s files, and notes the ids', async () => {
    const res = await act({ type: 'delete-account', targetUid: JANE, eraseRecords: true }, 'tok-platform');
    expect(res.status).toBe(200);
    expect(rpcs[0]).toMatchObject({ p_user: JANE, p_records: true, p_by: USERS['tok-platform'].id });
    expect([...store().keys()].sort()).toEqual([`${OTHER_SCHOOL}/media/x.png`, 'erasure-check.json', `erasures/${JANE}.json`, `private/${USERS['tok-cadet'].id}/cert/c.pdf`].sort());
    const note = new TextDecoder().decode(store().get(`erasures/${JANE}.json`).bytes);
    expect(JSON.parse(note)).toMatchObject({ userId: JANE, records: true, rosterIds: ['r1'], pending: false });
    expect(note).not.toMatch(/jane/i);
    expect((await call(`/files/erasures/${JANE}.json`)).status).toBe(404);
  });

  it('says so when files could not be deleted, and the daily job finishes them', async () => {
    const del = env.FILES.delete;
    env.FILES.delete = async () => { throw new Error('R2 down'); };
    const res = await act({ type: 'delete-account', targetUid: JANE }, 'tok-platform');
    expect(await res.json()).toMatchObject({ success: true, filesPending: true });
    env.FILES.delete = del;
    const { finishPendingErasures } = await import('./lib/erase.js');
    expect(await finishPendingErasures(env)).toEqual({ finished: 1 });
    expect(store().has(`private/${JANE}/cert/a.pdf`)).toBe(false);
  });

  it('deletes nothing when file storage is down', async () => {
    env.FILES.put = async () => { throw new Error('R2 down'); };
    expect((await act({ type: 'delete-account', targetUid: JANE }, 'tok-platform')).status).toBeGreaterThanOrEqual(500);
    expect(rpcs).toEqual([]);
  });

  it('cadets cannot delete others, or the school\'s records about themselves', async () => {
    expect((await act({ type: 'delete-account', targetUid: USERS['tok-cadet'].id, eraseRecords: true }, 'tok-cadet')).status).toBe(403);
    expect((await act({ type: 'delete-account', targetUid: JANE }, 'tok-cadet')).status).toBe(403);
    expect(rpcs).toEqual([]);
  });

  it('repeats past deletions after a restore, for CadetCadre admins only', async () => {
    await act({ type: 'delete-account', targetUid: JANE }, 'tok-platform');
    const replay = (t) => act({ type: 'replay-erasures', targetUid: USERS[t].id }, t);
    expect((await replay('tok-cadet')).status).toBe(403);
    expect(await (await replay('tok-platform')).json()).toMatchObject({ checked: 1, erased: 0 });
    back = [JANE];
    expect(await (await replay('tok-platform')).json()).toMatchObject({ checked: 1, erased: 1, failed: 0 });
  });
});
