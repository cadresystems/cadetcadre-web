// src/components/OrgSwitcher.jsx
//
// Organization switcher at the top of the portal sidebar. Lists the user's
// organizations (JROTC first, then clubs); picking one scopes the nav and the
// organization pages to it. See src/contexts/OrgContext.jsx.

import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronsUpDown, Plus, Shield, Users2 } from 'lucide-react';
import { useActiveOrg } from '../contexts/OrgContext';
import { useAuth } from '../contexts/AuthContext';
import { Wordmark } from '../platform/Brand';
import { canPick, isJrotc, pathAfterSwitch } from '../lib/orgSwitch';
import { useMenuKeys } from '../lib/a11y';

const orgLabel = (o) => o?.shortName || o?.name || '';

// JROTC units get a brass badge, clubs a command-blue one, and "no
// organization yet" an outlined one.
const OrgBadge = ({ org, size = 'sm' }) => {
  const Icon = isJrotc(org) ? Shield : Users2;
  const box = size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  return (
    <span className={`${box} rounded-lg flex items-center justify-center shrink-0 ${
      !org ? 'border border-dashed border-[#36506B] text-[#8296AD]'
        : isJrotc(org) ? 'bg-[#C9A84C] text-[#0D1B2A]' : 'bg-[#1B6CA8] text-white'
    }`}>
      <Icon size={size === 'lg' ? 18 : 14} />
    </span>
  );
};

export default function OrgSwitcher({ collapsed = false, onNavigate = () => {} }) {
  const { switchable, activeOrg, setActiveOrg, loading } = useActiveOrg();
  const { userData } = useAuth();
  const pendingApproval = userData?.approved === false && userData?.jrotc !== false;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const keys = useMenuKeys({ open, setOpen, menuRef, buttonRef });
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (org) => {
    if (!canPick(org)) return;
    setOpen(false);
    const to = pathAfterSwitch(location.pathname, org);
    setActiveOrg(org.id);
    if (to) { navigate(to); onNavigate(); }
  };

  if (loading && !activeOrg) {
    return <div className={`${collapsed ? 'lg:w-9' : ''} h-11 mb-3 rounded-xl cc-skeleton cc-skeleton--navy`} />;
  }

  return (
    <div ref={ref} className="relative mb-3">
      <button
        type="button"
        ref={buttonRef}
        {...keys.buttonProps}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={collapsed ? `Organization: ${activeOrg?.name || (pendingApproval ? 'waiting for approval' : 'none yet')}` : undefined}
        className={`w-full flex items-center gap-2.5 rounded-xl border border-[#1F3247] hover:border-[#36506B] hover:bg-white/[0.03] transition-colors text-left ${
          collapsed ? 'p-2 lg:p-1 lg:justify-center lg:border-transparent' : 'p-2'
        }`}
      >
        <OrgBadge org={activeOrg} size={collapsed && activeOrg ? 'lg' : 'sm'} />
        <span className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
          <span className="block text-[9px] font-bold uppercase tracking-wider text-[#8296AD] leading-none mb-1">
            {activeOrg?.roleLabel || 'Organization'}
          </span>
          {activeOrg ? (
            <span className="block text-xs font-bold text-white truncate uppercase tracking-tight">
              {orgLabel(activeOrg)}
            </span>
          ) : (
            <span className={`block text-xs font-semibold leading-tight ${pendingApproval ? 'text-[#C9A84C]' : 'text-[#B4C0CF]'}`}>
              {pendingApproval ? 'Waiting for approval' : 'None yet'}
            </span>
          )}
        </span>
        <ChevronsUpDown size={14} className={`text-[#8296AD] shrink-0 ${collapsed ? 'lg:hidden' : ''}`} />
      </button>

      {open && (
        <div
          ref={menuRef}
          {...keys.menuProps}
          role="listbox"
          aria-label="Switch organization"
          className={`absolute z-[210] w-64 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl p-1.5 ${
            collapsed ? 'top-0 left-0 lg:left-full lg:ml-3' : 'top-full left-0 mt-1'
          }`}
        >
          <p className="px-2 pt-1 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Switch organization</p>
          {switchable.length === 0 && (
            <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              {pendingApproval
                ? "Your unit appears here once its staff approves your account. You can join clubs now."
                : "You're not in any organization yet."}
            </p>
          )}
          {switchable.map(o => {
            const selected = o.id === activeOrg?.id;
            const usable = canPick(o);
            return (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={!usable}
                onClick={() => pick(o)}
                className={`w-full flex items-center gap-2.5 px-2 py-1.5 min-h-[44px] lg:min-h-0 rounded-md text-left transition-colors ${
                  selected ? 'bg-[#1B6CA8]/10' : usable ? 'hover:bg-slate-100 dark:hover:bg-white/5' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <OrgBadge org={o} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{o.name}</span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {usable ? [o.roleLabel, o.title].filter(Boolean).join(' · ') : 'Request pending'}
                  </span>
                </span>
                {selected && <Check size={14} className="text-[#1B6CA8] dark:text-[#4A90D9] shrink-0" />}
              </button>
            );
          })}
          <div className="mt-1 pt-1 border-t border-slate-100 dark:border-white/5">
            <Link
              to="/admin/organizations"
              onClick={() => { setOpen(false); onNavigate(); }}
              className="flex items-center gap-2.5 px-2 py-1.5 min-h-[44px] lg:min-h-0 rounded-md text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <span className="w-7 h-7 rounded-md border border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center">
                <Plus size={14} />
              </span>
              Join or browse clubs
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// Name of the organization in view, for the mobile top bar.
// Falls back to the CadetCadre wordmark when no organization is picked.
export function ActiveOrgName({ fallback = <Wordmark style={{ fontSize: 17, lineHeight: '17px' }} /> }) {
  const { activeOrg } = useActiveOrg();
  return <>{activeOrg ? orgLabel(activeOrg) : fallback}</>;
}
