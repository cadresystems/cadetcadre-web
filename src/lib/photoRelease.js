// src/lib/photoRelease.js
//
// Yearly photo release, marked per cadet on the roster by the S1 (or anyone
// who can edit member records). It decides what the public site shows of a
// cadet in a leadership position; the database applies it in
// public.public_leadership() (20261221070000_leadership_auto_sync.sql).
// A cadet nobody has marked yet counts as not cleared.

export const PHOTO_RELEASE = [
  { value: 'cleared', label: 'Cleared for photo release', short: 'Photos OK', site: 'Photo, name and position' },
  { value: 'no_names', label: 'Cleared for photo release without names', short: 'Photos, no names', site: 'Photo and position, no name' },
  { value: 'not_cleared', label: 'Not cleared for photo release', short: 'No photos', site: 'Name and position, no photo' },
];

export const photoReleaseOf = (value) => PHOTO_RELEASE.find(o => o.value === value) || null;

// Initials for a person shown without a photo ("DOE, JANE" -> "JD").
export function initialsOf(name) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const words = clean.split(/\s+/);
  const parts = clean.includes(',')
    ? [clean.split(',')[1], clean.split(',')[0]]
    : words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
  const letters = parts.map(p => (p || '').trim()[0] || '').join('');
  return (letters || clean[0]).toUpperCase().slice(0, 2);
}
