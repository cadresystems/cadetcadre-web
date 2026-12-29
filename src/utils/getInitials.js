// First + last initial of a person: "DOE, JANE M" and "Jane M. Doe" -> "JD".
export { initialsOf as getInitials } from '../lib/photoRelease';

// A unit or school: its first two words, "Riverside High School" -> "RH".
export const getUnitInitials = (name) =>
  String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
