// Home dashboard panels for instructors (SAI and AI) on /admin/my.
//
// Instructors aren't cadets, so they have no ribbons, Cadet Challenge scores
// or service hours. Their home shows what they turn in or complete instead:
// their DD 3200, their First Aid/CPR/AED certification, their district PLC
// group and what's coming due. CadetPortal keeps the shared right column
// (chain of command, events, announcements).

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, HeartPulse, UsersRound, CalendarClock, ChevronRight, CheckCircle2, AlertCircle, Clock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SkeletonBlock, SkeletonText } from '../components/Skeleton';
import { fmtDate } from '../district/ui';


const panel = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-3xl p-6 sm:p-8 shadow-sm';
const heading = 'text-base font-display font-bold uppercase flex items-center gap-3 text-slate-900 dark:text-white';
const action = 'inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-yellow-500 hover:text-yellow-400 border border-yellow-500/30 hover:border-yellow-500/60 px-3 py-1.5 rounded-md transition-all';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Days until a cert expires: missing, expired, soon (90 days or fewer) or ok.
function certStatus(expiresOn) {
  if (!expiresOn) return { state: 'missing', days: null };
  const end = new Date(`${String(expiresOn).slice(0, 10)}T12:00:00`);
  const days = Math.ceil((end - new Date(`${today()}T12:00:00`)) / 86400000);
  if (days < 0) return { state: 'expired', days };
  return { state: days <= 90 ? 'soon' : 'ok', days };
}

const TONES = {
  ok:      { icon: CheckCircle2, cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  todo:    { icon: AlertCircle,  cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20' },
  pending: { icon: Clock,        cls: 'text-slate-500 dark:text-slate-400 bg-slate-500/10 border-slate-500/20' },
};

function StatusPill({ tone, children }) {
  const { icon: Icon, cls } = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-black uppercase tracking-wider ${cls}`}>
      <Icon size={13} aria-hidden="true" /> {children}
    </span>
  );
}

function StatusCard({ icon: Icon, title, loading, tone, status, detail, to, cta }) {
  return (
    <section className={`${panel} flex flex-col`} aria-label={title}>
      <h2 className={`${heading} mb-5`}>
        <Icon className="text-yellow-500" size={18} aria-hidden="true" /> {title}
      </h2>
      {loading ? (
        <div className="space-y-3 flex-1" aria-hidden="true">
          <SkeletonBlock className="h-7 w-40 rounded-full" />
          <SkeletonText lines={1} />
        </div>
      ) : (
        <div className="flex-1 space-y-2">
          <StatusPill tone={tone}>{status}</StatusPill>
          {detail && <p className="text-sm text-slate-500 dark:text-slate-400">{detail}</p>}
        </div>
      )}
      {to && (
        <div className="mt-6">
          <Link to={to} className={action}>{cta} <ChevronRight size={12} aria-hidden="true" /></Link>
        </div>
      )}
    </section>
  );
}

export default function InstructorPanels({ userId }) {
  // undefined = loading, null = none.
  const [dd3200, setDd3200] = useState(undefined);
  const [plc, setPlc] = useState(undefined);
  // { built: false } until the certifications table exists; else the newest
  // First Aid/CPR/AED cert (or null).
  const [cert, setCert] = useState(undefined);

  useEffect(() => {
    if (!userId) return;
    let off = false;
    supabase.from('dd3200_forms').select('id, file_name, uploaded_at')
      .eq('user_id', userId).order('uploaded_at', { ascending: false }).limit(1)
      .then(({ data, error }) => { if (!off) setDd3200(error ? null : data?.[0] || null); });

    // The current cert of a type is the one that expires last.
    supabase.from('instructor_certs').select('expires_on, uploaded_at')
      .eq('user_id', userId).eq('cert_type', 'first_aid').order('expires_on', { ascending: false }).limit(1)
      .then(({ data, error }) => {
        if (off) return;
        setCert(error ? { built: false } : { built: true, row: data?.[0] || null });
      });

    (async () => {
      try {
        const { data: groups, error } = await supabase.rpc('my_plcs');
        if (error || !groups?.length) { if (!off) setPlc(null); return; }
        const g = groups[0];
        const [people, upcoming, last] = await Promise.all([
          supabase.rpc('plc_group_people', { p_group: g.id }),
          supabase.from('plc_meetings').select('met_on, topic').eq('group_id', g.id)
            .gte('met_on', today()).order('met_on', { ascending: true }).limit(1),
          supabase.from('plc_meetings').select('met_on').eq('group_id', g.id)
            .lt('met_on', today()).order('met_on', { ascending: false }).limit(1),
        ]);
        const leader = (people.data || []).find((p) => p.is_leader) || null;
        if (!off) {
          setPlc({
            ...g,
            more: groups.length - 1,
            leader,
            members: (people.data || []).length,
            next: upcoming.data?.[0] || null,
            last: last.data?.[0] || null,
          });
        }
      } catch { if (!off) setPlc(null); }
    })();
    return () => { off = true; };
  }, [userId]);

  // What's coming due: a missing DD 3200, a missing or expiring cert, the
  // next PLC meeting. The district compliance checklist joins this list once
  // it's built.
  const deadlines = [];
  if (dd3200 === null) {
    deadlines.push({ key: 'dd3200', tone: 'todo', title: 'Upload your DD 3200', when: 'Not uploaded yet', to: '/admin/dd3200' });
  }
  if (plc?.next) {
    deadlines.push({
      key: 'plc', tone: 'pending', title: `PLC meeting${plc.next.topic ? `: ${plc.next.topic}` : ''}`,
      when: fmtDate(plc.next.met_on), to: '/admin/plc',
    });
  }
  const certState = certStatus(cert?.row?.expires_on);
  if (cert?.built && certState.state !== 'ok') {
    deadlines.push({
      key: 'cert', tone: 'todo',
      title: certState.state === 'missing' ? 'Upload your First Aid / CPR / AED certification' : 'Renew your First Aid / CPR / AED certification',
      when: certState.state === 'missing' ? 'Not on file' : certState.state === 'expired'
        ? `Expired ${fmtDate(cert.row.expires_on)}` : `Expires ${fmtDate(cert.row.expires_on)} (${certState.days} days)`,
      to: '/admin/certifications',
    });
  }
  const deadlinesLoading = dd3200 === undefined || plc === undefined || cert === undefined;

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <StatusCard
          icon={FileText}
          title="DD 3200"
          loading={dd3200 === undefined}
          tone={dd3200 ? 'ok' : 'todo'}
          status={dd3200 ? 'Uploaded' : 'Not uploaded yet'}
          detail={dd3200
            ? `Current copy uploaded ${fmtDate(dd3200.uploaded_at)}.`
            : 'Your district needs a copy on file. Only you and your district staff can open it.'}
          to="/admin/dd3200"
          cta={dd3200 ? 'View or replace' : 'Upload now'}
        />
        {cert?.built === false ? (
          <StatusCard
            icon={HeartPulse}
            title="First Aid / CPR / AED"
            tone="pending"
            status="Coming soon"
            detail="You'll upload your certification here and see when it expires. Reminders go out 90 and 30 days before."
          />
        ) : (
          <StatusCard
            icon={HeartPulse}
            title="First Aid / CPR / AED"
            loading={cert === undefined}
            tone={certState.state === 'ok' ? 'ok' : 'todo'}
            status={{ ok: 'Current', soon: 'Expiring soon', expired: 'Expired', missing: 'Not on file' }[certState.state]}
            detail={certState.state === 'missing'
              ? 'Upload your current certification so your district has it on file.'
              : `${certState.state === 'expired' ? 'Expired' : 'Expires'} ${fmtDate(cert?.row?.expires_on)}.`}
            to="/admin/certifications"
            cta={certState.state === 'missing' ? 'Upload now' : certState.state === 'ok' ? 'View' : 'Upload new card'}
          />
        )}
      </div>

      {/* PLC group */}
      <section className={panel} aria-labelledby="ih-plc">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 id="ih-plc" className={heading}>
            <UsersRound className="text-yellow-500" size={18} aria-hidden="true" /> My PLC Group
          </h2>
          {plc && <Link to="/admin/plc" className={action}>Open <ChevronRight size={12} aria-hidden="true" /></Link>}
        </div>
        {plc === undefined ? (
          <div className="space-y-3" aria-hidden="true">
            <SkeletonBlock className="h-5 w-48" />
            <SkeletonText lines={2} />
          </div>
        ) : !plc ? (
          <div className="py-6 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">You're not in a PLC group yet.</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">Your district's Commander puts instructors in Professional Learning Community groups.</p>
          </div>
        ) : (
          <div>
            <p className="text-lg font-black text-slate-900 dark:text-white leading-tight">{plc.name}</p>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mt-1">
              {plc.network_name}{plc.more > 0 ? ` · +${plc.more} more group${plc.more === 1 ? '' : 's'}` : ''}
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
              {[
                ['Leader', plc.is_leader ? 'You' : plc.leader ? plc.leader.full_name : 'Not assigned',
                  !plc.is_leader && plc.leader?.school_name ? plc.leader.school_name : plc.leader?.role_label],
                ['Next meeting', plc.next ? fmtDate(plc.next.met_on) : 'None scheduled', plc.next?.topic],
                ['Members', String(plc.members), plc.last ? `Last met ${fmtDate(plc.last.met_on)}` : null],
              ].map(([k, v, sub]) => (
                <div key={k} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-white/5 rounded-md p-4 min-w-0">
                  <dt className="text-[10px] font-black uppercase tracking-widest text-slate-400">{k}</dt>
                  <dd className="text-sm font-black text-slate-800 dark:text-slate-100 mt-1 truncate">{v}</dd>
                  {sub && <dd className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{sub}</dd>}
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      {/* Deadlines */}
      <section className={panel} aria-labelledby="ih-deadlines">
        <h2 id="ih-deadlines" className={`${heading} mb-5`}>
          <CalendarClock className="text-yellow-500" size={18} aria-hidden="true" /> Deadlines
        </h2>
        {deadlinesLoading ? (
          <div className="space-y-3" aria-hidden="true"><SkeletonText lines={2} /></div>
        ) : deadlines.length === 0 ? (
          <div className="py-6 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">You're all caught up.</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">Forms, certifications and district deadlines that need you will show up here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {deadlines.map((d) => {
              const { icon: Icon, cls } = TONES[d.tone];
              return (
                <li key={d.key}>
                  <Link to={d.to} className="flex items-center gap-3 py-3 group">
                    <span className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 ${cls}`}>
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-yellow-500 transition-colors">{d.title}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{d.when}</span>
                    </span>
                    <ChevronRight size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
