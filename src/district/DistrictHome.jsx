// District portal > Overview: the district at a glance (schools, instructors,
// PLC groups, its people) and the way into each page.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, School, GraduationCap, UsersRound, ShieldCheck, ChevronRight, FileText, BadgeCheck, ClipboardCheck, ScrollText } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import { StatCardsSkeleton } from '../components/Skeleton';
import { useDistrict } from './DistrictContext';
import { roleName } from './districts';
import { card, muted } from './ui';

export default function DistrictHome() {
  const { district } = useDistrict();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return live(async () => {
      const [i, g, s] = await Promise.all([
        supabase.rpc('district_instructors', { p_network: district.id }),
        supabase.rpc('plc_groups_overview', { p_network: district.id }),
        supabase.rpc('district_schools', { p_network: district.id }),
      ]);
      return { data: { people: must(i) || [], groups: must(g) || [], schools: must(s) || [] } };
    }, [], ({ people, groups, schools }) => {
      setData({ ins: people.filter((p) => p.kind === 'instructor'), staff: people.filter((p) => p.kind === 'district'), schools, groups });
      setError('');
    }, (e) => { setError(e.message); setData({ ins: [], staff: [], schools: [], groups: [] }); });
  }, [district.id]);

  const word = district.level === 'regiment' ? 'regiment' : 'district';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full">
      <AdminPageHeader icon={LayoutDashboard} title={district.name}
        meta={`You're signed in as the ${word}'s ${roleName(district.role, district.level)}.`} />
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {!data ? <StatCardsSkeleton count={4} /> : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Tile icon={School} label="Schools" value={data.schools.length} />
          <Tile icon={GraduationCap} label="Instructors" value={data.ins.length} />
          <Tile icon={UsersRound} label="PLC groups" value={data.groups.length} />
          <Tile icon={ShieldCheck} label={`${word[0].toUpperCase()}${word.slice(1)} staff`} value={data.staff.length} />
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4 mt-6">
        <Link to="/admin/district/plcs" className={`${card} group flex items-center gap-4 hover:border-[#1B6CA8]/40 transition-colors`}>
          <UsersRound size={28} className="text-[#1B6CA8] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">PLCs</span>
            <span className={`block ${muted}`}>Groups of instructors from different schools, their leaders, attendance and notes.</span>
          </span>
          <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8]" />
        </Link>

        <Link to="/admin/district/dd3200" className={`${card} group flex items-center gap-4 hover:border-[#1B6CA8]/40 transition-colors`}>
          <FileText size={28} className="text-[#1B6CA8] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">DD 3200</span>
            <span className={`block ${muted}`}>Each instructor's DD 3200, and who hasn't uploaded one.</span>
          </span>
          <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8]" />
        </Link>

        <Link to="/admin/district/certifications" className={`${card} group flex items-center gap-4 hover:border-[#1B6CA8]/40 transition-colors`}>
          <BadgeCheck size={28} className="text-[#1B6CA8] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">Certifications</span>
            <span className={`block ${muted}`}>First Aid / CPR / AED and Good Teacher Certificates, and who is missing or expiring.</span>
          </span>
          <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8]" />
        </Link>

        <Link to="/admin/district/compliance" className={`${card} group flex items-center gap-4 hover:border-[#1B6CA8]/40 transition-colors`}>
          <ClipboardCheck size={28} className="text-[#1B6CA8] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">Compliance checklist</span>
            <span className={`block ${muted}`}>The Army annual checklist: set this year's items and follow each unit's progress.</span>
          </span>
          <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8]" />
        </Link>

        <Link to="/admin/district/policies" className={`${card} group flex items-center gap-4 hover:border-[#1B6CA8]/40 transition-colors`}>
          <ScrollText size={28} className="text-[#1B6CA8] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">Policy letters and MOIs</span>
            <span className={`block ${muted}`}>PDFs for the schools, each shown to everyone, instructors only or the SAI only.</span>
          </span>
          <ChevronRight size={18} className="text-slate-300 group-hover:text-[#1B6CA8]" />
        </Link>

        {data && (
          <section className={card} aria-labelledby="schools">
            <h2 id="schools" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 mb-2">Schools</h2>
            {data.schools.length === 0 ? (
              <p className={muted}>No school's JROTC unit is linked to this {word} yet. CadetCadre places a school under its {word} during setup.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {data.schools.slice(0, 5).map((s) => (
                  <li key={s.school_id} className="flex justify-between gap-3 py-2 text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">{s.school_name}</span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">{s.cadets} cadet{s.cadets === 1 ? '' : 's'}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/admin/district/schools" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#1B6CA8] dark:text-[#4A90D9] hover:underline">
              {data.schools.length > 5 ? `All ${data.schools.length} schools` : 'Visit a school'} <ChevronRight size={14} />
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}

function Tile({ icon: Icon, label, value }) {
  return (
    <div className={card}>
      <Icon size={18} className="text-[#C9A84C] mb-2" />
      <p className="text-3xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}
