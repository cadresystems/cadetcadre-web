// src/components/OrgSwitcher.jsx
//
// Switcher at the top of the portal sidebar. CadetCadre itself is JROTC only,
// so the user's unit is the one place here; their clubs, and "Join or browse
// clubs", open the ClubCadre portal (/club, src/clubcadre), where clubs live.
// It's the same app, so the person stays signed in. See
// src/contexts/OrgContext.jsx and docs/ORGANIZATIONS.md.

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronsUpDown, ArrowRight, Plus, Shield, Users2 } from 'lucide-react';
import { useActiveOrg } from '../contexts/OrgContext';
import { useAuth } from '../contexts/AuthContext';
import { Wordmark } from '../platform/Brand';
import { SISTER } from '../platform/brand';
import { useMenuKeys } from '../lib/a11y';
import { getVisit } from '../lib/visit';

const orgLabel = (o) => o?.shortName || o?.name || '';

// ClubCadre's marketing site.
export const CLUBCADRE_URL = `https://${SISTER.domain}`;

// The unit gets a brass badge, a club a command-blue one, and "no unit yet"
// an outlined one.
const OrgBadge = ({ org, club = false, size = 'sm' }) => {
  const Icon = club ? Users2 : Shield;
  const box = size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  return (
    <span className={`${box} rounded-lg flex items-center justify-center shrink-0 ${
      club ? 'bg-[#1B6CA8] text-white'
        : org ? 'bg-[#C9A84C] text-[#0D1B2A]' : 'border border-dashed border-[#36506B] text-[#8296AD]'
    }`}>
      <Icon size={size === 'lg' ? 18 : 14} />
    </span>
  );
};

const item = 'w-full flex items-center gap-2.5 px-2 py-1.5 min-h-[44px] lg:min-h-0 rounded-md text-left transition-colors';

export default function OrgSwitcher({ collapsed = false }) {
  const { activeOrg: unit, clubs, loading } = useActiveOrg();
  const { userData } = useAuth();
  const pendingApproval = userData?.approved === false;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const keys = useMenuKeys({ open, setOpen, menuRef, buttonRef });

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (loading && !unit) {
    return <div className={`${collapsed ? 'lg:w-9' : ''} h-11 mb-3 rounded-xl cc-skeleton cc-skeleton--navy`} />;
  }

  return (
    <div ref={ref} className="relative mb-3">
      <button
        type="button"
        ref={buttonRef}
        {...keys.buttonProps}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? `Unit: ${unit?.name || (pendingApproval ? 'waiting for approval' : 'none yet')}` : undefined}
        className={`w-full flex items-center gap-2.5 rounded-xl border border-[#1F3247] hover:border-[#36506B] hover:bg-white/[0.03] transition-colors text-left ${
          collapsed ? 'p-2 lg:p-1 lg:justify-center lg:border-transparent' : 'p-2'
        }`}
      >
        <OrgBadge org={unit} size={collapsed && unit ? 'lg' : 'sm'} />
        <span className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
          <span className="block text-[9px] font-bold uppercase tracking-wider text-[#8296AD] leading-none mb-1 truncate">
            {unit?.roleLabel || 'Your unit'}
          </span>
          {unit ? (
            <span className="block text-xs font-bold text-white truncate uppercase tracking-tight">{orgLabel(unit)}</span>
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
          role="menu"
          aria-label="Switch organization"
          className={`absolute z-[210] w-64 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl p-1.5 ${
            collapsed ? 'top-0 left-0 lg:left-full lg:ml-3' : 'top-full left-0 mt-1'
          }`}
        >
          <p className="px-2 pt-1 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">CadetCadre</p>
          {unit ? (
            <button type="button" role="menuitem" aria-current="true" onClick={() => setOpen(false)} className={`${item} bg-[#1B6CA8]/10`}>
              <OrgBadge org={unit} />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{unit.name}</span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">{[unit.roleLabel, unit.title].filter(Boolean).join(' · ')}</span>
              </span>
              <Check size={14} className="text-[#1B6CA8] dark:text-[#4A90D9] shrink-0" />
            </button>
          ) : (
            <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              {pendingApproval ? 'Your unit appears here once its staff approves your account.' : "You're not in a unit yet."}
            </p>
          )}

          {!getVisit() && <div className="mt-1 pt-1 border-t border-slate-100 dark:border-white/5">
            <p className="px-2 pt-1 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Clubs on {SISTER.name}</p>
            {clubs.map(c => (
              <Link key={c.id} role="menuitem" to={c.membershipStatus === 'active' ? `/club/${c.id}` : '/club'}
                 onClick={() => setOpen(false)} className={`${item} hover:bg-slate-100 dark:hover:bg-white/5`}>
                <OrgBadge org={c} club />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {c.membershipStatus === 'pending' ? 'Request pending' : `Open in ${SISTER.name}`}
                  </span>
                </span>
                <ArrowRight size={13} className="text-slate-400 shrink-0" />
              </Link>
            ))}
            <Link role="menuitem" to="/club" onClick={() => setOpen(false)}
               className={`${item} text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5`}>
              <span className="w-7 h-7 rounded-md border border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center shrink-0">
                <Plus size={14} />
              </span>
              <span className="flex-1">Join or browse clubs</span>
              <ArrowRight size={13} className="text-slate-400 shrink-0" />
            </Link>
          </div>}
        </div>
      )}
    </div>
  );
}

// The unit's name for the phone top bar; the CadetCadre wordmark without one.
export function ActiveOrgName({ fallback = <Wordmark style={{ fontSize: 17, lineHeight: '17px' }} /> }) {
  const { activeOrg: unit } = useActiveOrg();
  return <>{unit ? orgLabel(unit) : fallback}</>;
}
