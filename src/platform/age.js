// Age question on sign-up (COPPA: no accounts for children under 13).
//
// The birth date is only used here in the browser to work out the age. It is
// never sent, logged or stored. What the tab remembers (sessionStorage, gone
// when it closes) is just the answer, so that coming back from Google or
// Microsoft doesn't ask again and someone who was turned away can't simply
// pick another year. The database refuses sign-ups without the answer
// (supabase/migrations/20261229051000_age_check.sql).

export const MIN_AGE = 13;
export const AGE_KEY = 'signupAge'; // 'ok' | 'under'

// Whole years old on `today`, or null when the date isn't a real past date.
export function ageOn(year, month, day, today = new Date()) {
  const [y, m, d] = [Number(year), Number(month), Number(day)];
  if (!y || !m || !d) return null;
  const born = new Date(y, m - 1, d);
  if (born.getFullYear() !== y || born.getMonth() !== m - 1 || born.getDate() !== d || born > today) return null;
  const had = today.getMonth() > m - 1 || (today.getMonth() === m - 1 && today.getDate() >= d);
  return today.getFullYear() - y - (had ? 0 : 1);
}

export function readAgeAnswer() {
  try { const v = sessionStorage.getItem(AGE_KEY); return v === 'ok' || v === 'under' ? v : null; } catch { return null; }
}
export function saveAgeAnswer(v) {
  try { sessionStorage.setItem(AGE_KEY, v); } catch { /* asked again next time */ }
}
