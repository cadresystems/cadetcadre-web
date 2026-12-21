// A certificate's standing as a small colored badge (missing / expired /
// expiring within 90 days / valid).
import React from 'react';
import { certStatus, certStatusText } from './districts';

const TONES = {
  missing: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
  expired: 'bg-red-500/10 text-red-700 dark:text-red-300',
  soon: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  ok: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
};

export default function CertBadge({ expiresOn, today, className = '' }) {
  const s = certStatus(expiresOn, today);
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${TONES[s.state]} ${className}`}>
      {certStatusText(s)}
    </span>
  );
}
