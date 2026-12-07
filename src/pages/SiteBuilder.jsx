// School Site: the site builder for a school's public site.
//
// Editors (instructors, S5, S6, and people the instructors pick) add pages
// from the template library, edit each page's sections, set school info and
// colors, then Save draft -> Preview -> Publish. Visitors only ever see the
// published copy (school_sites.published). Model: src/site/schema.js.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Check, CheckCircle2, ChevronDown, ChevronRight, Circle, Copy, Eye, EyeOff,
  ExternalLink, FileText, Globe, ImagePlus, LayoutTemplate, Loader2, Lock, Palette, Plus, Rocket,
  Save, School, Trash2, Upload, Users, X,
} from 'lucide-react';
import AdminPageHeader from '../components/AdminPageHeader';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { ROLE_HIERARCHY, ROLE_LABELS } from '../constants';
import { supabase } from '../lib/supabase';
import { schoolSiteUrl } from '../lib/site';
import { canEditSite, loadDraftSite, publishSite, saveDraftSite, setSiteEditors } from '../lib/schoolSite';
import { safeFileName, uploadToR2 } from '../utils/r2Upload';
import { writeLog } from '../lib/writeLog';
import {
  BRANCHES, cleanSlug, DEFAULT_ACCENT, fillText, LIVE_SOURCES, makePage, makeSection, newId,
  PAGE_TEMPLATES, RESERVED_PATHS, SECTION_TYPES, TONES,
} from '../site/schema';
import { usePageMeta } from '../hooks/usePageMeta';

const input = 'w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500';
const label = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';
const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-xl';
const btn = 'inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost = `${btn} border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400`;
const iconBtn = 'p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent';

const ACCENTS = [
  ['#C9A84C', 'Brass'], ['#B3261E', 'Red'], ['#7A1F2B', 'Maroon'], ['#D9731A', 'Orange'],
  ['#1E7A46', 'Green'], ['#1B6CA8', 'Blue'], ['#5B2A86', 'Purple'], ['#0D1B2A', 'Navy'],
];

const move = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const next = arr.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

// ── Field inputs ────────────────────────────────────────────────────────────
function ImageInput({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const upload = async (file) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const { url } = await uploadToR2(file, `media/site/${Date.now()}-${safeFileName(file.name)}`);
      onChange(url);
    } catch (e) {
      setErr(e.message || 'Upload failed.');
    } finally { setBusy(false); }
  };
  return (
    <div>
      <div className="flex gap-2 items-start">
        {value
          ? <img src={value} alt="" className="w-16 h-12 object-cover rounded-md border border-slate-200 dark:border-white/10 shrink-0" />
          : <div className="w-16 h-12 rounded-md border border-dashed border-slate-300 dark:border-white/10 flex items-center justify-center text-slate-400 shrink-0"><ImagePlus size={16} /></div>}
        <div className="flex-1 min-w-0 space-y-1.5">
          <input className={input} placeholder="Paste a photo link, or upload" value={value || ''} onChange={e => onChange(e.target.value)} />
          <div className="flex gap-2">
            <label className={`${btnGhost} cursor-pointer`}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Upload
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={e => upload(e.target.files?.[0])} />
            </label>
            {value && <button type="button" className={btnGhost} onClick={() => onChange('')}><X size={13} /> Remove</button>}
          </div>
        </div>
      </div>
      {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
    </div>
  );
}

function Field({ field, value, onChange, pages }) {
  const id = useMemo(() => newId('f'), []);
  if (field.kind === 'list') {
    const items = Array.isArray(value) ? value : [];
    const blank = Object.fromEntries(field.item.map(f => [f.key, '']));
    return (
      <div className="md:col-span-2">
        <span className={label}>{field.label}</span>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex gap-2 items-start bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 rounded-lg p-2.5">
              <div className="flex-1 grid gap-2 md:grid-cols-2">
                {field.item.map(f => (
                  <Field key={f.key} field={f} value={it[f.key]} pages={pages}
                    onChange={v => onChange(items.map((x, k) => (k === i ? { ...x, [f.key]: v } : x)))} />
                ))}
              </div>
              <div className="flex flex-col">
                <button type="button" className={iconBtn} aria-label="Move up" disabled={i === 0} onClick={() => onChange(move(items, i, -1))}><ArrowUp size={14} /></button>
                <button type="button" className={iconBtn} aria-label="Move down" disabled={i === items.length - 1} onClick={() => onChange(move(items, i, 1))}><ArrowDown size={14} /></button>
                <button type="button" className={`${iconBtn} hover:!text-red-500`} aria-label="Remove" onClick={() => onChange(items.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
          {(!field.max || items.length < field.max) && (
            <button type="button" className={btnGhost} onClick={() => onChange([...items, blank])}><Plus size={13} /> Add</button>
          )}
        </div>
      </div>
    );
  }
  const wide = field.kind === 'textarea' || field.kind === 'image';
  let control;
  switch (field.kind) {
    case 'textarea':
      control = <textarea id={id} rows={4} className={input} value={value || ''} onChange={e => onChange(e.target.value)} />;
      break;
    case 'image':
      control = <ImageInput value={value} onChange={onChange} />;
      break;
    case 'select':
      control = (
        <select id={id} className={input} value={value ?? field.options[0][0]} onChange={e => onChange(e.target.value)}>
          {field.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      );
      break;
    case 'toggle':
      control = (
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input id={id} type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} className="w-4 h-4 accent-blue-600" /> Yes
        </label>
      );
      break;
    case 'link':
      control = (
        <>
          <input id={id} className={input} list={`${id}-pages`} placeholder="/about or https://…" value={value || ''} onChange={e => onChange(e.target.value)} />
          <datalist id={`${id}-pages`}>{pages.map(p => <option key={p.id} value={p.slug}>{p.title}</option>)}</datalist>
        </>
      );
      break;
    default:
      control = <input id={id} className={input} value={value || ''} onChange={e => onChange(e.target.value)} />;
  }
  return (
    <div className={wide ? 'md:col-span-2' : ''}>
      {field.kind !== 'list' && <label htmlFor={id} className={label}>{field.label}</label>}
      {control}
    </div>
  );
}

// ── Section editor ──────────────────────────────────────────────────────────
function summary(section, info) {
  const p = section.props || {};
  if (section.type === 'live') return LIVE_SOURCES[p.source]?.label || '';
  return fillText(p.title || p.heading || p.eyebrow || (p.items?.[0]?.title) || '', info);
}

function SectionCard({ section, index, count, open, onToggle, onChange, onMove, onDuplicate, onDelete, pages, info }) {
  const def = SECTION_TYPES[section.type];
  const style = section.style || {};
  const setProp = (k, v) => onChange({ ...section, props: { ...section.props, [k]: v } });
  const setStyle = (k, v) => onChange({ ...section, style: { ...style, [k]: v } });
  const isLivePage = section.type === 'live' && !['upcoming-events', 'latest-news'].includes(section.props?.source);
  return (
    <div className={`${card} ${section.hidden ? 'opacity-60' : ''}`}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" onClick={onToggle} className="flex-1 min-w-0 flex items-center gap-2 text-left" aria-expanded={open}>
          {open ? <ChevronDown size={15} className="text-slate-400 shrink-0" /> : <ChevronRight size={15} className="text-slate-400 shrink-0" />}
          <span className="text-[10px] font-bold uppercase tracking-wider text-yellow-700 dark:text-yellow-500 shrink-0">{def?.label || section.type}</span>
          <span className="text-sm text-slate-700 dark:text-slate-300 truncate">{summary(section, info)}</span>
          {section.hidden && <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0">Hidden</span>}
        </button>
        <button type="button" className={iconBtn} aria-label="Move up" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={15} /></button>
        <button type="button" className={iconBtn} aria-label="Move down" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={15} /></button>
        <button type="button" className={iconBtn} aria-label={section.hidden ? 'Show section' : 'Hide section'} onClick={() => onChange({ ...section, hidden: !section.hidden })}>
          {section.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
        <button type="button" className={iconBtn} aria-label="Duplicate" onClick={onDuplicate}><Copy size={15} /></button>
        <button type="button" className={`${iconBtn} hover:!text-red-500`} aria-label="Delete section" onClick={onDelete}><Trash2 size={15} /></button>
      </div>
      {open && (
        <div className="border-t border-slate-100 dark:border-white/5 p-4 space-y-4">
          {def?.hint && <p className="text-xs text-slate-500">{def.hint}{isLivePage && ' This shows the whole portal page, with its own look.'}</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {def?.fields.map(f => <Field key={f.key} field={f} value={section.props?.[f.key]} onChange={v => setProp(f.key, v)} pages={pages} />)}
          </div>
          {!isLivePage && (
            <div className="grid gap-3 md:grid-cols-3 pt-3 border-t border-slate-100 dark:border-white/5">
              <div>
                <span className={label}>Background</span>
                <select className={input} value={style.tone || def.tone} onChange={e => setStyle('tone', e.target.value)}>
                  {TONES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              {style.tone === 'custom' && (
                <div>
                  <span className={label}>Background color</span>
                  <input type="color" className="h-[38px] w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer" value={style.bg || '#FFFFFF'} onChange={e => setStyle('bg', e.target.value)} />
                </div>
              )}
              <div>
                <span className={label}>Accent for this section</span>
                <div className="flex gap-2">
                  <input type="color" className="h-[38px] flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer" value={style.accent || '#C9A84C'} onChange={e => setStyle('accent', e.target.value)} />
                  {style.accent && <button type="button" className={btnGhost} onClick={() => setStyle('accent', '')}>Site color</button>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Pages tab ───────────────────────────────────────────────────────────────
function AddPageDialog({ site, onAdd, onClose }) {
  const has = (t) => site.pages.some(p => p.template === t);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className={`${card} w-full max-w-3xl max-h-[85vh] overflow-y-auto p-5`} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add a page">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold uppercase tracking-wide text-lg text-slate-900 dark:text-white">Add a page</h2>
          <button type="button" className={iconBtn} onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {Object.entries(PAGE_TEMPLATES).filter(([k]) => k !== 'home').map(([k, t]) => {
            const added = t.fixedSlug && has(k);
            return (
              <button key={k} type="button" disabled={added} onClick={() => onAdd(k)}
                className="text-left p-3 rounded-lg border border-slate-200 dark:border-white/10 hover:border-blue-500 disabled:opacity-50 disabled:hover:border-slate-200">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  {t.label}
                  {t.live && <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Fills itself</span>}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5">{added ? 'Already on your site' : t.hint}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PagesTab({ site, update }) {
  const [selId, setSelId] = useState(site.pages[0]?.id);
  const [openSec, setOpenSec] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addingSection, setAddingSection] = useState(false);
  const confirm = useConfirm();
  const page = site.pages.find(p => p.id === selId) || site.pages[0];
  const pi = site.pages.indexOf(page);
  const tpl = PAGE_TEMPLATES[page?.template] || {};
  const lockedSlug = page?.slug === '/' || tpl.fixedSlug;

  const setPages = (pages) => update({ ...site, pages });
  const setPage = (next) => setPages(site.pages.map(p => (p.id === next.id ? next : p)));
  const setSections = (sections) => setPage({ ...page, sections });

  const uniqueSlug = (slug, selfId) => {
    let s = slug; let n = 2;
    while (site.pages.some(p => p.slug === s && p.id !== selfId) || RESERVED_PATHS.some(r => s === r || s.startsWith(`${r}/`))) s = `${slug}-${n++}`;
    return s;
  };

  const addPage = (template) => {
    const p = makePage(template);
    if (!PAGE_TEMPLATES[template]?.fixedSlug) p.slug = uniqueSlug(p.slug, p.id);
    setPages([...site.pages, p]);
    setSelId(p.id);
    setAdding(false);
  };

  const deletePage = async () => {
    const ok = await confirm('The page and its sections are removed from your draft. Visitors keep seeing it until you publish.', { title: `Delete "${page.title}"?`, destructive: true });
    if (!ok) return;
    setPages(site.pages.filter(p => p.id !== page.id));
    setSelId(site.pages[0]?.id);
  };

  if (!page) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      {/* Page list */}
      <div className="space-y-2">
        <div className={`${card} p-2`}>
          {site.pages.map((p, i) => (
            <div key={p.id} className={`flex items-center gap-1 rounded-lg ${p.id === page.id ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}>
              <button type="button" onClick={() => { setSelId(p.id); setOpenSec(null); }}
                className={`flex-1 min-w-0 text-left px-2.5 py-2 text-sm ${p.id === page.id ? 'font-bold text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-300'}`}>
                <span className="block truncate">{p.title}</span>
                <span className="block text-[11px] text-slate-400 truncate">{p.slug}{!p.nav && p.slug !== '/' ? ' · not in menu' : ''}</span>
              </button>
              {i > 0 && (
                <>
                  <button type="button" className={iconBtn} aria-label={`Move ${p.title} up`} disabled={i <= 1} onClick={() => setPages(move(site.pages, i, -1))}><ArrowUp size={13} /></button>
                  <button type="button" className={iconBtn} aria-label={`Move ${p.title} down`} disabled={i === site.pages.length - 1} onClick={() => setPages(move(site.pages, i, 1))}><ArrowDown size={13} /></button>
                </>
              )}
            </div>
          ))}
        </div>
        <button type="button" className={`${btnGhost} w-full`} onClick={() => setAdding(true)}><Plus size={14} /> Add a page</button>
        <p className="text-[11px] text-slate-500 px-1">The menu follows this order. Home is always first.</p>
      </div>

      {/* Page editor */}
      <div className="space-y-4 min-w-0">
        <div className={`${card} p-4 grid gap-3 md:grid-cols-[1fr_1fr_auto] items-end`}>
          <div>
            <label className={label} htmlFor="pg-title">Page name (menu label)</label>
            <input id="pg-title" className={input} value={page.title} onChange={e => setPage({ ...page, title: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="pg-slug">Address {lockedSlug && <Lock size={10} className="inline mb-0.5" />}</label>
            <input id="pg-slug" className={input} value={page.slug} disabled={lockedSlug}
              onChange={e => setPage({ ...page, slug: e.target.value })}
              onBlur={e => setPage({ ...page, slug: uniqueSlug(cleanSlug(e.target.value), page.id) })} />
          </div>
          <div className="flex gap-2 items-center">
            {page.slug !== '/' && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={page.nav} onChange={e => setPage({ ...page, nav: e.target.checked })} /> In menu
              </label>
            )}
            {pi > 0 && <button type="button" className={`${btnGhost} hover:!border-red-500 hover:!text-red-500`} onClick={deletePage}><Trash2 size={13} /> Delete</button>}
          </div>
        </div>

        <div className="space-y-2">
          {page.sections.map((s, i) => (
            <SectionCard key={s.id} section={s} index={i} count={page.sections.length} pages={site.pages} info={site.info}
              open={openSec === s.id} onToggle={() => setOpenSec(openSec === s.id ? null : s.id)}
              onChange={next => setSections(page.sections.map(x => (x.id === s.id ? next : x)))}
              onMove={d => setSections(move(page.sections, i, d))}
              onDuplicate={() => {
                const copy = { ...structuredClone(s), id: newId('s') };
                const next = page.sections.slice(); next.splice(i + 1, 0, copy); setSections(next); setOpenSec(copy.id);
              }}
              onDelete={() => setSections(page.sections.filter(x => x.id !== s.id))} />
          ))}
          {page.sections.length === 0 && <p className="text-sm text-slate-500 p-4">This page is empty. Add a section below.</p>}
        </div>

        {addingSection ? (
          <div className={`${card} p-3`}>
            <div className="flex items-center justify-between mb-2">
              <span className={label}>Add a section</span>
              <button type="button" className={iconBtn} onClick={() => setAddingSection(false)} aria-label="Close"><X size={15} /></button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {Object.entries(SECTION_TYPES).map(([k, t]) => (
                <button key={k} type="button" className="text-left p-2.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-blue-500"
                  onClick={() => { const s = makeSection(k); setSections([...page.sections, s]); setOpenSec(s.id); setAddingSection(false); }}>
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">{t.label}</span>
                  <span className="block text-xs text-slate-500">{t.hint}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button type="button" className={btnGhost} onClick={() => setAddingSection(true)}><Plus size={14} /> Add a section</button>
        )}
      </div>
      {adding && <AddPageDialog site={site} onAdd={addPage} onClose={() => setAdding(false)} />}
    </div>
  );
}

// ── School info, Look, Editors ──────────────────────────────────────────────
function InfoTab({ site, update }) {
  const info = site.info;
  const set = (k, v) => update({ ...site, info: { ...info, [k]: v } });
  const setSocial = (k, v) => update({ ...site, info: { ...info, socials: { ...info.socials, [k]: v } } });
  const F = ({ k, l, ph, type = 'text' }) => (
    <div>
      <label className={label} htmlFor={`i-${k}`}>{l}</label>
      <input id={`i-${k}`} type={type} className={input} placeholder={ph} value={info[k] || ''} onChange={e => set(k, e.target.value)} />
    </div>
  );
  return (
    <div className="space-y-5 max-w-3xl">
      <div className={`${card} p-5 grid gap-4 md:grid-cols-2`}>
        <h3 className="md:col-span-2 font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Your unit</h3>
        {F({ k: 'unitName', l: 'Unit name', ph: 'e.g. Eagle Battalion' })}
        {F({ k: 'schoolName', l: 'School name', ph: 'e.g. Riverside High School' })}
        <div>
          <label className={label} htmlFor="i-branch">Program</label>
          <select id="i-branch" className={input} value={info.branch} onChange={e => set('branch', e.target.value)}>
            {Object.entries(BRANCHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {F({ k: 'motto', l: 'Motto or tagline (footer)', ph: 'e.g. Above and beyond' })}
      </div>
      <div className={`${card} p-5 grid gap-4 md:grid-cols-2`}>
        <h3 className="md:col-span-2 font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Contact</h3>
        {F({ k: 'address', l: 'Street address', ph: '123 School Rd' })}
        {F({ k: 'city', l: 'City, state, ZIP', ph: 'Riverside, FL 33000' })}
        {F({ k: 'email', l: 'Public email', ph: 'jrotc@school.org', type: 'email' })}
        {F({ k: 'phone', l: 'Public phone', ph: '(555) 555-0100', type: 'tel' })}
        <p className="md:col-span-2 text-xs text-slate-500">Shown in the footer and in Contact sections. Use a school address, never a personal one.</p>
      </div>
      <div className={`${card} p-5 grid gap-4 md:grid-cols-2`}>
        <h3 className="md:col-span-2 font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Social links</h3>
        {[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['x', 'X (Twitter)'], ['tiktok', 'TikTok']].map(([k, l]) => (
          <div key={k}>
            <label className={label} htmlFor={`s-${k}`}>{l}</label>
            <input id={`s-${k}`} className={input} placeholder="@handle or full link" value={info.socials?.[k] || ''} onChange={e => setSocial(k, e.target.value)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function LookTab({ site, update }) {
  const accent = site.theme?.accent || DEFAULT_ACCENT;
  const setAccent = (v) => update({ ...site, theme: { ...site.theme, accent: v } });
  return (
    <div className="space-y-5 max-w-3xl">
      <div className={`${card} p-5 space-y-3`}>
        <h3 className="font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Logo</h3>
        <p className="text-xs text-slate-500">Your unit crest or patch. A square PNG with a transparent background looks best. Without one, your unit's initials are shown.</p>
        <ImageInput value={site.info.logo} onChange={v => update({ ...site, info: { ...site.info, logo: v } })} />
      </div>
      <div className={`${card} p-5 space-y-3`}>
        <h3 className="font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Site color</h3>
        <p className="text-xs text-slate-500">Used for buttons, highlights and accent sections. Each section can also pick its own colors.</p>
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map(([c, n]) => (
            <button key={c} type="button" onClick={() => setAccent(c)} title={n} aria-label={n}
              className={`w-10 h-10 rounded-lg border-2 flex items-center justify-center ${accent.toLowerCase() === c.toLowerCase() ? 'border-blue-500' : 'border-transparent'}`}
              style={{ background: c }}>
              {accent.toLowerCase() === c.toLowerCase() && <Check size={16} className={c === '#0D1B2A' ? 'text-white' : 'text-slate-950'} />}
            </button>
          ))}
          <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <input type="color" value={accent} onChange={e => setAccent(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer bg-transparent" /> Your school color
          </label>
        </div>
        <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 mt-2">
          <div className="bg-[#0D1B2A] px-4 py-5 flex items-center justify-between gap-3" style={{ borderBottom: `3px solid ${accent}` }}>
            <span className="font-display font-bold uppercase tracking-wider text-white">{site.info.unitName || 'Your unit'}</span>
            <span className="px-3 py-1.5 rounded-md font-display font-bold text-xs uppercase tracking-wider" style={{ background: accent, color: '#0D1B2A' }}>How to join</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function EditorsTab({ editors, onSaved }) {
  const [people, setPeople] = useState(null);
  const [picked, setPicked] = useState(editors);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    supabase.from('profiles').select('user_id, full_name, role').eq('approved', true).order('full_name')
      .then(({ data }) => setPeople(data || []));
  }, []);
  const isDefault = (r) => (ROLE_HIERARCHY[r] || 0) >= 95 || r === 's5_public_affairs' || r === 's6_technology';
  const save = async () => {
    setSaving(true); setMsg('');
    try { await setSiteEditors(picked); onSaved(picked); setMsg('Saved.'); }
    catch (e) { setMsg(e.message || 'Could not save.'); }
    finally { setSaving(false); }
  };
  return (
    <div className={`${card} p-5 max-w-2xl space-y-4`}>
      <div>
        <h3 className="font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">Who can edit the site</h3>
        <p className="text-xs text-slate-500 mt-1">Instructors, the S5 and the S6 can always edit. Pick anyone else who should help.</p>
      </div>
      {people === null ? <Loader2 size={18} className="animate-spin text-slate-400" /> : (
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 border border-slate-200 dark:border-white/10 rounded-lg">
          {people.map(p => {
            const always = isDefault(p.role);
            return (
              <label key={p.user_id} className={`flex items-center gap-3 px-3 py-2 ${always ? '' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]'}`}>
                <input type="checkbox" className="w-4 h-4 accent-blue-600" disabled={always}
                  checked={always || picked.includes(p.user_id)}
                  onChange={e => setPicked(e.target.checked ? [...picked, p.user_id] : picked.filter(x => x !== p.user_id))} />
                <span className="flex-1 text-sm text-slate-800 dark:text-slate-200">{p.full_name}</span>
                <span className="text-[11px] text-slate-500">{always ? 'Always' : ROLE_LABELS[p.role] || p.role}</span>
              </label>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`} disabled={saving} onClick={save}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save editors
        </button>
        {msg && <span className="text-xs text-slate-500">{msg}</span>}
      </div>
    </div>
  );
}

// ── Setup guide ─────────────────────────────────────────────────────────────
function GuideTab({ site, update, publishedAt, go, onPreview, onPublish, busy }) {
  const done = new Set(site.setup?.done || []);
  const mark = (id) => update({ ...site, setup: { ...site.setup, done: [...done, id] } });
  const info = site.info;
  const steps = [
    { id: 'info', title: 'Add your school info', text: 'Unit name, school, and how families can reach you.', tab: 'info',
      ok: !!(info.unitName && info.schoolName && (info.email || info.phone || info.address)) },
    { id: 'look', title: 'Add your logo and colors', text: 'Upload your crest and pick your school color.', tab: 'look', ok: done.has('look') || !!info.logo },
    { id: 'home', title: 'Make the Home page yours', text: 'Change the banner, add a photo, update the numbers.', tab: 'pages', ok: done.has('home') },
    { id: 'pages', title: 'Pick your pages', text: 'Add pages from the library (Teams, Documents, Newsletters…) and remove ones you don’t need.', tab: 'pages', ok: done.has('pages') },
    { id: 'preview', title: 'Preview your site', text: 'See exactly what visitors will see before it goes live.', ok: done.has('preview') },
    { id: 'publish', title: 'Publish', text: 'Make it live at your school’s address. You can keep editing after.', ok: !!publishedAt },
  ];
  const next = steps.find(s => !s.ok);
  return (
    <div className="max-w-3xl space-y-3">
      <div className={`${card} p-5`}>
        <h3 className="font-display font-bold uppercase tracking-wide text-lg text-slate-900 dark:text-white">Set up your school site</h3>
        <p className="text-sm text-slate-500 mt-1">Your site starts ready-made. Six steps make it yours. {steps.filter(s => s.ok).length} of {steps.length} done.</p>
        <div className="h-1.5 bg-slate-100 dark:bg-white/5 rounded-full mt-3 overflow-hidden">
          <div className="h-full bg-yellow-500 rounded-full transition-all" style={{ width: `${(steps.filter(s => s.ok).length / steps.length) * 100}%` }} />
        </div>
      </div>
      {steps.map((s, i) => (
        <div key={s.id} className={`${card} p-4 flex gap-3 items-start ${next?.id === s.id ? 'ring-1 ring-blue-500' : ''}`}>
          {s.ok ? <CheckCircle2 size={20} className="text-emerald-500 shrink-0 mt-0.5" /> : <Circle size={20} className="text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{i + 1}. {s.title}</p>
            <p className="text-xs text-slate-500 mt-0.5">{s.text}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {s.tab && <button type="button" className={btnGhost} onClick={() => go(s.tab)}>Open</button>}
            {s.id === 'preview' && <button type="button" className={btnGhost} onClick={onPreview}><Eye size={13} /> Preview</button>}
            {s.id === 'publish' && <button type="button" className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`} disabled={busy} onClick={onPublish}><Rocket size={13} /> Publish</button>}
            {['look', 'home', 'pages'].includes(s.id) && !s.ok && <button type="button" className={btnGhost} onClick={() => mark(s.id)}><Check size={13} /> Done</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'guide', label: 'Setup guide', icon: Rocket },
  { id: 'pages', label: 'Pages', icon: FileText },
  { id: 'info', label: 'School info', icon: School },
  { id: 'look', label: 'Logo and colors', icon: Palette },
  { id: 'editors', label: 'Editors', icon: Users, instructors: true },
];

export default function SiteBuilder() {
  usePageMeta({ title: 'School Site', path: '/admin/site' });
  const { user, role } = useAuth();
  const level = ROLE_HIERARCHY[role] || 0;
  const confirm = useConfirm();
  const [state, setState] = useState({ loading: true });
  const [site, setSite] = useState(null);
  const [savedJson, setSavedJson] = useState('');
  const [tab, setTab] = useState(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState(null);

  useEffect(() => {
    loadDraftSite()
      .then(r => {
        setState({ loading: false, school: r.school, publishedAt: r.publishedAt, editors: r.editors, exists: r.exists });
        setSite(r.site);
        setSavedJson(r.exists ? JSON.stringify(r.site) : '');
        setTab(r.publishedAt ? 'pages' : 'guide');
      })
      .catch(e => setState({ loading: false, error: e.message }));
  }, []);

  const dirty = !!site && JSON.stringify(site) !== savedJson;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useCallback(async (next = site) => {
    await saveDraftSite(next);
    setSavedJson(JSON.stringify(next));
  }, [site]);

  const run = async (what, fn) => {
    setBusy(what); setNote(null);
    try { await fn(); } catch (e) { setNote({ bad: true, text: e.message || 'Something went wrong.' }); } finally { setBusy(''); }
  };

  const onSave = () => run('save', async () => { await save(); setNote({ text: 'Draft saved. Visitors still see the published site.' }); });

  const onPreview = () => run('preview', async () => {
    const done = new Set(site.setup?.done || []);
    const next = done.has('preview') ? site : { ...site, setup: { ...site.setup, done: [...done, 'preview'] } };
    if (next !== site) setSite(next);
    if (next !== site || dirty || !savedJson) await save(next);
    // No 'noopener': the session lives in sessionStorage (src/lib/supabase.js),
    // and the browser only copies that into a new tab when the tab is opened
    // as an auxiliary window of this one. With noopener the preview tab
    // started signed out and bounced to the log in page.
    window.open('/admin/site/preview', '_blank');
  });

  const onPublish = async () => {
    const ok = await confirm('Everyone who visits your school’s address will see this version right away.', {
      title: 'Publish your site?', destructive: false,
    });
    if (!ok) return;
    run('publish', async () => {
      if (dirty || !savedJson) await save();
      const at = await publishSite();
      setState(s => ({ ...s, publishedAt: at }));
      writeLog({ type: 'site', action: 'publish', description: 'Published the school site' });
      setNote({ text: 'Published. Your site is live.' });
    });
  };

  if (state.loading) return <div className="p-8"><Loader2 className="animate-spin text-slate-400" /></div>;
  if (state.error) return <div className="p-8 text-sm text-red-500">{state.error}</div>;
  if (!canEditSite(level, role, user?.uid, state.editors)) {
    return (
      <div className="p-6 md:p-8">
        <AdminPageHeader icon={LayoutTemplate} title="School Site" />
        <p className="text-sm text-slate-500">Only instructors, the S5, the S6 and people they pick can edit the school site.</p>
      </div>
    );
  }

  const liveUrl = state.school ? schoolSiteUrl(state.school.slug) : '#';
  const tabs = TABS.filter(t => !t.instructors || level >= 95);

  return (
    <div className="p-6 md:p-8">
      <AdminPageHeader icon={LayoutTemplate} title="School Site" meta="Build your unit's public website from ready-made pages." />

      {/* Status + actions */}
      <div className={`${card} p-3 mb-5 flex flex-wrap items-center gap-3 sticky top-2 lg:top-3 z-20 shadow-sm`}>
        <div className="flex-1 min-w-[200px] text-xs">
          <p className="font-bold text-slate-800 dark:text-slate-200">
            {dirty ? 'Unsaved changes' : savedJson ? 'Draft saved' : 'Ready-made site (not saved yet)'}
          </p>
          <p className="text-slate-500">
            {state.publishedAt
              ? <>Live since {new Date(state.publishedAt).toLocaleString()} · <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 inline-flex items-center gap-1">View live site <ExternalLink size={11} /></a></>
              : 'Not published yet. Visitors see the ready-made site.'}
          </p>
        </div>
        <button type="button" className={btnGhost} disabled={!!busy || (!dirty && !!savedJson)} onClick={onSave}>
          {busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save draft
        </button>
        <button type="button" className={btnGhost} disabled={!!busy} onClick={onPreview}>
          {busy === 'preview' ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} Preview
        </button>
        <button type="button" className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`} disabled={!!busy} onClick={onPublish}>
          {busy === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />} Publish
        </button>
      </div>
      {note && <p className={`text-sm mb-4 ${note.bad ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`} role="status">{note.text}</p>}

      <div className="flex flex-wrap gap-1 mb-5 border-b border-slate-200 dark:border-white/5">
        {tabs.map(({ id, label: l, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 -mb-px ${tab === id ? 'border-yellow-500 text-slate-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
            <Icon size={14} /> {l}
          </button>
        ))}
      </div>

      {tab === 'guide' && <GuideTab site={site} update={setSite} publishedAt={state.publishedAt} go={setTab} onPreview={onPreview} onPublish={onPublish} busy={!!busy} />}
      {tab === 'pages' && <PagesTab site={site} update={setSite} />}
      {tab === 'info' && <InfoTab site={site} update={setSite} />}
      {tab === 'look' && <LookTab site={site} update={setSite} />}
      {tab === 'editors' && level >= 95 && <EditorsTab editors={state.editors || []} onSaved={eds => setState(s => ({ ...s, editors: eds }))} />}

      <p className="text-xs text-slate-500 mt-8">
        Calendar, announcements, leadership and photos fill themselves from the portal. Edit them in{' '}
        <Link to="/admin/publishing" className="text-blue-600 dark:text-blue-400">Publishing Hub</Link> and the calendar.
      </p>
    </div>
  );
}
