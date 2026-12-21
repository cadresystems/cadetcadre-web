// District portal > DD 3200: every instructor in the district and their
// newest DD 3200, with who is still missing one. Opening a form is logged by
// nothing extra: it goes through a one-time ticket checked by the database.

import React, { useEffect, useState } from 'react';
import { FileText, Eye, CircleCheck, CircleAlert } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import { TableSkeleton } from '../components/Skeleton';
import { openPrivateFile } from '../lib/privateFiles';
import { useDistrict } from './DistrictContext';
import PersonnelNotice from './PersonnelNotice';
import { card, btnGhost, muted, fmtDate } from './ui';

const FILTERS = [['all', 'All'], ['missing', 'Missing'], ['on_file', 'On file']];

export default function DistrictDd3200() {
  const { district, isMember } = useDistrict();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isMember !== true) return undefined;
    let alive = true;
    supabase.rpc('district_dd3200', { p_network: district.id }).then((r) => {
      if (!alive) return;
      try { setRows(must(r) || []); } catch (e) { setError(e.message); setRows([]); }
    });
    return () => { alive = false; };
  }, [district.id, isMember]);

  const onFile = (rows || []).filter((r) => r.form_id).length;
  const shown = (rows || []).filter((r) => filter === 'all' || (filter === 'missing' ? !r.form_id : !!r.form_id));

  const open = async (r) => {
    try { await openPrivateFile('dd3200', r.form_id); } catch (e) { setError(e.message); }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full">
      <AdminPageHeader icon={FileText} title="DD 3200"
        meta="Instructors upload their own DD 3200 from their school portal. You see every instructor's newest one." />
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {isMember === false ? <PersonnelNotice /> : rows === null ? <TableSkeleton rows={6} cols={4} /> : (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <p className="text-sm text-slate-700 dark:text-slate-200">
              <strong>{onFile}</strong> of <strong>{rows.length}</strong> instructors have one on file.
            </p>
            <div className="flex gap-1" role="tablist" aria-label="Filter">
              {FILTERS.map(([key, text]) => (
                <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide border transition-colors ${
                    filter === key ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className={muted}>{rows.length === 0 ? 'No instructors in the district yet.' : 'No one here.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {shown.map((r) => (
                <li key={r.user_id} className="flex flex-wrap items-center gap-3 py-3">
                  {r.form_id
                    ? <CircleCheck size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" aria-label="On file" />
                    : <CircleAlert size={18} className="text-amber-500 shrink-0" aria-label="Missing" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{r.full_name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{r.role_label} · {r.school_name}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 text-right">
                    {r.form_id ? <>Uploaded {fmtDate(r.uploaded_at)}{r.uploads > 1 ? ` · ${r.uploads} versions` : ''}</> : 'Not uploaded'}
                  </span>
                  {r.form_id && <button type="button" className={btnGhost} onClick={() => open(r)}><Eye size={14} /> View</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
