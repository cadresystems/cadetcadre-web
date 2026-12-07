// src/components/AdminSidebar.jsx

import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { live } from '../lib/db';
import { useCanEditSite } from '../lib/schoolSite';
import {
  UserCircle,
  LogOut,
  Lock,
  Power,
  Megaphone,
  Home,
  Heart,
  Tag,
  Users2,
  Briefcase,
  Globe,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Award,
  LayoutDashboard,
  Clock,
  GraduationCap,
  Shield,
  LayoutTemplate,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { featureOn } from '../lib/permissions';
import { useSetupStatus } from '../lib/setup';
import { ROLE_HIERARCHY, ADMIN_LEVEL, STAFF_LEVEL, COMMAND_LEVEL } from '../constants';
import { clearDeviceTrust, isDeviceTrusted } from '../hooks/useIdleLogout';
import { getInitials } from '../utils/getInitials';
import { Lockup, Mark } from '../platform/Brand';
import '../platform/platform.css';
import OrgSwitcher from './OrgSwitcher';
import { useActiveOrg } from '../contexts/OrgContext';
import { isJrotc } from '../lib/orgSwitch';

const AdminSidebar = ({
  open = false,
  onClose = () => {},
  collapsed = false,
  onToggleCollapse = () => {},
}) => {
  const { user, userData, role, loading } = useAuth();
  const location = useLocation();
  const { activeOrg, orgs } = useActiveOrg();
  // Features the school turned off in setup hide their pages (src/lib/permissions.js).
  const jrotcModules = orgs.find(o => isJrotc(o))?.modules;
  const on = (feature) => featureOn(jrotcModules, feature);
  const { status: setupStatus } = useSetupStatus();
  // A club picked in the switcher shows the club's nav; JROTC (or no pick
  // yet, for a JROTC account) keeps the battalion nav below.
  const clubOrg = activeOrg && !isJrotc(activeOrg) ? activeOrg : null;
  const [, setRequestCount] = useState(0);
  const [, setSupplyCount]  = useState(0);
  const [, setIsOnTeam] = useState(false);

  useEffect(() => {
    const currentLevel = ROLE_HIERARCHY[role] || 0;
    if (currentLevel < 70) return; // isStaffObserver/canApproveUniform/isAdmin required for full-collection read
    return live(
      () => supabase.from('uniform_requests').select('id', { count: 'exact', head: true }).eq('status', 'Pending')
        .then(({ count, error }) => ({ data: count || 0, error })),
      ['uniform_requests'],
      setRequestCount,
      () => {},
    );
  }, [role]);

  useEffect(() => {
    const currentLevel = ROLE_HIERARCHY[role] || 0;
    if (currentLevel < ADMIN_LEVEL) return;
    return live(
      () => supabase.from('supply_requests').select('id', { count: 'exact', head: true }).eq('status', 'Pending')
        .then(({ count, error }) => ({ data: count || 0, error })),
      ['supply_requests'],
      setSupplyCount,
      () => {},
    );
  }, [role]);

  useEffect(() => {
    const uid = userData?.uid || undefined;
    if (role !== 'sergeant_major' || !uid) { setIsOnTeam(false); return; }
    return live(
      () => supabase.from('special_teams').select('id').contains('commander_uids', [uid]).limit(1),
      ['special_teams'],
      rows => setIsOnTeam((rows || []).length > 0),
      () => {},
    );
  }, [role, userData?.uid]);

  const uid = userData?.uid || undefined;
  const deviceTrusted = isDeviceTrusted(uid);

  const handleLogout = () => {
    if (deviceTrusted) {
      sessionStorage.setItem('sessionLocked', '1');
      window.dispatchEvent(new CustomEvent('idle-session-lock'));
      try { const bc = new BroadcastChannel('jrotc-session-lock'); bc.postMessage({ type: 'idle-session-lock' }); bc.close(); } catch { /* ignore */ }
    } else {
      clearDeviceTrust();
      supabase.auth.signOut();
    }
  };

  const handleFullLogout = () => {
    clearDeviceTrust();
    supabase.auth.signOut();
  };

  const userLevel = ROLE_HIERARCHY[role] || 0;
  const canEditSite = useCanEditSite(user, role, userLevel);
  const isCommander    = userLevel >= COMMAND_LEVEL;
  const isTopFour      = userLevel >= ADMIN_LEVEL;
  const isStaffOrS4    = userLevel >= STAFF_LEVEL;
  const isS1S3Assistant = role === 'company_s1_assistant' || role === 'company_s3_assistant';
  const isRestrictedCmd = role === 'sergeant_major' || role === 'battalion_commander' || role === 'battalion_csm';

  const UNIFORM_ROLES = ['company_s4_assistant', 'company_commander', 'company_xo', 'company_1sg', 'company_master_sergeant', 's4_logistics'];
  const canSeeUniforms = UNIFORM_ROLES.includes(role) || userLevel >= ADMIN_LEVEL;

  const CHALLENGE_ROLES = ['company_s1_assistant', 'company_s3_assistant'];

  const FUNDRAISER_FULL_ROLES = [
    's1_adjutant', 's3_operations',
    'battalion_xo', 'battalion_csm', 'battalion_commander',
    'company_commander', 'company_xo', 'company_1sg', 'company_master_sergeant',
  ];
  const hasFullFundraiserAccess = FUNDRAISER_FULL_ROLES.includes(role) || userLevel >= STAFF_LEVEL;

  const S1_TRACKER_ROLES = [
    's1_adjutant', 's3_operations', 'battalion_xo',
    'company_s1_assistant', 'company_xo', 'company_1sg', 'company_commander',
    'company_master_sergeant', 'company_s3_assistant',
  ];
  const canSeeS1 = S1_TRACKER_ROLES.includes(role) || userLevel >= 5;
  const canSeeS2 = role === 's2_intelligence' || role === 'company_s2_assistant' || userLevel >= ADMIN_LEVEL;
  const canSeeS3 = userLevel >= 20;
  const canSeeS4 = canSeeUniforms;
  const canSeeS5 = role === 's5_public_affairs' || role === 'company_s5_assistant' || (isTopFour && !isRestrictedCmd);
  const canSeeS6 = role === 's6_technology' || role === 'company_s6_assistant' || role === 's5_public_affairs' || userLevel >= ADMIN_LEVEL;

  // A JROTC account still waiting for staff approval can only use the club
  // pages (see clubRoute in App.jsx), so its nav shows just those.
  const pendingApproval = userData?.approved === false && userData?.jrotc !== false;

  const isActive = (path) => location.pathname === path;

  // Sidebar palette (CadetCadre brand kit): command-navy rail in both themes,
  // command-blue active item, brass accents.
  const LINE = 'border-[#1F3247]';
  const tooltip = 'pointer-events-none absolute left-full ml-3 px-3 py-1.5 bg-[#0D1B2A] border border-[#1F3247] text-white text-xs font-bold rounded-lg whitespace-nowrap z-[200] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-lg';

  // ── Nav item helper ───────────────────────────────────────────────────────────
  // Accepts an Icon component (not element) so size can be conditional.
  const navLink = (to, Icon, label, badge = null) => (
    <Link
      to={to}
      onClick={onClose}
      className={`relative group flex items-center ${
        collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
      } rounded-lg font-semibold text-sm transition-colors ${
        isActive(to)
          ? 'bg-[#1B6CA8] text-white shadow-[inset_3px_0_0_#C9A84C]'
          : 'text-[#B4C0CF] hover:bg-white/5 hover:text-white'
      }`}
      aria-current={isActive(to) ? 'page' : undefined}
    >
      <Icon size={collapsed ? 20 : 16} className={`shrink-0 ${isActive(to) ? '' : 'opacity-70'}`} />
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && badge}
      {/* Hover tooltip — only in collapsed (icon-only) mode */}
      {collapsed && (
        <span className={tooltip}>
          {label}
          {badge && <span className="ml-1.5">{badge}</span>}
        </span>
      )}
    </Link>
  );

  // ── Collapsed action button (logout etc.) ─────────────────────────────────────
  const actionBtn = (onClick, Icon, label, colorClass) => (
    <div className="relative group">
      <button
        onClick={onClick}
        className={`w-full flex items-center justify-center p-2.5 rounded-lg transition-colors ${colorClass}`}
      >
        <Icon size={20} />
      </button>
      <span className={tooltip}>
        {label}
      </span>
    </div>
  );

  return (
    <aside
      className={`
        ${collapsed ? 'w-60 lg:w-[60px]' : 'w-60'}
        bg-[#0D1B2A] text-white border-r ${LINE}
        ${collapsed ? 'lg:px-2' : 'px-3'} py-5 flex flex-col fixed h-full z-30
        transition-all duration-300 ease-in-out
        ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}
    >
      {/* ── Header: branding + close/collapse toggle ─────────────────────────── */}
      <div className={`mb-4 px-1 flex items-center ${collapsed ? 'justify-between lg:flex-col lg:gap-3 lg:justify-center' : 'justify-between'}`}>
        {/* Branding: CadetCadre lockup; the mark alone in collapsed desktop mode */}
        <Link to="/admin/dashboard" onClick={onClose} aria-label="CadetCadre portal home" className={`py-1 ${collapsed ? 'lg:hidden' : ''}`}>
          <Lockup size={24} wordSize={19} />
        </Link>
        {collapsed && (
          <Link to="/admin/dashboard" aria-label="CadetCadre portal home" className="hidden lg:block pt-1">
            <Mark size={28} />
          </Link>
        )}
        {/* Mobile: X close button */}
        <button
          onClick={onClose}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[#8296AD] hover:bg-white/5 hover:text-white transition-colors"
        >
          <X size={16} />
        </button>
        {/* Desktop: collapse/expand chevron */}
        <button
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex p-1.5 rounded-lg text-[#8296AD] hover:bg-white/5 hover:text-white transition-colors"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* ── Organization switcher (JROTC / clubs) ─────────────────────────────── */}
      <OrgSwitcher collapsed={collapsed} onNavigate={onClose} />

      {/* ── Profile quick link ────────────────────────────────────────────────── */}
      {collapsed ? (
        /* Icon-only avatar in collapsed mode */
        <div className="hidden lg:flex justify-center mb-3">
          <Link
            to="/admin/profile"
            onClick={onClose}
            title="My Profile"
            className="w-9 h-9 rounded-full bg-[#C9A84C] text-[#0D1B2A] flex items-center justify-center text-xs font-black uppercase shrink-0 overflow-hidden hover:ring-2 hover:ring-[#C9A84C]/60 transition-all"
          >
            {userData?.portrait ? (
              <img src={userData.portrait} alt="" className="w-full h-full object-cover" />
            ) : (
              getInitials(userData?.fullName) || <UserCircle size={16} />
            )}
          </Link>
        </div>
      ) : null}
      {/* Full profile card — always visible on mobile, visible on desktop only when expanded */}
      <Link
        to="/admin/profile"
        onClick={onClose}
        className={`${collapsed ? 'lg:hidden' : ''} flex items-center gap-2.5 mb-4 px-2 py-2 rounded-xl border ${LINE} hover:border-[#36506B] hover:bg-white/[0.03] transition-colors group`}
      >
        <div className="w-8 h-8 rounded-full bg-[#C9A84C] text-[#0D1B2A] flex items-center justify-center text-xs font-black uppercase shrink-0 overflow-hidden">
          {userData?.portrait ? (
            <img src={userData.portrait} alt="" className="w-full h-full object-cover" />
          ) : (
            getInitials(userData?.fullName) || <UserCircle size={16} />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-wider text-[#8296AD] leading-none mb-1">My Profile</p>
          <p className="text-xs font-bold text-white truncate uppercase tracking-tight">
            {userData?.fullName || 'Cadet'}
          </p>
        </div>
      </Link>

      {/* ── Navigation ───────────────────────────────────────────────────────── */}
      <nav className={`flex-1 ${collapsed ? 'lg:overflow-visible space-y-0.5' : 'overflow-y-auto -mx-1 px-1'}`}>
        {/* Back to home */}
        <Link
          to="/"
          onClick={onClose}
          className={`relative group flex items-center ${
            collapsed ? 'lg:justify-center lg:p-2.5' : 'gap-2.5 px-3 py-2'
          } rounded-lg font-semibold text-sm text-[#8296AD] hover:bg-white/5 hover:text-white transition-colors mb-1`}
        >
          <Home size={collapsed ? 20 : 16} className="opacity-60 shrink-0" />
          <span className={collapsed ? 'lg:hidden' : ''}>Back to Home</span>
          {collapsed && (
            <span className={`hidden lg:block ${tooltip}`}>
              Back to Home
            </span>
          )}
        </Link>

        {pendingApproval && !clubOrg ? (
          /* ── WAITING FOR APPROVAL: only the pages this account can open ── */
          <div className={`${collapsed ? '' : 'space-y-0.5'}`}>
            {navLink('/admin/my', Clock, 'Approval Status')}
            {navLink('/admin/organizations', Users2, 'Clubs')}
            {!collapsed && (
              <p className="mx-1 mt-3 px-3 py-2.5 rounded-lg border border-[#C9A84C]/25 bg-[#C9A84C]/[0.07] text-[11px] leading-snug text-[#B4C0CF]">
                <span className="block mb-0.5 font-bold uppercase tracking-wider text-[10px] text-[#C9A84C]">Pending approval</span>
                The rest of the portal opens once your unit's staff approves your account.
              </p>
            )}
          </div>
        ) : clubOrg || userData?.jrotc === false ? (
          /* ── CLUB (picked in the switcher; club-only accounts always) ── */
          <div className={`${collapsed ? '' : 'space-y-0.5'}`}>
            {clubOrg && navLink('/admin/club', LayoutDashboard, 'Club Home')}
            {clubOrg?.modules.includes('events') && navLink('/admin/club/events', CalendarDays, 'Calendar')}
            {clubOrg?.modules.includes('service_hours') && navLink('/admin/service-hours', Clock, 'Service Hours')}
            {navLink('/admin/organizations', Users2, 'All Clubs')}
          </div>
        ) : (
        <>
        {userData?.jrotc !== false && navLink('/admin/my', Award, 'My Record')}
        {navLink('/admin/organizations', Users2, 'Clubs')}

        {loading ? (
          <div className="space-y-1.5 mt-3 px-1">
            <div className="h-8 bg-white/5 animate-pulse rounded-lg" />
            <div className="h-8 bg-white/5 animate-pulse rounded-lg" />
          </div>
        ) : isCommander && (
          <div className={`${collapsed ? '' : 'space-y-0.5'} mt-1`}>
            {navLink('/admin/personnel', Users2, 'Personnel Hub')}
            {(canSeeS1 || canSeeS2 || canSeeS3 || canSeeS4 || canSeeS5 || canSeeS6) && navLink('/admin/staff', Briefcase, 'Staff Shops')}
            {on('events') && navLink('/admin/leadership-calendar', CalendarDays, 'Leadership Cal')}
{hasFullFundraiserAccess && on('logistics') && navLink('/admin/fundraiser', Heart, 'Fundraiser')}
            {(role === 's5_public_affairs' || role === 's6_technology' || (isTopFour && !isRestrictedCmd) || isStaffOrS4) && navLink('/admin/publishing', Globe, 'Publishing Hub')}
            {on('announcements') && userLevel < STAFF_LEVEL && userData?.company && navLink('/admin/announcements', Megaphone, 'Announcements')}
            {on('announcements') && (role === 's5_public_affairs' || role === 's6_technology' || isTopFour) && navLink('/admin/announcements', Megaphone, 'Global Broadcast')}
          </div>
        )}

        {/* School public site editor (instructors, S5, S6, and people they pick) */}
        {!loading && canEditSite && (
          <div className={`${collapsed ? '' : 'space-y-0.5'} mt-1`}>
            {navLink('/admin/site', LayoutTemplate, 'School Site')}
          </div>
        )}

        {/* ── S1 / S3 ASSISTANT ──────────────────────────────── */}
        {isS1S3Assistant && (
          <div className={`${collapsed ? '' : 'space-y-0.5'} mt-1`}>
            {navLink('/admin/personnel', Users2, 'Personnel Hub')}
            {navLink('/admin/staff', Briefcase, 'Staff Shops')}
          </div>
        )}
        {(canSeeS1 || canSeeS2 || canSeeS3 || canSeeS4 || canSeeS5 || canSeeS6) && !isCommander && !isS1S3Assistant && (
          <div className={`mt-3 pt-3 border-t ${LINE} space-y-0.5`}>
            {navLink('/admin/staff', Briefcase, 'Staff Shops')}
          </div>
        )}

        {/* ── MY TOOLS ───────────────────────────────────────── */}
        <div className={`mt-3 pt-3 border-t ${LINE} ${collapsed ? '' : 'space-y-0.5'}`}>
          {on('boards') && navLink('/admin/scholarships', GraduationCap, 'Scholarships')}
          {on('teams') && isCommander && !['company_master_sergeant', 'company_1sg', 'company_xo', 'company_commander'].includes(role) && navLink('/admin/teams-private', Shield, 'Teams (Internal)')}
        </div>

        </>
        )}

        {/* ── SCHOOL SETUP (instructors and school admins) ───── */}
        {!pendingApproval && setupStatus?.can_setup && (
          <div className={`mt-3 pt-3 border-t ${LINE} ${collapsed ? '' : 'space-y-0.5'}`}>
            {navLink('/admin/setup', Wrench, 'School Setup')}
            {navLink('/admin/roles', ShieldCheck, 'Roles & Permissions')}
          </div>
        )}

        {/* ── PORTAL ─────────────────────────────────────────── */}
        {!pendingApproval && (
          <div className={`mt-3 pt-3 border-t ${LINE} ${collapsed ? '' : 'space-y-0.5'}`}>
            {navLink('/admin/changelog', Tag, 'Version History')}
          </div>
        )}
      </nav>

      {/* ── Logout area ──────────────────────────────────────────────────────── */}
      <div className={`mt-3 pt-3 border-t ${LINE} ${collapsed ? 'lg:space-y-1' : 'space-y-1'}`}>
        {deviceTrusted ? (
          <>
            {collapsed ? (
              /* Collapsed: icon-only buttons with tooltips */
              <div className="hidden lg:block space-y-1">
                {actionBtn(
                  handleLogout,
                  Lock,
                  'Lock Session',
                  'text-[#C9A84C] hover:bg-[#C9A84C]/10'
                )}
                {actionBtn(
                  handleFullLogout,
                  Power,
                  'Sign Out Completely',
                  'text-red-400 hover:bg-red-500/10'
                )}
              </div>
            ) : null}
            {/* Expanded buttons — always shown on mobile, shown on desktop only when expanded */}
            <div className={collapsed ? 'lg:hidden' : ''}>
              <div className="group">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[#C9A84C] hover:bg-[#C9A84C]/10 rounded-lg font-semibold text-sm transition-colors"
                >
                  <Lock size={16} className="shrink-0" />
                  Lock Session
                </button>
                <p className="max-h-0 overflow-hidden group-hover:max-h-8 transition-all duration-200 text-[9px] font-bold text-[#C9A84C]/60 px-4 uppercase tracking-widest leading-tight">
                  Pauses — password to resume
                </p>
              </div>
              <div className="group">
                <button
                  onClick={handleFullLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-red-400 hover:bg-red-500/10 rounded-lg font-semibold text-sm transition-colors"
                >
                  <Power size={16} className="shrink-0" />
                  Sign Out Completely
                </button>
                <p className="max-h-0 overflow-hidden group-hover:max-h-8 transition-all duration-200 text-[9px] font-bold text-red-400/60 px-4 uppercase tracking-widest leading-tight">
                  Ends session on this device
                </p>
              </div>
            </div>
          </>
        ) : (
          <>
            {collapsed ? (
              <div className="hidden lg:block">
                {actionBtn(
                  handleLogout,
                  LogOut,
                  'Log Out',
                  'text-red-400 hover:bg-red-500/10'
                )}
              </div>
            ) : null}
            <button
              onClick={handleLogout}
              className={`${collapsed ? 'lg:hidden' : ''} w-full flex items-center gap-2.5 px-3 py-2 text-red-400 hover:bg-red-500/10 rounded-lg font-semibold text-sm transition-colors`}
            >
              <LogOut size={16} className="shrink-0" />
              Log Out
            </button>
          </>
        )}
      </div>
    </aside>
  );
};

export default AdminSidebar;
