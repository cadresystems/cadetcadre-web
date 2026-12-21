// src/components/UnitBadge.jsx
//
// The user's JROTC unit and their role in it, at the top of the portal
// sidebar. CadetCadre is JROTC only (clubs are ClubCadre), so this is a
// label, not a switcher. See src/contexts/OrgContext.jsx.

import React from 'react';
import { Shield } from 'lucide-react';
import { useActiveOrg } from '../contexts/OrgContext';
import { useAuth } from '../contexts/AuthContext';
import { Wordmark } from '../platform/Brand';

const unitLabel = (o) => o?.shortName || o?.name || '';

export default function UnitBadge({ collapsed = false }) {
  const { activeOrg: unit, loading } = useActiveOrg();
  const { userData } = useAuth();
  const pendingApproval = userData?.approved === false;

  if (loading && !unit) {
    return <div className={`${collapsed ? 'lg:w-9' : ''} h-11 mb-3 rounded-xl cc-skeleton cc-skeleton--navy`} />;
  }

  return (
    <div
      title={collapsed ? (unit ? `${unit.name}${unit.roleLabel ? ` · ${unit.roleLabel}` : ''}` : 'Waiting for approval') : undefined}
      className={`mb-3 flex items-center gap-2.5 rounded-xl border border-[#1F3247] ${
        collapsed ? 'p-2 lg:p-1 lg:justify-center lg:border-transparent' : 'p-2'
      }`}
    >
      <span className={`${collapsed && unit ? 'lg:w-9 lg:h-9' : ''} w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
        unit ? 'bg-[#C9A84C] text-[#0D1B2A]' : 'border border-dashed border-[#36506B] text-[#8296AD]'
      }`}>
        <Shield size={14} />
      </span>
      <span className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
        <span className="block text-[9px] font-bold uppercase tracking-wider text-[#8296AD] leading-none mb-1 truncate">
          {unit?.roleLabel || 'Your unit'}
        </span>
        {unit ? (
          <span className="block text-xs font-bold text-white truncate uppercase tracking-tight">{unitLabel(unit)}</span>
        ) : (
          <span className={`block text-xs font-semibold leading-tight ${pendingApproval ? 'text-[#C9A84C]' : 'text-[#B4C0CF]'}`}>
            {pendingApproval ? 'Waiting for approval' : 'None yet'}
          </span>
        )}
      </span>
    </div>
  );
}

// The unit's name for the phone top bar; the CadetCadre wordmark without one.
export function UnitName({ fallback = <Wordmark style={{ fontSize: 17, lineHeight: '17px' }} /> }) {
  const { activeOrg: unit } = useActiveOrg();
  return <>{unit ? unitLabel(unit) : fallback}</>;
}
