import { describe, it, expect } from 'vitest';
import { isClubPath, isClubHost, inClubCadre, clubPath } from './product';

describe('ClubCadre addresses', () => {
  it('knows the club portal paths', () => {
    expect(isClubPath('/club')).toBe(true);
    expect(isClubPath('/club/login')).toBe(true);
    expect(isClubPath('/club/abc/calendar')).toBe(true);
    expect(isClubPath('/clubs')).toBe(false);
    expect(isClubPath('/admin/club')).toBe(false);
  });
  it('knows its own host', () => {
    expect(isClubHost('app.clubcadre.com')).toBe(true);
    expect(isClubHost('clubcadre.com')).toBe(false);
    expect(isClubHost('cadetcadre.com')).toBe(false);
  });
  it('is ClubCadre on its host or a /club path anywhere', () => {
    expect(inClubCadre({ hostname: 'app.clubcadre.com', pathname: '/admin/set-password' })).toBe(true);
    expect(inClubCadre({ hostname: 'cadetcadre.com', pathname: '/club/signup' })).toBe(true);
    expect(inClubCadre({ hostname: 'cadetcadre.com', pathname: '/admin/signup' })).toBe(false);
    expect(inClubCadre(null)).toBe(false);
  });
  it('builds club links', () => {
    expect(clubPath('x')).toBe('/club/x');
    expect(clubPath('x', 'members')).toBe('/club/x/members');
  });
});
