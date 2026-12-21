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

// Instructor certifications (part 3). goodTeacher is Army-only.
export const CERT_TYPES = [
  { key: 'first_aid', label: 'First Aid / CPR / AED', armyOnly: false },
  { key: 'good_teacher', label: 'Good Teacher Certificate', armyOnly: true },
];

const dayNumber = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / 86400000);
// Today as YYYY-MM-DD in the viewer's own time zone.
export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// Where a certificate stands: missing, expired, soon (within 90 days, the
// window the reminder emails start in) or ok, with the days left.
export function certStatus(expiresOn, today = localToday()) {
  if (!expiresOn) return { state: 'missing', days: null };
  const days = dayNumber(expiresOn) - dayNumber(today);
  if (days < 0) return { state: 'expired', days };
  return { state: days <= 90 ? 'soon' : 'ok', days };
}

// "Expires in 12 days", "Expires today", "Expired 3 days ago", "Missing".
export function certStatusText({ state, days }) {
  if (state === 'missing') return 'Missing';
  if (state === 'expired') return days === -1 ? 'Expired yesterday' : `Expired ${-days} days ago`;
  if (days === 0) return 'Expires today';
  return `Expires in ${days} day${days === 1 ? '' : 's'}`;
}

// Army annual compliance checklist (part 4). A school year is stored as the
// year it starts; it starts in July.
export const schoolYearOf = (now = new Date()) => (now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1);
export const schoolYearLabel = (y) => `SY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;

export const CHECKED_BY = {
  unit: 'Unit',
  district: 'District',
  either: 'Unit or district',
};

// Items in order, grouped by section: [{ section, items: [...] }]. Items with
// no section come first, under null.
export function groupItems(items = []) {
  const sorted = [...items].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at).localeCompare(String(b.created_at)));
  const groups = new Map();
  for (const it of sorted) {
    const key = it.section || null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? -1 : b === null ? 1 : 0))
    .map(([section, list]) => ({ section, items: list }));
}

// Whether the viewer may tick an item: 'district' viewers for district and
// either items, 'unit' viewers for unit and either items.
export const canTick = (item, viewer) => item.checked_by === 'either' || item.checked_by === viewer;

export const percent = (done, total) => (total ? Math.round((done / total) * 100) : 0);

// Policy letters and MOIs (part 5).
export const DOC_KINDS = { policy_letter: 'Policy letter', moi: 'MOI' };
export const DOC_VISIBILITY = {
  everyone: { label: 'Everyone', short: 'Everyone', help: 'Cadets and instructors' },
  instructors: { label: 'Instructors only', short: 'Instructors', help: 'SAI and AI' },
  sai: { label: 'SAI only', short: 'SAI only', help: 'The Senior Army Instructor' },
};
// "PL #4: Uniform wear", or the title alone.
export const docLabel = (d) => (d.number ? `${d.number}: ${d.title}` : d.title);
