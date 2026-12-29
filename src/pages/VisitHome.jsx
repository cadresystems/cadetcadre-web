// The left side of /admin/my while a district's staff member visits a school
// (src/lib/visit.js). An instructor sees their own DD 3200, certifications
// and PLC there; a visitor gets the unit at a glance and the way into its
// records instead. The right side (chain of command, events, announcements)
// is the same as the SAI's.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users2, Briefcase, CalendarDays, ClipboardCheck, LayoutTemplate, Settings, ChevronRight, GraduationCap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getCurrentSchool } from '../lib/db';

const panel = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-3xl p-6 sm:p-8 shadow-sm';
const heading = 'text-base font-display font-bold uppercase flex items-center gap-3 text-slate-900 dark:text-white mb-5';

const count = async (query) => {
  const { count: n, error } = await query;
  return error ? null : n || 0;
};

const LINKS = [
  { to: '/admin/personnel', icon: Users2, title: 'Personnel Hub', text: 'Roster, accounts, cadet records and attendance' },
  { to: '/admin/staff', icon: Briefcase, title: 'Staff Shops', text: 'S1 to S7: forms, inspections, events, supply and logs' },
  { to: '/admin/leadership-calendar', icon: CalendarDays, title: 'Leadership calendar', text: 'What the unit\'s leaders have planned' },
  { to: '/admin/compliance', icon: ClipboardCheck, title: 'Compliance checklist', text: 'The unit\'s side of the annual checklist', army: true },
  { to: '/admin/site', icon: LayoutTemplate, title: 'School site', text: 'Public pages, documents, newsletters and photos' },
  { to: '/admin/unit', icon: Settings, title: 'Unit settings', text: 'School details, companies, roles and features' },
];

export default function VisitHome() {
  const [totals, setTotals] = useState(null);
  const [instructors, setInstructors] = useState(null);
  const [army, setArmy] = useState(false);

  useEffect(() => {
    let alive = true;
    const head = { count: 'exact', head: true };
    Promise.all([
      count(supabase.from('roster').select('id', head)),
      count(supabase.from('profiles').select('user_id', head).eq('approved', false)),
      count(supabase.from('uniform_requests').select('id', head).eq('status', 'Pending')),
      count(supabase.from('supply_requests').select('id', head).eq('status', 'Pending')),
    ]).then(([roster, pending, uniforms, supply]) => { if (alive) setTotals({ roster, pending, uniforms, supply }); });
    supabase.from('profiles').select('user_id, full_name, role, email')
      .in('role', ['senior_army_instructor', 'army_instructor']).eq('approved', true).order('role', { ascending: false })
      .then(({ data }) => { if (alive) setInstructors(data || []); });
    getCurrentSchool().then((s) => { if (alive) setArmy(s?.branch === 'army'); });
    return () => { alive = false; };
  }, []);

  return (
    <>
      <section className={panel} aria-label="Unit at a glance">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[['On the roster', totals?.roster], ['Accounts waiting', totals?.pending],
            ['Uniform requests', totals?.uniforms], ['Supply requests', totals?.supply]].map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse justify-end">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{k}</dt>
              <dd className="text-3xl font-bold text-slate-900 dark:text-white">{totals ? v ?? '–' : ' '}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={panel} aria-labelledby="visit-records">
        <h2 id="visit-records" className={heading}>Records</h2>
        <ul className="grid sm:grid-cols-2 gap-3">
          {LINKS.filter((l) => !l.army || army).map(({ to, icon: Icon, title, text }) => (
            <li key={to}>
              <Link to={to} className="group h-full flex items-center gap-3 rounded-md border border-slate-200 dark:border-white/5 p-4 hover:border-[#1B6CA8]/50 transition-colors">
                <Icon size={20} className="text-[#1B6CA8] dark:text-[#4A90D9] shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">{title}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{text}</span>
                </span>
                <ChevronRight size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={panel} aria-labelledby="visit-instructors">
        <h2 id="visit-instructors" className={heading}><GraduationCap size={18} className="text-yellow-500" aria-hidden="true" /> Instructors</h2>
        {instructors && (instructors.length === 0
          ? <p className="text-sm text-slate-500 dark:text-slate-400">No approved instructor account yet.</p>
          : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {instructors.map((p) => (
                <li key={p.user_id} className="py-2.5 flex flex-wrap justify-between gap-x-4 text-sm">
                  <span className="font-semibold text-slate-900 dark:text-white">{p.full_name}
                    <span className="font-normal text-slate-500 dark:text-slate-400"> · {p.role === 'army_instructor' ? 'AI' : 'SAI'}</span></span>
                  <span className="text-slate-500 dark:text-slate-400 break-all">{p.email}</span>
                </li>
              ))}
            </ul>
          ))}
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Their DD 3200 and certifications are on your district dashboard.</p>
      </section>
    </>
  );
}
