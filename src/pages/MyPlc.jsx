// School portal > My PLC (/admin/plc): the district PLC groups an instructor
// leads or is in. Leaders take attendance and write notes here; members read
// them. The district's Commander manages groups from /admin/district.

import React, { useEffect, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AdminPageHeader from '../components/AdminPageHeader';
import { AdminPageSkeleton } from '../components/Skeleton';
import PlcGroupView from '../district/PlcGroupView';

export default function MyPlc() {
  const [plcs, setPlcs] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('my_plcs').then(({ data, error: e }) => {
      if (e) setError(e.message);
      setPlcs(data || []);
      setSelected((cur) => cur || data?.[0]?.id || null);
    });
  }, []);

  if (plcs === null) return <AdminPageSkeleton variant="detail" />;
  const plc = plcs.find((p) => p.id === selected);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl w-full">
      <AdminPageHeader icon={UsersRound} title="My PLC"
        meta={plc ? `${plc.network_name} Professional Learning Community` : 'District Professional Learning Communities'} />
      {error && <p className="mb-4 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {plcs.length === 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-8 text-center">
          <p className="font-semibold text-slate-700 dark:text-slate-200">You're not in a PLC group yet</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Your district's Commander puts instructors in groups.</p>
        </div>
      )}
      {plcs.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5" role="tablist">
          {plcs.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={p.id === selected} onClick={() => setSelected(p.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wide border transition-colors ${
                p.id === selected ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
              {p.name} · {p.network_name}
            </button>
          ))}
        </div>
      )}
      {plc && <PlcGroupView key={plc.id} groupId={plc.id} networkId={plc.network_id} canManage={plc.can_manage} />}
    </div>
  );
}
