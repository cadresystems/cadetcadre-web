// Shown on the DD 3200 and Certifications pages to a CadetCadre platform admin
// who isn't one of the district's own people: instructors' personnel files
// stay with the district (see docs/DISTRICT_PORTAL.md).
import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { card, muted } from './ui';

export default function PersonnelNotice() {
  return (
    <section className={`${card} flex items-start gap-3`} role="status">
      <ShieldCheck size={20} className="text-[#1B6CA8] shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Only the district's own people see instructors' personnel files.</p>
        <p className={`${muted} mt-1`}>
          CadetCadre admins don't see them. To use this page, add yourself to the district as Commander or Staff on
          the <Link to="/admin/network" className="text-[#1B6CA8] underline">Network dashboard</Link>.
        </p>
      </div>
    </section>
  );
}
