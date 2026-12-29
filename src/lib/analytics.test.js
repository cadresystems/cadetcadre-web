import { describe, it, expect, beforeEach } from 'vitest';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const { CONSENT_KEY, readConsent, hasConsent, enableAnalytics, disableAnalytics } = await import('./analytics');

describe('cookie consent', () => {
  beforeEach(() => store.clear());

  it('asks first: no choice means no analytics', () => {
    expect(readConsent()).toBeNull();
    expect(hasConsent()).toBe(false);
  });
  it('records each choice with a time', async () => {
    enableAnalytics();
    expect(readConsent()).toMatchObject({ analytics: true });
    expect(readConsent().at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await disableAnalytics()).toBe(false); // nothing loaded without a token, so no reload
    expect(hasConsent()).toBe(false);
  });
  it('still reads the old accepted / declined values', () => {
    store.set(CONSENT_KEY, 'accepted');
    expect(hasConsent()).toBe(true);
    store.set(CONSENT_KEY, 'declined');
    expect(readConsent()).toEqual({ analytics: false, at: null });
  });
  it('asks again after the consent version changes or the value is broken', () => {
    store.set(CONSENT_KEY, JSON.stringify({ v: 0, analytics: true }));
    expect(readConsent()).toBeNull();
    store.set(CONSENT_KEY, '{oops');
    expect(readConsent()).toBeNull();
  });
});
