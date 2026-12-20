// JROTC levels above a school (public.networks.level), lowest to highest:
// school -> Regiment / District -> Brigade -> National Organization, plus
// Other (a catch-all, listed last). A level goes only under a higher one,
// whatever their branches; National Organizations and Others go under
// nothing. Same rules as app.network_parent_problem() in
// 20261220210000_regiment_under_brigade.sql.
export const LEVELS = {
  regiment: 'Regiment', district: 'District', brigade: 'Brigade', national: 'National Organization', other: 'Other',
};

const RANK = { regiment: 1, district: 1, brigade: 2, national: 3 };
export const rankOf = (level) => RANK[level] || 0;
export const isTopLevel = (level) => level === 'national' || level === 'other';

export const BRANCH_NAMES = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };

// Can a level go under parent? Branches don't matter: a one-branch parent
// only sees the units of its branch below it.
export function canGoUnder(level, branch, parent) {
  if (!parent || parent.kind !== 'jrotc_command' || isTopLevel(level)) return false;
  return parent.level === 'other' || rankOf(parent.level) > rankOf(level);
}

// "Broward County Regiment (Regiment, all branches, under 6th Brigade)"
export function levelLabel(n, byId = {}) {
  const parent = n.parent_id && byId[n.parent_id];
  const bits = [LEVELS[n.level] || 'Level', n.branch ? BRANCH_NAMES[n.branch] : 'all branches'];
  if (parent) bits.push(`under ${parent.name}`);
  return `${n.name} (${bits.join(', ')})`;
}
