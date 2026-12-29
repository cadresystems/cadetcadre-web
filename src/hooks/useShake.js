// src/hooks/useShake.js
//
// Shakes a field when what was typed is wrong (a password or a code), on top
// of the red border and the message, so it can't be missed.
//
//   const [fieldRef, shake] = useShake();
//   <span className="cc-input" ref={fieldRef}>…</span>
//   catch { setError('Wrong password.'); shake(); }
//
// It runs again on every wrong try, even when the message stays the same. The
// motion is in src/index.css ([data-shake]) and is smaller for people who ask
// for less motion.

import { useCallback, useRef } from 'react';

export function shakeElement(el) {
  if (!el) return;
  el.removeAttribute('data-shake');
  void el.offsetWidth; // restart the animation if it is still running
  el.setAttribute('data-shake', '');
  // Only this element's own shake, not an animation inside it.
  const done = (e) => {
    if (e.target !== el) return;
    el.removeAttribute('data-shake');
    el.removeEventListener('animationend', done);
  };
  el.addEventListener('animationend', done);
}

export function useShake() {
  const ref = useRef(null);
  const shake = useCallback(() => shakeElement(ref.current), []);
  return [ref, shake];
}
