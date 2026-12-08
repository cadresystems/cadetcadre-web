// src/components/PortalFooter.jsx
//
// Slim footer at the bottom of every portal page (AdminLayout). The school's
// own public footer (components/Footer.jsx) belongs to its public site, not
// the portal. Links go to the platform's single Terms / Privacy / Contact.

import React from 'react';
import { BRAND } from '../platform/brand';
import { platformUrl } from '../lib/site';
import { Mark } from '../platform/Brand';
import { openCookieSettings } from '../lib/analytics';

const link = 'hover:text-white transition-colors';

const PortalFooter = () => (
  <footer className="mt-auto border-t border-slate-200 dark:border-[#1F3247] bg-[#0D1B2A] text-[#8296AD] text-[12px] leading-5">
    <div className="px-6 pr-20 py-4 flex flex-wrap items-center gap-x-5 gap-y-2">
      <span className="inline-flex items-center gap-2 text-[#B4C0CF]">
        <Mark size={16} />
        A {BRAND.company} product · © {new Date().getFullYear()}
      </span>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-1 sm:ml-auto">
        <a className={link} href={platformUrl('/terms')} target="_blank" rel="noopener noreferrer">Terms</a>
        <a className={link} href={platformUrl('/privacy')} target="_blank" rel="noopener noreferrer">Privacy</a>
        <a className={link} href={platformUrl('/contact')} target="_blank" rel="noopener noreferrer">Contact</a>
        <button type="button" className={`${link} cursor-pointer`} onClick={openCookieSettings}>Cookie settings</button>
      </nav>
    </div>
  </footer>
);

export default PortalFooter;
