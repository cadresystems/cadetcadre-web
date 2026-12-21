// District portal > Certifications: every instructor in the district with
// their current First Aid / CPR / AED and (Army schools) Good Teacher
// Certificate, so staff can see who is missing one or about to lapse.
// Instructors upload their own from their school portal; reminder emails go
// to them and to the district's staff 90 and 30 days before expiry.

import React, { useEffect, useState } from 'react';
import { BadgeCheck, Eye, BellRing } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import { TableSkeleton } from '../components/Skeleton';
import { openPrivateFile } from '../lib/privateFiles';
import { useDistrict } from './DistrictContext';
import PersonnelNotice from './PersonnelNotice';
import { CERT_TYPES, certStatus, localToday } from './districts';
import CertBadge from './CertBadge';
import { card, btnGhost, muted, fmtDate } from './ui';

const FILTERS = [['all', 'All'], ['attention', 'Needs attention'], ['current', 'All current']];

// The certificates an instructor needs, each with its id and expiry.
function certsOf(r) {
  return CERT_TYPES.filter((t) => !t.armyOnly || r.needs_good_teacher).map((t) => ({
    ...t, id: r[`${t.key}_id`], expiresOn: r[`${t.key}_expires_on`],
  }));
}
// Missing, expired or within 90 days.
const needsAttention = (r, today) => certsOf(r).some((c) => certStatus(c.expiresOn, today).state !== 'ok');

export default function DistrictCertifications() {
  const { district, isMember } = useDistrict();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const today = localToday();

  useEffect(() => {
    if (isMember !== true) return undefined;
    let alive = true;
    supabase.rpc('district_certs', { p_network: district.id }).then((r) => {
      if (!alive) return;
      try { setRows(must(r) || []); } catch (e) { setError(e.message); setRows([]); }
    });
    return () => { alive = false; };
  }, [district.id, isMember]);

  const attention = (rows || []).filter((r) => needsAttention(r, today)).length;
  const shown = (rows || []).filter((r) => filter === 'all' || (filter === 'attention') === needsAttention(r, today));

  const open = async (id) => {
    try { await openPrivateFile('cert', id); } catch (e) { setError(e.message); }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full">
      <AdminPageHeader icon={BadgeCheck} title="Certifications"
        meta="First Aid / CPR / AED for every instructor, and the Good Teacher Certificate for Army units." />
      <p className={`${muted} mb-5 flex items-start gap-2`}>
        <BellRing size={16} className="text-amber-500 shrink-0 mt-0.5" />
        Instructors upload their own from their school portal. You and the instructor get an email 90 days and 30 days before one expires.
      </p>
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {isMember === false ? <PersonnelNotice /> : rows === null ? <TableSkeleton rows={6} cols={3} /> : (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <p className="text-sm text-slate-700 dark:text-slate-200">
              {attention === 0
                ? <>All <strong>{rows.length}</strong> instructors are current.</>
                : <><strong>{attention}</strong> of <strong>{rows.length}</strong> instructors need attention (missing, expired or expiring within 90 days).</>}
            </p>
            <div className="flex gap-1" role="tablist" aria-label="Filter">
              {FILTERS.map(([key, text]) => (
                <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide border transition-colors ${
                    filter === key ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className={muted}>{rows.length === 0 ? 'No instructors in the district yet.' : 'No one here.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {shown.map((r) => (
                <li key={r.user_id} className="py-3 flex flex-col gap-2 md:flex-row md:items-center">
                  <span className="min-w-0 md:w-64 md:shrink-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{r.full_name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{r.role_label} · {r.school_name}</span>
                  </span>
                  <span className="flex-1 grid gap-2 sm:grid-cols-2">
                    {certsOf(r).map((c) => (
                      <span key={c.key} className="flex items-center gap-2 min-w-0 rounded-md bg-slate-50 dark:bg-white/5 px-2.5 py-1.5">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">{c.label}</span>
                          <span className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <CertBadge expiresOn={c.expiresOn} today={today} />
                            {c.expiresOn && <span className="text-[11px] text-slate-500 dark:text-slate-400">{fmtDate(c.expiresOn)}</span>}
                          </span>
                        </span>
                        {c.id && (
                          <button type="button" className={`${btnGhost} !px-2`} onClick={() => open(c.id)} aria-label={`View ${r.full_name}'s ${c.label}`}>
                            <Eye size={14} />
                          </button>
                        )}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
