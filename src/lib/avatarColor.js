// The color behind a person's or unit's initials (src/components/Avatar.jsx).
// Picked from the name, so the same name gets the same color on every page.
// CadetCadre brand colors only; no green, that belongs to ClubCadre. Each pair
// clears 4.5:1 (avatarColor.test.js).

const NAVY = '#0D1B2A';
const WHITE = '#FFFFFF';

export const AVATAR_COLORS = [
  { bg: '#1B6CA8', fg: WHITE }, // command blue
  { bg: '#C9A84C', fg: NAVY },  // brass
  { bg: '#46566A', fg: WHITE }, // slate
  { bg: '#4A90D9', fg: NAVY },  // steel
  { bg: '#8A6D1F', fg: WHITE }, // brass ink
  { bg: '#134A73', fg: WHITE }, // deep blue
  { bg: '#8CB8E6', fg: NAVY },  // pale steel
  { bg: '#6B551C', fg: WHITE }, // dark brass
  { bg: '#8296AD', fg: NAVY },  // muted slate
];

// "DOE, JANE" (roster) and "Jane Doe" (account) are the same person.
const nameKey = (name) =>
  String(name || '').toLowerCase().split(/[\s,.]+/).filter(Boolean).sort().join(' ');

export function avatarColor(name) {
  let h = 0x811c9dc5; // FNV-1a
  for (const ch of nameKey(name)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  h ^= h >>> 15;
  return AVATAR_COLORS[(h >>> 0) % AVATAR_COLORS.length];
}
