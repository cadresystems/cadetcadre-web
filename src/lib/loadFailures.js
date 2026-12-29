// src/lib/loadFailures.js
//
// Which of the page's loads have failed, so the page can say so and offer
// "Try again" instead of showing a placeholder (or an empty list) forever.
// live() in src/lib/db.js reports here; src/components/LoadRetry.jsx shows
// it. A load is off the list again as soon as it succeeds or its page closes.

const failed = new Map(); // id -> retry function
const listeners = new Set();
let snapshot = 0;

// Being refused (no permission) isn't a failed load: asking again wouldn't
// change the answer.
const REFUSED = new Set(['42501', 'PGRST301', 'PGRST302']);
export const isRefused = (e) => REFUSED.has(e?.code);

function changed() {
  snapshot = failed.size;
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-load-failed', snapshot > 0);
  listeners.forEach((fn) => fn());
}

export function loadFailed(id, retry) {
  if (failed.has(id)) return;
  failed.set(id, retry);
  changed();
}

export function loadOk(id) {
  if (failed.delete(id)) changed();
}

// Runs every failed load again. They stay listed until they succeed.
export const retryFailedLoads = () => Promise.all([...failed.values()].map((retry) => retry()));

export const subscribeLoadFailures = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const loadFailureCount = () => snapshot;
