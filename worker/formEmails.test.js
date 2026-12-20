// Confirmation + admin notification emails for the public forms
// (worker/lib/formEmails.js), and that /api/contact sends them.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker from './index.js';
import {
  contactBrand, contactConfirmation, contactNotification, DEFAULT_ADMIN_EMAIL,
  schoolRequestConfirmation, schoolRequestNotification,
} from './lib/formEmails.js';

const MSG = {
  name: 'Pat Lee', email: 'pat@school.edu', school: 'Lincoln HS', role: 'Parent',
  topic: 'pricing', message: 'Click <a href="http://evil.test">here</a>', updates_opt_in: false, updates_product: null,
};

describe('form emails', () => {
  it('confirms a contact message without repeating what they wrote', () => {
    const e = contactConfirmation(MSG);
    expect(e.to).toBe('pat@school.edu');
    expect(e.fromName).toBe('CadetCadre');
    expect(e.html).toContain('Hi Pat,');
    expect(e.html).not.toContain('evil.test');
  });

  it('sends the admin every answer, escaped, with Reply-To the sender', () => {
    const e = contactNotification(MSG, {});
    expect(e.to).toBe(DEFAULT_ADMIN_EMAIL);
    expect(e.replyTo).toBe('pat@school.edu');
    expect(e.html).toContain('Lincoln HS');
    expect(e.html).toContain('Parent');
    expect(e.html).toContain('&lt;a href=');
    expect(e.html).not.toContain('<a href="http://evil.test">');
    expect(contactNotification(MSG, { ADMIN_NOTIFY_EMAIL: 'x@y.co' }).to).toBe('x@y.co');
  });

  it('brands by the site the message came from', () => {
    expect(contactBrand({ topic: 'clubcadre' }).name).toBe('ClubCadre');
    expect(contactBrand({ topic: 'general', message: '[cadresystems.org] hi' }).name).toBe('Cadre Systems');
    expect(contactBrand(MSG).name).toBe('CadetCadre');
    expect(contactConfirmation({ ...MSG, topic: 'clubcadre' }).subject).toMatch(/early access/);
  });

  it('covers a school request both ways', () => {
    const lead = {
      branch: 'navy', school_name: 'Lincoln High School', city: 'Springfield', state: 'IL', cadet_range: '50_100',
      first_name: 'Pat', last_name: 'Smith', title: 'SNSI', email: 'pat@lincoln.edu', message: 'Line one\nline two',
    };
    const mine = schoolRequestConfirmation(lead);
    expect(mine.to).toBe('pat@lincoln.edu');
    expect(mine.subject).toBe('We got your request for Lincoln High School');
    expect(mine.html).not.toContain('Line one');
    const admin = schoolRequestNotification(lead, {}, 'https://cadetcadre.com/admin/platform');
    expect(admin.to).toBe(DEFAULT_ADMIN_EMAIL);
    expect(admin.replyTo).toBe('pat@lincoln.edu');
    expect(admin.subject).toBe('New school request: Lincoln High School (Springfield, IL)');
    expect(admin.html).toContain('Navy JROTC');
    expect(admin.html).toContain('50 to 100');
    expect(admin.html).toContain('Line one<br>line two');
    expect(admin.html).toContain('/admin/platform');
  });
});

describe('/api/contact emails', () => {
  let sent;
  let env;
  beforeEach(() => {
    sent = [];
    env = {
      SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'CadetCadre <noreply@cadetcadre.com>', ASSETS: { fetch: async () => new Response('asset') },
    };
    vi.stubGlobal('fetch', async (input, init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.pathname === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
      if (url.pathname === '/rest/v1/contact_messages') return new Response(null, { status: 201 });
      if (url.host === 'api.resend.com') { sent.push(JSON.parse(init.body)); return Response.json({ id: 'x' }); }
      throw new Error(`unexpected fetch ${url}`);
    });
  });

  const send = async (body) => {
    const waits = [];
    const res = await worker.fetch(new Request('https://site.test/api/contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return res;
  };

  it('emails the sender and the admin from noreply@cadetcadre.com', async () => {
    const res = await send({ name: 'Pat', email: 'Pat@B.co', role: 'Parent', topic: 'pricing', message: 'How much for 3 schools?' });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(2);
    expect(sent.map((e) => e.to[0]).sort()).toEqual([DEFAULT_ADMIN_EMAIL, 'pat@b.co'].sort());
    for (const e of sent) expect(e.from).toMatch(/<noreply@cadetcadre\.com>$/);
    expect(sent.find((e) => e.to[0] === DEFAULT_ADMIN_EMAIL).reply_to).toBe('pat@b.co');
  });

  it('sends nothing for the honeypot, and still saves when Resend fails', async () => {
    await send({ name: 'Bot', email: 'a@b.co', message: 'Buy now!!', website: 'x' });
    expect(sent).toHaveLength(0);
    vi.stubGlobal('fetch', async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.host === 'api.resend.com') return new Response('down', { status: 500 });
      if (url.pathname === '/rest/v1/rpc/api_rate_limit_hit') return Response.json([{ hits: 1, ttl: 60 }]);
      return new Response(null, { status: 201 });
    });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send({ name: 'Pat', email: 'a@b.co', message: 'Hello there' })).status).toBe(200);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
