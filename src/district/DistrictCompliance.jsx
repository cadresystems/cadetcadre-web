// District portal > Compliance: the Army annual compliance checklist.
//   Progress: every Army unit in the district and how far along it is; open
//             one to see its answers and check off the district's items.
//   Items:    the year's checklist items (section, who checks them off).
// Each unit's checklist starts the year blank. Units fill out their part from
// the school portal (/admin/compliance).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, ChevronRight, ChevronLeft, Plus, Pencil, Trash2, Copy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { useUndoableDelete } from '../contexts/UndoContext';
import AdminPageHeader from '../components/AdminPageHeader';
import AsyncButton from '../components/AsyncButton';
import { RowsSkeleton, TableSkeleton } from '../components/Skeleton';
import { useDistrict } from './DistrictContext';
import ComplianceChecklist, { ProgressBar } from './ComplianceChecklist';
import { CHECKED_BY, groupItems, schoolYearOf, schoolYearLabel, percent } from './districts';
import { card, btnPrimary, btnGhost, btnDanger, input, label, muted, fmtDate } from './ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

const ERR = 'mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300';

// The year in ?y=, else the current school year.
function useYear() {
  const [params, setParams] = useSearchParams();
  const y = Number(params.get('y')) || schoolYearOf();
  const setYear = (v) => setParams((p) => { const n = new URLSearchParams(p); n.set('y', String(v)); return n; }, { replace: true });
  return [y, setYear];
}

function YearPicker({ year, setYear }) {
  const now = schoolYearOf();
  const years = [];
  for (let y = now + 1; y >= now - 4; y--) years.push(y);
  return (
    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
      Year
      <select className={`${input} !w-auto`} value={year} onChange={(e) => setYear(Number(e.target.value))}>
        {years.map((y) => <option key={y} value={y}>{schoolYearLabel(y)}</option>)}
      </select>
    </label>
  );
}

function useItems(networkId, year) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const retry = useLoadRetry();
  const load = useCallback(async function load() {
    try {
      setItems(must(await supabase.from('compliance_items').select('*').eq('network_id', networkId).eq('school_year', year)) || []);
      retry.ok();
    } catch (e) { setError(e.message); setItems((i) => i || []); retry.failed(e, () => { setError(''); return load(); }); }
  }, [networkId, year, retry]);
  useEffect(() => { load(); }, [load]);
  return { items, setItems, load, error, setError };
}

// ── Items ──────────────────────────────────────────────────────────────────

function ItemForm({ initial = {}, sections, onSave, onCancel, saveLabel = 'Add item' }) {
  const [title, setTitle] = useState(initial.title || '');
  const [section, setSection] = useState(initial.section || '');
  const [details, setDetails] = useState(initial.details || '');
  const [by, setBy] = useState(initial.checked_by || 'unit');
  const save = async () => {
    await onSave({ title: title.trim(), section: section.trim() || null, details: details.trim() || null, checked_by: by });
    if (!initial.id) { setTitle(''); setDetails(''); }
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div>
          <label className={label} htmlFor={`it-title-${initial.id || 'new'}`}>Item</label>
          <input id={`it-title-${initial.id || 'new'}`} className={input} value={title} maxLength={200}
            placeholder="e.g. Annual property inventory signed" onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor={`it-sec-${initial.id || 'new'}`}>Section (optional)</label>
          <input id={`it-sec-${initial.id || 'new'}`} className={input} value={section} maxLength={80} list="compliance-sections"
            placeholder="e.g. Supply" onChange={(e) => setSection(e.target.value)} />
          <datalist id="compliance-sections">{sections.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
      </div>
      <div>
        <label className={label} htmlFor={`it-det-${initial.id || 'new'}`}>Details (optional)</label>
        <textarea id={`it-det-${initial.id || 'new'}`} className={`${input} min-h-[56px]`} value={details} maxLength={1000}
          placeholder="What counts as done, where the proof goes" onChange={(e) => setDetails(e.target.value)} />
      </div>
      <fieldset>
        <legend className={label}>Who checks it off</legend>
        <div className="flex flex-wrap gap-1">
          {Object.entries(CHECKED_BY).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={by === key} onClick={() => setBy(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold border transition-colors ${
                by === key ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
              {text}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className={btnGhost} onClick={onCancel}>Cancel</button>}
        <AsyncButton className={btnPrimary} onClick={save} disabled={!title.trim()} icon={initial.id ? null : <Plus size={14} />}>
          {saveLabel}
        </AsyncButton>
      </div>
    </div>
  );
}

function ItemsTab({ district, year }) {
  const { items, load, error, setError } = useItems(district.id, year);
  const [editing, setEditing] = useState(null);
  const [prev, setPrev] = useState(null);
  const { visible, removeLater } = useUndoableDelete('compliance_items');
  const shown = visible(items || []);
  const sections = useMemo(() => [...new Set((items || []).map((i) => i.section).filter(Boolean))], [items]);

  useEffect(() => {
    let alive = true;
    supabase.from('compliance_items').select('section, title, details, checked_by, sort')
      .eq('network_id', district.id).eq('school_year', year - 1)
      .then((r) => { if (alive) setPrev(r.data || []); });
    return () => { alive = false; };
  }, [district.id, year]);

  const nextSort = () => Math.max(0, ...(items || []).map((i) => i.sort || 0)) + 1;
  const add = async (row) => {
    setError('');
    try {
      must(await supabase.from('compliance_items').insert({ ...row, network_id: district.id, school_year: year, sort: nextSort() }));
      await load();
    } catch (e) { setError(/duplicate|unique/i.test(e.message) ? 'That item is already on this year\'s list.' : e.message); }
  };
  const update = async (id, row) => {
    setError('');
    try { must(await supabase.from('compliance_items').update(row).eq('id', id)); setEditing(null); await load(); }
    catch (e) { setError(/duplicate|unique/i.test(e.message) ? 'That item is already on this year\'s list.' : e.message); }
  };
  const copyLastYear = async () => {
    setError('');
    try {
      must(await supabase.from('compliance_items').insert(prev.map((p) => ({ ...p, network_id: district.id, school_year: year }))));
      await load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="space-y-5">
      {error && <div className={ERR} role="alert">{error}</div>}
      {items !== null && shown.length === 0 && prev?.length > 0 && (
        <section className={`${card} flex flex-wrap items-center gap-3`}>
          <p className="flex-1 text-sm text-slate-700 dark:text-slate-200">
            {schoolYearLabel(year - 1)} had <strong>{prev.length}</strong> item{prev.length === 1 ? '' : 's'}. Start {schoolYearLabel(year)} with the same list?
          </p>
          <AsyncButton className={btnPrimary} onClick={copyLastYear} icon={<Copy size={14} />}>Copy {prev.length} items</AsyncButton>
        </section>
      )}

      <section className={card} aria-labelledby="items-h">
        <h2 id="items-h" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 mb-1">
          {schoolYearLabel(year)} items
        </h2>
        <p className={`${muted} mb-3`}>Every Army unit in the {district.level || 'district'} gets these. You can add items any time.</p>
        {items === null ? <RowsSkeleton rows={4} avatar={false} /> : shown.length === 0 ? (
          <p className={muted}>No items yet. Add the first one below.</p>
        ) : (
          <div className="space-y-4">
            {groupItems(shown).map((g) => (
              <div key={g.section || '_'}>
                {g.section && <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1">{g.section}</h3>}
                <ul className="divide-y divide-slate-100 dark:divide-white/5">
                  {g.items.map((it) => (
                    <li key={it.id} className="py-3">
                      {editing === it.id ? (
                        <ItemForm initial={it} sections={sections} saveLabel="Save" onCancel={() => setEditing(null)}
                          onSave={(row) => update(it.id, row)} />
                      ) : (
                        <div className="flex items-start gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-white">{it.title}</span>
                            {it.details && <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 whitespace-pre-line">{it.details}</span>}
                            <span className="block mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              {CHECKED_BY[it.checked_by]} checks
                            </span>
                          </span>
                          <button type="button" className={btnGhost} aria-label={`Edit ${it.title}`} onClick={() => setEditing(it.id)}><Pencil size={14} /></button>
                          <button type="button" className={btnDanger} aria-label={`Delete ${it.title}`}
                            onClick={() => removeLater(it, {
                              message: `"${it.title}" removed (and its answers)`,
                              commit: async () => { must(await supabase.from('compliance_items').delete().eq('id', it.id)); await load(); },
                            })}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={card} aria-labelledby="add-h">
        <h2 id="add-h" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 mb-3">Add an item</h2>
        <ItemForm sections={sections} onSave={add} />
      </section>
    </div>
  );
}

// ── Progress ───────────────────────────────────────────────────────────────

function ProgressTab({ district, year }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => live(
    () => supabase.rpc('district_compliance', { p_network: district.id, p_year: year }), [],
    (data) => { setRows(data || []); setError(''); },
    (e) => { setError(e.message); setRows([]); },
  ), [district.id, year]);

  if (rows === null) return <TableSkeleton rows={5} cols={3} />;
  const total = rows[0]?.items || 0;
  const complete = rows.filter((r) => total && r.done === total).length;

  return (
    <section className={card}>
      {error && <div className={ERR} role="alert">{error}</div>}
      {rows.length === 0 ? (
        <p className={muted}>No Army units are linked to this {district.level || 'district'} yet.</p>
      ) : total === 0 ? (
        <p className={muted}>There are no items for {schoolYearLabel(year)} yet. Add them on the Items tab, and every unit's checklist starts blank.</p>
      ) : (
        <>
          <p className="text-sm text-slate-700 dark:text-slate-200 mb-3">
            <strong>{complete}</strong> of <strong>{rows.length}</strong> units are complete for {schoolYearLabel(year)} ({total} items).
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {rows.map((r) => (
              <li key={r.school_id}>
                <Link to={`/admin/district/compliance/${r.school_id}?y=${year}`}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-3 group">
                  <span className="min-w-0 sm:w-64 sm:shrink-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-[#1B6CA8]">{r.school_name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {r.last_update ? `Last update ${fmtDate(r.last_update)}` : 'Not started'}
                    </span>
                  </span>
                  <ProgressBar className="flex-1" done={r.done} total={r.items} />
                  <span className="hidden sm:inline text-xs font-bold text-slate-500 w-10 text-right">{percent(r.done, r.items)}%</span>
                  <ChevronRight size={16} className="hidden sm:block text-slate-300 group-hover:text-[#1B6CA8]" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export default function DistrictCompliance() {
  const { district } = useDistrict();
  const [year, setYear] = useYear();
  const [tab, setTab] = useState('progress');
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl w-full">
      <AdminPageHeader icon={ClipboardCheck} title="Compliance checklist"
        meta="The Army annual compliance checklist: one per unit per school year." />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex gap-1" role="tablist" aria-label="View">
          {[['progress', 'Unit progress'], ['items', 'Items']].map(([key, text]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide border transition-colors ${
                tab === key ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
              {text}
            </button>
          ))}
        </div>
        <YearPicker year={year} setYear={setYear} />
      </div>
      {tab === 'progress' ? <ProgressTab district={district} year={year} /> : <ItemsTab district={district} year={year} />}
    </div>
  );
}

// /admin/district/compliance/:schoolId: one unit's checklist, where the
// district checks off its own items.
export function DistrictComplianceUnit() {
  const { district } = useDistrict();
  const { schoolId } = useParams();
  const [year, setYear] = useYear();
  const { items, error, setError } = useItems(district.id, year);
  const [school, setSchool] = useState(null);
  const [progress, setProgress] = useState(null);
  const onProgress = useCallback((done, total) => setProgress({ done, total }), []);

  useEffect(() => live(
    () => supabase.rpc('district_compliance', { p_network: district.id, p_year: year }), [],
    (data) => setSchool((data || []).find((s) => s.school_id === schoolId) || { school_name: 'Unit' }),
    () => setSchool({ school_name: 'Unit' }),
  ), [district.id, year, schoolId]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl w-full">
      <Link to={`/admin/district/compliance?y=${year}`} className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-500 hover:text-[#1B6CA8] mb-3">
        <ChevronLeft size={14} /> All units
      </Link>
      <AdminPageHeader icon={ClipboardCheck} title={school?.school_name || 'Unit'} meta={`Compliance checklist · ${schoolYearLabel(year)}`} />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        {progress && progress.total > 0 ? <ProgressBar className="flex-1 max-w-md" done={progress.done} total={progress.total} /> : <span />}
        <YearPicker year={year} setYear={setYear} />
      </div>
      {error && <div className={ERR} role="alert">{error}</div>}
      <section className={card}>
        <p className={`${muted} mb-3`}>You can check off the items marked District or Unit or district. The unit checks off the rest from its school portal.</p>
        {items === null ? <RowsSkeleton rows={4} avatar={false} />
          : <ComplianceChecklist key={`${schoolId}-${year}`} items={items} schoolId={schoolId} viewer="district" onProgress={onProgress} onError={setError} />}
      </section>
    </div>
  );
}
