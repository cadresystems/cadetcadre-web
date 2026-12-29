// The district staff portal frame (/admin/district/*): the same navy sidebar,
// phone top bar and footer as the school portal (AdminLayout), with the
// district's own pages. For a district's Commander, Military Property
// Custodian and Staff; works for accounts with no school profile.
// See docs/DISTRICT_PORTAL.md.

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  Menu, X, ChevronLeft, ChevronRight, LayoutDashboard, UsersRound, Network, School, Power, Building2, FileText,
  BadgeCheck, ClipboardCheck, ScrollText,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Lockup, Mark } from '../platform/Brand';
import PortalFooter from '../components/PortalFooter';
import ErrorBoundary from '../components/ErrorBoundary';
import { AdminPageSkeleton } from '../components/Skeleton';
import { trapTab, getFocusable } from '../lib/a11y';
import { getInitials } from '../utils/getInitials';
import PageLoader from '../platform/Loading';
import { DistrictProvider, useDistrict } from './DistrictContext';
import { roleName } from './districts';
import LoadRetry from '../components/LoadRetry';
import '../platform/platform.css';

const LINE = 'border-[#1F3247]';
const DRAWER_QUERY = '(max-width: 1023.98px)';

// The district's pages.
const DISTRICT_NAV = [
  { to: '/admin/district', icon: LayoutDashboard, label: 'Overview', end: true },
  { to: '/admin/district/plcs', icon: UsersRound, label: 'PLCs' },
  { to: '/admin/district/dd3200', icon: FileText, label: 'DD 3200' },
  { to: '/admin/district/certifications', icon: BadgeCheck, label: 'Certifications' },
  { to: '/admin/district/compliance', icon: ClipboardCheck, label: 'Compliance' },
  { to: '/admin/district/policies', icon: ScrollText, label: 'Policy letters' },
];

function useIsDrawer() {
  const [drawer, setDrawer] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(DRAWER_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(DRAWER_QUERY);
    if (!mq) return undefined;
    const on = () => setDrawer(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return drawer;
}

function Sidebar({ open, onClose, collapsed, onToggleCollapse }) {
  const { user, userData } = useAuth();
  const { districts, district, choose } = useDistrict();
  const location = useLocation();
  const asideRef = useRef(null);
  const isDrawer = useIsDrawer();
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!isDrawer || !open) return undefined;
    const aside = asideRef.current;
    const opener = document.activeElement;
    requestAnimationFrame(() => getFocusable(aside)[0]?.focus({ preventScroll: true }));
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onCloseRef.current(); return; }
      trapTab(e, aside);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isDrawer, open]);

  const name = userData?.fullName || user?.user_metadata?.profile?.full_name || user?.email || '';
  const tooltip = 'cc-navtip pointer-events-none absolute left-full ml-3 px-3 py-1.5 bg-[#0D1B2A] border border-[#1F3247] text-white text-xs font-bold rounded-lg whitespace-nowrap z-[200] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shadow-lg';
  const isActive = (item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to));

  const navLink = (item) => {
    const Icon = item.icon;
    const active = isActive(item);
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={onClose}
        aria-current={active ? 'page' : undefined}
        className={`relative group flex items-center ${collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'} min-h-[44px] lg:min-h-0 rounded-lg font-semibold text-sm transition-colors ${
          active ? 'bg-[#1B6CA8] text-white shadow-[inset_3px_0_0_#C9A84C]' : 'text-[#B4C0CF] hover:bg-white/5 hover:text-white'}`}
      >
        <Icon size={collapsed ? 20 : 16} className={`shrink-0 ${active ? '' : 'opacity-70'}`} />
        {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
        {collapsed && <span className={`hidden lg:block ${tooltip}`}>{item.label}</span>}
      </Link>
    );
  };

  return (
    <aside
      ref={asideRef}
      aria-label="District portal navigation"
      inert={isDrawer && !open ? true : undefined}
      style={{ left: 'env(safe-area-inset-left, 0px)' }}
      className={`ring-offset-navy ${collapsed ? 'w-60 lg:w-[60px] lg:px-2' : 'w-60 px-3'}
        bg-[#0D1B2A] text-white border-r ${LINE} pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]
        flex flex-col fixed h-full z-30 transition-all duration-300 ease-in-out
        ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
    >
      <div className={`mb-4 px-1 flex items-center ${collapsed ? 'justify-between lg:flex-col lg:gap-3 lg:justify-center' : 'justify-between'}`}>
        <Link to="/admin/district" onClick={onClose} aria-label="District portal home" className={`py-1 ${collapsed ? 'lg:hidden' : ''}`}>
          <Lockup size={24} wordSize={19} />
        </Link>
        {collapsed && (
          <Link to="/admin/district" aria-label="District portal home" className="hidden lg:block pt-1"><Mark size={28} /></Link>
        )}
        <button onClick={onClose} aria-label="Close navigation menu"
          className="lg:hidden p-1.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#8296AD] hover:bg-white/5 hover:text-white transition-colors">
          <X size={16} />
        </button>
        <button onClick={onToggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex p-1.5 rounded-lg text-[#8296AD] hover:bg-white/5 hover:text-white transition-colors">
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* District (switcher when the account reaches more than one) */}
      <div className={`${collapsed ? 'lg:hidden' : ''} mb-4 px-2 py-2 rounded-xl border ${LINE}`}>
        <p className="text-[9px] font-bold uppercase tracking-wider text-[#8296AD] leading-none mb-1.5 flex items-center gap-1.5">
          <Building2 size={11} /> {district?.level === 'regiment' ? 'Regiment' : 'District'}
        </p>
        {districts && districts.length > 1 ? (
          <select
            aria-label="Switch district"
            value={district?.id || ''}
            onChange={(e) => { choose(e.target.value); onClose(); }}
            className="w-full bg-transparent text-xs font-bold text-white uppercase tracking-tight outline-none cursor-pointer"
          >
            {districts.map((d) => <option key={d.id} value={d.id} className="text-slate-900">{d.name}</option>)}
          </select>
        ) : (
          <p className="text-xs font-bold text-white truncate uppercase tracking-tight">{district?.name || ''}</p>
        )}
        {district && <p className="mt-1 text-[10px] text-[#C9A84C] font-semibold">{roleName(district.role, district.level)}</p>}
      </div>

      <div className={`${collapsed ? 'lg:hidden' : ''} flex items-center gap-2.5 mb-4 px-2`}>
        <div className="w-8 h-8 rounded-full bg-[#C9A84C] text-[#0D1B2A] flex items-center justify-center text-xs font-black uppercase shrink-0">
          {getInitials(name) || '?'}
        </div>
        <p className="text-xs font-bold text-white truncate">{name}</p>
      </div>

      <nav className={`flex-1 ${collapsed ? 'lg:overflow-visible space-y-0.5' : 'overflow-y-auto -mx-1 px-1 space-y-0.5'}`}>
        {DISTRICT_NAV.map(navLink)}
        <div className={`mt-3 pt-3 border-t ${LINE} space-y-0.5`}>
          {navLink({ to: '/admin/network', icon: Network, label: 'Network dashboard' })}
          {userData && navLink({ to: '/admin/my', icon: School, label: 'My school portal' })}
        </div>
      </nav>

      <div className={`mt-3 pt-3 border-t ${LINE}`}>
        <button
          onClick={() => supabase.auth.signOut()}
          aria-label="Sign out"
          className={`relative group w-full flex items-center ${collapsed ? 'lg:justify-center lg:p-2.5 gap-2.5 px-3 py-2' : 'gap-2.5 px-3 py-2'} min-h-[44px] lg:min-h-0 text-red-400 hover:bg-red-500/10 rounded-lg font-semibold text-sm transition-colors`}
        >
          <Power size={16} className="shrink-0" />
          <span className={collapsed ? 'lg:hidden' : ''}>Sign out</span>
          {collapsed && <span className={`hidden lg:block ${tooltip}`}>Sign out</span>}
        </button>
      </div>
    </aside>
  );
}

function Frame() {
  const { districts, district, loading, error } = useDistrict();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('adminSidebarCollapsed') === 'true'; } catch { return false; }
  });
  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem('adminSidebarCollapsed', String(!c)); } catch { /* ignore */ }
    return !c;
  });

  if (loading) return <PageLoader />;
  if (!districts.length) return <NoDistrict error={error} />;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      <Sidebar open={open} onClose={() => setOpen(false)} collapsed={collapsed} onToggleCollapse={toggle} />
      {open && <div className="fixed inset-0 bg-black/50 z-20 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className={`portal-main flex-1 ${collapsed ? 'lg:ml-[60px] lg:pl-6' : 'lg:ml-60'} flex flex-col min-w-0 transition-all duration-300`}>
        <div className="ring-offset-navy lg:hidden flex items-center gap-2.5 px-3 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] bg-[#0D1B2A] border-b border-[#1F3247] sticky top-0 z-10 shadow-sm">
          <button onClick={() => setOpen(true)} aria-label="Open navigation menu" aria-expanded={open}
            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#B4C0CF] hover:bg-white/5 hover:text-white transition-colors">
            <Menu size={20} />
          </button>
          <Mark size={22} />
          <span className="text-white font-bold text-sm uppercase tracking-wide select-none truncate">{district?.name}</span>
        </div>
        <LoadRetry />
        <ErrorBoundary name="district-page" inline resetKey={location.pathname}>
          <Suspense fallback={<AdminPageSkeleton />}>
            {district && <Outlet key={district.id} />}
          </Suspense>
        </ErrorBoundary>
        <PortalFooter />
      </div>
    </div>
  );
}

function NoDistrict({ error }) {
  const { userData } = useAuth();
  return (
    <div className="cc">
      <main className="cc-band">
        <div className="cc-wrap cc-narrow">
          <Link to="/" aria-label="CadetCadre home"><Lockup /></Link>
          <p className="cc-eyebrow" style={{ marginTop: 32 }}>District portal</p>
          <h1 className="cc-h2">No district yet</h1>
          {error && <div className="cc-alert" role="alert">{error}</div>}
          <p className="cc-body">
            This portal is for a JROTC district's or regiment's Commander, Military Property Custodian and Staff.
            Your account isn't on one. If it should be, ask your district's Commander to add your email.
          </p>
          <p className="cc-body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/admin/network" className="cc-btn cc-btn--ghost cc-btn--sm">Network dashboard</Link>
            {userData && <Link to="/admin/my" className="cc-btn cc-btn--ghost cc-btn--sm">My school portal</Link>}
          </p>
        </div>
      </main>
    </div>
  );
}

export default function DistrictLayout() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/admin" />;
  return (
    <DistrictProvider>
      <Frame />
    </DistrictProvider>
  );
}
