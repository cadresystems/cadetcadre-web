// src/clubcadre/product.js
//
// ClubCadre is the club edition of Cadre Systems (NHS, Key Club, Robotics…).
// Its portal is part of this app, under /club, and shares the same accounts
// and database as CadetCadre (same Supabase project):
//
//   app.clubcadre.com/club/...   ClubCadre's own address. Everything on this
//                                host is the club portal.
//   cadetcadre.com/club/...      The same portal, so a cadet already signed in
//                                to CadetCadre opens their clubs without
//                                signing in again (a Supabase session is kept
//                                per address). The sidebar switcher uses it.
//
// clubcadre.com itself is the marketing site (sites/, its own Worker); its
// "Sign in" button links to app.clubcadre.com/club/login.
// Later (2027): one sign-in for both at login.cadresystems.org.

export const CLUB_APP_HOST = 'app.clubcadre.com';
export const CLUB_APP_ORIGIN = `https://${CLUB_APP_HOST}`;
export const CLUB_MARKETING_URL = 'https://clubcadre.com';

export const CLUB_BRAND = {
  name: 'ClubCadre',
  wordmark: ['Club', 'Cadre'],
  green: '#3FB68B',
  greenInk: '#1E7A57',
};

// Is this path part of the club portal (/club, /club/...)?
export const isClubPath = (pathname = '') => pathname === '/club' || pathname.startsWith('/club/');

// Is this page on ClubCadre's own address?
export const isClubHost = (hostname = typeof window === 'undefined' ? '' : window.location.hostname) =>
  hostname === CLUB_APP_HOST;

// Is the page showing ClubCadre (its host, or a /club path anywhere)?
export function inClubCadre(loc = typeof window === 'undefined' ? null : window.location) {
  if (!loc) return false;
  return isClubHost(loc.hostname) || isClubPath(loc.pathname);
}

// Where a club's pages live.
export const clubPath = (orgId, tab = '') => `/club/${orgId}${tab ? `/${tab}` : ''}`;
