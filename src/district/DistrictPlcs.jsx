// District portal > PLCs: every Professional Learning Community group in the
// district. The Commander creates groups, picks their leaders and puts
// instructors from different schools in them; MPC and Staff see them all.
// A group opens at /admin/district/plcs/:groupId.

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { UsersRound, Plus, Crown, ChevronRight, ArrowLeft, Save, X, UserRoundX } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import AsyncButton from '../components/AsyncButton';
import { CardGridSkeleton } from '../components/Skeleton';
import { useDistrict } from './DistrictContext';
import PlcGroupView, { LeaderSelect } from './PlcGroupView';
import { nextGroupName } from './districts';
import { card, btnPrimary, btnGhost, input, label, muted, fmtDate } from './ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

const page = 'p-4 sm:p-6 lg:p-8 max-w-6xl w-full';

export default function DistrictPlcs() {
  const { district, isCommander } = useDistrict();
  const navigate = useNavigate();
  const [groups, setGroups] = useState(null);
  const [instructors, setInstructors] = useState([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try {
      const [g, i] = await Promise.all([
        supabase.rpc('plc_groups_overview', { p_network: district.id }),
        supabase.rpc('district_instructors', { p_network: district.id }),
      ]);
      setGroups(must(g) || []);
      setInstructors(must(i) || []);
      setError('');
      retry.ok();
    } catch (e) { setError(e.message); setGroups((x) => x || []); retry.failed(e, () => { setError(''); return load(); }); }
  }, [district.id, retry]);

  useEffect(() => { load(); }, [load]);

  const unassigned = instructors.filter((i) => i.kind === 'instructor' && !i.group_id
    && !(groups || []).some((g) => g.leader_id === i.user_id));

  return (
    <div className={page}>
      <AdminPageHeader icon={UsersRound} title="PLCs"
        meta={`Professional Learning Communities: district-wide groups that mix instructors from different schools.`} />
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {isCommander && !creating && (
        <button type="button" className={`${btnPrimary} mb-5`} onClick={() => setCreating(true)}><Plus size={14} /> New group</button>
      )}
      {isCommander && creating && (
        <NewGroup networkId={district.id} instructors={instructors} names={(groups || []).map((g) => g.name)}
          onCancel={() => setCreating(false)}
          onCreated={(id) => { setCreating(false); navigate(`/admin/district/plcs/${id}`); }} />
      )}

      {groups === null ? <CardGridSkeleton count={4} cols={2} /> : (
        <>
          {groups.length === 0 && (
            <div className={`${card} text-center py-10`}>
              <UsersRound size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">No PLC groups yet</p>
              <p className={muted}>{isCommander ? 'Create Group A to get started.' : 'The district\'s Commander creates the groups.'}</p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <Link key={g.id} to={`/admin/district/plcs/${g.id}`}
                className={`${card} group block min-w-0 hover:border-[#1B6CA8]/40 transition-colors`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white truncate">{g.name}</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-1 truncate">
                      <Crown size={13} className="text-[#C9A84C] shrink-0" />
                      {g.leader_name ? <>{g.leader_name}{g.leader_school ? <span className="text-slate-400"> · {g.leader_school}</span> : null}</> : <span className="text-amber-600 dark:text-amber-400">No leader yet</span>}
                    </p>
                  </div>
                  <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8] transition-colors shrink-0 mt-1" />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <Stat label="Instructors" value={g.members + (g.leader_id ? 1 : 0)} />
                  <Stat label="Meetings" value={g.meetings} />
                  <Stat label="Last met" value={g.last_met_on ? fmtDate(g.last_met_on) : '—'} small />
                </dl>
              </Link>
            ))}
          </div>

          {unassigned.length > 0 && (
            <section className={`${card} mt-6`} aria-labelledby="unassigned">
              <h2 id="unassigned" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 flex items-center gap-2 mb-1">
                <UserRoundX size={15} /> Not in a group ({unassigned.length})
              </h2>
              <p className={`${muted} mb-3`}>
                {isCommander ? 'Open a group and use Add instructors to place them.' : 'Instructors in the district who aren\'t in a PLC yet.'}
              </p>
              <ul className="grid sm:grid-cols-2 gap-x-6 divide-y divide-slate-100 dark:divide-white/5">
                {unassigned.map((i) => (
                  <li key={i.user_id} className="py-2 text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">{i.full_name}</span>
                    <span className="text-slate-500 dark:text-slate-400"> · {i.school_name}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label: l, value, small }) {
  return (
    <div className="min-w-0 rounded-md bg-slate-50 dark:bg-white/[0.03] px-2 py-2">
      <dd className={`${small ? 'text-xs sm:text-sm leading-tight py-0.5' : 'text-xl'} font-bold text-slate-900 dark:text-white`}>{value}</dd>
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{l}</dt>
    </div>
  );
}

function NewGroup({ networkId, instructors, names, onCancel, onCreated }) {
  const [name, setName] = useState(() => nextGroupName(names));
  const [leaderId, setLeaderId] = useState('');
  const [error, setError] = useState('');

  const create = async () => {
    try {
      const row = must(await supabase.from('plc_groups')
        .insert({ network_id: networkId, name: name.trim(), leader_id: leaderId || null }).select('id').single());
      onCreated(row.id);
    } catch (e) { setError(e.code === '23505' ? 'Another group in the district already has that name.' : e.message); }
  };

  return (
    <div className={`${card} mb-5 space-y-3`}>
      <h2 className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">New group</h2>
      {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="new-plc-name">Name</label>
          <input id="new-plc-name" className={input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="new-plc-leader">Leader</label>
          <LeaderSelect id="new-plc-leader" value={leaderId} onChange={setLeaderId} instructors={instructors} />
        </div>
      </div>
      <p className={muted}>The leader takes attendance and writes the meeting notes. You can change the leader any time.</p>
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={onCancel}><X size={14} /> Cancel</button>
        <AsyncButton className={btnPrimary} onClick={create} disabled={!name.trim()} icon={<Save size={14} />}>Create group</AsyncButton>
      </div>
    </div>
  );
}

export function DistrictPlcGroup() {
  const { groupId } = useParams();
  const { district, isCommander } = useDistrict();
  const navigate = useNavigate();
  return (
    <div className={page}>
      <Link to="/admin/district/plcs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B6CA8] hover:underline mb-4">
        <ArrowLeft size={14} /> All PLCs
      </Link>
      <PlcGroupView groupId={groupId} networkId={district.id} canManage={isCommander}
        onDeleted={() => navigate('/admin/district/plcs')} />
    </div>
  );
}
