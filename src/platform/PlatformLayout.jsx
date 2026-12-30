import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Lockup } from './Brand';
import { BRAND, SISTER } from './brand';
import { PAGE_META, SITE_JSON_LD } from './pageMeta';
import { usePageMeta } from '../hooks/usePageMeta';
import { openCookieSettings } from '../lib/analytics';
import './platform.css';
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

function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="cc-footer">
      <div className="cc-wrap">
        <div className="cc-footer__grid">
          <div>
            <Lockup size={26} />
            <p className="cc-footer__motto">Command your program. One portal for your unit, from a single squad to a whole district.</p>
            <p className="cc-footer__family">A <a href={BRAND.companyUrl}>{BRAND.company}</a> product. <a href={`https://${SISTER.domain}`}>{SISTER.name}</a>, {SISTER.pitch}, is coming in {SISTER.when}.</p>
          </div>
          <div>
            <h4>Platform</h4>
            <ul>
              <li><Link to="/features">Features</Link></li>
              <li><Link to="/for-schools">For Schools</Link></li>
              <li><Link to="/for-districts">For Districts</Link></li>
            </ul>
          </div>
          <div>
            <h4>Get started</h4>
            <ul>
              <li><Link to="/request">Request your school</Link></li>
              <li><Link to="/find">Find a school</Link></li>
              <li><Link to="/login">Log in</Link></li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li><Link to="/contact">Contact</Link></li>
              <li><Link to="/privacy">Privacy</Link></li>
              <li><Link to="/terms">Terms</Link></li>
              <li><button type="button" className="cc-linkbtn" onClick={openCookieSettings}>Cookie settings</button></li>
            </ul>
          </div>
        </div>
        <div className="cc-footer__legal">
          <span>© {year} {BRAND.company}</span>
          <span>An independent product. Not affiliated with or endorsed by the U.S. Army, U.S. Army Cadet Command or any military service.</span>
        </div>
      </div>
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
  const path = useLocation().pathname.replace(/\/+$/, '') || '/';
  return (
    <div className="cc">
      {PAGE_META[path] && <PageTags path={path} />}
      <Nav />
      <main><LoadRetry /><Outlet /></main>
      <Footer />
    </div>
  );
}
