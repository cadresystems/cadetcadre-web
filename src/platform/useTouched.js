import { useCallback, useState } from 'react';

// Tracks which fields the person has left, so errors show after blur, not
// while they are still typing for the first time.
export function useTouched() {
  const [touched, setTouched] = useState({});
  const touch = useCallback((k) => () => setTouched(t => (t[k] ? t : { ...t, [k]: true })), []);
  const touchAll = useCallback((keys) => setTouched(t => Object.fromEntries([...Object.keys(t), ...keys].map(k => [k, true]))), []);
  return { touched, touch, touchAll };
}

// Moves focus to the first field our checks flag.
export function focusFirstInvalid(form) {
  const el = form?.querySelector('[aria-invalid="true"]');
  if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
