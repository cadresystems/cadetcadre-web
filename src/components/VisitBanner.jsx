// Shown on every page of a school a district's staff member is visiting
// (src/lib/visit.js): which school it is, that it's view only, the way back,
// and a short notice when something they pressed would have changed a record.

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye } from 'lucide-react';
import { endVisit, getVisit, VIEW_ONLY } from '../lib/visit';

export default function VisitBanner() {
  const visit = getVisit();
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    let timer;
    const show = () => { setNotice(true); clearTimeout(timer); timer = setTimeout(() => setNotice(false), 5000); };
    window.addEventListener('visit-view-only', show);
    return () => { window.removeEventListener('visit-view-only', show); clearTimeout(timer); };
  }, []);

  if (!visit) return null;
  return (
    <>
      <div role="region" aria-label="School visit"
        className="lg:sticky lg:top-0 lg:z-10 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-2.5 bg-[#C9A84C] text-[#0D1B2A]">
        <p className="flex-1 min-w-[14rem] flex items-center gap-2 text-sm">
          <Eye size={16} className="shrink-0" aria-hidden="true" />
          <span>Visiting <b>{visit.schoolName}</b> as its SAI sees it. View only.</span>
        </p>
        <button type="button" onClick={() => endVisit()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] lg:min-h-0 rounded-md bg-[#0D1B2A] hover:bg-[#1F3247] text-white text-xs font-bold transition-colors">
          <ArrowLeft size={14} aria-hidden="true" /> Back to {visit.networkName || 'district'}
        </button>
      </div>
      <div role="status" className="fixed bottom-6 inset-x-4 z-[9998] flex justify-center pointer-events-none">
        {notice && (
          <p className="max-w-md rounded-xl bg-[#0D1B2A] border border-[#C9A84C]/50 text-white text-sm font-semibold px-4 py-3 shadow-xl">{VIEW_ONLY}</p>
        )}
      </div>
    </>
  );
}
