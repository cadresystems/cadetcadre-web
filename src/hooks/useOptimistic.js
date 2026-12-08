// src/hooks/useOptimistic.js
//
// Optimistic values for quick, low-risk actions (ticking a task done, marking
// attendance). The screen shows the new value the moment the user taps, the
// write goes to the server in the background, and if it fails the old value
// comes back with an error toast.
//
//   const opt = useOptimistic();
//   const done = opt.read(`task:${task.id}`, task.completed);      // shown value
//   <button onClick={() => opt.set(`task:${task.id}`, task.completed, !task.completed,
//            () => saveTask(task.id, !task.completed))} />
//
// The override stays only while the server copy still shows the value it had
// when the user tapped. Once the live query reloads with the new value (or
// someone else changes it) the server copy wins again, so nothing flickers.

import { useCallback, useRef, useState } from 'react';
import { useUndo } from '../contexts/UndoContext';

export function useOptimistic() {
  const [overrides, setOverrides] = useState(() => new Map());
  const undo = useUndo();
  const seq = useRef(0);

  const read = useCallback((key, serverValue) => {
    const o = overrides.get(key);
    return o && Object.is(o.base, serverValue) ? o.value : serverValue;
  }, [overrides]);

  const pending = useCallback((key) => overrides.has(key), [overrides]);

  const clear = useCallback((key, token) => {
    setOverrides(prev => {
      if (prev.get(key)?.token !== token) return prev;
      const next = new Map(prev); next.delete(key); return next;
    });
  }, []);

  const set = useCallback(async (key, serverValue, value, write, { errorMessage } = {}) => {
    const token = ++seq.current;
    setOverrides(prev => new Map(prev).set(key, { base: serverValue, value, token }));
    try {
      await write();
      // Leave the override until the live reload lands; drop it later as
      // housekeeping (read() already ignores it once the server catches up).
      setTimeout(() => clear(key, token), 10000);
    } catch (e) {
      console.error(e);
      clear(key, token);
      undo?.showError(errorMessage || `Couldn't save. ${e?.message || 'Please try again.'}`);
    }
  }, [clear, undo]);

  return { read, set, pending };
}
