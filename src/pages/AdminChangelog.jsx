// src/pages/AdminChangelog.jsx
//
// CadetCadre release notes - read-only, for every signed-in user.
// Written for the people using the portal (cadets, staff, instructors), not
// as a commit log. Bump PORTAL_VERSION in constants.js with each new release
// so the What's New card on My Record shows again.

import React, { useState } from 'react';
import { Tag, ChevronDown, ChevronRight } from 'lucide-react';
import AdminPageHeader from '../components/AdminPageHeader';
import { usePageMeta } from '../hooks/usePageMeta';

// ── Tag chips ─────────────────────────────────────────────────────────────────
const CHIP = {
  feat: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400',
  fix:  'bg-blue-100   dark:bg-blue-950/60    text-blue-700   dark:text-blue-400',
  sec:  'bg-rose-100   dark:bg-rose-950/60    text-rose-700   dark:text-rose-400',
  perf: 'bg-orange-100 dark:bg-orange-950/60  text-orange-700 dark:text-orange-400',
  law:  'bg-purple-100 dark:bg-purple-950/60  text-purple-700 dark:text-purple-400',
};
const CHIP_LABEL = { feat: 'Feature', fix: 'Fix', sec: 'Security', perf: 'Perf', law: 'Compliance' };

const Tag_ = ({ type }) => (
  <span className={`inline-flex shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${CHIP[type]}`}>
    {CHIP_LABEL[type]}
  </span>
);

// ── Single change line ─────────────────────────────────────────────────────────
const C = ({ type, children }) => (
  <li className="flex items-baseline gap-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
    <Tag_ type={type} /><span>{children}</span>
  </li>
);

// ── Named release (grouped patches under a descriptive title) ─────────────────
const Release = ({ versions, date, title, isCurrent, changes }) => (
  <div className={`py-4 border-b border-slate-100 dark:border-white/5 last:border-0 ${
    isCurrent ? 'rounded-xl bg-yellow-50 dark:bg-yellow-500/5 px-3 -mx-3 border border-yellow-200 dark:border-yellow-500/20' : ''
  }`}>
    <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
      <div>
        {isCurrent ? (
          <span className="inline-block bg-yellow-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded leading-none mb-1">{versions}</span>
        ) : (
          <span className="block text-[10px] font-black text-slate-400 dark:text-slate-500 mb-0.5">{versions}</span>
        )}
        <p className="text-sm font-black text-slate-800 dark:text-slate-200">{title}</p>
      </div>
      <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 mt-0.5">{date}</span>
    </div>
    <ul className="space-y-1.5">{changes}</ul>
  </div>
);

// ── Minor version section ──────────────────────────────────────────────────────
const Minor = ({ version, title, date, isMajor, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors ${
          isMajor
            ? 'bg-yellow-500/10 dark:bg-yellow-500/10 hover:bg-yellow-500/15 border border-yellow-500/30'
            : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/8 border border-slate-200 dark:border-white/5'
        }`}
      >
        <span className={`text-[11px] font-black px-2 py-0.5 rounded shrink-0 ${isMajor ? 'bg-yellow-500 text-slate-950' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'}`}>
          {version}
        </span>
        <span className={`font-display font-bold uppercase tracking-wide text-sm ${isMajor ? 'text-yellow-700 dark:text-yellow-400' : 'text-slate-700 dark:text-slate-300'}`}>
          {title}
        </span>
        <span className="ml-auto text-[10px] font-bold text-slate-400 dark:text-slate-500 whitespace-nowrap mr-2">{date}</span>
        {open
          ? <ChevronDown size={14} className="text-slate-400 shrink-0" />
          : <ChevronRight size={14} className="text-slate-400 shrink-0" />
        }
      </button>
      {open && (
        <div className="mt-1 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900/40">
          {children}
        </div>
      )}
    </div>
  );
};

// ── Stat tile ──────────────────────────────────────────────────────────────────
const Stat = ({ value, label }) => (
  <div className="flex-1 min-w-[80px] text-center px-3 py-3 border-r border-slate-200 dark:border-white/5 last:border-r-0">
    <p className="text-xl font-display font-bold text-yellow-500 leading-none">{value}</p>
    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mt-1">{label}</p>
  </div>
);

// ── Page ───────────────────────────────────────────────────────────────────────
const AdminChangelog = () => {
  usePageMeta({
    title: 'Version History',
    description: 'CadetCadre release history.',
    path: '/admin/changelog',
  });

  return (
    <div className="p-6 md:p-8">
    <div>
      <AdminPageHeader
        icon={Tag}
        title="Version History"
        meta="What's new in CadetCadre. Click a version to see its changes."
      />

      {/* Stats bar */}
      <div className="flex flex-wrap mb-6 rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900/40 overflow-hidden">
        <Stat value="2.5" label="Current" />
        <Stat value="109" label="Updates" />
        <Stat value="Dec 2026" label="Launched" />
      </div>

      <Minor version="v2.5" title="Schools and districts" date="Dec 5 – 21, 2026" isMajor defaultOpen>
        <Release versions="v2.5.0" date="Dec 21" title="Instructors, compliance and leadership" isCurrent changes={<>
          <C type="feat">Instructors get their own home page: DD 3200, First Aid / CPR / AED card, PLC group and upcoming deadlines</C>
          <C type="feat">My Certifications: instructors upload their certificates, and reminder emails go out 90 and 30 days before one expires</C>
          <C type="feat">Army annual compliance checklist: units check off their items and the district follows their progress</C>
          <C type="feat">District Policies: policy letters and MOIs from your district, always the current version</C>
          <C type="feat">School Site and Publishing Hub are now one page, with a tab for each part of your public site</C>
          <C type="feat">The public Leadership page fills itself in from the roster and instructor accounts</C>
          <C type="law">Photo release on each roster entry decides whether a cadet&rsquo;s name and photo show on the public Leadership page</C>
          <C type="feat">Clubs moved to ClubCadre, with their own home, calendar, announcements and members. Open yours from the sidebar switcher</C>
          <C type="feat">New Unit Settings page for the unit&rsquo;s name, description and yearly service-hour goal</C>
        </>} />
        <Release versions="v2.4.0" date="Dec 20" title="District portal and two-step verification" changes={<>
          <C type="feat">District staff portal with PLC groups, meetings and attendance</C>
          <C type="feat">Instructors upload their DD 3200 privately; only they and their district&rsquo;s staff can open it</C>
          <C type="feat">Dashboards for regiments, districts, brigades and national organizations, each showing the level below it</C>
          <C type="sec">Two-step verification is required for everyone who can see other people&rsquo;s information</C>
          <C type="feat">CadetCadre can set up a school&rsquo;s account for its instructor</C>
          <C type="feat">Confirmation emails after you send the contact form or request your school</C>
          <C type="fix">Password reset links open the reset page instead of the homepage</C>
        </>} />
        <Release versions="v2.3.0" date="Dec 17" title="Easier start for new schools" changes={<>
          <C type="feat">School setup asks for your cadet access code and gives you a sign-up link to share</C>
          <C type="fix">New instructors who sign in again before finishing two-step verification can continue their school&rsquo;s setup</C>
          <C type="fix">The About page on school sites is no longer blank</C>
          <C type="fix">Blue/Gold days only show on the calendar if your school turns them on</C>
        </>} />
        <Release versions="v2.2.0" date="Dec 7 – 8" title="Smoother pages and more privacy choices" changes={<>
          <C type="feat">Request your school in six short questions, with no password needed</C>
          <C type="feat">Undo: most deletes can be taken back for 5 seconds</C>
          <C type="perf">Pages show their layout while they load, and check marks respond right away</C>
          <C type="feat">Better keyboard use, contrast and button sizes, especially on phones</C>
          <C type="law">Choose your cookie settings, and request account deletion from My Profile</C>
          <C type="feat">New look for cadetcadre.com, plus sites for Cadre Systems and ClubCadre</C>
          <C type="fix">School request and contact forms send again</C>
        </>} />
        <Release versions="v2.1.0" date="Dec 5 – 7" title="Your school site, setup and roles" changes={<>
          <C type="feat">School site editor: click the live page to edit it, add photos, videos, maps and more, then preview and publish</C>
          <C type="feat">Setup wizard walks new schools through school info, companies, roles and features</C>
          <C type="feat">Roles &amp; Permissions: rename roles and choose exactly what each one can do</C>
          <C type="sec">Role permissions and two-step verification are enforced by the database, not only on the page</C>
        </>} />
      </Minor>

      <Minor version="v2.0" title="CadetCadre" date="Dec 2 – 6, 2026" isMajor>
        <Release versions="v2.0.0" date="Dec 6" title="The CadetCadre look" changes={<>
          <C type="feat">Every portal page restyled in the CadetCadre colors: command navy, brass and command blue, with Rajdhani headings</C>
          <C type="feat">Sidebar, terms screen and the &ldquo;Session paused&rdquo; screen match the CadetCadre login</C>
          <C type="feat">Service-hour goals come from your unit&rsquo;s own settings instead of one state&rsquo;s rules</C>
        </>} />
        <Release versions="v1.10" date="Dec 5" title="Sign-in and security" changes={<>
          <C type="feat">Sign in with Google or Microsoft</C>
          <C type="feat">Branded account emails for sign-up, password reset and two-step verification</C>
          <C type="sec">Passwords need 12+ characters with a letter and a number, and are checked against known leaked passwords</C>
          <C type="fix">Resend the confirmation email from the login page</C>
        </>} />
        <Release versions="v1.9" date="Dec 3 – 5" title="Clubs and networks" changes={<>
          <C type="feat">Organizations: JROTC plus any number of school clubs, each with its own roles, sign-up code and service hours</C>
          <C type="feat">Switch between your organizations from the sidebar</C>
          <C type="feat">Club calendar and attendance with self check-in codes</C>
          <C type="feat">Brigade, district and national dashboards for the people who oversee many units</C>
          <C type="sec">JROTC records stay inside the JROTC chain of command; clubs can&rsquo;t see each other&rsquo;s data</C>
        </>} />
        <Release versions="v1.8" date="Dec 2 – 4" title="One platform for every school" changes={<>
          <C type="feat">CadetCadre: one portal for many schools, each with its own unit, roster and public page</C>
          <C type="feat">Schools request to join and are approved by CadetCadre; cadets sign up with their unit code</C>
          <C type="feat">New cadetcadre.com site with central login, contact page and shared Terms and Privacy Policy</C>
          <C type="perf">Moved to Cloudflare and Supabase for faster pages and per-school data security</C>
        </>} />
      </Minor>

      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300 dark:text-slate-600 text-center mt-4 pb-8">
        CadetCadre · A Cadre Systems product
      </p>
    </div>
    </div>
  );
};

export default AdminChangelog;
