// src/components/OrgSwitcher.jsx
//
// Organization switcher at the top of the portal sidebar. Lists the user's
// organizations (JROTC first, then clubs); picking one scopes the nav and the
// organization pages to it. See src/contexts/OrgContext.jsx.

import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronsUpDown, Plus, Shield, Users2 } from 'lucide-react';
import { useActiveOrg } from '../contexts/OrgContext';
import { canPick, isJrotc, pathAfterSwitch } from '../lib/orgSwitch';

const orgLabel = (o) => o?.shortName || o?.name || '';

const OrgBadge = ({ org, size = 'sm' }) => {
  const Icon = isJrotc(org) ? Shield : Users2;
  const box = size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  return (
    <span className={`${box} rounded-lg flex items-center justify-center shrink-0 ${
      isJrotc(org) ? 'bg-yellow-500 text-slate-950' : 'bg-slate-900 text-yellow-400 dark:bg-white/10'
    }`}>
      <Icon size={size === 'lg' ? 18 : 14} />
    </span>
  );
};

export default function OrgSwitcher({ collapsed = false, onNavigate = () => {} }) {
  const { switchable, activeOrg, setActiveOrg, loading } = useActiveOrg();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (org) => {
    if (!canPick(org)) return;
    setOpen(false);
    const to = pathAfterSwitch(location.pathname, org);
    setActiveOrg(org.id);
    if (to) { navigate(to); onNavigate(); }
  };

  if (loading && !activeOrg) {
    return <div className={`${collapsed ? 'lg:w-9' : ''} h-11 mb-3 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse`} />;
  }

  return (
    <div ref={ref} className="relative mb-3">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={collapsed ? `Organization: ${activeOrg?.name || 'none'}` : undefined}
        className={`w-full flex items-center gap-2.5 rounded-xl border border-slate-100 dark:border-white/5 hover:border-slate-200 dark:hover:border-white/10 transition-colors text-left ${
          collapsed ? 'p-2 lg:p-1 lg:justify-center lg:border-transparent' : 'p-2'
        }`}
      >
        {activeOrg ? <OrgBadge org={activeOrg} size={collapsed ? 'lg' : 'sm'} /> : <OrgBadge org={null} />}
        <span className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
          <span className="block text-[9px] font-bold uppercase text-slate-400 dark:text-slate-500 leading-none mb-0.5">
            {activeOrg?.roleLabel || 'Organization'}
          </span>
          <span className="block text-xs font-black text-slate-900 dark:text-white truncate uppercase tracking-tight">
            {activeOrg ? orgLabel(activeOrg) : 'No organization yet'}
          </span>
        </span>
        <ChevronsUpDown size={14} className={`text-slate-400 shrink-0 ${collapsed ? 'lg:hidden' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Switch organization"
          className={`absolute z-[210] w-64 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl p-1.5 ${
            collapsed ? 'top-0 left-0 lg:left-full lg:ml-3' : 'top-full left-0 mt-1'
          }`}
        >
          <p className="px-2 pt-1 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">Switch organization</p>
          {switchable.length === 0 && (
            <p className="px-2 py-2 text-xs text-slate-400">You're not in any organization yet.</p>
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
                className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors ${
                  selected ? 'bg-yellow-500/10' : usable ? 'hover:bg-slate-100 dark:hover:bg-white/5' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <OrgBadge org={o} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{o.name}</span>
                  <span className="block text-[10px] text-slate-500 truncate">
                    {usable ? [o.roleLabel, o.title].filter(Boolean).join(' · ') : 'Request pending'}
                  </span>
                </span>
                {selected && <Check size={14} className="text-yellow-600 dark:text-yellow-400 shrink-0" />}
              </button>
            );
          })}
          <div className="mt-1 pt-1 border-t border-slate-100 dark:border-white/5">
            <Link
              to="/admin/organizations"
              onClick={() => { setOpen(false); onNavigate(); }}
              className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <span className="w-7 h-7 rounded-lg border border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center">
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
export function ActiveOrgName({ fallback = 'Cadet Cadre' }) {
  const { activeOrg } = useActiveOrg();
  return <>{activeOrg ? orgLabel(activeOrg) : fallback}</>;
}
