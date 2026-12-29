// District portal > Schools: every school whose JROTC unit is under the
// district, and "Visit", which opens that school's portal the way its SAI
// sees it, view only (src/lib/visit.js, docs/DISTRICT_PORTAL.md).

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { School, LogIn } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { startVisit } from '../lib/visit';
import { useAuth } from '../contexts/AuthContext';
import AdminPageHeader from '../components/AdminPageHeader';
import { TableSkeleton } from '../components/Skeleton';
import { useDistrict } from './DistrictContext';
import { card, btnPrimary, input, muted } from './ui';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function DistrictSchools() {
  const { district } = useDistrict();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState(() => (params.get('visit') === 'ended'
    ? 'Your visit ended. Open the school again to keep looking.' : ''));
  const word = district.level === 'regiment' ? 'regiment' : 'district';

  useEffect(() => {
    let alive = true;
    supabase.rpc('district_schools', { p_network: district.id }).then((r) => {
      if (!alive) return;
      try { setRows(must(r) || []); } catch (e) { setError(e.message); setRows([]); }
    });
    return () => { alive = false; };
  }, [district.id]);

  const visit = async (s) => {
    setOpening(s.school_id); setError('');
    try {
      must(await supabase.rpc('visit_school', { p_network: district.id, p_school: s.school_id }));
      startVisit({ schoolId: s.school_id, schoolName: s.school_name, networkName: district.name, userId: user.uid });
    } catch (e) { setError(e.message); setOpening(null); }
  };

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter((s) => !q || [s.school_name, s.city].some((v) => (v || '').toLowerCase().includes(q)));

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full">
      <AdminPageHeader icon={School} title="Schools"
        meta="Visit a school to see its portal and records the way its SAI does. Visits are view only." />
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {rows === null ? <TableSkeleton rows={5} cols={3} /> : (
        <section className={card} aria-label="Schools">
          {rows.length > 6 && (
            <input className={`${input} mb-3 max-w-sm`} type="search" placeholder="Find a school" aria-label="Find a school"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
          {shown.length === 0 ? (
            <p className={muted}>{rows.length === 0
              ? `No school's JROTC unit is linked to this ${word} yet. CadetCadre places a school under its ${word} during setup.`
              : 'No school matches.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {shown.map((s) => (
                <li key={s.school_id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{s.school_name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {[[s.city, s.state].filter(Boolean).join(', '), plural(s.cadets, 'cadet'), plural(s.instructors, 'instructor')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {s.last_visit && <span className="text-xs text-slate-500 dark:text-slate-400">Last visit {new Date(s.last_visit).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>}
                  {s.can_visit && (
                    <button type="button" className={`${btnPrimary} min-h-[44px] lg:min-h-[36px]`} disabled={opening !== null} aria-busy={opening === s.school_id || undefined}
                      onClick={() => visit(s)} aria-label={`Visit ${s.school_name}`}>
                      <LogIn size={14} aria-hidden="true" /> {opening === s.school_id ? 'Opening' : 'Visit'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {rows.length > 0 && !rows.some((s) => s.can_visit) && (
            <p className={`${muted} mt-3`}>Only the {word}&rsquo;s own Commander, Military Property Custodian and Staff can visit its schools.</p>
          )}
        </section>
      )}
    </div>
  );
}
