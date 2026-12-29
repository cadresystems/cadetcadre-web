// The privacy policy promises analytics run only after "Allow analytics".
// This fails if a change ever starts PostHog without that click.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { location: { pathname: '/' }, dispatchEvent() {} };
const ph = { init: vi.fn(), opt_in_capturing: vi.fn(), opt_out_capturing: vi.fn(), reset: vi.fn(), set_config: vi.fn(), identify: vi.fn() };
vi.mock('posthog-js', () => ({ default: ph }));
vi.mock('posthog-js/dist/recorder', () => ({}));
vi.mock('./supabase', () => ({ supabase: { auth: { onAuthStateChange() {}, getSession: async () => ({ data: {} }) } } }));

const visit = async () => {
  vi.resetModules();
  const analytics = await import('./analytics');
  const { initMonitoring, startPosthog } = await import('./monitoring');
  initMonitoring({ hasConsent: analytics.hasConsent() }); // as main.jsx does
  await new Promise((r) => setTimeout(r, 20));
  return { ...analytics, startPosthog };
};

describe('PostHog waits for consent', () => {
  beforeEach(() => { store.clear(); vi.clearAllMocks(); vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test'); });

  it('does not start on a first visit or after "Essential only"', async () => {
    const { disableAnalytics } = await visit();
    expect(ph.init).not.toHaveBeenCalled();
    await disableAnalytics();
    await visit();
    expect(ph.init).not.toHaveBeenCalled();
  });
  it('starts after "Allow analytics", and withdrawing stops it and clears its cookie', async () => {
    const { enableAnalytics, disableAnalytics, startPosthog } = await visit();
    enableAnalytics();
    await startPosthog();
    expect(ph.init).toHaveBeenCalledTimes(1);
    expect(await disableAnalytics()).toBe(true);
    expect(ph.opt_out_capturing).toHaveBeenCalled();
    expect(ph.set_config).toHaveBeenCalledWith({ disable_persistence: true });
  });
});
