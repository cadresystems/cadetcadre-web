import { describe, it, expect } from 'vitest';
import { CURRENT_TOS_VERSION, needsTermsAcceptance, termsAcceptedFields } from './terms';

describe('needsTermsAcceptance', () => {
  it('asks accounts that never agreed', () => {
    expect(needsTermsAcceptance(null)).toBe(true);
    expect(needsTermsAcceptance({})).toBe(true);
  });
  it('asks accounts that agreed to an older version', () => {
    expect(needsTermsAcceptance({ tosAccepted: true, tosVersion: '1.0' })).toBe(true);
  });
  it('lets through accounts on the current version', () => {
    expect(needsTermsAcceptance({ tosAccepted: true, tosVersion: CURRENT_TOS_VERSION })).toBe(false);
    expect(needsTermsAcceptance(termsAcceptedFields())).toBe(false);
  });
});
