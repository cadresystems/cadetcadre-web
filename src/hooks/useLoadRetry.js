// src/hooks/useLoadRetry.js
//
// For a page that loads once with its own function instead of live(): puts a
// failed load on the "Some of this page didn't load. Try again" list
// (src/lib/loadFailures.js), and takes it off when it works or the page closes.
//
//   const retry = useLoadRetry();
//   const load = useCallback(async function load() {
//     try { setRows(must(await ...)); retry.ok(); }
//     catch (e) { setError(e.message); retry.failed(e, () => { setError(''); return load(); }); }
//   }, [retry]);

import { useEffect, useMemo } from 'react';
import { isRefused, loadFailed, loadOk } from '../lib/loadFailures';

export function useLoadRetry() {
  const retry = useMemo(() => {
    const id = Symbol('load');
    let open = true;
    return {
      ok: () => loadOk(id),
      failed: (e, again) => { if (open && !isRefused(e)) { loadOk(id); loadFailed(id, again); } },
      mount: () => { open = true; return () => { open = false; loadOk(id); }; },
    };
  }, []);
  useEffect(() => retry.mount(), [retry]);
  return retry;
}
