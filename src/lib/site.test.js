import { describe, it, expect } from 'vitest';
import { liveSiteRedirectUrl, authRedirectUrl } from './site';

const loc = (href) => new URL(href);

describe('liveSiteRedirectUrl', () => {
  it('sends workers.dev pages to cadetcadre.com, keeping path, query and hash', () => {
    expect(liveSiteRedirectUrl(loc('https://cadetcadre-web.x.workers.dev/admin?a=1#access_token=t')))
      .toBe('https://cadetcadre.com/admin?a=1#access_token=t');
  });
  it('turns ?school= into the school subdomain', () => {
    expect(liveSiteRedirectUrl(loc('https://cadetcadre-web.x.workers.dev/about?school=PBHS')))
      .toBe('https://pbhs.cadetcadre.com/about');
  });
  it('leaves other hosts alone', () => {
    expect(liveSiteRedirectUrl(loc('https://cadetcadre.com/admin'))).toBeNull();
    expect(liveSiteRedirectUrl(loc('http://localhost:5173/'))).toBeNull();
  });
});

describe('authRedirectUrl', () => {
  it('uses the live site outside the browser', () => {
    expect(authRedirectUrl('/admin')).toBe('https://cadetcadre.com/admin');
  });
});
