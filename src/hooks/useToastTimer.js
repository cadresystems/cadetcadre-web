// src/hooks/useToastTimer.js
//
// The countdown behind a page's own toast ("Saved", "Couldn't save"). Holding
// the mouse over the toast, or focusing something in it, stops the countdown,
// so it never disappears while someone is reading it. (Undo toasts have the
// same behavior built in: src/contexts/UndoContext.jsx.)
//
//   const toastTimer = useToastTimer();
//   const showToast = (msg) => { setToast(msg); toastTimer.start(() => setToast(null), 3500); };
//   {toast && <div {...toastTimer.hold}>{toast}</div>}
//
// Starting it again (a second toast) cancels the first countdown, so an old
// timer can't close a newer toast early.

import { useEffect, useMemo } from 'react';

// After the mouse leaves, the toast stays at least this long.
export const MIN_AFTER_HOVER = 1200;

export function createToastTimer() {
  let timer = null;
  let close = null;
  let startedAt = 0;
  let remaining = 0;
  let held = false;

  const run = (ms) => {
    clearTimeout(timer);
    startedAt = Date.now();
    remaining = ms;
    timer = setTimeout(() => { timer = null; held = false; const fn = close; close = null; fn?.(); }, ms);
  };
  const pause = () => {
    if (held || !close) return;
    held = true;
    clearTimeout(timer);
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  };
  const resume = () => {
    if (!held) return;
    held = false;
    if (close) run(Math.max(remaining, MIN_AFTER_HOVER));
  };

  return {
    // A new toast starts its own countdown. The one it replaces may have been
    // held; if the mouse is still there, the next move holds this one too.
    start(onClose, ms) { held = false; close = onClose; run(ms); },
    stop() { clearTimeout(timer); timer = null; close = null; held = false; },
    hold: {
      onMouseEnter: pause, onMouseMove: pause, onMouseLeave: resume, onFocus: pause, onBlur: resume,
    },
  };
}

export function useToastTimer() {
  const timer = useMemo(() => createToastTimer(), []);
  useEffect(() => () => timer.stop(), [timer]);
  return timer;
}
