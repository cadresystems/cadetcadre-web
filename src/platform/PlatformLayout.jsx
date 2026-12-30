import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Lockup } from './Brand';
import { BRAND, SISTER } from './brand';
import { PAGE_META, SITE_JSON_LD } from './pageMeta';
import { usePageMeta } from '../hooks/usePageMeta';
import { openCookieSettings } from '../lib/analytics';
import { useLightTheme } from '../hooks/useLightTheme';
import './platform.css';
import './editorial.css';
import LoadRetry from '../components/LoadRetry';

const NAV = [
  { to: '/features', label: 'Features' },
  { to: '/for-schools', label: 'For Schools' },
  { to: '/for-districts', label: 'For Districts' },
  { to: '/find', label: 'Find a School' },
];

function Nav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="cc-nav">
      <div className="cc-wrap">
        <div className="cc-nav__row">
          <Link to="/" aria-label={`${BRAND.name} home`}><Lockup /></Link>
          <nav className="cc-nav__links" aria-label="Main">
            {NAV.map(n => <NavLink key={n.to} to={n.to}>{n.label}</NavLink>)}
          </nav>
          <div className="cc-nav__actions">
            <Link to="/login" className="cc-btn cc-btn--ghost cc-btn--sm">Log in</Link>
            <Link to="/request" className="cc-btn cc-btn--primary cc-btn--sm">Request your school</Link>
          </div>
          <button type="button" className="cc-nav__toggle" aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(o => !o)}>
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
        {open && (
          <div className="cc-nav__sheet" onClick={(e) => { if (e.target.closest('a')) setOpen(false); }}>
            {NAV.map(n => <Link key={n.to} to={n.to} className="cc-nav__item">{n.label}</Link>)}
            <div className="cc-nav__sheet-actions">
              <Link to="/login" className="cc-btn cc-btn--ghost">Log in</Link>
              <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

const COLUMNS = [
  ['Platform', [['/features', 'Features'], ['/for-schools', 'For Schools'], ['/for-districts', 'For Districts'], ['/#faq', 'Questions']]],
  ['Get started', [['/request', 'Request your school'], ['/find', 'Find a school'], ['/login', 'Log in']]],
  ['Company', [['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']]],
];

function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="cols">
          <div>
            <Lockup />
            <p className="blurb">One portal for your JROTC unit, from a single squad to a whole district.</p>
            <p className="blurb">A <a href={BRAND.companyUrl}>{BRAND.company}</a> product. <a href={`https://${SISTER.domain}`}>{SISTER.name}</a>, {SISTER.pitch}, is coming in {SISTER.when}.</p>
          </div>
          {COLUMNS.map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}
                {title === 'Company' && <li><button type="button" className="cc-linkbtn" onClick={openCookieSettings}>Cookie settings</button></li>}
              </ul>
            </div>
          ))}
        </div>
        <div className="fine">
          <span>© {new Date().getFullYear()} {BRAND.company}</span>
          <span>An independent product. Not affiliated with or endorsed by the U.S. Army, U.S. Army Cadet Command or any military service.</span>
        </div>
      </div>
      <div className="giant" aria-hidden="true">{BRAND.name}</div>
    </footer>
  );
}

// Title, description and canonical of the page being shown.
function PageTags({ path }) {
  usePageMeta({ ...PAGE_META[path], path, fullTitle: true });
  return path === '/'
    ? <script type="application/ld+json">{JSON.stringify(SITE_JSON_LD)}</script>
    : null;
}

export default function PlatformLayout() {
  useLightTheme();
  const path = useLocation().pathname.replace(/\/+$/, '') || '/';
  return (
    <div className="cc ed">
      {PAGE_META[path] && <PageTags path={path} />}
      <Nav />
      <main><LoadRetry /><Outlet /></main>
      <Footer />
    </div>
  );
}
