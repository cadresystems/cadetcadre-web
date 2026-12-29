// src/pages/SchoolSetup.jsx
//
// The setup wizard a new school goes through before the rest of the portal
// opens (see SetupGate in src/platform/PortalGate.jsx):
//   1. School info   name, logo, color, description, contact details
//   2. Units         JROTC companies, or clubs for a school without JROTC
//   3. Roles         Discord-style roles and permissions per organization
//   4. Features      which portal features each organization uses
//   5. Cadets        the unit access code cadets sign up with, and the link
//                    to share with them
//   6. Done          opens the portal for everyone at the school
// Every step saves as it goes, so leaving and coming back picks up where they
// were. It runs once: after that /admin/setup sends people to Unit Settings
// (/admin/unit), which has the same sections to edit one at a time.
// CadetCadre admins run it for a school at /admin/platform/setup?school=<id>;
// then the school's instructors land here once to look it over ("Set up by
// CadetCadre") and can still change anything. See
// 20261221041000_admin_runs_setup.sql.
// See docs/SCHOOL_SETUP.md.

import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2, Users2, ShieldCheck, LayoutGrid, PartyPopper, Check, ChevronLeft, ChevronRight, Loader2, KeyRound,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getCurrentSchool, resetCurrentSchool, setSchoolOverride, must } from '../lib/db';
import { useSetupStatus } from '../lib/setup';
import { DISPLAY, card, primary, ghost, useOrganizations } from '../lib/setupUi';
import { SchoolInfo, Companies, Clubs, Roles, Features, JoinCode } from '../components/SetupPanels';
import { Lockup } from '../platform/Brand';
import { PageSkeleton } from '../components/Skeleton';
import StepSlide from '../components/StepSlide';

const STEPS = [
  { key: 'info', label: 'School', icon: Building2 },
  { key: 'units', label: 'Units', icon: Users2 },
  { key: 'roles', label: 'Roles', icon: ShieldCheck },
  { key: 'features', label: 'Features', icon: LayoutGrid },
  { key: 'join', label: 'Cadets', icon: KeyRound },
  { key: 'done', label: 'Done', icon: PartyPopper },
];
const stepKey = (sid) => `cc:setup-step:${sid}`;

// ── The wizard ──────────────────────────────────────────────────────────────
export default function SchoolSetup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Set only on /admin/platform/setup?school=<id> (CadetCadre admins).
  const adminSchool = params.get('school') || null;
  const [overrideReady, setOverrideReady] = useState(!adminSchool);
  useEffect(() => {
    if (!adminSchool) return undefined;
    setSchoolOverride(adminSchool);
    setOverrideReady(true);
    return () => setSchoolOverride(null);
  }, [adminSchool]);
  const { status, loading } = useSetupStatus(adminSchool);
  const orgs = useOrganizations(adminSchool);
  const [school, setSchool] = useState(null);
  const [step, setStep] = useState(0);
  const [saveFn, setSaveFn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { if (overrideReady) getCurrentSchool().then(setSchool); }, [overrideReady, adminSchool]);
  useEffect(() => {
    if (!school) return;
    const saved = Number(localStorage.getItem(stepKey(school.id)));
    if (saved > 0 && saved < STEPS.length) setStep(saved);
  }, [school]);
  useEffect(() => { if (school) localStorage.setItem(stepKey(school.id), String(step)); }, [school, step]);

  // Each step hands over a save function that runs on "Save and continue".
  const registerSave = useMemo(() => (fn) => { setSaveFn(() => fn); return () => setSaveFn(null); }, []);
  const go = (n) => { setErr(''); setSaveFn(null); setStep(n); window.scrollTo(0, 0); };

  const next = async () => {
    setBusy(true); setErr('');
    try {
      if (saveFn) await saveFn();
      if (step === STEPS.length - 1) {
        must(await supabase.rpc('complete_school_setup', asAdmin ? { p_school: adminSchool } : {}));
        localStorage.removeItem(stepKey(school.id));
        if (asAdmin) {
          setSchoolOverride(null);
          navigate('/admin/platform', { replace: true });
          return;
        }
        resetCurrentSchool();
        navigate('/admin/dashboard', { replace: true });
        window.location.reload();
        return;
      }
      go(step + 1);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (loading || !school || orgs === null) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080F18]">
        <div className="max-w-5xl mx-auto px-4 py-8"><PageSkeleton variant="detail" label="Loading school setup" /></div>
      </div>
    );
  }
  if (!status?.can_setup) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080F18] flex items-center justify-center p-6 text-center">
        <div><p className="text-slate-700 dark:text-slate-200">Only your school's instructors and school admins can change the school setup.</p>
          <Link to="/admin/my" className="mt-3 inline-block text-[#1B6CA8] font-semibold">Back to the portal</Link></div>
      </div>
    );
  }

  const done = status.complete;
  const asAdmin = !!status.as_admin;
  // Set up by CadetCadre and not yet looked over by the school.
  const toReview = status.by_cadetcadre && !asAdmin;
  // Setup runs once. After that each part is edited in Unit Settings.
  if (done && !asAdmin && !toReview) return <Navigate to="/admin/unit" replace />;
  const looksGood = async () => {
    setBusy(true); setErr('');
    try {
      if (saveFn) await saveFn();
      must(await supabase.rpc('complete_school_setup'));
      resetCurrentSchool();
      localStorage.removeItem(stepKey(school.id));
      navigate('/admin/dashboard', { replace: true });
      window.location.reload();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const cur = STEPS[step];
  // A JROTC unit's setup is about the unit only: clubs are set up separately
  // by the school's admin, so they don't appear here.
  const jrotc = !!status.jrotc_lead;
  const stepLabel = (s) => (jrotc && s.key === 'info' ? 'Unit' : jrotc && s.key === 'units' ? 'Companies' : !jrotc && s.key === 'units' ? 'Clubs' : s.label);
  const header = {
    info: [jrotc ? 'Tell us about your unit' : 'Tell us about your school', 'This is what cadets, parents and visitors see. You can change it any time.'],
    units: jrotc ? ['Companies', 'Set up the companies in your battalion.'] : ['Clubs', 'Add the clubs at your school.'],
    roles: ['Roles and permissions', 'These are the default roles. Keep them as they are, rename them, turn some off, or create your own. Pick a role to choose what it can do.'],
    features: ['Pick your features', 'Turn off anything you don\'t use. It disappears from the portal, and you can turn it back on later.'],
    join: ['How cadets join', status.jrotc_lead ? 'Cadets create their own accounts with your unit\'s access code, then you approve them.' : 'Club members join with each club\'s own code, set on the Clubs page.'],
    done: [done ? 'All set' : 'You\'re ready', done ? 'Your school is set up. You can change any of it later in Unit Settings.'
      : status.as_admin ? 'Finish to open the school\'s portal. Its instructors look it over the first time they sign in.'
      : 'Finish setup to open the portal for everyone at your school.'],
  }[cur.key];

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 dark:bg-[#080F18] text-slate-900 dark:text-white">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#0D1B2A]/95 backdrop-blur border-b border-slate-200 dark:border-[#1F3247]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
          <Lockup size={24} wordSize={18} />
          <span className="hidden sm:block text-sm font-semibold text-slate-500 dark:text-[#8296AD]">{jrotc ? 'Unit setup' : 'School setup'}</span>
          {asAdmin && <span className="hidden sm:block text-sm font-semibold text-[#C9A84C]">for {school.name}</span>}
          {asAdmin && <Link to="/admin/platform" className="ml-auto text-sm font-semibold text-[#1B6CA8]">Back to the platform console</Link>}
        </div>
        <ol className="max-w-5xl mx-auto px-4 pb-3 flex items-center gap-1 sm:gap-2" aria-label="Setup steps">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = i < step ? 'done' : i === step ? 'now' : 'todo';
            return (
              <React.Fragment key={s.key}>
                {i > 0 && <span className={`flex-1 h-px ${i <= step ? 'bg-[#1B6CA8]' : 'bg-slate-200 dark:bg-white/10'}`} />}
                <li>
                  <button type="button" onClick={() => (i < step || done) && go(i)} disabled={!(i < step || done)}
                    aria-current={state === 'now' ? 'step' : undefined}
                    className="flex items-center gap-1.5 disabled:cursor-default">
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black
                      ${state === 'done' ? 'bg-emerald-500 text-white' : state === 'now' ? 'bg-[#1B6CA8] text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-500'}`}>
                      {state === 'done' ? <Check size={14} /> : <Icon size={14} />}
                    </span>
                    <span className={`hidden md:inline text-xs font-bold uppercase tracking-wider ${state === 'now' ? 'text-[#C9A84C]' : 'text-slate-500'}`}>{stepLabel(s)}</span>
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8 pb-28">
        {asAdmin && (
          <div className={`${card} p-4 mb-6 border-[#C9A84C]/40`} role="note">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              You're setting up <b>{school.name}</b>{jrotc ? '\'s JROTC unit' : ''} for its instructors. Everything saves as you go. When you finish, their portal
              opens and they see this setup once, marked as done by CadetCadre, so they can look it over and change anything.
            </p>
          </div>
        )}
        {toReview && (
          <div className={`${card} p-4 mb-6 border-emerald-500/40`} role="note">
            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2"><Check size={16} className="text-emerald-500" /> Set up by CadetCadre</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              CadetCadre filled in your school's setup for you. Look over each step and change anything you like, or go straight to
              your portal. You can change all of it later in Unit Settings.
            </p>
            <button type="button" className={`${primary} mt-3`} onClick={looksGood} disabled={busy}>
              Looks good, go to the portal <ChevronRight size={16} />
            </button>
          </div>
        )}
        <StepSlide step={step}>
        <p className="text-xs font-bold uppercase tracking-wider text-[#C9A84C]">Step {step + 1} of {STEPS.length}</p>
        <h1 className="mt-1 text-[28px] leading-8 font-bold" style={DISPLAY}>{header[0]}</h1>
        <p className="mt-1 mb-6 text-slate-600 dark:text-slate-400 max-w-2xl">{header[1]}</p>

        {cur.key === 'info' && <SchoolInfo school={school} adminSchool={adminSchool} registerSave={registerSave} onSaved={() => getCurrentSchool().then(setSchool)} />}
        {cur.key === 'units' && (
          <div className="max-w-xl">
            {jrotc ? <Companies registerSave={registerSave} /> : <Clubs orgs={orgs} adminSchool={adminSchool} />}
          </div>
        )}
        {cur.key === 'roles' && <Roles orgs={orgs} status={status} />}
        {cur.key === 'features' && <Features orgs={orgs} status={status} />}
        {cur.key === 'join' && (status.jrotc_lead ? <JoinCode school={school} registerSave={registerSave} asAdmin={asAdmin} /> : (
          <div className={`${card} p-4 max-w-xl`}>
            <p className="text-sm text-slate-500">Each club sets its own join code on the <b>Clubs</b> page once the portal is open.</p>
          </div>
        ))}
        {cur.key === 'done' && (
          <div className={`${card} p-6 max-w-xl`}>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> School info saved</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> {status.jrotc_lead ? 'Companies' : 'Clubs'} set up</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Roles and permissions ready</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Features picked</li>
              {status.jrotc_lead && <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> {asAdmin ? 'Cadet access code set, or left for the instructor' : 'Cadet access code set'}</li>}
            </ul>
            <p className="mt-4 text-sm text-slate-500">You won't need to go through setup again. Change any of this later in <b>Unit Settings</b> in the sidebar.</p>
          </div>
        )}
        </StepSlide>
      </main>

      {/* Action bar, pinned to the bottom of the screen on every step. Each
          button keeps one fixed size and place whatever the step: Back holds
          its slot even on step 1 (hidden, not removed), Continue has a fixed
          width with one icon slot (chevron, check, or the spinner while
          saving), and an error shows above the bar rather than beside the
          buttons, so nothing moves under the user's thumb. */}
      <footer className="fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-[#0D1B2A]/95 backdrop-blur border-t border-slate-200 dark:border-[#1F3247] pb-safe pl-safe pr-safe">
        {err && (
          <p role="alert" className="absolute bottom-full inset-x-0 mx-auto max-w-5xl px-4 pb-2">
            <span className="block rounded-md bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3 py-2 text-sm text-red-600 dark:text-red-300">{err}</span>
          </p>
        )}
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button type="button" className={`${ghost} w-28 ${step === 0 ? 'invisible' : ''}`} onClick={() => go(step - 1)}
            disabled={busy || step === 0} aria-hidden={step === 0 || undefined} tabIndex={step === 0 ? -1 : undefined}>
            <ChevronLeft size={16} /> Back
          </button>
          <button type="button" className={`${primary} w-48`} onClick={next} disabled={busy} aria-busy={busy || undefined}>
            {cur.key === 'done' ? (asAdmin ? (done ? 'Save and close' : 'Finish for them') : done ? 'Go to the portal' : 'Finish setup') : 'Save and continue'}
            {busy ? <Loader2 size={16} className="animate-spin shrink-0" aria-hidden />
              : cur.key === 'done' ? <Check size={16} className="shrink-0" aria-hidden /> : <ChevronRight size={16} className="shrink-0" aria-hidden />}
          </button>
        </div>
      </footer>
    </div>
  );
}
