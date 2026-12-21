// src/lib/hubPerms.js
//
// Which role permissions open each tab of the Personnel Hub and of School
// Site (PUBLISHING_TABS: the tabs beside the site editor, once the Publishing Hub).
// The hub route, its tabs and the sidebar link all read these lists, so they
// can't disagree (a tab the route lets you into but then hides, or the
// other way round, bounced people before: see the S5 Staff Hub bug).

export const ACCOUNT_PERMS = ['approve_members', 'assign_roles', 'edit_members', 'remove_members'];

export const PERSONNEL_TABS = {
  roster: ['view_roster', 'edit_members'],
  history: ['edit_members', 'view_roster'],
  accounts: ACCOUNT_PERMS,
  challenge: ['view_roster', 'edit_members'],
};

export const PUBLISHING_TABS = {
  leadership: ['edit_website'],
  content: ['edit_website'],
  documents: ['manage_documents'],
  newsletters: ['publish_newsletters'],
  photos: ['manage_photos'],
  teams: ['manage_teams'],
  companies: ['manage_clubs', 'manage_settings', 'edit_website', 'manage_documents'],
};

const union = (tabs) => [...new Set(Object.values(tabs).flat())];
export const PERSONNEL_PERMS = union(PERSONNEL_TABS);
export const PUBLISHING_PERMS = union(PUBLISHING_TABS);
