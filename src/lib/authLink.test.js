import { describe, it, expect } from 'vitest';
import { authLinkTarget } from './supabase';

const loc = (pathname, hash = '', search = '') => ({ pathname, hash, search });

describe('authLinkTarget', () => {
  it('sends a reset link that landed on the homepage to the new-password page', () => {
    expect(authLinkTarget(loc('/', '#access_token=x&type=recovery'))).toBe('/admin/set-password');
  });
  it('leaves the new-password page alone', () => {
    expect(authLinkTarget(loc('/admin/set-password', '#access_token=x&type=recovery'))).toBeNull();
  });
  it('sends expired links to the new-password page with a note', () => {
    expect(authLinkTarget(loc('/', '#error=access_denied&error_code=otp_expired'))).toBe('/admin/set-password?expired=1');
  });
  it('moves invites only from the homepage', () => {
    expect(authLinkTarget(loc('/', '#access_token=x&type=invite'))).toBe('/admin/set-password');
    expect(authLinkTarget(loc('/request/accept', '#access_token=x&type=invite'))).toBeNull();
  });
  it('ignores ordinary visits and sign-ins', () => {
    expect(authLinkTarget(loc('/'))).toBeNull();
    expect(authLinkTarget(loc('/admin', '#access_token=x&type=signup'))).toBeNull();
  });
});
