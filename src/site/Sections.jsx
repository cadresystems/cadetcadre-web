// Renders the sections of a school site page (see schema.js for the model).

import React, { createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ChevronLeft, ChevronRight, Code2, Facebook, GalleryHorizontal, Image as ImageIcon, Instagram, Mail,
  MapPin, Music2, Phone, Twitter, Youtube,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live as liveQuery, fromRows } from '../lib/db';
import { schoolQuery, announcementsFromRows, notExpired } from '../lib/comms';
import { embedUrl, fillText, isHiddenLink, LIVE_SOURCES, mapEmbed, SECTION_TYPES, youtubeEmbed } from './schema';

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


// Social accounts from School info: [key, icon, label, handle -> profile link].
export const SOCIAL_LINKS = [
  ['instagram', Instagram, 'Instagram', h => `https://www.instagram.com/${h}`],
  ['facebook', Facebook, 'Facebook', h => `https://www.facebook.com/${h}`],
  ['youtube', Youtube, 'YouTube', h => `https://www.youtube.com/${h.startsWith('@') ? h : `@${h}`}`],
  ['x', Twitter, 'X', h => `https://x.com/${h}`],
  ['tiktok', Music2, 'TikTok', h => `https://www.tiktok.com/${h.startsWith('@') ? h : `@${h}`}`],
];
// A full link is used as is; a bare handle becomes a profile link.
export const socialUrl = (value, make) => {
  const v = String(value || '').trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : make(v);
};

// ── In-place editing ─────────────────────────────────────────────────────────
// The site builder renders the real page with an EditContext. Text then
// becomes editable where it stands (click and type), and each section can be
// selected. Visitors' pages have no EditContext, so nothing here runs for them.
//
//   EditContext value: {
//     selected,                       // selected section id
//     select(id),                     // select a section (null = none)
//     setProp(sectionId, path, val),  // path like 'title' or 'items.2.text'
//     renderTools(section, index),    // the toolbar the editor draws on a section
//   }
export const EditContext = createContext(null);
const SectionIdContext = createContext(null);
export const useEditing = () => useContext(EditContext);

// Editable text. Shows the filled-in words ({unit} -> the unit's name); saves
// only if the editor actually changed them, so placeholders survive a click.
export function E({ k, v, as: Tag = 'span', className = '', style, multiline = false, ph = 'Type here' }) {
  const edit = useContext(EditContext);
  const sid = useContext(SectionIdContext);
  const { info } = useSite();
  const shown = fillText(v, info) || '';
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (ref.current && document.activeElement !== ref.current) ref.current.textContent = shown;
  }, [shown, edit]);
  if (!edit || !sid) {
    if (!className && !style && Tag === 'span') return shown;
    return <Tag className={className || undefined} style={style}>{shown}</Tag>;
  }
  const commit = () => {
    const el = ref.current;
    if (!el) return;
    const text = (multiline ? el.innerText : el.textContent.replace(/\s*\n\s*/g, ' ')).replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (text !== shown.trim()) edit.setProp(sid, k, text);
  };
  return (
    <Tag
      ref={ref}
      className={`${className} ss-edit${multiline ? ' ss-edit--multi' : ''}`}
      style={style}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      aria-multiline={multiline || undefined}
      aria-label={ph}
      data-ph={ph}
      onFocus={() => edit.select(sid)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.currentTarget.textContent = shown; e.currentTarget.blur(); }
        else if (e.key === 'Enter' && !multiline) { e.preventDefault(); e.currentTarget.blur(); }
      }}
      onPaste={(e) => {
        // Paste words only, never formatting.
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, multiline ? text : text.replace(/\s*\n\s*/g, ' '));
      }}
    />
  );
}

// Items of a list prop, with their real index (filters must not shift the
// index an edit writes to). While editing, empty items stay visible.
function useItems(items, keep) {
  const edit = useContext(EditContext);
  return (items || []).map((it, i) => [it || {}, i]).filter(([it]) => edit || keep(it));
}

const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
const Paras = ({ text, k = 'body' }) => {
  const { info } = useSite();
  const edit = useContext(EditContext);
  if (edit) return <E k={k} v={text} as="div" className="ss-body ss-pre" multiline ph="Write something here. A blank line starts a new paragraph." />;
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
  const edit = useEditing();
  const large = p.size === 'large';
  const onDark = tone === 'navy' || !!p.image;
  const buttons = useItems(p.buttons, b => b.label);
  return (
    <>
      {p.image && <div className="ss-hero__img" style={{ backgroundImage: `url("${p.image}")` }} />}
      {!p.image && onDark && <Chevrons size={large ? 560 : 360} />}
      <div className="ss-wrap ss-hero__inner">
        {(p.eyebrow || edit) && <E k="eyebrow" v={p.eyebrow} as="p" className="ss-eyebrow" ph="Small line above the title" />}
        {!p.eyebrow && <hr className="ss-hero__rule" />}
        <E k="title" v={p.title} as="h1" className={`ss-h1 ${large ? '' : 'ss-h1--sm'}`} ph="Your page title" />
        {(p.subtitle || edit) && <E k="subtitle" v={p.subtitle} as="p" className="ss-lead" multiline ph="Text under the title" />}
        {buttons.length > 0 && (
          <div className="ss-btns">
            {buttons.map(([b, i]) => (
              <SiteLink key={i} to={b.link} className={`ss-btn ${i === 0 ? 'ss-btn--accent' : 'ss-btn--ghost'}`}>
                <E k={`buttons.${i}.label`} v={b.label} ph="Button" />{i === 0 && <ArrowRight size={16} />}
              </SiteLink>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Head({ eyebrow, heading, intro, center }) {
  const edit = useEditing();
  if (!edit && !eyebrow && !heading && !intro) return null;
  return (
    <div className={`ss-head ${center ? 'ss-center' : ''}`}>
      {(eyebrow || (edit && eyebrow !== undefined)) && <E k="eyebrow" v={eyebrow} as="p" className="ss-eyebrow" ph="Small line above the heading" />}
      {(heading || edit) && <E k="heading" v={heading} as="h2" className="ss-h2" ph="Heading" />}
      {(intro || (edit && intro !== undefined)) && <E k="intro" v={intro} as="p" className="ss-lead" multiline ph="Intro" />}
    </div>
  );
}

function TextSec({ p }) {
  const edit = useEditing();
  const center = p.align === 'center';
  return (
    <div className="ss-wrap">
      <div className={center ? 'ss-center' : ''} style={{ maxWidth: 760 }}>
        {(p.eyebrow || edit) && <E k="eyebrow" v={p.eyebrow} as="p" className="ss-eyebrow" ph="Small line above the heading" />}
        {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2" style={{ marginBottom: 20 }} ph="Heading" />}
        <Paras text={p.body} />
      </div>
    </div>
  );
}

function ImageText({ p }) {
  const edit = useEditing();
  return (
    <div className={`ss-wrap ss-split ${p.imageSide === 'left' ? 'ss-split--left' : ''}`}>
      <div>
        {(p.eyebrow || edit) && <E k="eyebrow" v={p.eyebrow} as="p" className="ss-eyebrow" ph="Small line above the heading" />}
        {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2" style={{ marginBottom: 20 }} ph="Heading" />}
        <Paras text={p.body} />
        {(p.button || edit) && (
          <div className="ss-btns">
            <SiteLink to={p.link} className={`ss-btn ss-btn--navy ${!p.button ? 'ss-ghost-edit' : ''}`}><E k="button" v={p.button} ph="Button (optional)" /> <ArrowRight size={16} /></SiteLink>
          </div>
        )}
      </div>
      <div className="ss-split__img">
        {p.image
          ? <img src={p.image} alt={p.imageAlt || (p.heading ? `Photo: ${p.heading}` : 'Photo')} loading="lazy" />
          : <div className="ss-split__ph"><Chevrons size={200} />{edit && <span className="ss-ph-hint">Add a photo in the block settings</span>}</div>}
      </div>
    </div>
  );
}

function Cards({ p }) {
  const items = useItems(p.items, i => (i.title || i.text) && !isHiddenLink(i.link));
  const n = items.length;
  return (
    <div className="ss-wrap">
      <Head eyebrow={p.eyebrow} heading={p.heading} intro={p.intro} />
      <div className={`ss-cards ${n % 3 === 0 ? 'ss-cards--3' : n >= 4 ? 'ss-cards--4' : n === 3 ? 'ss-cards--3' : ''}`}>
        {items.map(([it, i]) => {
          const body = (
            <>
              <E k={`items.${i}.title`} v={it.title} as="h3" className="ss-h3" ph="Title" />
              <E k={`items.${i}.text`} v={it.text} as="p" multiline ph="Text" />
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
  const edit = useEditing();
  const items = useItems(p.items, i => i.value || i.label);
  return (
    <div className="ss-wrap">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h3" style={{ marginBottom: 24 }} ph="Heading (optional)" />}
      <div className="ss-stats" style={{ '--n': Math.max(1, items.length) }}>
        {items.map(([it, i]) => (
          <div key={i} className="ss-stat">
            <E k={`items.${i}.value`} v={it.value} as="b" ph="0" />
            <E k={`items.${i}.label`} v={it.label} ph="Label" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Steps({ p }) {
  const items = useItems(p.items, i => i.title || i.text);
  return (
    <div className="ss-wrap">
      <Head eyebrow={p.eyebrow} heading={p.heading} />
      <div className="ss-steps" style={{ '--n': Math.min(4, Math.max(1, items.length)) }}>
        {items.map(([it, i], n) => (
          <div key={i} className="ss-step">
            <span className="ss-step__n">Step {n + 1}</span>
            <E k={`items.${i}.title`} v={it.title} as="h3" className="ss-h3" ph="Title" />
            <E k={`items.${i}.text`} v={it.text} as="p" multiline ph="Text" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Faq({ p }) {
  const edit = useEditing();
  const items = useItems(p.items, i => i.q);
  return (
    <div className="ss-wrap">
      <Head heading={p.heading} />
      <div className="ss-faq">
        {items.map(([it, i]) => (edit
          ? (
            <div key={i} className="ss-faq__open">
              <E k={`items.${i}.q`} v={it.q} as="div" className="ss-faq__q" ph="Question" />
              <E k={`items.${i}.a`} v={it.a} as="p" multiline ph="Answer" />
            </div>
          )
          : <details key={i}><summary><T>{it.q}</T></summary><p><T>{it.a}</T></p></details>
        ))}
      </div>
    </div>
  );
}

function Gallery({ p }) {
  const edit = useEditing();
  const images = useItems(p.images, i => i.url).filter(([im]) => im.url);
  return (
    <div className="ss-wrap">
      <Head heading={p.heading} />
      {images.length === 0
        ? <p className="ss-empty">{edit ? 'No photos yet. Add them in the block settings.' : 'No photos yet.'}</p>
        : <div className="ss-gallery">
            {images.map(([im, i], n) => (
              <figure key={i}>
                <img src={im.url} alt={photoAlt(im, n, images.length, p.heading)} loading="lazy" />
                {(im.caption || edit) && <E k={`images.${i}.caption`} v={im.caption} as="figcaption" ph="Caption" />}
              </figure>
            ))}
          </div>}
    </div>
  );
}

function Cta({ p, tone }) {
  const edit = useEditing();
  return (
    <div className="ss-wrap ss-cta">
      <div>
        <E k="heading" v={p.heading} as="h2" className="ss-h2" ph="Heading" />
        {(p.body || edit) && <E k="body" v={p.body} as="p" className="ss-lead" multiline ph="Text (optional)" />}
      </div>
      {(p.button || edit) && (
        <div className="ss-btns">
          <SiteLink to={p.link} className={`ss-btn ${tone === 'accent' ? 'ss-btn--navy' : 'ss-btn--accent'} ${!p.button ? 'ss-ghost-edit' : ''}`}><E k="button" v={p.button} ph="Button" /> <ArrowRight size={16} /></SiteLink>
        </div>
      )}
    </div>
  );
}

function Contact({ p }) {
  const { info } = useSite();
  const edit = useEditing();
  const place = [info.address, info.city].filter(Boolean).join(', ');
  const mapQuery = place || info.schoolName;
  return (
    <div className="ss-wrap ss-contact">
      <div>
        <E k="heading" v={p.heading} as="h2" className="ss-h2" ph="Heading" />
        {(p.body || edit) && <E k="body" v={p.body} as="p" className="ss-lead" multiline ph="Text (optional)" />}
        <ul>
          {place && <li><MapPin size={18} /><span>{info.schoolName && <>{info.schoolName}<br /></>}{info.address}{info.city && <><br />{info.city}</>}</span></li>}
          {info.email && <li><Mail size={18} /><a href={`mailto:${info.email}`}>{info.email}</a></li>}
          {info.phone && <li><Phone size={18} /><a href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}>{info.phone}</a></li>}
          {!place && !info.email && !info.phone && <li className="ss-empty">Add an address, email or phone in School info.</li>}
        </ul>
      </div>
      {p.map && mapQuery && (
        <iframe className="ss-map" title="Map" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={mapEmbed(mapQuery)} />
      )}
    </div>
  );
}

// Alt text for a photo in a strip or carousel: the school's description,
// else its caption, else "<heading> photo 2 of 6".
function photoAlt(im, i, total, heading) {
  return (im.alt || im.caption || '').trim() || `${heading ? `${heading} photo` : 'Photo'} ${i + 1} of ${total}`;
}

// ── Single blocks (Insert panel) ────────────────────────────────────────────
function ImageBlock({ p }) {
  const edit = useEditing();
  const width = p.width || 'wide';
  const img = p.image
    ? <img src={p.image} alt={p.alt || p.caption || 'Photo'} loading="lazy" />
    : <div className="ss-imgblock__ph"><ImageIcon size={36} /><span>{edit ? 'Add a photo in the block settings' : ''}</span></div>;
  if (!p.image && !edit) return null;
  return (
    <div className={width === 'full' ? '' : 'ss-wrap'}>
      <figure className={`ss-imgblock ss-imgblock--${width}`}>
        {p.link && p.image ? <SiteLink to={p.link}>{img}</SiteLink> : img}
        {(p.caption || edit) && <E k="caption" v={p.caption} as="figcaption" ph="Caption (optional)" />}
      </figure>
    </div>
  );
}

function Carousel({ p }) {
  const edit = useEditing();
  const images = (p.images || []).filter(i => i?.url);
  const [at, setAt] = useState(0);
  const n = images.length;
  const i = n ? at % n : 0;
  useEffect(() => {
    if (!p.auto || n < 2 || edit) return undefined;
    const t = setInterval(() => setAt(a => a + 1), 5000);
    return () => clearInterval(t);
  }, [p.auto, n, edit]);
  return (
    <div className="ss-wrap">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2 ss-head" ph="Heading (optional)" />}
      {n === 0
        ? <div className="ss-imgblock__ph ss-carousel__ph"><GalleryHorizontal size={36} /><span>{edit ? 'Add photos in the block settings' : 'No photos yet.'}</span></div>
        : (
          <div className="ss-carousel" role="region" aria-roledescription="carousel" aria-label={p.heading || 'Photos'}>
            <div className="ss-carousel__track" style={{ transform: `translateX(-${i * 100}%)` }}>
              {images.map((im, k) => (
                <figure key={k} className="ss-carousel__slide" aria-hidden={k !== i}>
                  <img src={im.url} alt={photoAlt(im, k, images.length, p.heading)} loading={k === 0 ? 'eager' : 'lazy'} />
                  {im.caption && <figcaption><T>{im.caption}</T></figcaption>}
                </figure>
              ))}
            </div>
            {n > 1 && (
              <>
                <button type="button" className="ss-carousel__btn ss-carousel__btn--prev" aria-label="Previous photo" onClick={() => setAt(i - 1 + n)}><ChevronLeft size={22} /></button>
                <button type="button" className="ss-carousel__btn ss-carousel__btn--next" aria-label="Next photo" onClick={() => setAt(i + 1)}><ChevronRight size={22} /></button>
                <div className="ss-carousel__dots">
                  {images.map((_, k) => <button key={k} type="button" aria-label={`Photo ${k + 1}`} aria-current={k === i || undefined} onClick={() => setAt(k)} />)}
                </div>
              </>
            )}
          </div>
        )}
    </div>
  );
}

function Frame({ src, title, height = 'medium', ratio, empty }) {
  const edit = useEditing();
  if (!src) {
    if (!edit) return null;
    return <div className="ss-imgblock__ph ss-frame__ph"><Code2 size={32} /><span>{empty}</span></div>;
  }
  return (
    <div className={`ss-frame ${ratio ? 'ss-frame--video' : `ss-frame--${height}`}`}>
      <iframe src={src} title={title} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        allow="encrypted-media; picture-in-picture; fullscreen" />
      {edit && <div className="ss-frame__shield" aria-hidden />}
    </div>
  );
}

function Video({ p }) {
  const edit = useEditing();
  return (
    <div className="ss-wrap ss-narrow">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2 ss-head" ph="Heading (optional)" />}
      <Frame src={youtubeEmbed(p.url)} title={p.heading || 'Video'} ratio empty={p.url ? 'That doesn’t look like a YouTube link.' : 'Paste a YouTube link in the block settings'} />
      {(p.caption || edit) && <E k="caption" v={p.caption} as="p" className="ss-caption" ph="Caption (optional)" />}
    </div>
  );
}

function Embed({ p }) {
  const edit = useEditing();
  const src = embedUrl(p.url);
  return (
    <div className="ss-wrap">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2 ss-head" ph="Heading (optional)" />}
      <Frame src={src} title={p.heading || 'Embedded content'} height={p.height}
        empty={p.url ? 'That site can’t be embedded. Use Google Calendar, Docs, Slides, Sheets, Forms, Drive, Maps, YouTube, Vimeo or Canva.' : 'Paste a link or embed code in the block settings'} />
    </div>
  );
}

function MapBlock({ p }) {
  const { info } = useSite();
  const edit = useEditing();
  const place = p.place || [info.address, info.city].filter(Boolean).join(', ') || info.schoolName;
  return (
    <div className="ss-wrap">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h2 ss-head" ph="Heading (optional)" />}
      <Frame src={mapEmbed(place)} title={p.heading || 'Map'} height="medium" empty="Type a place in the block settings, or add your address in School info." />
    </div>
  );
}

function ButtonBlock({ p }) {
  const look = p.look === 'navy' ? 'ss-btn--navy' : p.look === 'outline' ? 'ss-btn--ghost' : 'ss-btn--accent';
  return (
    <div className="ss-wrap">
      <div className="ss-btns" style={{ marginTop: 0, justifyContent: p.align === 'left' ? 'flex-start' : p.align === 'right' ? 'flex-end' : 'center' }}>
        <SiteLink to={p.link} className={`ss-btn ${look}`}><E k="label" v={p.label} ph="Button" /> <ArrowRight size={16} /></SiteLink>
      </div>
    </div>
  );
}

const Divider = () => <div className="ss-wrap"><hr className="ss-divider" /></div>;
const Spacer = () => null;

function Socials({ p }) {
  const { info } = useSite();
  const edit = useEditing();
  const links = SOCIAL_LINKS.map(([k, Icon, label, make]) => [k, Icon, label, socialUrl(info.socials?.[k], make)]).filter(s => s[3]);
  return (
    <div className="ss-wrap ss-center">
      {(p.heading || edit) && <E k="heading" v={p.heading} as="h2" className="ss-h3" style={{ marginBottom: 20 }} ph="Heading (optional)" />}
      {links.length === 0
        ? <p className="ss-empty">{edit ? 'Add your social accounts in School info.' : ''}</p>
        : (
          <div className="ss-social ss-social--block">
            {links.map(([k, Icon, label, url]) => (
              <a key={k} href={url} target="_blank" rel="noopener noreferrer" aria-label={`${info.unitName} on ${label}`}><Icon size={20} /></a>
            ))}
          </div>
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
        <E k="heading" v={p.heading || 'Coming up'} as="h2" className="ss-h2" ph="Coming up" />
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
        <E k="heading" v={p.heading || 'Latest news'} as="h2" className="ss-h2" ph="Latest news" />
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
  image: ImageBlock, carousel: Carousel, video: Video, button: ButtonBlock, divider: Divider,
  spacer: Spacer, embed: Embed, map: MapBlock, socials: Socials,
};

// Section types that sit tight between their neighbours.
const COMPACT = { button: 'ss-sec--compact', divider: 'ss-sec--compact', image: 'ss-sec--snug', socials: 'ss-sec--snug' };

function SectionBody({ section }) {
  const p = section.props || {};
  const tone = section.style?.tone || SECTION_TYPES[section.type].tone;

  if (section.type === 'live') {
    const Page = LIVE_PAGES[p.source];
    if (Page) return <Suspense fallback={<div style={{ minHeight: '60vh' }} />}><Page p={p} /></Suspense>;
    const { cls, style } = sectionShell(section);
    const Small = p.source === 'latest-news' ? LatestNews : UpcomingEvents;
    return <section className={`ss-sec ${cls}`} style={style} data-section={section.id}><Small p={p} /></section>;
  }

  const { cls, style } = sectionShell(section);
  const Render = RENDER[section.type];
  const extra = section.type === 'hero' ? ` ss-hero ${p.size === 'large' ? 'ss-hero--large' : ''} ${p.image ? 'ss-dark' : ''}`
    : section.type === 'stats' ? ' ss-sec--stats'
    : section.type === 'spacer' ? ` ss-spacer ss-spacer--${p.size || 'medium'}`
    : COMPACT[section.type] ? ` ${COMPACT[section.type]}` : '';
  return (
    <section className={`ss-sec ${cls}${extra}`} style={style} data-section={section.id}>
      <Render p={p} tone={tone} />
    </section>
  );
}

// Blocks with nothing to show yet: visitors don't see an empty gap.
function isEmptyBlock({ type, props: p = {} }) {
  if (type === 'image') return !p.image;
  if (type === 'carousel') return !(p.images || []).some(i => i?.url) && !p.heading;
  if (type === 'video') return !youtubeEmbed(p.url);
  if (type === 'embed') return !embedUrl(p.url);
  return false;
}

export function Section({ section, index = 0 }) {
  const edit = useContext(EditContext);
  if (!section || !SECTION_TYPES[section.type]) return null;
  if (section.hidden && !edit) return null;
  if (!edit) return isEmptyBlock(section) ? null : <SectionBody section={section} />;

  // Editor: the section can be selected, and shows its toolbar when it is.
  const selected = edit.selected === section.id;
  const wholePage = section.type === 'live' && LIVE_PAGES[section.props?.source];
  return (
    <SectionIdContext.Provider value={section.id}>
      <div
        className={`ss-editsec ${selected ? 'is-selected' : ''} ${section.hidden ? 'is-hidden' : ''} ${wholePage ? 'is-whole' : ''}`}
        data-edit-section={section.id}
        onClick={(e) => { e.stopPropagation(); if (!selected) edit.select(section.id); }}
      >
        <div className={wholePage ? 'ss-editsec__frozen' : undefined}>
          <SectionBody section={section} />
        </div>
        {wholePage && (
          <div className="ss-editsec__note">
            {section.props?.source === 'leadership'
              ? <><b>Leadership</b> fills itself from the roster. Choose positions and add instructors in this block&rsquo;s settings.</>
              : <><b>{LIVE_SOURCES[section.props?.source]?.label || 'Live page'}</b> fills itself from the portal. Edit it there.</>}
          </div>
        )}
        {edit.renderTools?.(section, index)}
      </div>
    </SectionIdContext.Provider>
  );
}

export function PageSections({ page }) {
  return (page?.sections || []).map((s, i) => <Section key={s.id} section={s} index={i} />);
}
