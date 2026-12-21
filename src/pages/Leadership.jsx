// src/pages/Leadership.jsx
//
// A school's public Leadership page (the site's Leadership block). It fills
// itself: cadet leaders from the roster, instructors from the SAI/AI accounts
// plus any typed into the block. Each cadet's yearly photo release decides
// what shows (the database applies it): photo + name, photo without the name,
// or the name with initials instead of a photo. `p` is the block's settings
// (which positions to show, typed-in instructors).

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, Users, UserRound } from 'lucide-react';
import { livePublicLeadership, liveInstructors } from '../lib/roster';
import { initialsOf } from '../lib/photoRelease';
import { usePageMeta } from '../hooks/usePageMeta';
import { useCompanies } from '../hooks/useCompanies';
import { INSTRUCTOR_TITLES, mergeInstructors, shownPositions } from '../site/leadership';
import Reveal from '../components/Reveal';
import ScrambleText from '../components/ScrambleText';

const isBattalion = (e) => !e?.company || !e.company.trim() || e.company.trim().toLowerCase() === 'none';

// Photo, initials, or a plain figure (name withheld / unassigned).
function Avatar({ person, className = '', textClass = 'text-lg' }) {
  const initials = person?.nameWithheld ? '' : initialsOf(person?.name);
  return (
    <div className={`rounded-full overflow-hidden flex-shrink-0 bg-slate-200 dark:bg-slate-800 flex items-center justify-center ${className}`}>
      {person?.portrait
        ? <img src={person.portrait} alt={person.name || person.role || ''} className="w-full h-full object-cover" loading="lazy" />
        : initials
          ? <span className={`font-display font-bold text-slate-500 dark:text-slate-300 ${textClass}`} aria-hidden="true">{initials}</span>
          : <UserRound className="w-1/2 h-1/2 text-slate-400 dark:text-slate-600" aria-hidden="true" />}
    </div>
  );
}

// "C/LTC Doe, Jane", or just the rank when the name is withheld.
const displayName = (e) => (e ? (e.nameWithheld ? '' : (e.name || '')) : 'Unassigned');

const Leadership = ({ p = {} }) => {
  usePageMeta({
    title: 'Leadership',
    description: 'Meet the command staff, company leadership, and instructors.',
    path: '/leadership',
  });
  const { companies: rawCompanies } = useCompanies();
  const [activeTab, setActiveTab] = useState('staff');
  const [entries, setEntries] = useState([]);
  const [accountInstructors, setAccountInstructors] = useState([]);

  useEffect(() => {
    const unsub = livePublicLeadership(setEntries, () => setEntries([]));
    const unsubInstructors = liveInstructors(setAccountInstructors, () => setAccountInstructors([]));
    return () => { unsub(); unsubInstructors(); };
  }, []);

  const shown = shownPositions(p);
  const show = (slot) => shown.has(slot);
  const bySlot = (slot) => entries.filter(e => e.slot === slot);
  const one = (slot) => bySlot(slot).find(isBattalion) || null;

  const instructors = show('instructors') ? mergeInstructors(accountInstructors, p.instructors) : [];

  // Top command
  const top = [
    show('battalion_xo') && { slot: 'battalion_xo', title: 'Executive Officer', e: one('battalion_xo') },
    show('battalion_dco') && { slot: 'battalion_dco', title: 'Deputy Commander', e: one('battalion_dco') },
  ].filter(Boolean);
  const bc = show('battalion_commander') ? one('battalion_commander') : undefined;
  const csm = show('battalion_csm') ? one('battalion_csm') : undefined;
  const sgms = show('sergeant_major') ? bySlot('sergeant_major') : [];

  // Battalion staff (only filled ones)
  const staff = ['staff_s1', 'staff_s2', 'staff_s3', 'staff_s4', 'staff_s5', 'staff_s6', 'staff_s7']
    .filter(show).map(one).filter(Boolean);

  // Companies
  const companySlots = [
    ['company_commander', 'Commander'],
    ['company_xo', 'Executive Officer'],
    ['first_sergeant', 'First Sergeant'],
    ['master_sergeant', 'Master Sergeant'],
  ].filter(([slot]) => show(slot));
  const companyNames = rawCompanies
    .filter(c => c.toLowerCase() !== 'battalion')
    .map(c => `${c} Company`);
  const companies = companyNames.map((companyName) => {
    const inCo = entries.filter(e => (e.company || '').trim().toLowerCase() === companyName.toLowerCase());
    const people = companySlots.map(([slot, title]) => ({ title, e: inCo.find(e => e.slot === slot) || null }));
    const leaders = [
      ...(show('platoon_leader') ? inCo.filter(e => e.slot === 'platoon_leader').map(e => ({ title: `${e.platoon || ''} Platoon Leader`.trim(), e })) : []),
      ...(show('squad_leader') ? inCo.filter(e => e.slot === 'squad_leader').map(e => ({ title: `${[e.platoon, e.squad].filter(Boolean).join(' / ')} Squad Leader`.trim(), e })) : []),
    ];
    return { name: companyName, people: [...people, ...leaders] };
  });
  const showCompanies = companySlots.length > 0 || show('platoon_leader') || show('squad_leader');
  const showStaff = staff.length > 0;
  const tabs = [showStaff && 'staff', showCompanies && 'company'].filter(Boolean);
  const tab = tabs.includes(activeTab) ? activeTab : tabs[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pt-32 pb-20 px-4">
      <div className="max-w-7xl mx-auto text-center">

        <Reveal className="mb-16 text-center">
          <h1 className="text-5xl md:text-7xl font-display font-bold text-slate-900 dark:text-white mb-4 tracking-wide uppercase ">
            <ScrambleText text="Chain of " trigger="mount" /><span className="text-yellow-500"><ScrambleText text="Command" trigger="mount" /></span>
          </h1>
          <div className="h-1 w-24 bg-yellow-500 mx-auto rounded-full" />
        </Reveal>

        {/* Instructors: from their accounts, or typed into the site editor */}
        {instructors.length > 0 && (
          <Reveal delay={0.1} className="flex flex-col sm:flex-row sm:flex-wrap justify-center gap-4 mb-16 max-w-3xl mx-auto">
            {instructors.map((i, idx) => (
              <div key={`${i.name}-${idx}`} className="w-full sm:w-auto sm:flex-1 sm:max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-5 flex items-center gap-4 text-left">
                <Avatar person={i} className="w-14 h-14 border border-yellow-500/30" />
                <div>
                  <p className="text-[9px] font-black tracking-widest text-yellow-500 uppercase">{INSTRUCTOR_TITLES[(i.type || '').toUpperCase()] || i.type || 'Instructor'}</p>
                  <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white uppercase leading-tight">{i.name}</h3>
                </div>
              </div>
            ))}
          </Reveal>
        )}

        {/* Top command */}
        <Reveal delay={0.15} className="flex flex-col items-center gap-10">
          {bc !== undefined && (
            <div className="w-full max-w-lg">
              <CommandBox title="Battalion Commander" e={bc} variant="gold" />
            </div>
          )}

          {(top.length > 0 || csm !== undefined || sgms.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl items-start justify-center">
              {top.length > 0 && (
                <div className="flex flex-col gap-4 w-full">
                  {top.map(t => <CommandBox key={t.slot} title={t.title} e={t.e} variant="blue" />)}
                </div>
              )}

              {(csm !== undefined || sgms.length > 0) && (
                <div className="flex flex-col gap-4 w-full">
                  {csm !== undefined && (
                    <div className="bg-white dark:bg-slate-900 border border-yellow-500/30 p-6 rounded-2xl w-full transition-all hover:-translate-y-1 text-left flex items-center gap-4">
                      <Avatar person={csm} className="w-16 h-16 border-2 border-yellow-500/50" />
                      <div>
                        <p className="text-[10px] font-black tracking-widest text-yellow-500 uppercase">Command Sergeant Major</p>
                        <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white uppercase leading-none">{displayName(csm)}</h3>
                        {csm?.rank && <p className="text-sm font-bold text-slate-500 mt-1">{csm.rank}</p>}
                      </div>
                    </div>
                  )}

                  {sgms.length > 0 && (
                    <div className="flex flex-col items-center w-full pl-6 border-l-2 border-slate-300 dark:border-slate-800/60 gap-3 mt-1">
                      {sgms.map((s) => (
                        <div key={s.key} className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-4 rounded-xl w-full transition-all hover:-translate-y-1 text-left flex items-center gap-4">
                          <Avatar person={s} className="w-12 h-12 border border-slate-200 dark:border-white/10" textClass="text-sm" />
                          <div>
                            <p className="text-[9px] font-black tracking-widest text-slate-500 uppercase">Sergeant Major</p>
                            <h3 className="text-md font-display font-bold text-slate-700 dark:text-slate-200 uppercase leading-none">{displayName(s)}</h3>
                            {s.rank && <p className="text-xs font-bold text-slate-600 mt-0.5">{s.rank}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Reveal>

        {/* Staff and companies */}
        {tabs.length > 0 && (
          <Reveal delay={0.2} className="mt-24 max-w-4xl mx-auto">
            {tabs.length > 1 && (
              <div className="flex justify-center gap-4 mb-12">
                {tabs.map((t) => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`px-8 py-3 rounded-full font-black uppercase tracking-widest text-xs transition-all ${tab === t ? 'bg-yellow-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800'}`}
                  >
                    {t === 'staff' ? 'Battalion Staff' : 'Company Leadership'}
                  </button>
                ))}
              </div>
            )}

            <AnimatePresence mode="wait">
              {tab === 'staff' ? (
                <motion.div key="staff" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="grid gap-4 text-left">
                  {staff.map((s) => (
                    <div key={s.key} className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 border-l-4 border-l-yellow-600 p-5 flex justify-between items-center group rounded-xl">
                      <div className="flex items-center gap-4">
                        <Avatar person={s} className="w-14 h-14 border border-yellow-600/30" />
                        <div>
                          <p className="text-[10px] font-black text-yellow-500 uppercase tracking-widest mb-1">{s.role}</p>
                          <h4 className="text-xl font-bold text-slate-900 dark:text-white italic">{displayName(s) || s.rank}</h4>
                          <p className="text-xs text-slate-500 font-medium">{displayName(s) && s.rank ? `${s.rank} · ` : ''}Battalion Staff Officer</p>
                        </div>
                      </div>
                      <ShieldCheck className="text-slate-300 dark:text-slate-800 group-hover:text-yellow-600 transition-colors" />
                    </div>
                  ))}
                </motion.div>
              ) : (
                <motion.div key="company" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="grid md:grid-cols-2 gap-6">
                  {companies.map((co) => (
                    <div key={co.name} className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-left border-t-2 border-t-yellow-600/50 relative overflow-hidden group">
                      <h4 className="text-xl font-display font-bold text-slate-900 dark:text-white uppercase mb-6 flex items-center gap-2">
                        <Users size={18} className="text-yellow-500" />
                        {co.name}
                      </h4>
                      <div className="space-y-4">
                        {co.people.map(({ title, e }, idx) => (
                          <div key={idx} className="flex items-center gap-3 border-b border-slate-100 dark:border-white/5 pb-2 last:border-0">
                            <Avatar person={e} className="w-9 h-9" textClass="text-xs" />
                            <div>
                              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">{title}</p>
                              <p className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-tight">
                                {e ? `${e.rank || ''} ${displayName(e)}`.trim() || '—' : 'None'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </Reveal>
        )}
      </div>
    </div>
  );
};

const CommandBox = ({ title, e, variant }) => (
  <motion.div whileHover={{ y: -5 }} className={`${variant === 'gold' ? 'bg-yellow-500 text-slate-950 shadow-[0_0_40px_rgba(234,179,8,0.2)]' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'} p-6 rounded-2xl w-full relative transition-all flex items-center gap-5 text-left`}>
    <Avatar person={e} className={`w-20 h-20 border-2 ${variant === 'gold' ? 'border-slate-900' : 'border-yellow-500/50'}`} textClass="text-2xl" />
    <div>
      <p className={`text-[10px] font-black tracking-[0.2em] uppercase mb-1 ${variant === 'gold' ? 'text-slate-800' : 'text-yellow-500'}`}>
        {title}
      </p>
      <h3 className="text-2xl font-display font-bold uppercase leading-none">{displayName(e) || e?.rank}</h3>
      {displayName(e) && e?.rank && (
        <p className={`text-sm font-bold mt-2 ${variant === 'gold' ? 'text-slate-900' : 'text-slate-500'}`}>{e.rank}</p>
      )}
    </div>
  </motion.div>
);

export default Leadership;
