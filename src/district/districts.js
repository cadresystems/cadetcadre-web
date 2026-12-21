// Pure helpers for the district staff portal (unit-tested in districts.test.js).

export const STORE_KEY = 'districtPortal.selected';

// The levels the district portal serves: JROTC districts and regiments (the
// same tier; the admin picks the word when creating one).
export const DISTRICT_LEVELS = ['district', 'regiment'];

export const ROLE_NAMES = {
  network_admin: 'Commander',
  network_mpc: 'Military Property Custodian',
  network_staff: 'Staff',
};

// "District Staff" / "Regiment Staff" for network_staff, else the role's name.
export function roleName(role, level) {
  if (role === 'network_staff') return `${level === 'regiment' ? 'Regiment' : 'District'} Staff`;
  return ROLE_NAMES[role] || 'Staff';
}

// The rows of my_networks() the portal serves, by name.
export function districtsOf(rows = []) {
  return rows
    .filter((n) => n.kind === 'jrotc_command' && DISTRICT_LEVELS.includes(n.level))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The wanted district when it's in the list, else the first.
export function pickDistrict(list = [], wantedId = null) {
  return list.find((d) => d.id === wantedId) || list[0] || null;
}

// "Group A", "Group B", ... the next letter not taken (case-insensitive),
// then "Group 27", "Group 28", ...
export function nextGroupName(names = []) {
  const taken = new Set(names.map((n) => String(n).trim().toLowerCase()));
  for (let i = 0; i < 26; i++) {
    const name = `Group ${String.fromCharCode(65 + i)}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  for (let i = 27; ; i++) {
    const name = `Group ${i}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

// Attendance counts for a meeting: { present, absent, excused, unmarked }.
export function attendanceSummary(people = [], marks = {}) {
  const out = { present: 0, absent: 0, excused: 0, unmarked: 0 };
  for (const p of people) {
    const s = marks[p.user_id];
    if (s && s in out) out[s] += 1; else out.unmarked += 1;
  }
  return out;
}
