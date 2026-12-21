import { describe, it, expect } from 'vitest';
import { isTwoStepSetupError } from './twoStepLock';

describe('isTwoStepSetupError', () => {
  it('spots the database lock', () => {
    expect(isTwoStepSetupError({ code: '42501', message: 'Two-step verification setup required' })).toBe(true);
  });
  it('ignores other errors, including the code step at sign in', () => {
    expect(isTwoStepSetupError({ code: '42501', message: 'Two-step verification required' })).toBe(false);
    expect(isTwoStepSetupError({ message: 'permission denied for table roster' })).toBe(false);
    expect(isTwoStepSetupError(null)).toBe(false);
  });
});
