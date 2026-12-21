// School portal > District Policies (/admin/policies): the policy letters and
// MOIs of the district(s) over the school that the viewer may see (each one
// is for everyone, instructors only or the SAI only), current version only.

import React, { useEffect, useState } from 'react';
import { ScrollText, Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import AdminPageHeader from '../components/AdminPageHeader';
import { RowsSkeleton } from '../components/Skeleton';
import { openPrivateFile } from '../lib/privateFiles';
import { DOC_KINDS, docLabel } from '../district/districts';
import { VisibilityBadge } from '../district/DistrictPolicies';
import { card, btnGhost, muted, fmtDate } from '../district/ui';

export default function DistrictPolicyLetters() {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    supabase.rpc('district_doc_list', { p_network: null }).then((r) => {
      if (!alive) return;
      try { setDocs((must(r) || []).filter((d) => d.version_id)); } catch (e) { setError(e.message); setDocs([]); }
    });
    return () => { alive = false; };
  }, []);

  const open = async (d) => { try { await openPrivateFile('district_doc', d.version_id); } catch (e) { setError(e.message); } };
  const districts = [...new Map((docs || []).map((d) => [d.network_id, d.network_name])).entries()];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl w-full">
      <AdminPageHeader icon={ScrollText} title="District policies" meta="Policy letters and MOIs from your district." />
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}
      {docs === null ? <div className={card}><RowsSkeleton rows={4} avatar={false} /></div>
        : docs.length === 0 ? <section className={card}><p className={muted}>Your district hasn't shared any policy letters or MOIs with you yet.</p></section>
          : (
            <div className="space-y-5">
              {districts.map(([nid, name]) => Object.entries(DOC_KINDS).map(([kind, text]) => {
                const list = docs.filter((d) => d.network_id === nid && d.kind === kind);
                if (!list.length) return null;
                return (
                  <section key={`${nid}-${kind}`} className={card} aria-label={`${name} ${text}s`}>
                    <h2 className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">{text}s</h2>
                    {districts.length > 1 && <p className={muted}>{name}</p>}
                    <ul className="divide-y divide-slate-100 dark:divide-white/5 mt-1">
                      {list.map((d) => (
                        <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                          <ScrollText size={18} className="text-slate-400 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-white">{docLabel(d)}</span>
                            <span className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {d.visibility !== 'everyone' && <VisibilityBadge value={d.visibility} />}
                              Updated {fmtDate(d.uploaded_at)}
                            </span>
                          </span>
                          <button type="button" className={btnGhost} onClick={() => open(d)}><Eye size={14} /> View</button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              }))}
            </div>
          )}
    </div>
  );
}
