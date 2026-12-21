// School portal > Compliance checklist (/admin/compliance): the unit's Army
// annual compliance checklist from its district. SAI, AI and roles with the
// "Work on the compliance checklist" permission check off the unit's items;
// the district sees the progress and checks off its own items.

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must, getCurrentSchool } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import { RowsSkeleton } from '../components/Skeleton';
import ComplianceChecklist, { ProgressBar } from '../district/ComplianceChecklist';
import { schoolYearOf, schoolYearLabel } from '../district/districts';
import { card, input, muted } from '../district/ui';

function DistrictChecklist({ district, schoolId, year, onError }) {
  const [items, setItems] = useState(null);
  const [progress, setProgress] = useState(null);
  const onProgress = useCallback((done, total) => setProgress({ done, total }), []);
  useEffect(() => {
    let alive = true;
    supabase.from('compliance_items').select('*').eq('network_id', district.network_id).eq('school_year', year).then((r) => {
      if (!alive) return;
      try { setItems(must(r) || []); } catch (e) { onError(e.message); setItems([]); }
    });
    return () => { alive = false; };
  }, [district.network_id, year, onError]);

  return (
    <section className={card} aria-labelledby={`d-${district.network_id}`}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h2 id={`d-${district.network_id}`} className="text-base font-black text-slate-900 dark:text-white flex-1 min-w-0">{district.name}</h2>
        {progress && progress.total > 0 && <ProgressBar className="w-full sm:w-64" done={progress.done} total={progress.total} />}
      </div>
      {items === null ? <RowsSkeleton rows={4} avatar={false} />
        : <ComplianceChecklist key={year} items={items} schoolId={schoolId} viewer="unit" onProgress={onProgress} onError={onError} />}
    </section>
  );
}

export default function MyCompliance() {
  const [districts, setDistricts] = useState(null);
  const [school, setSchool] = useState(null);
  const [year, setYear] = useState(schoolYearOf());
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([getCurrentSchool(), supabase.rpc('my_compliance_districts')]).then(([s, r]) => {
      if (!alive) return;
      setSchool(s);
      try { setDistricts(must(r) || []); } catch (e) { setError(e.message); setDistricts([]); }
    });
    return () => { alive = false; };
  }, []);

  const now = schoolYearOf();
  const years = [now + 1, now, now - 1, now - 2];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl w-full">
      <AdminPageHeader icon={ClipboardCheck} title="Compliance checklist" meta="The Army annual compliance checklist for your unit." />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <p className={`${muted} flex items-start gap-2 flex-1 min-w-[240px]`}>
          <Eye size={16} className="text-[#1B6CA8] shrink-0 mt-0.5" />
          Your district sees your progress as you go and checks off some items itself.
        </p>
        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Year
          <select className={`${input} !w-auto`} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{schoolYearLabel(y)}</option>)}
          </select>
        </label>
      </div>
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {districts === null ? <div className={card}><RowsSkeleton rows={4} avatar={false} /></div>
        : districts.length === 0 ? (
          <section className={card}>
            <p className={muted}>
              {school && school.branch !== 'army'
                ? 'The annual compliance checklist is for Army JROTC units.'
                : 'Your unit isn\'t linked to a district yet, so there is no checklist. CadetCadre places your school under its district during setup.'}
            </p>
          </section>
        ) : (
          <div className="space-y-5">
            {districts.map((d) => (
              <DistrictChecklist key={`${d.network_id}-${year}`} district={d} schoolId={school?.id} year={year} onError={setError} />
            ))}
          </div>
        )}
    </div>
  );
}
