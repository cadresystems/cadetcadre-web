// A school's public site, built from its site-builder data (schema.js).
//
// <SchoolSiteRoutes />  the live site on <slug>.cadetcadre.com: loads the
//                        published site (or the ready-made one if the school
//                        hasn't published yet) and routes to its pages.
// <SiteView />          renders a given site; the editor's preview uses it
//                        with a draft and base="/admin/site/preview".

import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ChevronDown, Facebook, Instagram, LogIn, Menu, Music2, Twitter, X as Close, Youtube } from 'lucide-react';
import { platformUrl } from '../lib/site';
import { usePublishedSite } from '../lib/schoolSite';
import { BRANCHES, fillText } from './schema';
import { accentVars, PageSections, SiteContext, SiteLink, LIVE_PAGES } from './Sections';
import PageLoader from '../platform/Loading';
import { getInitials } from '../utils/getInitials';
import './site.css';

const CommanderInfo   = lazy(() => import('../pages/CommanderInfo'));
const RecommendRibbon = lazy(() => import('../pages/RecommendRibbon'));
const WinningColors   = lazy(() => import('../pages/WinningColors'));
const MindsetQuiz     = lazy(() => import('../pages/MindsetQuiz'));
const KnowledgeQuiz   = lazy(() => import('../pages/KnowledgeQuiz'));

const SOCIALS = [
  ['instagram', Instagram, 'Instagram', h => `https://www.instagram.com/${h}`],
  ['facebook', Facebook, 'Facebook', h => `https://www.facebook.com/${h}`],
  ['youtube', Youtube, 'YouTube', h => `https://www.youtube.com/${h.startsWith('@') ? h : `@${h}`}`],
  ['x', Twitter, 'X', h => `https://x.com/${h}`],
  ['tiktok', Music2, 'TikTok', h => `https://www.tiktok.com/${h.startsWith('@') ? h : `@${h}`}`],
];
// A full link is used as is; a bare handle becomes a profile link.
const socialUrl = (value, make) => {
  const v = String(value || '').trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : make(v.replace(/^@(?=[^@]*$)/, (m) => m));
};

// The public site is light; the portal's dark setting doesn't apply here.
function useLightTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    const strip = () => { if (root.classList.contains('dark')) root.classList.remove('dark'); };
    strip();
    const obs = new MutationObserver(strip);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => { obs.disconnect(); if (hadDark) root.classList.add('dark'); };
  }, []);
}

function Brand({ info }) {
  return (
    <SiteLink to="/" className="ss-brand" aria-label={`${info.unitName} home`}>
      {info.logo
        ? <img src={info.logo} alt="" />
        : <span className="ss-brand__badge" aria-hidden>{getInitials(info.unitName) || 'JR'}</span>}
      <span className="ss-brand__text">
        <span className="ss-brand__name">{info.unitName || 'JROTC'}</span>
        {info.schoolName && <span className="ss-brand__sub">{info.schoolName}</span>}
      </span>
    </SiteLink>
  );
}

function SiteNav({ site, base, currentPath }) {
  // Menus close on their own when the page changes (they remember the page
  // they were opened on).
  const [openOn, setOpenOn] = useState(null);
  const [moreOn, setMoreOn] = useState(null);
  const open = openOn === currentPath;
  const more = moreOn === currentPath;
  const setOpen = (fn) => setOpenOn(fn(open) ? currentPath : null);
  const setMore = (v) => setMoreOn((typeof v === 'function' ? v(more) : v) ? currentPath : null);
  const links = site.pages.filter(p => p.nav && p.slug !== '/');
  const shown = links.slice(0, 5);
  const extra = links.slice(5);
  const isActive = (slug) => currentPath === slug || (slug !== '/' && currentPath.startsWith(`${slug}/`));
  const portal = platformUrl('/admin');

  return (
    <>
      <nav className="ss-nav" aria-label="Main">
        <div className="ss-wrap ss-nav__row">
          <Brand info={site.info} />
          <div className="ss-nav__links">
            {shown.map(p => <SiteLink key={p.id} to={p.slug} className={isActive(p.slug) ? 'active' : ''}>{p.title}</SiteLink>)}
            {extra.length > 0 && (
              <div className="ss-nav__more" onMouseLeave={() => setMore(false)}>
                <button type="button" aria-expanded={more} onClick={() => setMore(m => !m)} onMouseEnter={() => setMore(true)}>
                  More <ChevronDown size={14} />
                </button>
                {more && (
                  <div className="ss-nav__menu">
                    {extra.map(p => <SiteLink key={p.id} to={p.slug} className={isActive(p.slug) ? 'active' : ''}>{p.title}</SiteLink>)}
                  </div>
                )}
              </div>
            )}
            <a className="ss-nav__portal" href={base ? undefined : portal} aria-disabled={!!base || undefined}><LogIn size={15} /> Portal</a>
          </div>
          <button type="button" className="ss-nav__toggle" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(o => !o)}>
            {open ? <Close size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>
      {open && (
        <div className="ss-sheet">
          <div className="ss-wrap">
            <SiteLink to="/" className={currentPath === '/' ? 'active' : ''}>Home</SiteLink>
            {links.map(p => <SiteLink key={p.id} to={p.slug} className={isActive(p.slug) ? 'active' : ''}>{p.title}</SiteLink>)}
            <a className="ss-nav__portal" href={base ? undefined : portal}><LogIn size={15} /> Cadet portal</a>
          </div>
        </div>
      )}
    </>
  );
}

function SiteFooter({ site, base }) {
  const { info } = site;
  const year = new Date().getFullYear();
  const socials = SOCIALS.map(([k, Icon, label, make]) => [k, Icon, label, socialUrl(info.socials?.[k], make)]).filter(s => s[3]);
  const links = site.pages.filter(p => p.nav && p.slug !== '/');
  const place = [info.address, info.city].filter(Boolean);
  return (
    <footer className="ss-footer">
      <div className="ss-wrap">
        <div className="ss-footer__grid">
          <div>
            <Brand info={info} />
            <p className="ss-footer__motto">{fillText(info.motto, info) || `${BRANCHES[info.branch] || 'JROTC'}${info.schoolName ? ` at ${info.schoolName}` : ''}.`}</p>
            {socials.length > 0 && (
              <div className="ss-social">
                {socials.map(([k, Icon, label, url]) => (
                  <a key={k} href={url} target="_blank" rel="noopener noreferrer" aria-label={`${info.unitName} on ${label}`}><Icon size={17} /></a>
                ))}
              </div>
            )}
          </div>
          <div>
            <h4>Pages</h4>
            <ul>
              <li><SiteLink to="/">Home</SiteLink></li>
              {links.map(p => <li key={p.id}><SiteLink to={p.slug}>{p.title}</SiteLink></li>)}
            </ul>
          </div>
          <div>
            <h4>Contact</h4>
            <ul>
              {info.schoolName && <li>{info.schoolName}</li>}
              {place.map((l, i) => <li key={i}>{l}</li>)}
              {info.email && <li><a href={`mailto:${info.email}`}>{info.email}</a></li>}
              {info.phone && <li><a href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}>{info.phone}</a></li>}
              <li><a href={base ? undefined : platformUrl('/admin')}>Cadet portal</a></li>
            </ul>
          </div>
        </div>
        <div className="ss-footer__line">
          <span>© {year} {info.unitName}</span>
          <span style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <a href={platformUrl('/privacy')}>Privacy</a>
            <a href={platformUrl('/terms')}>Terms</a>
            <a href={platformUrl('/')} className="ss-powered">Powered by <b>CADET<span>CADRE</span></b></a>
          </span>
        </div>
      </div>
    </footer>
  );
}

function SitePage({ page, site }) {
  const firstLive = page.sections.find(s => !s.hidden)?.type === 'live'
    && LIVE_PAGES[page.sections.find(s => !s.hidden).props?.source];
  useEffect(() => {
    if (!firstLive) document.title = page.slug === '/' ? site.info.unitName : `${page.title} | ${site.info.unitName}`;
    window.scrollTo(0, 0);
  }, [page, site.info.unitName, firstLive]);
  return (
    <main className={`ss-main ${firstLive ? '' : 'ss-main--pad'}`}>
      <PageSections page={page} />
    </main>
  );
}

function NotFoundPage() {
  return (
    <main className="ss-main ss-main--pad">
      <div className="ss-wrap ss-404">
        <p className="ss-eyebrow">404</p>
        <h1 className="ss-h1 ss-h1--sm">Page not found</h1>
        <p className="ss-lead ss-center">That page isn't on this site.</p>
        <div className="ss-btns" style={{ justifyContent: 'center' }}><SiteLink to="/" className="ss-btn ss-btn--navy">Back to home</SiteLink></div>
      </div>
    </main>
  );
}

const Extra = ({ children }) => <main className="ss-main"><Suspense fallback={<div style={{ minHeight: '60vh' }} />}>{children}</Suspense></main>;

// Renders `site` with its own routes. base prefixes every link (preview).
export function SiteView({ site, base = '' }) {
  useLightTheme();
  const location = useLocation();
  const currentPath = (base ? location.pathname.slice(base.length) : location.pathname) || '/';
  const ctx = useMemo(() => ({ info: site.info, base, pages: site.pages }), [site, base]);
  const has = (template) => site.pages.some(p => p.template === template);

  return (
    <SiteContext.Provider value={ctx}>
      <div className="ss" style={accentVars(site.theme?.accent)}>
        <SiteNav site={site} base={base} currentPath={currentPath} />
        <Routes>
          {site.pages.map(p => (
            <Route key={p.id} path={p.slug === '/' ? '/' : `${p.slug}/*`.replace('//', '/')}
              element={<SitePage page={p} site={site} />} />
          ))}
          {/* Pages that belong to another page (a leader's bio, a quiz). */}
          {has('leadership') && <Route path="/commander/:id" element={<Extra><CommanderInfo /></Extra>} />}
          <Route path="/recommend" element={<Extra><RecommendRibbon /></Extra>} />
          <Route path="/knowledge-quiz" element={<Extra><KnowledgeQuiz /></Extra>} />
          <Route path="/mindset-quiz" element={<Extra><MindsetQuiz /></Extra>} />
          <Route path="/cadet-info/winning-colors" element={<Extra><WinningColors /></Extra>} />
          <Route path="/About" element={<Navigate to={`${base}/about`} replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <SiteFooter site={site} base={base} />
      </div>
    </SiteContext.Provider>
  );
}

// The live public site of the school this address belongs to.
export default function SchoolSiteRoutes() {
  const { site, loading } = usePublishedSite();
  if (loading || !site) return <PageLoader />;
  return <SiteView site={site} />;
}

// Lets a preview route read the path after /admin/site/preview.
export function usePreviewPath() {
  return useParams()['*'] || '';
}
