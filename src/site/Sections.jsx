// Renders the sections of a school site page (see schema.js for the model).

import React, { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live as liveQuery, fromRows } from '../lib/db';
import { schoolQuery, announcementsFromRows, notExpired } from '../lib/comms';
import { fillText, SECTION_TYPES } from './schema';

const CalendarPage   = lazy(() => import('../pages/CalendarPage'));
const Announcements  = lazy(() => import('../pages/Announcements'));
const Leadership     = lazy(() => import('../pages/Leadership'));
const Photos         = lazy(() => import('../pages/Photos'));
const Documents      = lazy(() => import('../pages/Documents'));
const Newsletters    = lazy(() => import('../pages/Newsletters'));
const Teams          = lazy(() => import('../pages/Teams'));
const CadetInfo      = lazy(() => import('../pages/CadetInfo'));
const PromotionBoard = lazy(() => import('../pages/PromotionBoard'));
const UniformGuide   = lazy(() => import('../pages/UniformGuide'));

// Live sources that are whole pages from the portal.
export const LIVE_PAGES = {
  calendar: CalendarPage,
  announcements: Announcements,
  leadership: Leadership,
  photos: Photos,
  documents: Documents,
  newsletters: Newsletters,
  teams: Teams,
  'cadet-info': CadetInfo,
  'promotion-board': PromotionBoard,
  uniform: UniformGuide,
};

// What every section needs: the site's info and where links point (a preview
// lives under /admin/site/preview, the real site at /).
export const SiteContext = createContext({ info: {}, base: '', pages: [] });
export const useSite = () => useContext(SiteContext);

export function SiteLink({ to, className, children, ...rest }) {
  const { base } = useSite();
  if (!to) return <span className={className}>{children}</span>;
  if (/^(https?:|mailto:|tel:)/i.test(to)) {
    return <a href={to} className={className} target={to.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" {...rest}>{children}</a>;
  }
  const path = to.startsWith('/') ? to : `/${to}`;
  return <Link to={base ? `${base}${path === '/' ? '' : path}` : path} className={className} {...rest}>{children}</Link>;
}

// ── Colors ───────────────────────────────────────────────────────────────────
function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export const isDarkColor = (hex) => luminance(hex) < 0.22;

// CSS variables for an accent: text on it, and a readable version on white.
export function accentVars(accent) {
  const a = /^#[0-9a-f]{6}$/i.test(accent || '') ? accent : '#C9A84C';
  const dark = isDarkColor(a);
  return {
    '--accent': a,
    '--on-accent': dark ? '#FFFFFF' : '#0D1B2A',
    '--accent-ink': luminance(a) > 0.3 ? `color-mix(in srgb, ${a} 62%, #0D1B2A)` : a,
  };
}

function sectionShell(section) {
  const { tone = 'white', bg, accent } = section.style || {};
  const style = accent ? { ...accentVars(accent) } : {};
  let cls = `ss-sec--${tone}`;
  if (tone === 'custom') {
    style.background = bg || '#FFFFFF';
    style.color = isDarkColor(bg || '#FFFFFF') ? '#FFFFFF' : 'var(--fg)';
    cls = isDarkColor(bg || '#FFFFFF') ? 'ss-dark' : '';
  } else if (tone === 'navy') cls += ' ss-dark';
  else if (tone === 'accent') cls += ' ss-onaccent';
  return { cls, style };
}

const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
const Paras = ({ text }) => {
  const { info } = useSite();
  return <div className="ss-body">{paragraphs(fillText(text, info)).map((p, i) => <p key={i}>{p}</p>)}</div>;
};
const T = ({ children }) => fillText(children, useSite().info);

function Chevrons({ size = 420 }) {
  return (
    <svg className="ss-hero__chev" width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden>
      <polyline points="10,36 32,14 54,36" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="10,50 32,28 54,50" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Section renderers ───────────────────────────────────────────────────────
function Hero({ p, tone }) {
  const large = p.size === 'large';
  const onDark = tone === 'navy' || !!p.image;
  return (
    <>
      {p.image && <div className="ss-hero__img" style={{ backgroundImage: `url("${p.image}")` }} />}
      {!p.image && onDark && <Chevrons size={large ? 560 : 360} />}
      <div className="ss-wrap ss-hero__inner">
        {p.eyebrow && <p className="ss-eyebrow"><T>{p.eyebrow}</T></p>}
        {!p.eyebrow && <hr className="ss-hero__rule" />}
        <h1 className={`ss-h1 ${large ? '' : 'ss-h1--sm'}`}><T>{p.title}</T></h1>
        {p.subtitle && <p className="ss-lead"><T>{p.subtitle}</T></p>}
        {p.buttons?.filter(b => b.label).length > 0 && (
          <div className="ss-btns">
            {p.buttons.filter(b => b.label).map((b, i) => (
              <SiteLink key={i} to={b.link} className={`ss-btn ${i === 0 ? 'ss-btn--accent' : 'ss-btn--ghost'}`}>
                <T>{b.label}</T>{i === 0 && <ArrowRight size={16} />}
              </SiteLink>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Head({ eyebrow, heading, intro, center }) {
  if (!eyebrow && !heading && !intro) return null;
  return (
    <div className={`ss-head ${center ? 'ss-center' : ''}`}>
      {eyebrow && <p className="ss-eyebrow"><T>{eyebrow}</T></p>}
      {heading && <h2 className="ss-h2"><T>{heading}</T></h2>}
      {intro && <p className="ss-lead"><T>{intro}</T></p>}
    </div>
  );
}

function TextSec({ p }) {
  const center = p.align === 'center';
  return (
    <div className="ss-wrap">
      <div className={center ? 'ss-center' : ''} style={{ maxWidth: 760 }}>
        {p.eyebrow && <p className="ss-eyebrow"><T>{p.eyebrow}</T></p>}
        {p.heading && <h2 className="ss-h2" style={{ marginBottom: 20 }}><T>{p.heading}</T></h2>}
        <Paras text={p.body} />
      </div>
    </div>
  );
}

function ImageText({ p }) {
  return (
    <div className={`ss-wrap ss-split ${p.imageSide === 'left' ? 'ss-split--left' : ''}`}>
      <div>
        {p.eyebrow && <p className="ss-eyebrow"><T>{p.eyebrow}</T></p>}
        {p.heading && <h2 className="ss-h2" style={{ marginBottom: 20 }}><T>{p.heading}</T></h2>}
        <Paras text={p.body} />
        {p.button && <div className="ss-btns"><SiteLink to={p.link} className="ss-btn ss-btn--navy"><T>{p.button}</T> <ArrowRight size={16} /></SiteLink></div>}
      </div>
      <div className="ss-split__img">
        {p.image
          ? <img src={p.image} alt="" loading="lazy" />
          : <div className="ss-split__ph"><Chevrons size={200} /></div>}
      </div>
    </div>
  );
}

function Cards({ p }) {
  const items = (p.items || []).filter(i => i.title || i.text);
  const n = items.length;
  return (
    <div className="ss-wrap">
      <Head eyebrow={p.eyebrow} heading={p.heading} intro={p.intro} />
      <div className={`ss-cards ${n % 3 === 0 ? 'ss-cards--3' : n >= 4 ? 'ss-cards--4' : n === 3 ? 'ss-cards--3' : ''}`}>
        {items.map((it, i) => {
          const body = (
            <>
              <h3 className="ss-h3"><T>{it.title}</T></h3>
              {it.text && <p><T>{it.text}</T></p>}
              {it.link && <span className="ss-link">Open <ArrowRight size={14} /></span>}
            </>
          );
          return it.link
            ? <SiteLink key={i} to={it.link} className="ss-card">{body}</SiteLink>
            : <div key={i} className="ss-card">{body}</div>;
        })}
      </div>
    </div>
  );
}

function Stats({ p }) {
  const items = (p.items || []).filter(i => i.value || i.label);
  return (
    <div className="ss-wrap">
      {p.heading && <h2 className="ss-h3" style={{ marginBottom: 24 }}><T>{p.heading}</T></h2>}
      <div className="ss-stats" style={{ '--n': Math.max(1, items.length) }}>
        {items.map((it, i) => <div key={i} className="ss-stat"><b><T>{it.value}</T></b><span><T>{it.label}</T></span></div>)}
      </div>
    </div>
  );
}

function Steps({ p }) {
  const items = (p.items || []).filter(i => i.title || i.text);
  return (
    <div className="ss-wrap">
      <Head eyebrow={p.eyebrow} heading={p.heading} />
      <div className="ss-steps" style={{ '--n': Math.min(4, Math.max(1, items.length)) }}>
        {items.map((it, i) => (
          <div key={i} className="ss-step">
            <span className="ss-step__n">Step {i + 1}</span>
            <h3 className="ss-h3"><T>{it.title}</T></h3>
            {it.text && <p><T>{it.text}</T></p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Faq({ p }) {
  return (
    <div className="ss-wrap">
      <Head heading={p.heading} />
      <div className="ss-faq">
        {(p.items || []).filter(i => i.q).map((it, i) => (
          <details key={i}><summary><T>{it.q}</T></summary><p><T>{it.a}</T></p></details>
        ))}
      </div>
    </div>
  );
}

function Gallery({ p }) {
  const images = (p.images || []).filter(i => i.url);
  return (
    <div className="ss-wrap">
      <Head heading={p.heading} />
      {images.length === 0
        ? <p className="ss-empty">No photos yet.</p>
        : <div className="ss-gallery">
            {images.map((im, i) => (
              <figure key={i}><img src={im.url} alt={im.caption || ''} loading="lazy" />{im.caption && <figcaption><T>{im.caption}</T></figcaption>}</figure>
            ))}
          </div>}
    </div>
  );
}

function Cta({ p, tone }) {
  return (
    <div className="ss-wrap ss-cta">
      <div>
        <h2 className="ss-h2"><T>{p.heading}</T></h2>
        {p.body && <p className="ss-lead"><T>{p.body}</T></p>}
      </div>
      {p.button && (
        <div className="ss-btns">
          <SiteLink to={p.link} className={`ss-btn ${tone === 'accent' ? 'ss-btn--navy' : 'ss-btn--accent'}`}><T>{p.button}</T> <ArrowRight size={16} /></SiteLink>
        </div>
      )}
    </div>
  );
}

function Contact({ p }) {
  const { info } = useSite();
  const place = [info.address, info.city].filter(Boolean).join(', ');
  const mapQuery = place || info.schoolName;
  return (
    <div className="ss-wrap ss-contact">
      <div>
        <h2 className="ss-h2"><T>{p.heading}</T></h2>
        {p.body && <p className="ss-lead"><T>{p.body}</T></p>}
        <ul>
          {place && <li><MapPin size={18} /><span>{info.schoolName && <>{info.schoolName}<br /></>}{info.address}{info.city && <><br />{info.city}</>}</span></li>}
          {info.email && <li><Mail size={18} /><a href={`mailto:${info.email}`}>{info.email}</a></li>}
          {info.phone && <li><Phone size={18} /><a href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}>{info.phone}</a></li>}
          {!place && !info.email && !info.phone && <li className="ss-empty">Add an address, email or phone in School info.</li>}
        </ul>
      </div>
      {p.map && mapQuery && (
        <iframe className="ss-map" title="Map" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
          src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`} />
      )}
    </div>
  );
}

// Short live lists for any page (e.g. "Coming up" on Home).
function UpcomingEvents({ p }) {
  const [events, setEvents] = useState(null);
  useEffect(() => liveQuery(
    () => schoolQuery(sid => supabase.from('events').select('*').eq('school_id', sid)
      .gte('date', new Date().toISOString().slice(0, 10)).order('date').limit(3)),
    ['events'],
    rows => setEvents(fromRows(rows)),
    () => setEvents([]),
  ), []);
  return (
    <div className="ss-wrap">
      <div className="ss-headrow">
        <h2 className="ss-h2"><T>{p.heading || 'Coming up'}</T></h2>
        <SiteLink to="/events" className="ss-link">Full calendar <ArrowRight size={14} /></SiteLink>
      </div>
      {events === null ? null : events.length === 0
        ? <p className="ss-empty">No upcoming events right now.</p>
        : <div className="ss-list">
            {events.map(ev => {
              const d = new Date(`${ev.date}T12:00:00`);
              return (
                <div key={ev.id} className="ss-item">
                  <div className="ss-date"><span>{d.toLocaleString('en-US', { month: 'short' })}</span><b>{d.getDate()}</b></div>
                  <div><h3>{ev.title}</h3><p>{[ev.time, ev.location].filter(Boolean).join(' · ')}</p></div>
                </div>
              );
            })}
          </div>}
    </div>
  );
}

function LatestNews({ p }) {
  const [items, setItems] = useState(null);
  useEffect(() => liveQuery(
    () => schoolQuery(sid => supabase.from('announcements').select('*').eq('school_id', sid)
      .order('timestamp', { ascending: false }).limit(12)),
    ['announcements'],
    rows => setItems(announcementsFromRows(rows).filter(a => a.active && notExpired(a) && a.target === 'All').slice(0, 3)),
    () => setItems([]),
  ), []);
  return (
    <div className="ss-wrap">
      <div className="ss-headrow">
        <h2 className="ss-h2"><T>{p.heading || 'Latest news'}</T></h2>
        <SiteLink to="/announcements" className="ss-link">All announcements <ArrowRight size={14} /></SiteLink>
      </div>
      {items === null ? null : items.length === 0
        ? <p className="ss-empty">No announcements right now.</p>
        : <div className="ss-list">
            {items.map(a => (
              <div key={a.id} className="ss-item"><div><h3>{a.title || 'Announcement'}</h3><p>{String(a.content || '').slice(0, 140)}</p></div></div>
            ))}
          </div>}
    </div>
  );
}

const RENDER = {
  hero: Hero, text: TextSec, imageText: ImageText, cards: Cards, stats: Stats, steps: Steps,
  faq: Faq, gallery: Gallery, cta: Cta, contact: Contact,
};

export function Section({ section }) {
  if (!section || section.hidden || !SECTION_TYPES[section.type]) return null;
  const p = section.props || {};
  const tone = section.style?.tone || SECTION_TYPES[section.type].tone;

  if (section.type === 'live') {
    const Page = LIVE_PAGES[p.source];
    if (Page) return <Suspense fallback={<div style={{ minHeight: '60vh' }} />}><Page /></Suspense>;
    const { cls, style } = sectionShell(section);
    const Small = p.source === 'latest-news' ? LatestNews : UpcomingEvents;
    return <section className={`ss-sec ${cls}`} style={style}><Small p={p} /></section>;
  }

  const { cls, style } = sectionShell(section);
  const Render = RENDER[section.type];
  const extra = section.type === 'hero' ? ` ss-hero ${p.size === 'large' ? 'ss-hero--large' : ''} ${p.image ? 'ss-dark' : ''}`
    : section.type === 'stats' ? ' ss-sec--stats' : '';
  return (
    <section className={`ss-sec ${cls}${extra}`} style={style} data-section={section.id}>
      <Render p={p} tone={tone} />
    </section>
  );
}

export function PageSections({ page }) {
  return (page?.sections || []).map(s => <Section key={s.id} section={s} />);
}
