import { describe, it, expect, vi, beforeEach } from 'vitest';
import { reminderEmails, runCertReminders } from './cert-reminders.js';

const row = {
  cert_id: 'c1', stage: 90, cert_type: 'first_aid', expires_on: '2027-02-19', user_id: 'u1',
  full_name: 'Maj <Lin>', email: 'lin@example.test', school_id: 's1', school_name: 'Lincoln HS',
  district_emails: ['cmdr@example.test', 'LIN@example.test', 'staff@example.test'],
};

describe('reminderEmails', () => {
  it('writes one email to the instructor and one to the district staff', () => {
    const [mine, staff] = reminderEmails(row, { base: 'https://cadetcadre.com', today: '2026-12-21' });
    expect(mine.to).toEqual(['lin@example.test']);
    expect(mine.subject).toBe('Your First Aid / CPR / AED expires February 19, 2027');
    expect(mine.html).toContain('in 60 days');
    expect(mine.html).toContain('https://cadetcadre.com/admin/certifications');
    expect(mine.html).toContain('one more reminder 30 days');
    // The instructor isn't copied twice, and names are escaped.
    expect(staff.to).toEqual(['cmdr@example.test', 'staff@example.test']);
    expect(staff.html).toContain('Maj &lt;Lin&gt;');
    expect(staff.html).toContain('/admin/district/certifications');
  });

  it('skips the staff email when the district has no staff', () => {
    const out = reminderEmails({ ...row, stage: 30, district_emails: [] }, { base: 'x', today: '2027-02-18' });
    expect(out).toHaveLength(1);
    expect(out[0].html).toContain('in 1 day');
    expect(out[0].html).not.toContain('one more reminder');
  });
});

describe('runCertReminders', () => {
  let calls;
  beforeEach(() => {
    calls = [];
    vi.stubGlobal('fetch', async (input, init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ path: url.pathname, body });
      if (url.pathname === '/rest/v1/rpc/cert_reminders_due') return Response.json([row, { ...row, cert_id: 'c2', email: 'bad@example.test' }]);
      if (url.pathname === '/rest/v1/rpc/mark_cert_reminded') return new Response(null, { status: 204 });
      if (url.hostname === 'api.resend.com') {
        return body.to.includes('bad@example.test') ? new Response('nope', { status: 500 }) : Response.json({ id: 'e' });
      }
      return new Response('unexpected', { status: 500 });
    });
  });

  it('sends due reminders and marks only the ones that went out', async () => {
    const env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sk', RESEND_API_KEY: 're' };
    const r = await runCertReminders(env, { today: '2026-12-21', base: 'https://cadetcadre.com' });
    expect(r).toEqual({ today: '2026-12-21', due: 2, sent: 1, failed: 1 });
    expect(calls.find((c) => c.path.endsWith('cert_reminders_due')).body).toEqual({ p_today: '2026-12-21' });
    const marks = calls.filter((c) => c.path.endsWith('mark_cert_reminded')).map((c) => c.body);
    expect(marks).toEqual([{ p_id: 'c1', p_stage: 90 }]);
  });
});
