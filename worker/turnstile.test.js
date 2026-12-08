// Turnstile is enforced only when the page can run it (site key deployed).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { turnstileOk, turnstileEnforced } from './lib/turnstile.js';

afterEach(() => vi.unstubAllGlobals());

describe('turnstileOk', () => {
  it('skips the check when no secret is set', async () => {
    expect(await turnstileOk({}, undefined, '1.1.1.1')).toBe(true);
  });

  it('skips the check when the secret is set but the page has no site key', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(turnstileEnforced({ TURNSTILE_SECRET_KEY: 's' })).toBe(false);
    expect(await turnstileOk({ TURNSTILE_SECRET_KEY: 's' }, undefined, '1.1.1.1')).toBe(true);
  });

  it('rejects a missing token when both keys are set', async () => {
    const env = { TURNSTILE_SECRET_KEY: 's', TURNSTILE_SITE_KEY: 'k' };
    expect(await turnstileOk(env, undefined, '1.1.1.1')).toBe(false);
  });

  it('asks Cloudflare when both keys and a token are there', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true })));
    vi.stubGlobal('fetch', fetch);
    const env = { TURNSTILE_SECRET_KEY: 's', TURNSTILE_SITE_KEY: 'k' };
    expect(await turnstileOk(env, 'tok', '1.1.1.1')).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });
});
