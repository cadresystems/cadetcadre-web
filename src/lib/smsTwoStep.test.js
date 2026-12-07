import { describe, it, expect, vi, beforeEach } from 'vitest';

const auth = { mfa: {}, refreshSession: vi.fn(async () => ({})) };
vi.mock('./supabase', () => ({ supabase: { auth } }));

const {
  normalizePhone, maskPhone, smsErrorMessage, phoneFactors, twoStepFactors,
  sendSmsCode, verifySmsCode, startPhoneEnroll,
} = await import('./smsTwoStep');

describe('normalizePhone', () => {
  it('turns US numbers into E.164', () => {
    expect(normalizePhone('(561) 555-0123')).toBe('+15615550123');
    expect(normalizePhone('561.555.0123')).toBe('+15615550123');
    expect(normalizePhone('1 561 555 0123')).toBe('+15615550123');
    expect(normalizePhone('+1 561-555-0123')).toBe('+15615550123');
  });
  it('keeps other countries given with +', () => {
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  });
  it('refuses what cannot be a phone number', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('555-0123')).toBeNull();
    expect(normalizePhone('(061) 555-0123')).toBeNull();
    expect(normalizePhone('+1 561 155 0123')).toBeNull();
    expect(normalizePhone('+0123456789')).toBeNull();
    expect(normalizePhone('+1234567890123456')).toBeNull();
  });
});

describe('maskPhone', () => {
  it('shows only the last four digits', () => {
    expect(maskPhone('+15615550123')).toBe('(•••) •••-0123');
    expect(maskPhone('15615550123')).toBe('(•••) •••-0123');
    expect(maskPhone('+442079460958')).toBe('+44 •••• 0958');
    expect(maskPhone('')).toBe('your phone');
  });
});

describe('smsErrorMessage', () => {
  it('explains a provider that is not set up', () => {
    expect(smsErrorMessage({ code: 'mfa_phone_enroll_not_enabled' }, { action: 'enroll' }))
      .toMatch(/not turned on yet.*authenticator app/);
    expect(smsErrorMessage({ code: 'sms_send_failed' }, { action: 'send', hasOther: true }))
      .toMatch(/couldn't text.*authenticator app/);
  });
  it('handles wrong codes and rate limits', () => {
    expect(smsErrorMessage({ code: 'mfa_verification_failed' })).toMatch(/didn't match/);
    expect(smsErrorMessage({ code: 'over_sms_send_rate_limit' })).toMatch(/Too many/);
    expect(smsErrorMessage({ status: 429 })).toMatch(/Too many/);
  });
  it('returns null with no error', () => {
    expect(smsErrorMessage(null)).toBeNull();
  });
});

describe('phoneFactors', () => {
  it('keeps verified phone factors only', () => {
    const list = [
      { id: 'a', factor_type: 'phone', status: 'verified' },
      { id: 'b', factor_type: 'phone', status: 'unverified' },
      { id: 'c', factor_type: 'totp', status: 'verified' },
    ];
    expect(phoneFactors(list).map((f) => f.id)).toEqual(['a']);
    expect(phoneFactors(undefined)).toEqual([]);
  });
});

describe('Supabase calls', () => {
  beforeEach(() => {
    auth.mfa = {
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal2' } })),
      listFactors: vi.fn(async () => ({ data: { all: [] } })),
      challenge: vi.fn(async () => ({ data: { id: 'ch1' }, error: null })),
      verify: vi.fn(async () => ({ data: {}, error: null })),
      enroll: vi.fn(async () => ({ data: { id: 'f1' }, error: null })),
      unenroll: vi.fn(async () => ({ error: null })),
    };
  });

  it('twoStepFactors finds a phone-only account', async () => {
    auth.mfa.listFactors.mockResolvedValue({ data: { all: [{ id: 'p', factor_type: 'phone', status: 'verified' }] } });
    expect(await twoStepFactors()).toEqual({ totp: null, webauthn: null, phone: expect.objectContaining({ id: 'p' }) });
  });

  it('twoStepFactors is null once the session is aal2', async () => {
    auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' } });
    expect(await twoStepFactors()).toBeNull();
  });

  it('sendSmsCode asks for an SMS challenge', async () => {
    expect(await sendSmsCode('f1')).toBe('ch1');
    expect(auth.mfa.challenge).toHaveBeenCalledWith({ factorId: 'f1', channel: 'sms' });
  });

  it('verifySmsCode throws the Supabase error', async () => {
    auth.mfa.verify.mockResolvedValue({ error: { code: 'mfa_verification_failed' } });
    await expect(verifySmsCode('f1', 'ch1', '123456')).rejects.toMatchObject({ code: 'mfa_verification_failed' });
  });

  it('startPhoneEnroll clears unfinished phones, enrolls and texts a code', async () => {
    auth.mfa.listFactors.mockResolvedValue({ data: { all: [
      { id: 'old', factor_type: 'phone', status: 'unverified' },
      { id: 'app', factor_type: 'totp', status: 'verified' },
    ] } });
    const out = await startPhoneEnroll('+15615550123');
    expect(auth.mfa.unenroll).toHaveBeenCalledTimes(1);
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'old' });
    expect(auth.mfa.enroll).toHaveBeenCalledWith(expect.objectContaining({ factorType: 'phone', phone: '+15615550123' }));
    expect(out).toEqual({ factorId: 'f1', challengeId: 'ch1', phone: '+15615550123' });
  });
});
