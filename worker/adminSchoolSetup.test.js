// Admin-side school setup on /api/school-request, with a fake Supabase and
// Resend: set up a school with no request, accept a request with edits, send
// the school the filled-in form ("Let them set it up"), and email a school.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker from './index.js';
import { missingForApprove } from './api/school-request.js';

// Not signed with the project's keys, so the Worker asks Supabase Auth
// (the /auth/v1/user stub below); its claims say two-step was passed.
const ADMIN_TOKEN = `x.${btoa(JSON.stringify({ aal: 'aal2' })).replace(/=+$/, '')}.y`;
const ADMIN = { id: '11111111-1111-4111-8111-111111111111', email: 'admin@cadresystems.org' };
let env;
let leads;
let messages;
let emails;
let approved;
let resendFails;
let placed;
const DISTRICT = 'dddddddd-0000-4000-8000-000000000001';
const REGIMENT = 'eeeeeeee-0000-4000-8000-000000000001';
const NAVY_AREA = 'eeeeeeee-0000-4000-8000-000000000002';
const ALL_BRANCH = 'eeeeeeee-0000-4000-8000-000000000003';
const NETWORKS = {
  [ALL_BRANCH]: { id: ALL_BRANCH, kind: 'jrotc_command', branch: null, status: 'active' },
  [REGIMENT]: { id: REGIMENT, kind: 'jrotc_command', branch: 'army', status: 'active' },
  [NAVY_AREA]: { id: NAVY_AREA, kind: 'jrotc_command', branch: 'navy', status: 'active' },
};

const idOf = (url) => (url.searchParams.get('id') || '').replace('eq.', '');

beforeEach(() => {
  leads = new Map();
  messages = [];
  emails = [];
  approved = [];
  resendFails = false;
  placed = [];
  env = {
    SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', RESEND_API_KEY: 're_test',
    APP_URL: 'https://cadetcadre.com', ADMIN_NOTIFY_EMAIL: 'arthuro.cadresystems@gmail.com',
    ASSETS: { fetch: async () => new Response('asset') },
  };
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.hostname === 'api.resend.com') {
      if (resendFails) return new Response('nope', { status: 500 });
      emails.push(body);
      return Response.json({ id: 'em_1' });
    }
    if (url.pathname === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
    if (url.pathname.endsWith('/jwks.json')) return Response.json({ keys: [] });
    if (url.pathname === '/auth/v1/user') {
      const ok = (init.headers?.Authorization || init.headers?.authorization || new Headers(init.headers).get('Authorization')) === `Bearer ${ADMIN_TOKEN}`;
      return ok ? Response.json({ id: ADMIN.id, email: ADMIN.email }) : Response.json({ msg: 'bad' }, { status: 401 });
    }
    if (url.pathname === '/rest/v1/profiles') return Response.json(null);
    if (url.pathname === '/rest/v1/platform_admins') return Response.json({ user_id: ADMIN.id });
    if (url.pathname === '/rest/v1/rpc/school_slug_available') return Response.json(body.p_slug !== 'taken');
    if (url.pathname === '/rest/v1/rpc/school_lead_user') return Response.json(null);
    if (url.pathname === '/auth/v1/admin/users') return Response.json({ id: 'u-1', email: body.email });
    if (url.pathname === '/rest/v1/rpc/approve_school_lead') {
      const l = leads.get(body.p_lead);
      if (l.status !== 'submitted') return Response.json({ message: 'that request is not waiting for review' }, { status: 400 });
      Object.assign(l, { status: 'approved', school_id: 's-1', user_id: body.p_user });
      approved.push(body);
      return Response.json('s-1');
    }
    if (url.pathname === '/rest/v1/districts') return Response.json(idOf(url) === DISTRICT ? { id: DISTRICT } : null);
    if (url.pathname === '/rest/v1/networks') return Response.json(NETWORKS[idOf(url)] || null);
    if (url.pathname === '/rest/v1/rpc/place_school') { placed.push(body); return new Response(null, { status: 204 }); }
    if (url.pathname === '/rest/v1/school_lead_messages') {
      const row = { id: crypto.randomUUID(), sent_at: new Date().toISOString(), ...body };
      messages.push(row);
      return Response.json(row, { status: 201 });
    }
    if (url.pathname === '/rest/v1/school_leads') {
      if (method === 'POST') {
        const row = { id: crypto.randomUUID(), status: 'draft', ...body };
        leads.set(row.id, row);
        return Response.json(row, { status: 201 });
      }
      if (method === 'PATCH') {
        const row = leads.get(idOf(url));
        const want = (url.searchParams.get('status') || '').replace('eq.', '');
        if (row && (!want || row.status === want)) Object.assign(row, body);
        return new Response(null, { status: 204 });
      }
      return Response.json(leads.get(idOf(url)) || null);
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  });
});

const api = (body, admin = true) => worker.fetch(new Request('https://site.test/api/school-request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(admin ? { Authorization: `Bearer ${ADMIN_TOKEN}` } : {}) },
  body: JSON.stringify(body),
}), env, { waitUntil() {} });

const SCHOOL = {
  branch: 'army', school_name: 'Lincoln High School', city: 'Springfield', state: 'IL',
  first_name: 'Pat', last_name: 'Smith', title: 'SAI', email: 'pat@lincoln.edu',
};

function submittedLead(extra = {}) {
  const id = crypto.randomUUID();
  leads.set(id, { id, status: 'submitted', source: 'form', token_hash: 'x', submitted_at: '2026-12-19T00:00:00Z', ...SCHOOL, ...extra });
  return id;
}

describe('admin school setup', () => {
  it('lists what the admin must fill in', () => {
    expect(missingForApprove({})).toMatch(/program/);
    expect(missingForApprove({ ...SCHOOL, title: null, city: null })).toBe('');
    expect(missingForApprove({ ...SCHOOL, email: 'nope' })).toMatch(/email/);
  });

  it('keeps every admin action behind sign-in', async () => {
    for (const action of ['approve', 'send_setup', 'reply', 'log_reply']) {
      expect((await api({ action, fields: SCHOOL, slug: 'lincoln', body: 'Hi' }, false)).status).toBe(401);
    }
    expect(leads.size).toBe(0);
    expect(emails).toHaveLength(0);
  });

  it('sets up a school that never sent a request', async () => {
    const res = await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln', note: 'Met at the ball' });
    expect(res.status).toBe(200);
    const data = await res.json();
    const lead = leads.get(data.id);
    expect(lead).toMatchObject({ source: 'admin', created_by: ADMIN.id, status: 'approved', school_name: 'Lincoln High School' });
    expect(approved[0]).toMatchObject({ p_slug: 'lincoln', p_reviewer: ADMIN.id, p_note: 'Met at the ball' });
    expect(emails[0].to).toEqual(['pat@lincoln.edu']);
    expect(emails[0].subject).toMatch(/approved/);
    expect(data.link).toMatch(/\/request\/accept\?id=/);
  });

  it('refuses a new school with missing answers or a taken address', async () => {
    expect((await api({ action: 'approve', fields: { ...SCHOOL, email: '' }, slug: 'lincoln' })).status).toBe(400);
    expect((await api({ action: 'approve', fields: SCHOOL, slug: 'taken' })).status).toBe(400);
    expect(leads.size).toBe(0);
  });

  it('accepts a request with the admin\'s edits, and from an unfinished one', async () => {
    const id = submittedLead();
    const res = await api({ action: 'approve', id, fields: { ...SCHOOL, school_name: 'Lincoln HS JROTC', cadet_range: '50_100' }, slug: 'lincoln' });
    expect(res.status).toBe(200);
    expect(leads.get(id)).toMatchObject({ status: 'approved', school_name: 'Lincoln HS JROTC', cadet_range: '50_100' });
    expect((await api({ action: 'approve', id, fields: SCHOOL, slug: 'lincoln2' })).status).toBe(409);

    const draft = submittedLead({ status: 'draft', submitted_at: null, last_name: null });
    expect((await api({ action: 'approve', id: draft, slug: 'lincoln3' })).status).toBe(400); // no last name yet
    expect((await api({ action: 'approve', id: draft, fields: { last_name: 'Smith' }, slug: 'lincoln3' })).status).toBe(200);
    expect(leads.get(draft)).toMatchObject({ status: 'approved', last_name: 'Smith' });
    expect(leads.get(draft).submitted_at).toBeTruthy();
  });

  it('sends the school the filled-in form, which then opens and sends like any request', async () => {
    const id = submittedLead();
    const res = await api({ action: 'send_setup', id });
    expect(res.status).toBe(200);
    const { link } = await res.json();
    expect(leads.get(id)).toMatchObject({ status: 'draft', submitted_at: null });
    expect(emails[0]).toMatchObject({ to: ['pat@lincoln.edu'], reply_to: 'arthuro.cadresystems@gmail.com' });
    expect(emails[0].html).toContain(link.replace(/&/g, '&amp;'));
    expect(messages[0]).toMatchObject({ lead_id: id, direction: 'outbound', emailed: true });

    const u = new URL(link);
    expect(u.pathname).toBe('/request');
    const token = u.searchParams.get('t');
    expect(leads.get(id).setup_hash).not.toBe(token); // only the hash is stored

    expect((await api({ action: 'load', id, token: 'f'.repeat(64) }, false)).status).toBe(404);
    const loaded = await (await api({ action: 'load', id, token }, false)).json();
    expect(loaded.fields).toMatchObject({ school_name: 'Lincoln High School', state: 'IL', email: 'pat@lincoln.edu' });

    // The school changes an answer and sends it.
    expect((await api({ action: 'save', id, token, step: 'size', fields: { cadet_range: 'under_50' } }, false)).status).toBe(200);
    expect((await api({ action: 'submit', id, token, agree: true }, false)).status).toBe(200);
    expect(leads.get(id)).toMatchObject({ status: 'submitted', cadet_range: 'under_50' });
    expect((await api({ action: 'load', id, token }, false)).status).toBe(409);
  });

  it('starts a filled-in form for a school with no request, and shows the link when email fails', async () => {
    resendFails = true;
    const res = await api({ action: 'send_setup', fields: { first_name: 'Lee', email: 'lee@school.edu', branch: 'navy' } });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({ emailed: false, setup: true });
    expect(data.link).toContain('/request?lead=');
    expect(leads.get(data.id)).toMatchObject({ source: 'admin', status: 'draft', branch: 'navy' });
    expect(messages[0]).toMatchObject({ emailed: false });
    expect((await api({ action: 'send_setup', fields: { first_name: 'No email' } })).status).toBe(400);
  });

  it('emails a school and keeps the conversation', async () => {
    const id = submittedLead();
    expect((await api({ action: 'reply', id, body: '   ' })).status).toBe(400);
    const res = await api({ action: 'reply', id, subject: 'Pricing', body: 'Hi Pat,\nThe Unit plan fits. <b>ok</b>' });
    expect(res.status).toBe(200);
    expect(emails[0]).toMatchObject({ to: ['pat@lincoln.edu'], reply_to: 'arthuro.cadresystems@gmail.com', subject: 'Pricing' });
    expect(emails[0].html).toContain('Hi Pat,<br>The Unit plan fits. &lt;b&gt;ok&lt;/b&gt;');
    expect(messages[0]).toMatchObject({ lead_id: id, direction: 'outbound', sent_by: ADMIN.id, emailed: true });

    expect((await api({ action: 'log_reply', id, body: 'Sounds good!' })).status).toBe(200);
    expect(messages[1]).toMatchObject({ direction: 'inbound', body: 'Sounds good!' });
    expect(emails).toHaveLength(1); // pasting their reply sends nothing
  });

  it('places a new school under its district and regiment', async () => {
    const res = await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln', district_id: DISTRICT, network_id: REGIMENT });
    expect(res.status).toBe(200);
    const { id, placeError } = await res.json();
    expect(placeError).toBeNull();
    expect(leads.get(id)).toMatchObject({ district_id: DISTRICT, network_id: REGIMENT });
    expect(placed[0]).toMatchObject({ p_school: 's-1', p_admin: ADMIN.id, p_district: DISTRICT, p_network: REGIMENT });
  });

  it('refuses a regiment of another branch, or one that does not exist', async () => {
    expect((await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln', network_id: NAVY_AREA })).status).toBe(400);
    expect((await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln', network_id: crypto.randomUUID() })).status).toBe(400);
    expect((await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln', district_id: 'not-an-id' })).status).toBe(400);
    expect(leads.size).toBe(0);
    expect(placed).toHaveLength(0);
  });

  it('keeps the placement when the school is sent the form, and uses it when accepted', async () => {
    const id = submittedLead();
    expect((await api({ action: 'send_setup', id, district_id: DISTRICT, network_id: REGIMENT })).status).toBe(200);
    expect(leads.get(id)).toMatchObject({ district_id: DISTRICT, network_id: REGIMENT });
    leads.get(id).status = 'submitted';
    expect((await api({ action: 'approve', id, slug: 'lincoln' })).status).toBe(200);
    expect(placed[0]).toMatchObject({ p_district: DISTRICT, p_network: REGIMENT });
  });

  it('skips placing when nothing was picked', async () => {
    expect((await api({ action: 'approve', fields: SCHOOL, slug: 'lincoln' })).status).toBe(200);
    expect(placed).toHaveLength(0);
  });

  it('puts a unit of any branch under an all-branch regiment', async () => {
    const res = await api({ action: 'approve', fields: { ...SCHOOL, branch: 'navy' }, slug: 'lincoln', network_id: ALL_BRANCH });
    expect(res.status).toBe(200);
    expect(placed[0]).toMatchObject({ p_network: ALL_BRANCH });
  });
});
