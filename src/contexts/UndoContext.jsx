// src/contexts/UndoContext.jsx
//
// Undo toasts for everyday deletes. Instead of an "Are you sure?" dialog the
// item disappears right away and a toast at the bottom of the screen offers
// Undo for 5 seconds; the delete only reaches the server when the time runs
// out. Big or permanent deletes (an account, a whole board, every score for
// a year) still use the confirm dialog in ConfirmContext.
//
// Usage, in a page that lists rows:
//   const { removeLater, visible } = useUndoableDelete('announcements');
//   const rows = visible(announcements);             // hides pending deletes
//   removeLater(item, {
//     message: `Deleted "${item.title}"`,
//     commit: async () => must(await supabase.from('announcements').delete().eq('id', item.id)),
//   });
//
// Hovering (or focusing) the toast pauses its timer. Closing the tab while a
// toast is up sends the pending deletes straight away, so nothing is lost.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, X, AlertTriangle } from 'lucide-react';
import { createToastTimer } from '../hooks/useToastTimer';

export const UNDO_MS = 5000;

const UndoContext = createContext(null);

let seq = 0;

function Toast({ toast, onUndo, onDismiss, onPause, onResume }) {
  const error = toast.kind === 'error';
  return (
    <div
      role={error ? 'alert' : 'status'}
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      className="pointer-events-auto relative w-full sm:w-auto sm:min-w-[340px] max-w-md overflow-hidden rounded-xl border border-[#1F3247] bg-[#0D1B2A] text-white shadow-2xl shadow-black/40"
      style={{ animation: 'cc-toast-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1) both' }}
    >
      {/* Outer rounded-xl (8px) with 1px border and 6px padding: inner
          controls get 8 - 1 - 6 = 1 → floor of 4px (rounded-sm). */}
      <div className="flex items-center gap-2 p-1.5 pl-4">
        {error && <AlertTriangle size={16} className="text-red-400 shrink-0" aria-hidden />}
        <p className="flex-1 min-w-0 py-1.5 text-sm font-medium truncate">{toast.message}</p>
        {!error && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm font-bold text-[#C9A84C] hover:bg-white/10 transition-colors"
          >
            <Undo2 size={15} aria-hidden /> Undo
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={error ? 'Dismiss' : 'Delete now'}
          title={error ? 'Dismiss' : 'Delete now'}
          className="rounded-sm p-1.5 text-[#8296AD] hover:text-white hover:bg-white/10 transition-colors"
        >
          <X size={15} aria-hidden />
        </button>
      </div>
      {!error && (
        <span
          aria-hidden
          className="absolute left-0 bottom-0 h-0.5 w-full origin-left bg-[#C9A84C]"
          style={{
            animation: `cc-countdown ${UNDO_MS}ms linear forwards`,
            animationPlayState: toast.paused ? 'paused' : 'running',
          }}
        />
      )}
    </div>
  );
}

export function UndoProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [hidden, setHidden] = useState(() => new Set());
  // Live bookkeeping for each pending delete, outside React state so timers
  // and the pagehide flush always see the latest.
  const pending = useRef(new Map());
  const errorTimers = useRef(new Map());   // error toasts: id -> its countdown

  const unhide = useCallback((key) => {
    setHidden(prev => { const next = new Set(prev); next.delete(key); return next; });
  }, []);
  const drop = useCallback((id) => setToasts(t => t.filter(x => x.id !== id)), []);

  const showError = useCallback((message) => {
    const id = ++seq;
    setToasts(t => [...t, { id, kind: 'error', message }]);
    const timer = createToastTimer();
    errorTimers.current.set(id, timer);
    timer.start(() => { errorTimers.current.delete(id); drop(id); }, 6000);
  }, [drop]);

  const commit = useCallback(async (id) => {
    const p = pending.current.get(id);
    if (!p) return;
    pending.current.delete(id);
    clearTimeout(p.timer);
    drop(id);
    try {
      await p.commit();
      // Leave it hidden: the live query drops the row on its next reload.
      setTimeout(() => unhide(p.key), 4000);
    } catch (e) {
      console.error(e);
      unhide(p.key);
      p.onError?.(e);
      showError(`Couldn't delete. ${e?.message || 'Please try again.'}`);
    }
  }, [drop, unhide, showError]);

  const startTimer = useCallback((id, ms) => {
    const p = pending.current.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    p.startedAt = Date.now();
    p.remaining = ms;
    p.timer = setTimeout(() => commit(id), ms);
  }, [commit]);

  const schedule = useCallback(({ key, message, commit: run, onUndo, onError }) => {
    const id = ++seq;
    pending.current.set(id, { key, commit: run, onUndo, onError });
    if (key) setHidden(prev => new Set(prev).add(key));
    setToasts(t => [...t, { id, kind: 'undo', message, paused: false }]);
    startTimer(id, UNDO_MS);
    return id;
  }, [startTimer]);

  const undo = useCallback((id) => {
    const p = pending.current.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.current.delete(id);
    if (p.key) unhide(p.key);
    p.onUndo?.();
    drop(id);
  }, [unhide, drop]);

  const pause = useCallback((id) => {
    errorTimers.current.get(id)?.hold.onMouseEnter();
    const p = pending.current.get(id);
    if (!p || p.paused) return;
    clearTimeout(p.timer);
    p.paused = true;
    p.remaining = Math.max(0, p.remaining - (Date.now() - p.startedAt));
    setToasts(t => t.map(x => x.id === id ? { ...x, paused: true } : x));
  }, []);
  const resume = useCallback((id) => {
    errorTimers.current.get(id)?.hold.onMouseLeave();
    const p = pending.current.get(id);
    if (!p || !p.paused) return;
    p.paused = false;
    startTimer(id, Math.max(p.remaining, 1200));
    setToasts(t => t.map(x => x.id === id ? { ...x, paused: false } : x));
  }, [startTimer]);

  // Leaving the page (closing the tab, signing out with a reload) sends what's
  // waiting instead of dropping it.
  useEffect(() => {
    const flush = () => { for (const id of [...pending.current.keys()]) commit(id); };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [commit]);

  // Ctrl/Cmd+Z undoes the newest delete, unless the user is typing.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.key === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey)) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
      const ids = [...pending.current.keys()];
      if (!ids.length) return;
      e.preventDefault();
      undo(ids[ids.length - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);

  const value = useMemo(() => ({ schedule, hidden, showError }), [schedule, hidden, showError]);

  return (
    <UndoContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[9998] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map(t => (
          <Toast
            key={t.id}
            toast={t}
            onUndo={() => undo(t.id)}
            onDismiss={() => (t.kind === 'error' ? drop(t.id) : commit(t.id))}
            onPause={() => pause(t.id)}
            onResume={() => resume(t.id)}
          />
        ))}
      </div>
    </UndoContext.Provider>
  );
}

export const useUndo = () => useContext(UndoContext);

/**
 * Per-list helper. `scope` keeps keys apart between tables (ids can repeat).
 *   visible(rows)  rows minus the ones waiting to be deleted
 *   removeLater(row, { message, commit, onUndo, idField })
 */
export function useUndoableDelete(scope) {
  const ctx = useContext(UndoContext);
  const hidden = ctx?.hidden;
  const visible = useCallback(
    (rows, idField = 'id') => (rows && hidden?.size ? rows.filter(r => !hidden.has(`${scope}:${r?.[idField]}`)) : rows),
    [hidden, scope],
  );
  const isPending = useCallback((id) => !!hidden?.has(`${scope}:${id}`), [hidden, scope]);
  const removeLater = useCallback((row, { message, commit, onUndo, onError, idField = 'id' }) => {
    const id = typeof row === 'object' && row !== null ? row[idField] : row;
    if (!ctx) { commit().catch(console.error); return; }   // outside the provider: delete now
    ctx.schedule({ key: `${scope}:${id}`, message, commit, onUndo, onError });
  }, [ctx, scope]);
  return { visible, removeLater, isPending };
}
