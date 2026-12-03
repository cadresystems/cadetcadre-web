import { useCallback, useEffect, useState } from 'react';
import { isLeakedPassword, isStrongPassword } from './validate';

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

// Breach check for a password that already meets the rules, run a moment after
// typing stops. leaked is true/false for the current password, or null while
// unknown (not checked yet, checking, or the check service was unreachable).
export function useLeakCheck(password) {
  const [result, setResult] = useState({ pw: '', leaked: null, checking: false });
  useEffect(() => {
    if (!isStrongPassword(password)) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      if (live) setResult({ pw: password, leaked: null, checking: true });
      const leaked = await isLeakedPassword(password);
      if (live) setResult({ pw: password, leaked, checking: false });
    }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [password]);
  const current = result.pw === password && isStrongPassword(password);
  return {
    leaked: current ? result.leaked : null,
    checking: current && result.checking,
    unavailable: current && !result.checking && result.leaked === null,
  };
}
