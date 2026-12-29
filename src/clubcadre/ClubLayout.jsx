// src/clubcadre/ClubLayout.jsx
//
// The ClubCadre portal's frame: a top bar (ClubCadre logo, club picker,
// account menu) and, inside a club, its tabs (Home, Announcements, Calendar,
// Members, Manage). Pages render in the <Outlet />.
//
// It also gates the portal: signed in, an account at a school, terms
// accepted, school active. Two-step setup is enforced before this by
// AppContent (src/App.jsx), like everywhere else. What a person can read is
// decided by the database (row-level security), not by these screens.

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useMatch } from 'react-router-dom';
import {
  ChevronsUpDown, Check, Home, Megaphone, CalendarDays, Users2, Settings, LogOut, Plus, Shield, School, XCircle, PauseCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { getCurrentSchool } from '../lib/db';
import { useMyOrganizations, useIsSchoolAdmin, isJrotc, managesOrg } from '../lib/orgs';
import { needsTermsAcceptance } from '../lib/terms';
import TosGate from '../components/TosGate';
import ErrorBoundary from '../components/ErrorBoundary';
import PageLoader from '../platform/Loading';
import AuthFooter from '../platform/AuthFooter';
import { ClubLockup, ClubMark } from './Brand';
import { CLUB_MARKETING_URL, isClubHost } from './product';
import LoadRetry from '../components/LoadRetry';
import '../platform/platform.css';

// ── Context: the person's clubs and the open one ───────────────────────────

const ClubContext = createContext(null);
export const useClubs = () => useContext(ClubContext);

// The tabs a club shows. Calendar follows the club's "events" feature.
export function clubTabs(club, { isSchoolAdmin = false } = {}) {
  if (!club) return [];
  const tabs = [
    { to: '', label: 'Home', icon: Home, end: true },
    { to: 'announcements', label: 'Announcements', icon: Megaphone },
  ];
  if ((club.modules || []).includes('events')) tabs.push({ to: 'calendar', label: 'Calendar', icon: CalendarDays });
  tabs.push({ to: 'members', label: club.terminology?.members || 'Members', icon: Users2 });
  if (managesOrg(club) || isSchoolAdmin) tabs.push({ to: 'manage', label: 'Manage', icon: Settings });
  return tabs;
}

// ── Notices (full page, ClubCadre style) ───────────────────────────────────

export function ClubNotice({ icon: Icon = Users2, title, children, signOut = true }) {
  return (
    <div className="cc cc-auth">
      <div className="cc-auth__inner">
        <a href={CLUB_MARKETING_URL} className="cc-auth__brand" aria-label="ClubCadre home"><ClubLockup size={34} /></a>
        <div className="cc-card cc-auth__card">
          <Icon size={28} style={{ color: '#1E7A57' }} aria-hidden />
          <h1 className="cc-h2" style={{ marginTop: 12 }}>{title}</h1>
          <div className="cc-body">{children}</div>
          {signOut && (
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--block" style={{ marginTop: 24 }}
              onClick={() => supabase.auth.signOut().then(() => window.location.assign('/club/login'))}>
              Sign out
            </button>
          )}
        </div>
      </div>
      <AuthFooter />
    </div>
  );
}

function SchoolGate({ children }) {
  const [school, setSchool] = useState(undefined);
  useEffect(() => {
    let alive = true;
    getCurrentSchool().then(s => { if (alive) setSchool(s); });
    return () => { alive = false; };
  }, []);
  if (school === undefined) return <PageLoader />;
  if (!school || school.status === 'active') return children;
  if (school.status === 'pending') {
    return (
      <ClubNotice title="Your school is under review">
        <p><b>{school.name}</b> is waiting for Cadre Systems to approve it. Your clubs open here as soon as it's approved.</p>
      </ClubNotice>
    );
  }
  return (
    <ClubNotice icon={school.status === 'declined' ? XCircle : PauseCircle} title="School paused">
      <p><b>{school.name}</b> isn't active on ClubCadre right now. Ask your club's adviser for details.</p>
    </ClubNotice>
  );
}

// ── Top bar pieces ─────────────────────────────────────────────────────────

function useOutsideClose(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, setOpen]);
  return ref;
}

const menuItem = 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-left text-sm text-slate-200 hover:bg-white/10 transition-colors';

function ClubPicker({ clubs, current }) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, setOpen);
  const active = clubs.filter(c => c.membershipStatus === 'active');
  return (
    <div className="relative min-w-0" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex items-center gap-2 min-w-0 max-w-[14rem] sm:max-w-xs px-3 py-2 rounded-lg border border-white/15 hover:border-[#3FB68B]/60 text-white transition-colors">
        <span className="w-6 h-6 rounded-md bg-[#3FB68B] text-[#0D1B2A] flex items-center justify-center shrink-0"><Users2 size={13} /></span>
        <span className="truncate text-sm font-semibold">{current ? (current.shortName || current.name) : 'My clubs'}</span>
        <ChevronsUpDown size={14} className="text-slate-400 shrink-0" />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-[#13263A] border border-white/10 rounded-xl shadow-2xl p-1.5 z-50">
          {active.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">You're not in a club yet.</p>}
          {active.map(c => (
            <Link key={c.id} role="menuitem" to={`/club/${c.id}`} className={menuItem} onClick={() => setOpen(false)}>
              <span className="flex-1 min-w-0">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block text-xs text-slate-400 truncate">{c.roleLabel || 'Member'}</span>
              </span>
              {current?.id === c.id && <Check size={14} className="text-[#3FB68B]" />}
            </Link>
          ))}
          <div className="border-t border-white/10 my-1" />
          <Link role="menuitem" to="/club" className={menuItem} onClick={() => setOpen(false)}><Plus size={14} /> All my clubs · join a club</Link>
        </div>
      )}
    </div>
  );
}

function AccountMenu({ userData, hasUnit, isSchoolAdmin }) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, setOpen);
  const name = userData?.fullName || userData?.email || 'Account';
  const initials = name.split(/[\s,]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  // CadetCadre lives on cadetcadre.com; on that host the portal is a path away.
  const unitHref = isClubHost() ? 'https://cadetcadre.com/admin/my' : '/admin/my';
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label="Account menu"
        className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center">
        {initials || '?'}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 bg-[#13263A] border border-white/10 rounded-xl shadow-2xl p-1.5 z-50">
          <p className="px-3 pt-2 pb-1 text-sm font-semibold text-white truncate">{name}</p>
          {userData?.email && <p className="px-3 pb-2 text-xs text-slate-400 truncate">{userData.email}</p>}
          <div className="border-t border-white/10 my-1" />
          {isSchoolAdmin && <Link role="menuitem" to="/club/school" className={menuItem} onClick={() => setOpen(false)}><School size={14} /> School clubs</Link>}
          {hasUnit && <a role="menuitem" href={unitHref} className={menuItem}><Shield size={14} /> Open CadetCadre (JROTC)</a>}
          <button role="menuitem" type="button" className={menuItem}
            onClick={() => supabase.auth.signOut().then(() => window.location.assign('/club/login'))}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function ClubTabs({ club, isSchoolAdmin }) {
  const tabs = clubTabs(club, { isSchoolAdmin });
  return (
    <nav aria-label={`${club.name} pages`} className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-white/10">
      <div className="max-w-5xl mx-auto px-2 sm:px-4 flex gap-1 overflow-x-auto">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={label} to={to ? `/club/${club.id}/${to}` : `/club/${club.id}`} end={end}
            className={({ isActive }) => `flex items-center gap-1.5 px-3 py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
              isActive ? 'border-[#3FB68B] text-slate-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
            <Icon size={15} /> {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

// ── Layout ─────────────────────────────────────────────────────────────────

export default function ClubLayout() {
  const { user, userData, loading } = useAuth();
  const { orgs, loading: orgsLoading } = useMyOrganizations();
  const isSchoolAdmin = useIsSchoolAdmin();
  // The layout sits above the club's routes, so read the id from the path.
  const orgId = useMatch('/club/:orgId/*')?.params.orgId;

  const clubs = useMemo(
    () => orgs.filter(o => !isJrotc(o) && o.membershipStatus !== 'left')
      .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [orgs],
  );
  const hasUnit = orgs.some(o => isJrotc(o) && o.membershipStatus === 'active');
  const current = orgId ? clubs.find(c => c.id === orgId && c.membershipStatus === 'active') || null : null;
  const value = useMemo(() => ({ clubs, current, orgsLoading, isSchoolAdmin, hasUnit }),
    [clubs, current, orgsLoading, isSchoolAdmin, hasUnit]);

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/club/login" replace />;
  if (!userData) {
    return (
      <ClubNotice title="Finish your account">
        <p>This sign-in isn't linked to a school yet. Create your ClubCadre account with your club's sign-up code to continue.</p>
        <Link to="/club/signup" className="cc-btn cc-btn--primary cc-btn--block" style={{ marginTop: 20 }}>Finish signing up</Link>
      </ClubNotice>
    );
  }
  if (needsTermsAcceptance(userData)) return <TosGate userData={userData} />;

  return (
    <SchoolGate>
      <ClubContext.Provider value={value}>
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
          <header className="bg-[#0D1B2A] border-b border-white/10 sticky top-0 z-40">
            <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-3">
              <Link to="/club" aria-label="ClubCadre home" className="shrink-0">
                <span className="hidden sm:inline"><ClubLockup size={28} wordSize={20} /></span>
                <span className="sm:hidden"><ClubMark size={30} /></span>
              </Link>
              <ClubPicker clubs={clubs} current={current} />
              <span className="flex-1" />
              <AccountMenu userData={userData} hasUnit={hasUnit} isSchoolAdmin={isSchoolAdmin} />
            </div>
          </header>
          {current && <ClubTabs club={current} isSchoolAdmin={isSchoolAdmin} />}
          <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6">
            <LoadRetry />
            <ErrorBoundary name="clubcadre">
              <Outlet />
            </ErrorBoundary>
          </main>
          <footer className="text-center text-xs text-slate-400 py-6">
            ClubCadre by Cadre Systems · <a className="underline" href="https://cadetcadre.com/privacy">Privacy</a> · <a className="underline" href="https://cadetcadre.com/terms">Terms</a>
          </footer>
        </div>
      </ClubContext.Provider>
    </SchoolGate>
  );
}
