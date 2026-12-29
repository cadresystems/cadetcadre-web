// One unit's Army annual compliance checklist for one district and year:
// the items by section, with a checkbox on the ones the viewer may tick
// (viewer 'unit' on the school portal, 'district' on the district portal),
// who ticked each one and when, and a note.
//
// Loads its own answers; items come from the parent. See
// supabase/migrations/20261221080000_army_compliance.sql.

import React, { useCallback, useEffect, useState } from 'react';
import { Check, MessageSquare, Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { useOptimistic } from '../hooks/useOptimistic';
import { RowsSkeleton } from '../components/Skeleton';
import AsyncButton from '../components/AsyncButton';
import { CHECKED_BY, groupItems, canTick, percent } from './districts';
import { btnGhost, btnPrimary, input, muted, fmtDate } from './ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

export function ProgressBar({ done, total, className = '' }) {
  const pct = percent(done, total);
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <span className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden" role="progressbar"
        aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${done} of ${total} done`}>
        <span className={`block h-full rounded-full ${pct === 100 ? 'bg-emerald-500' : 'bg-[#1B6CA8]'}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">{done}/{total}</span>
    </span>
  );
}

function NoteEditor({ value, onSave, onCancel }) {
  const [text, setText] = useState(value || '');
  return (
    <div className="mt-2 space-y-2">
      <textarea className={`${input} min-h-[64px]`} value={text} maxLength={500} autoFocus
        placeholder="e.g. Signed by the SAI on 9/12; copy in the supply binder" onChange={(e) => setText(e.target.value)} />
      <div className="flex justify-end gap-2">
        <button type="button" className={btnGhost} onClick={onCancel}>Cancel</button>
        <AsyncButton className={btnPrimary} onClick={() => onSave(text)}>Save note</AsyncButton>
      </div>
    </div>
  );
}

function ItemRow({ item, check, viewer, people, onTick, onNote }) {
  const [editing, setEditing] = useState(false);
  const mine = canTick(item, viewer);
  const done = !!check?.done;
  const by = check?.done_by && people[check.done_by];

  return (
    <li className="py-3 flex gap-3">
      {mine ? (
        <button type="button" role="checkbox" aria-checked={done} onClick={() => onTick(item, !done)}
          aria-label={`${done ? 'Uncheck' : 'Check off'} ${item.title}`}
          className={`mt-0.5 h-6 w-6 shrink-0 rounded-md border-2 flex items-center justify-center transition-colors ${
            done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-white/20 hover:border-[#1B6CA8]'}`}>
          {done && <Check size={16} strokeWidth={3} />}
        </button>
      ) : (
        <span className={`mt-0.5 h-6 w-6 shrink-0 rounded-md flex items-center justify-center ${
          done ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 dark:bg-white/5 text-slate-400'}`}
          title={`${CHECKED_BY[item.checked_by]} checks this`} aria-label={done ? 'Done' : 'Not done'}>
          {done ? <Check size={16} strokeWidth={3} /> : <Lock size={12} />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${done ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
          {item.title}
        </span>
        {item.details && <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 whitespace-pre-line">{item.details}</span>}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          {item.checked_by !== 'unit' && (
            <span className="font-bold uppercase tracking-wide">{item.checked_by === 'district' ? 'District checks' : 'Unit or district'}</span>
          )}
          {!mine && item.checked_by === 'unit' && <span className="font-bold uppercase tracking-wide">Unit checks</span>}
          {done && <span>Done{by ? ` by ${by}` : ''}{check.done_at ? ` · ${fmtDate(check.done_at)}` : ''}</span>}
          {mine && !editing && (
            <button type="button" className="inline-flex items-center gap-1 hover:text-[#1B6CA8]" onClick={() => setEditing(true)}>
              <MessageSquare size={12} /> {check?.note ? 'Edit note' : 'Add note'}
            </button>
          )}
        </span>
        {check?.note && !editing && (
          <span className="block mt-1.5 text-xs text-slate-700 dark:text-slate-300 rounded-md bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 whitespace-pre-line">
            {check.note}
          </span>
        )}
        {editing && (
          <NoteEditor value={check?.note} onCancel={() => setEditing(false)}
            onSave={async (text) => { await onNote(item, text); setEditing(false); }} />
        )}
      </span>
    </li>
  );
}

export default function ComplianceChecklist({ items, schoolId, viewer, onProgress, onError }) {
  const [checks, setChecks] = useState(null);
  const [people, setPeople] = useState({});
  const opt = useOptimistic();
  const itemIds = items.map((i) => i.id).join(',');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try {
      const ids = itemIds ? itemIds.split(',') : [];
      const rows = ids.length
        ? must(await supabase.from('compliance_checks').select('*').eq('school_id', schoolId).in('item_id', ids)) || []
        : [];
      setChecks(Object.fromEntries(rows.map((r) => [r.item_id, r])));
      const who = [...new Set(rows.map((r) => r.done_by).filter(Boolean))];
      if (who.length) {
        const names = must(await supabase.rpc('compliance_people', { p_ids: who })) || [];
        setPeople(Object.fromEntries(names.map((n) => [n.user_id, n.full_name])));
      }
      retry.ok();
    } catch (e) { onError?.(e.message); setChecks((c) => c || {}); retry.failed(e, () => { onError?.(''); return load(); }); }
  }, [itemIds, schoolId, onError, retry]);
  useEffect(() => { load(); }, [load]);

  const save = async (item, patch) => {
    const row = must(await supabase.from('compliance_checks')
      .upsert({ item_id: item.id, school_id: schoolId, done: !!checks[item.id]?.done, note: checks[item.id]?.note || null, ...patch },
        { onConflict: 'item_id,school_id' })
      .select().single());
    setChecks((c) => ({ ...c, [item.id]: row }));
    if (row.done_by && !people[row.done_by]) {
      const names = must(await supabase.rpc('compliance_people', { p_ids: [row.done_by] })) || [];
      setPeople((p) => ({ ...p, ...Object.fromEntries(names.map((n) => [n.user_id, n.full_name])) }));
    }
  };

  const shown = checks
    ? Object.fromEntries(items.map((i) => {
      const done = opt.read(`c:${i.id}`, !!checks[i.id]?.done);
      return [i.id, checks[i.id] || done ? { ...(checks[i.id] || {}), done } : undefined];
    }))
    : {};
  const doneCount = items.filter((i) => shown[i.id]?.done).length;
  useEffect(() => { if (checks) onProgress?.(doneCount, items.length); }, [checks, doneCount, items.length, onProgress]);

  if (checks === null) return <RowsSkeleton rows={4} avatar={false} />;
  if (items.length === 0) return <p className={muted}>The district hasn't added any items for this year yet.</p>;

  return (
    <div className="space-y-5">
      {groupItems(items).map((g) => (
        <section key={g.section || '_'} aria-label={g.section || 'Items'}>
          {g.section && (
            <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-3">
              {g.section}
              <ProgressBar className="max-w-[160px] flex-1" done={g.items.filter((i) => shown[i.id]?.done).length} total={g.items.length} />
            </h3>
          )}
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {g.items.map((it) => (
              <ItemRow key={it.id} item={it} check={shown[it.id]} viewer={viewer} people={people}
                onTick={(item, done) => opt.set(`c:${item.id}`, !!checks[item.id]?.done, done, () => save(item, { done }))}
                onNote={(item, note) => save(item, { note: note.trim() || null })} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
