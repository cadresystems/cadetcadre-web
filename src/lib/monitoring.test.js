import { describe, it, expect } from 'vitest';
import { scrubUrl, scrubSentryEvent, isExpectedError, inPortal } from './monitoring';
import { scrubWorkerEvent, sentryOptions } from '../../worker/lib/sentry.js';

describe('monitoring privacy', () => {
  it('cuts query strings and fragments (tokens) from URLs', () => {
    expect(scrubUrl('https://cadetcadre.com/request/accept?token=abc&email=a@b.c')).toBe('https://cadetcadre.com/request/accept');
    expect(scrubUrl('https://cadetcadre.com/admin/set-password#access_token=x')).toBe('https://cadetcadre.com/admin/set-password');
    expect(scrubUrl('https://cadetcadre.com/features')).toBe('https://cadetcadre.com/features');
  });

  it('keeps only the user id on browser error reports', () => {
    const e = scrubSentryEvent({
      user: { id: 'u1', email: 'cadet@school.org', ip_address: '1.2.3.4' },
      request: { url: 'https://x.com/a?t=1', query_string: 't=1', cookies: 'c', headers: { Referer: 'https://x.com/?t=1' } },
      breadcrumbs: [{ data: { from: '/a?x=1', to: '/b#y' } }],
    });
    expect(e.user).toEqual({ id: 'u1' });
    expect(e.request).toEqual({ url: 'https://x.com/a', headers: {} });
    expect(e.breadcrumbs[0].data).toEqual({ from: '/a', to: '/b' });
  });

  it('strips auth headers, bodies and tokens from Worker error reports', () => {
    const e = scrubWorkerEvent({
      request: {
        url: 'https://cadetcadre.com/files/s/x.pdf?t=sig',
        data: '{"email":"a@b.c"}',
        cookies: { sb: '1' },
        headers: { Authorization: 'Bearer abc', 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4' },
      },
    });
    expect(e.request).toEqual({ url: 'https://cadetcadre.com/files/s/x.pdf', headers: { 'content-type': 'application/json' } });
  });

  it('leaves the Worker Sentry off without a DSN', () => {
    expect(sentryOptions({})).toBeUndefined();
    expect(sentryOptions({ SENTRY_DSN: 'https://k@o1.ingest.sentry.io/1' }).sendDefaultPii).toBe(false);
  });

  it("doesn't report errors people cause on purpose", () => {
    expect(isExpectedError({ code: 'invalid_credentials' })).toBe(true);
    expect(isExpectedError({ status: 403 })).toBe(true);
    expect(isExpectedError({ name: 'NotAllowedError' })).toBe(true);
    expect(isExpectedError(new Error('boom'))).toBe(false);
    expect(isExpectedError({ status: 500 })).toBe(false);
  });

  it('knows which pages are the portal', () => {
    expect(inPortal('/admin/roster')).toBe(true);
    expect(inPortal('/uniform-requests')).toBe(true);
    expect(inPortal('/features')).toBe(false);
  });
});
