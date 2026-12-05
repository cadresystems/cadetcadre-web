import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: { auth: {} } }));

const {
  hostMatchesRpId, passkeysAvailable, unlockMethodName, passkeyButtonLabel,
  deviceName, isPasskeyCancel, passkeyErrorMessage,
} = await import('./passkeys');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

describe('hostMatchesRpId', () => {
  it('accepts the domain and its subdomains', () => {
    expect(hostMatchesRpId('cadetcadre.com', 'cadetcadre.com')).toBe(true);
    expect(hostMatchesRpId('www.cadetcadre.com', 'cadetcadre.com')).toBe(true);
    expect(hostMatchesRpId('pbhs.cadetcadre.com', 'cadetcadre.com')).toBe(true);
  });
  it('refuses other hosts, including look-alikes', () => {
    expect(hostMatchesRpId('cadetcadre-web.arthuro-cadresystems.workers.dev', 'cadetcadre.com')).toBe(false);
    expect(hostMatchesRpId('localhost', 'cadetcadre.com')).toBe(false);
    expect(hostMatchesRpId('evilcadetcadre.com', 'cadetcadre.com')).toBe(false);
    expect(hostMatchesRpId('cadetcadre.com.evil.io', 'cadetcadre.com')).toBe(false);
    expect(hostMatchesRpId('', 'cadetcadre.com')).toBe(false);
  });
});

describe('passkeysAvailable', () => {
  const win = (host, pkc = function PublicKeyCredential() {}) => ({ location: { hostname: host }, PublicKeyCredential: pkc });
  it('needs the switch, browser support and the right domain', () => {
    expect(passkeysAvailable({ on: true, win: win('cadetcadre.com') })).toBe(true);
    expect(passkeysAvailable({ on: false, win: win('cadetcadre.com') })).toBe(false);
    expect(passkeysAvailable({ on: true, win: { location: { hostname: 'cadetcadre.com' } } })).toBe(false);
    expect(passkeysAvailable({ on: true, win: win('example.workers.dev') })).toBe(false);
  });
});

describe('labels', () => {
  it('names the device unlock', () => {
    expect(unlockMethodName(IPHONE)).toBe('Face ID');
    expect(unlockMethodName(MAC)).toBe('Touch ID');
    expect(unlockMethodName(WINDOWS)).toBe('Windows Hello');
    expect(unlockMethodName(ANDROID)).toBe(null);
  });
  it('builds button text', () => {
    expect(passkeyButtonLabel('Sign in', IPHONE)).toBe('Sign in with Face ID');
    expect(passkeyButtonLabel('Sign in', ANDROID)).toBe('Sign in with a passkey');
  });
  it('names the device', () => {
    expect(deviceName(IPHONE)).toBe('iPhone');
    expect(deviceName(MAC)).toBe('Mac');
    expect(deviceName(ANDROID)).toBe('Android device');
    expect(deviceName('')).toBe('This device');
  });
});

describe('errors', () => {
  it('stays quiet when the person cancels', () => {
    const cancel = { code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', cause: { name: 'NotAllowedError' } };
    expect(isPasskeyCancel(cancel)).toBe(true);
    expect(isPasskeyCancel({ code: 'ERROR_CEREMONY_ABORTED' })).toBe(true);
    expect(passkeyErrorMessage(cancel)).toBe(null);
    expect(passkeyErrorMessage(null)).toBe(null);
  });
  it('explains server errors', () => {
    expect(passkeyErrorMessage({ code: 'webauthn_credential_not_found' })).toMatch(/no longer linked/);
    expect(passkeyErrorMessage({ code: 'webauthn_challenge_expired' })).toMatch(/too long/);
    expect(passkeyErrorMessage({ code: 'user_banned' })).toMatch(/suspended/);
    expect(passkeyErrorMessage({ status: 429 })).toMatch(/Too many/);
  });
  it('uses the right fallback for the action', () => {
    expect(passkeyErrorMessage({ message: 'boom' })).toMatch(/sign-in failed/);
    expect(passkeyErrorMessage({ message: 'boom' }, { action: 'register' })).toMatch(/Could not add/);
    expect(passkeyErrorMessage({ code: 'webauthn_credential_exists' }, { action: 'register' })).toMatch(/already has a passkey/);
  });
});
