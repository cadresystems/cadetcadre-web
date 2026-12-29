// src/lib/teams.js
//
// Shared bits for the special_teams table (was the specialTeams collection).

// Columns anyone may read, signed in or not. Internal notes, commander emails
// and who last edited stay visible to signed-in members of the school only.
export const SPECIAL_TEAM_PUBLIC_COLUMNS =
  'id, key, name, status, status_color, color, season_text, icon_name, description, practice, ' +
  'location, requirements, disciplines, highlights, leadership:leadership_public, photo, commander_uids';

// Fields a team form may save. Anything else on the object is dropped so an
// unknown key never reaches the database.
export const SPECIAL_TEAM_FIELDS = [
  'name', 'status', 'statusColor', 'color', 'seasonText', 'iconName', 'description', 'practice',
  'location', 'requirements', 'disciplines', 'highlights', 'leadership', 'photo',
  'commanderEmails', 'commanderUids', 'memberEmails', 'internalNotes', 'lastUpdatedBy', 'updatedAt',
];

export function pick(obj, fields) {
  const out = {};
  for (const f of fields) if (obj && obj[f] !== undefined) out[f] = obj[f];
  return out;
}

// The page code uses the old Firestore document id (a slug such as
// 'drill-team') as team.id. The table keeps that slug in `key`; rowId is the
// uuid primary key.
export const teamFromRow = (t) => ({ ...t, rowId: t.id, id: t.key || t.id });
