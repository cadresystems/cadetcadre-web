// src/site/leadership.js
//
// The positions a school's Leadership page can show. `slot` matches
// leadership.slot, which the database fills from the roster
// (app.leadership_slots in 20261221070000_leadership_auto_sync.sql).
// Schools tick which ones show in the site editor (Leadership block);
// `on` marks the ones ticked until they change it.

export const LEADERSHIP_POSITIONS = [
  { slot: 'instructors', label: 'Instructors (SAI / AI)', on: true },
  { slot: 'battalion_commander', label: 'Battalion Commander', on: true },
  { slot: 'battalion_xo', label: 'Battalion Executive Officer', on: true },
  { slot: 'battalion_dco', label: 'Deputy Commander', on: false },
  { slot: 'battalion_csm', label: 'Command Sergeant Major', on: true },
  { slot: 'sergeant_major', label: 'Sergeant Major', on: true },
  { slot: 'staff_s1', label: 'S-1 (Personnel)', on: true },
  { slot: 'staff_s2', label: 'S-2 (Security)', on: true },
  { slot: 'staff_s3', label: 'S-3 (Operations)', on: true },
  { slot: 'staff_s4', label: 'S-4 (Logistics)', on: true },
  { slot: 'staff_s5', label: 'S-5 (Public Affairs)', on: true },
  { slot: 'staff_s6', label: 'S-6 (Technology)', on: true },
  { slot: 'staff_s7', label: 'S-7 (Training)', on: true },
  { slot: 'company_commander', label: 'Company Commanders', on: true },
  { slot: 'company_xo', label: 'Company Executive Officers', on: true },
  { slot: 'first_sergeant', label: 'First Sergeants', on: true },
  { slot: 'master_sergeant', label: 'Master Sergeants', on: false },
  { slot: 'platoon_leader', label: 'Platoon Leaders', on: false },
  { slot: 'squad_leader', label: 'Squad Leaders', on: false },
];

export const DEFAULT_LEADERSHIP_POSITIONS = LEADERSHIP_POSITIONS.filter(p => p.on).map(p => p.slot);

// The ticked positions of a Leadership block (all defaults when never set).
export const shownPositions = (props) =>
  new Set(Array.isArray(props?.positions) ? props.positions : DEFAULT_LEADERSHIP_POSITIONS);

export const INSTRUCTOR_TITLES = { SAI: 'Senior Army Instructor', AI: 'Army Instructor' };

// Instructors from accounts first, then the ones typed into the site editor
// (for instructors without an account), skipping a typed one already listed.
export function mergeInstructors(fromAccounts = [], typed = []) {
  const seen = new Set(fromAccounts.map(i => (i.name || '').trim().toLowerCase()));
  const extra = (typed || [])
    .filter(i => (i?.name || '').trim() && !seen.has(i.name.trim().toLowerCase()))
    .map(i => ({ name: i.name.trim(), type: i.title || 'AI', portrait: i.photo || '' }));
  return [...fromAccounts, ...extra];
}
