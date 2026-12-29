// School Site: the site builder for a school's public site.
//
// Works like Google Sites: the real page is shown on a canvas. Click any text
// to type over it, click a section to get its toolbar (move, duplicate, hide,
// delete, settings), and add blocks from the Insert panel on the right.
// Pages, Theme (logo and color), School info and Editors live in the same
// panel. Drafts save on their own; Preview and Publish work as before, and
// visitors only ever see the published copy (school_sites.published).
// Model: src/site/schema.js. Renderer: src/site/Sections.jsx.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowLeft, ArrowUp, Calendar, Check, CheckCircle2, ChevronDown, Circle, Code2, Copy, Eye, EyeOff,
  ExternalLink, FileSpreadsheet, FileText, GalleryHorizontal, Globe, Image as ImageIcon, ImagePlus, Loader2, Lock,
  Map as MapIcon, Megaphone, Minus, MousePointerClick, MoveVertical, Palette, Phone,
  Plus, Presentation, Redo2, Rocket, Save, School, Settings2, Share2, SquarePlus, Trash2, Type, Undo2, Upload,
  Users, X, Youtube, ListCollapse, ClipboardList,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { ROLE_HIERARCHY, ROLE_LABELS } from '../constants';
import { supabase } from '../lib/supabase';
import { schoolSiteUrl } from '../lib/site';
import { usePerms } from '../lib/usePerms';
import { hasPermission } from '../lib/permissions';
import { useOrgRoles, isJrotc } from '../lib/orgs';
import { useActiveOrg } from '../contexts/OrgContext';
import { canEditSite, loadDraftSite, publishSite, saveDraftSite, setSiteEditors } from '../lib/schoolSite';
import { safeFileName, uploadToR2 } from '../utils/r2Upload';
import { writeLog } from '../lib/writeLog';
import {
  BRANCHES, cleanSlug, DEFAULT_ACCENT, LIVE_SOURCES, makePage, makeSection, newId,
  PAGE_TEMPLATES, RESERVED_PATHS, SECTION_TYPES, setIn, TONES,
} from '../site/schema';
import { accentVars, EditContext, Section, SiteContext } from '../site/Sections';
import { SiteFooter, SiteNav } from '../site/SchoolSite';
import '../site/site.css';
import { usePageMeta } from '../hooks/usePageMeta';
import { AdminPageSkeleton, ListSkeleton } from '../components/Skeleton';
import { barFill } from '../lib/barFill';

const input = 'w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500';
const label = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';
const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-xl';
const btn = 'inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost = `${btn} border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400`;
const iconBtn = 'p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent';
const barBtn = 'p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent';
const h3 = 'font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white';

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
          ? <img src={value} alt="Chosen photo preview" className="w-16 h-12 object-cover rounded-md border border-slate-200 dark:border-white/10 shrink-0" />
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
    const blank = Object.fromEntries(field.item.map(f => [f.key, f.kind === 'select' ? f.options[0][0] : '']));
    return (
      <div>
        <span className={label}>{field.label}</span>
        {field.help && <p className="text-[11px] text-slate-500 -mt-0.5 mb-2">{field.help}</p>}
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex gap-2 items-start bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 rounded-lg p-2.5">
              <div className="flex-1 grid gap-2">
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
  if (field.kind === 'checks') {
    const on = new Set(Array.isArray(value) ? value : (field.defaults || []));
    const toggle = (v) => {
      const next = new Set(on);
      if (next.has(v)) next.delete(v); else next.add(v);
      onChange(field.options.map(([k]) => k).filter(k => next.has(k)));
    };
    return (
      <fieldset>
        <legend className={label}>{field.label}</legend>
        {field.help && <p className="text-[11px] text-slate-500 -mt-0.5 mb-2">{field.help}</p>}
        <div className="grid gap-1">
          {field.options.map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" checked={on.has(v)} onChange={() => toggle(v)} className="w-4 h-4 accent-blue-600" /> {l}
            </label>
          ))}
        </div>
        {Array.isArray(value) && (
          <button type="button" className="mt-2 text-xs font-semibold text-blue-600 dark:text-blue-400" onClick={() => onChange(undefined)}>Back to the usual positions</button>
        )}
      </fieldset>
    );
  }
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
      control = <input id={id} className={input} placeholder={field.placeholder} value={value || ''} onChange={e => onChange(e.target.value)} />;
  }
  return (
    <div>
      {field.kind !== 'list' && <label htmlFor={id} className={label}>{field.label}</label>}
      {control}
    </div>
  );
}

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
                className="text-left p-3 rounded-md border border-slate-200 dark:border-white/10 hover:border-blue-500 disabled:opacity-50 disabled:hover:border-slate-200">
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

function EditorsTab({ editors, onSaved }) {
  const [people, setPeople] = useState(null);
  const [picked, setPicked] = useState(editors);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    supabase.from('profiles').select('user_id, full_name, role').eq('approved', true).order('full_name')
      .then(({ data }) => setPeople(data || []));
  }, []);
  // Roles whose "Edit website" box is ticked (Roles & Permissions) can always edit.
  const { orgs } = useActiveOrg();
  const jrotcId = orgs.find(isJrotc)?.id;
  const orgRoles = useOrgRoles();
  const editorRoles = useMemo(() => new Set(orgRoles
    .filter(r => r.organization_id === jrotcId && r.enabled && hasPermission(r.permissions, 'edit_website'))
    .map(r => r.role)), [orgRoles, jrotcId]);
  const isDefault = (r) => editorRoles.has(r);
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
        <p className="text-xs text-slate-500 mt-1">Roles with &ldquo;Edit website&rdquo; ticked in Roles &amp; Permissions can always edit. Pick anyone else who should help.</p>
      </div>
      {people === null ? <ListSkeleton rows={3} avatar /> : (
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 border border-slate-200 dark:border-white/10 rounded-md">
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
function GuideTab({ site, update, publishedAt, go, onPreview, onPublish, onClose, busy }) {
  const done = new Set(site.setup?.done || []);
  const mark = (id) => update({ ...site, setup: { ...site.setup, done: [...done, id] } });
  const info = site.info;
  const steps = [
    { id: 'info', title: 'Add your school info', text: 'Unit name, school, and how families can reach you.', tab: 'info',
      ok: !!(info.unitName && info.schoolName && (info.email || info.phone || info.address)) },
    { id: 'look', title: 'Add your logo and colors', text: 'Upload your crest and pick your school color.', tab: 'theme', ok: done.has('look') || !!info.logo },
    { id: 'home', title: 'Make the Home page yours', text: 'Click the banner and type your own words, add a photo, update the numbers.', tab: 'block', ok: done.has('home') },
    { id: 'pages', title: 'Pick your pages', text: 'Add pages from the library (Teams, Documents, Newsletters…) and remove ones you don’t need.', tab: 'pages', ok: done.has('pages') },
    { id: 'preview', title: 'Preview your site', text: 'See exactly what visitors will see before it goes live.', ok: done.has('preview') },
    { id: 'publish', title: 'Publish', text: 'Make it live at your school’s address. You can keep editing after.', ok: !!publishedAt },
  ];
  const next = steps.find(s => !s.ok);
  return (
    <div className="max-w-3xl space-y-3">
      <div className={`${card} p-5`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display font-bold uppercase tracking-wide text-lg text-slate-900 dark:text-white">Set up your school site</h3>
          <button type="button" className={iconBtn} onClick={onClose} aria-label="Close setup guide"><X size={18} /></button>
        </div>
        <p className="text-sm text-slate-500 mt-1">Your site starts ready-made. Six steps make it yours. {steps.filter(s => s.ok).length} of {steps.length} done.</p>
        <div className="h-1.5 bg-slate-100 dark:bg-white/5 rounded-full mt-3 overflow-hidden">
          <div className="h-full bg-yellow-500 rounded-full transition-transform" style={barFill((steps.filter(s => s.ok).length / steps.length) * 100)} />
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
            {s.tab && s.tab !== 'block' && <button type="button" className={btnGhost} onClick={() => go(s.tab)}>Open</button>}
            {s.tab === 'block' && !s.ok && <button type="button" className={btnGhost} onClick={onClose}>Start editing</button>}
            {s.id === 'preview' && <button type="button" className={btnGhost} onClick={onPreview}><Eye size={13} /> Preview</button>}
            {s.id === 'publish' && <button type="button" className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`} disabled={busy} onClick={onPublish}><Rocket size={13} /> Publish</button>}
            {['look', 'home', 'pages'].includes(s.id) && !s.ok && <button type="button" className={btnGhost} onClick={() => mark(s.id)}><Check size={13} /> Done</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Block settings (the selected section) ───────────────────────────────────
// A field with showIf only shows for those values of another field, such as
// the Leadership block's settings when a live block shows leadership.
const fieldShown = (f, props = {}) =>
  !f.showIf || Object.entries(f.showIf).every(([k, vals]) => vals.includes(props?.[k]));

function BlockPanel({ section, onChange, pages, onClose }) {
  const def = SECTION_TYPES[section.type];
  const style = section.style || {};
  const setProp = (k, v) => onChange({ ...section, props: { ...section.props, [k]: v } });
  const setStyle = (k, v) => onChange({ ...section, style: { ...style, [k]: v } });
  const isLivePage = section.type === 'live' && !['upcoming-events', 'latest-news'].includes(section.props?.source);
  const noLook = isLivePage || section.type === 'spacer';
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className={`${h3} text-sm`}>{def?.label || section.type}</p>
          {def?.hint && <p className="text-xs text-slate-500 mt-0.5">{def.hint}{isLivePage && ' It shows the whole portal page, with its own look.'}</p>}
        </div>
        <button type="button" className={iconBtn} onClick={onClose} aria-label="Close block settings"><X size={16} /></button>
      </div>
      {!isLivePage && section.type !== 'divider' && section.type !== 'spacer' && (
        <p className="flex items-center gap-1.5 text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/10 rounded-lg px-2.5 py-2">
          <MousePointerClick size={13} className="shrink-0" /> Tip: click words on the page to type over them.
        </p>
      )}
      {def?.fields.length > 0 && (
        <div className="grid gap-3">
          {def.fields.filter(f => fieldShown(f, section.props)).map(f => <Field key={f.key} field={f} value={section.props?.[f.key]} onChange={v => setProp(f.key, v)} pages={pages} />)}
        </div>
      )}
      {!noLook && (
        <div className="grid gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
          <div>
            <span className={label}>Background</span>
            <div className="flex flex-wrap gap-1.5">
              {TONES.map(t => (
                <button key={t.id} type="button" onClick={() => setStyle('tone', t.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border ${(style.tone || def.tone) === t.id ? 'border-blue-500 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/10' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          {style.tone === 'custom' && (
            <div>
              <span className={label}>Background color</span>
              <input type="color" className="h-[38px] w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer" value={style.bg || '#FFFFFF'} onChange={e => setStyle('bg', e.target.value)} />
            </div>
          )}
          <div>
            <span className={label}>Accent for this block</span>
            <div className="flex gap-2">
              <input type="color" className="h-[38px] flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer" value={style.accent || '#C9A84C'} onChange={e => setStyle('accent', e.target.value)} />
              {style.accent && <button type="button" className={btnGhost} onClick={() => setStyle('accent', '')}>Site color</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Insert panel ────────────────────────────────────────────────────────────
// Small drawings of each layout, like Google Sites' content blocks.
const Bar = ({ w = '100%', h = 3, c = 'bg-slate-300 dark:bg-slate-600' }) => <span className={`block rounded-sm ${c}`} style={{ width: w, height: h }} />;
const Pic = ({ className = '' }) => <span className={`flex items-center justify-center rounded-sm bg-slate-200 dark:bg-slate-700 text-slate-400 ${className}`}><ImageIcon size={12} /></span>;
const LAYOUTS = [
  { id: 'hero', label: 'Banner', type: 'hero', props: { title: 'Page title', subtitle: 'A line about this page.' },
    draw: <span className="flex flex-col justify-center gap-1.5 h-full rounded-sm bg-[#0D1B2A] p-2"><Bar w="60%" h={5} c="bg-white/80" /><Bar w="40%" c="bg-white/40" /><Bar w="22%" h={5} c="bg-[#C9A84C]" /></span> },
  { id: 'imageText', label: 'Photo and text', type: 'imageText',
    draw: <span className="grid grid-cols-2 gap-1.5 h-full"><span className="flex flex-col justify-center gap-1"><Bar w="80%" h={4} /><Bar /><Bar w="70%" /></span><Pic /></span> },
  { id: 'imageTextLeft', label: 'Photo left', type: 'imageText', props: { imageSide: 'left' },
    draw: <span className="grid grid-cols-2 gap-1.5 h-full"><Pic /><span className="flex flex-col justify-center gap-1"><Bar w="80%" h={4} /><Bar /><Bar w="70%" /></span></span> },
  { id: 'cards', label: 'Cards', type: 'cards', props: { heading: 'Heading', items: [{ title: 'Card', text: 'Text', link: '' }, { title: 'Card', text: 'Text', link: '' }, { title: 'Card', text: 'Text', link: '' }] },
    draw: <span className="grid grid-cols-3 gap-1 h-full items-center">{[0, 1, 2].map(i => <span key={i} className="flex flex-col gap-1 border-t-2 border-[#C9A84C] bg-slate-100 dark:bg-slate-800 p-1 h-[70%]"><Bar w="70%" h={3} /><Bar w="90%" h={2} /></span>)}</span> },
  { id: 'gallery', label: 'Photo grid', type: 'gallery',
    draw: <span className="grid grid-cols-3 grid-rows-2 gap-1 h-full">{[0, 1, 2, 3, 4, 5].map(i => <Pic key={i} />)}</span> },
  { id: 'steps', label: 'Steps', type: 'steps', props: { items: [{ title: 'Step', text: 'Text' }, { title: 'Step', text: 'Text' }, { title: 'Step', text: 'Text' }] },
    draw: <span className="grid grid-cols-3 gap-1.5 h-full items-center">{[1, 2, 3].map(i => <span key={i} className="flex flex-col gap-1 border-t-2 border-[#C9A84C] pt-1"><span className="text-[7px] font-bold text-slate-400">{i}</span><Bar w="80%" /></span>)}</span> },
  { id: 'stats', label: 'Numbers', type: 'stats', props: { items: [{ value: '100+', label: 'Cadets' }, { value: '25', label: 'Years' }, { value: '12', label: 'Awards' }] },
    draw: <span className="grid grid-cols-3 gap-1.5 h-full items-center rounded-sm bg-[#0D1B2A] px-2">{[0, 1, 2].map(i => <span key={i} className="flex flex-col gap-1"><Bar w="70%" h={6} c="bg-[#C9A84C]" /><Bar w="90%" h={2} c="bg-white/40" /></span>)}</span> },
  { id: 'cta', label: 'Call to action', type: 'cta',
    draw: <span className="flex items-center justify-between gap-2 h-full rounded-sm bg-[#C9A84C] px-2"><span className="flex flex-col gap-1 flex-1"><Bar w="80%" h={4} c="bg-[#0D1B2A]/70" /><Bar w="60%" c="bg-[#0D1B2A]/40" /></span><Bar w="26%" h={8} c="bg-[#0D1B2A]" /></span> },
];

const INSERT_TOP = [
  { id: 'text', label: 'Text box', icon: Type, type: 'text', props: { eyebrow: '', heading: 'Heading', body: 'Write something here.' } },
  { id: 'image', label: 'Image', icon: ImagePlus, type: 'image' },
  { id: 'embed', label: 'Embed', icon: Code2, type: 'embed' },
  { id: 'video', label: 'YouTube', icon: Youtube, type: 'video' },
];

const INSERT_LIST = [
  { id: 'faq', label: 'Collapsible group', icon: ListCollapse, type: 'faq' },
  { id: 'carousel', label: 'Image carousel', icon: GalleryHorizontal, type: 'carousel' },
  { id: 'button', label: 'Button', icon: SquarePlus, type: 'button' },
  { id: 'divider', label: 'Divider', icon: Minus, type: 'divider' },
  { id: 'spacer', label: 'Spacer', icon: MoveVertical, type: 'spacer' },
  { id: 'socials', label: 'Social links', icon: Share2, type: 'socials' },
  { id: 'events', label: 'Upcoming events', icon: Calendar, type: 'live', props: { source: 'upcoming-events', heading: 'Coming up' }, live: true },
  { id: 'news', label: 'Latest announcements', icon: Megaphone, type: 'live', props: { source: 'latest-news', heading: 'Latest news' }, live: true },
  { id: 'map', label: 'Map', icon: MapIcon, type: 'map' },
  { id: 'contact', label: 'Contact and location', icon: Phone, type: 'contact' },
  { id: 'gcal', label: 'Google Calendar', icon: Calendar, type: 'embed', props: { heading: '', height: 'large' } },
  { id: 'docs', label: 'Google Docs', icon: FileText, type: 'embed' },
  { id: 'slides', label: 'Google Slides', icon: Presentation, type: 'embed', props: { height: 'medium' } },
  { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet, type: 'embed' },
  { id: 'forms', label: 'Google Forms', icon: ClipboardList, type: 'embed', props: { height: 'large' } },
];

function InsertPanel({ onInsert, where }) {
  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-500">{where}</p>
      <div className="grid grid-cols-2 gap-2">
        {INSERT_TOP.map(({ id, label: l, icon: Icon, type, props }) => (
          <button key={id} type="button" onClick={() => onInsert(type, props)}
            className="flex flex-col items-center gap-1.5 py-3 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200">
            <Icon size={22} className="text-[#1B6CA8] dark:text-blue-400" />
            <span className="text-xs font-semibold">{l}</span>
          </button>
        ))}
      </div>
      <div>
        <p className={label}>Content blocks</p>
        <div className="grid grid-cols-2 gap-2">
          {LAYOUTS.map(({ id, label: l, type, props, draw }) => (
            <button key={id} type="button" onClick={() => onInsert(type, props)} title={l}
              className="group text-left rounded-lg border border-slate-200 dark:border-white/10 hover:border-blue-500 p-2 bg-white dark:bg-slate-950">
              <span className="block h-14">{draw}</span>
              <span className="block mt-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 group-hover:text-blue-600">{l}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-slate-100 dark:border-white/5 pt-2">
        {INSERT_LIST.map(({ id, label: l, icon: Icon, type, props, live }) => (
          <button key={id} type="button" onClick={() => onInsert(type, props)}
            className="w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5">
            <Icon size={18} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="flex-1 text-left">{l}</span>
            {live && <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Fills itself</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Pages panel ─────────────────────────────────────────────────────────────
function PagesPanel({ site, page, setPageId, setPages }) {
  const [adding, setAdding] = useState(false);
  const confirm = useConfirm();
  const pi = site.pages.indexOf(page);
  const tpl = PAGE_TEMPLATES[page?.template] || {};
  const lockedSlug = page?.slug === '/' || tpl.fixedSlug;
  const setPage = (next) => setPages(site.pages.map(p => (p.id === next.id ? next : p)));

  const uniqueSlug = (slug, selfId) => {
    let s = slug; let n = 2;
    while (site.pages.some(p => p.slug === s && p.id !== selfId) || RESERVED_PATHS.some(r => s === r || s.startsWith(`${r}/`))) s = `${slug}-${n++}`;
    return s;
  };
  const addPage = (template) => {
    const p = makePage(template);
    if (!PAGE_TEMPLATES[template]?.fixedSlug) p.slug = uniqueSlug(p.slug, p.id);
    setPages([...site.pages, p]);
    setPageId(p.id);
    setAdding(false);
  };
  const deletePage = async () => {
    const ok = await confirm('The page and its blocks are removed from your draft. Visitors keep seeing it until you publish.', { title: `Delete "${page.title}"?`, destructive: true });
    if (!ok) return;
    setPages(site.pages.filter(p => p.id !== page.id));
    setPageId(site.pages[0]?.id);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-0.5">
        {site.pages.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-1 rounded-lg ${p.id === page.id ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'}`}>
            <button type="button" onClick={() => setPageId(p.id)}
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
      <p className="text-[11px] text-slate-500">The menu follows this order. Home is always first.</p>

      {page && (
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/5">
          <p className={`${h3} text-sm`}>This page</p>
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
          <div className="flex items-center justify-between gap-2">
            {page.slug !== '/' ? (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={page.nav} onChange={e => setPage({ ...page, nav: e.target.checked })} /> Show in menu
              </label>
            ) : <span />}
            {pi > 0 && <button type="button" className={`${btnGhost} hover:!border-red-500 hover:!text-red-500`} onClick={deletePage}><Trash2 size={13} /> Delete page</button>}
          </div>
        </div>
      )}
      {adding && <AddPageDialog site={site} onAdd={addPage} onClose={() => setAdding(false)} />}
    </div>
  );
}

// ── Theme and School info ───────────────────────────────────────────────────
function ThemePanel({ site, update }) {
  const accent = site.theme?.accent || DEFAULT_ACCENT;
  const setAccent = (v) => update({ ...site, theme: { ...site.theme, accent: v } });
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className={`${h3} text-sm`}>Site color</p>
        <p className="text-xs text-slate-500">Buttons, highlights and accent blocks. Each block can also pick its own colors.</p>
        <div className="grid grid-cols-4 gap-2">
          {ACCENTS.map(([c, n]) => (
            <button key={c} type="button" onClick={() => setAccent(c)} title={n} aria-label={n}
              className={`h-11 rounded-lg border-2 flex items-center justify-center ${accent.toLowerCase() === c.toLowerCase() ? 'border-blue-500' : 'border-transparent'}`}
              style={{ background: c }}>
              {accent.toLowerCase() === c.toLowerCase() && <Check size={16} className={c === '#0D1B2A' ? 'text-white' : 'text-slate-950'} />}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <input type="color" value={accent} onChange={e => setAccent(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer bg-transparent" /> Your school color
        </label>
      </div>
      <div className="space-y-2">
        <p className={`${h3} text-sm`}>Logo</p>
        <p className="text-xs text-slate-500">Your unit crest or patch. A square PNG with a transparent background looks best. Without one, your unit's initials are shown.</p>
        <ImageInput value={site.info.logo} onChange={v => update({ ...site, info: { ...site.info, logo: v } })} />
      </div>
    </div>
  );
}

function InfoPanel({ site, update }) {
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
    <div className="space-y-6">
      <div className="grid gap-3">
        <p className={`${h3} text-sm`}>Your unit</p>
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
      <div className="grid gap-3">
        <p className={`${h3} text-sm`}>Contact</p>
        {F({ k: 'address', l: 'Street address', ph: '123 School Rd' })}
        {F({ k: 'city', l: 'City, state, ZIP', ph: 'Riverside, FL 33000' })}
        {F({ k: 'email', l: 'Public email', ph: 'jrotc@school.org', type: 'email' })}
        {F({ k: 'phone', l: 'Public phone', ph: '(555) 555-0100', type: 'tel' })}
        <p className="text-xs text-slate-500">Shown in the footer and in Contact blocks. Use a school address, never a personal one.</p>
      </div>
      <div className="grid gap-3">
        <p className={`${h3} text-sm`}>Social links</p>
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

// ── Canvas toolbar on the selected block ────────────────────────────────────
function BlockTools({ section, index, count, onMove, onDuplicate, onToggleHidden, onDelete, onSettings, onAddBelow }) {
  const tb = 'p-2 rounded-md text-slate-600 hover:text-slate-950 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <>
      <div className="absolute top-2 right-2 z-20 flex items-center gap-0.5 bg-white rounded-lg shadow-lg ring-1 ring-black/5 p-1" onClick={e => e.stopPropagation()} role="toolbar" aria-label="Block tools">
        <button type="button" className={tb} title="Block settings" aria-label="Block settings" onClick={onSettings}><Settings2 size={16} /></button>
        <span className="w-px h-5 bg-slate-200 mx-0.5" />
        <button type="button" className={tb} title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={16} /></button>
        <button type="button" className={tb} title="Move down" aria-label="Move down" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={16} /></button>
        <button type="button" className={tb} title="Duplicate" aria-label="Duplicate" onClick={onDuplicate}><Copy size={16} /></button>
        <button type="button" className={tb} title={section.hidden ? 'Show to visitors' : 'Hide from visitors'} aria-label={section.hidden ? 'Show block' : 'Hide block'} onClick={onToggleHidden}>
          {section.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
        <button type="button" className={`${tb} hover:!text-red-600`} title="Delete" aria-label="Delete block" onClick={onDelete}><Trash2 size={16} /></button>
      </div>
      {section.hidden && (
        <span className="absolute top-3 left-3 z-20 text-[10px] font-bold uppercase tracking-wider bg-slate-900 text-white rounded px-2 py-1">Hidden from visitors</span>
      )}
      <button type="button" onClick={(e) => { e.stopPropagation(); onAddBelow(); }}
        className="absolute left-1/2 -bottom-4 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 bg-[#1B6CA8] hover:bg-[#165A8D] text-white text-xs font-bold rounded-full shadow-lg px-3 py-1.5">
        <Plus size={14} /> Add block below
      </button>
    </>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────
const PANELS = [
  { id: 'insert', label: 'Insert', icon: Plus },
  { id: 'pages', label: 'Pages', icon: FileText },
  { id: 'theme', label: 'Theme', icon: Palette },
  { id: 'info', label: 'Info', icon: School },
  { id: 'editors', label: 'Editors', icon: Users, instructors: true },
];

const snapshot = (s) => JSON.stringify(s);

// embedded: shown under the School Site tab strip (src/pages/AdminSchoolSite.jsx),
// so it fills the space left below the strip instead of the whole screen.
export default function SiteBuilder({ embedded = false }) {
  usePageMeta({ title: 'School Site', path: '/admin/site' });
  const { user, role } = useAuth();
  const level = ROLE_HIERARCHY[role] || 0;
  const { can, loading: permsLoading } = usePerms();
  const confirm = useConfirm();
  const [state, setState] = useState({ loading: true });
  const [doc, setDoc] = useState({ site: null, past: [], future: [] });
  const site = doc.site;
  const [savedJson, setSavedJson] = useState('');
  const [busy, setBusy] = useState('');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const [touched, setTouched] = useState(false);
  const lastPush = useRef(0);
  const [pageId, setPageIdRaw] = useState(null);
  const [selected, setSelected] = useState(null);
  const [panel, setPanel] = useState('insert');
  const [insertAt, setInsertAt] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [scrollTo, setScrollTo] = useState(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    loadDraftSite()
      .then(r => {
        setState({ loading: false, school: r.school, publishedAt: r.publishedAt, editors: r.editors, exists: r.exists });
        setDoc({ site: r.site, past: [], future: [] });
        setPageIdRaw(r.site.pages[0]?.id);
        setSavedJson(r.exists ? snapshot(r.site) : '');
        if (!r.publishedAt) setGuideOpen(true);
      })
      .catch(e => setState({ loading: false, error: e.message }));
  }, []);

  // Every change goes through update(), so it can be undone. Quick bursts
  // (typing in a settings box) count as one step.
  const update = useCallback((next) => {
    const now = Date.now();
    const merge = now - lastPush.current < 800;
    lastPush.current = now;
    setDoc(d => (d.site === next ? d : {
      site: next,
      past: merge && d.past.length ? d.past : [...d.past.slice(-79), d.site],
      future: [],
    }));
    setTouched(true);
  }, []);
  const undo = useCallback(() => {
    lastPush.current = 0;
    setDoc(d => (d.past.length ? { site: d.past[d.past.length - 1], past: d.past.slice(0, -1), future: [d.site, ...d.future] } : d));
    setTouched(true);
  }, []);
  const redo = useCallback(() => {
    lastPush.current = 0;
    setDoc(d => (d.future.length ? { site: d.future[0], past: [...d.past, d.site], future: d.future.slice(1) } : d));
    setTouched(true);
  }, []);

  const dirty = !!site && snapshot(site) !== savedJson;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useCallback(async (next) => {
    const json = snapshot(next);
    await saveDraftSite(next);
    setSavedJson(json);
  }, []);

  // Drafts save on their own a moment after the last change (visitors never
  // see a draft, so this is safe). Nothing saves until someone edits.
  useEffect(() => {
    if (!touched || !dirty || busy) return undefined;
    const t = setTimeout(async () => {
      setSaving(true);
      try { await save(site); } catch (e) { setNote({ bad: true, text: `Could not save the draft: ${e.message || 'try again.'}` }); }
      finally { setSaving(false); }
    }, 1800);
    return () => clearTimeout(t);
  }, [site, touched, dirty, busy, save]);

  // Leaving the editor (another School Site tab, or another portal page)
  // before the autosave above fires still saves the draft.
  const pending = useRef(null);
  useEffect(() => { pending.current = touched && dirty ? site : null; }, [site, touched, dirty]);
  useEffect(() => () => {
    if (pending.current) saveDraftSite(pending.current).catch(() => {});
  }, []);

  const run = async (what, fn) => {
    setBusy(what); setNote(null);
    try { await fn(); } catch (e) { setNote({ bad: true, text: e.message || 'Something went wrong.' }); } finally { setBusy(''); }
  };

  const onPreview = () => run('preview', async () => {
    const done = new Set(site.setup?.done || []);
    const next = done.has('preview') ? site : { ...site, setup: { ...site.setup, done: [...done, 'preview'] } };
    if (next !== site) setDoc(d => ({ ...d, site: next }));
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
      if (dirty || !savedJson) await save(site);
      const at = await publishSite();
      setState(s => ({ ...s, publishedAt: at }));
      writeLog({ type: 'site', action: 'publish', description: 'Published the school site' });
      setNote({ text: 'Published. Your site is live.' });
    });
  };

  const page = site?.pages.find(p => p.id === pageId) || site?.pages[0];
  const setPageId = (id) => { setPageIdRaw(id); setSelected(null); setInsertAt(null); canvasRef.current?.scrollTo({ top: 0 }); };
  const setPages = (pages) => update({ ...site, pages });
  const setSections = (sections) => setPages(site.pages.map(p => (p.id === page.id ? { ...page, sections } : p)));
  const selectedSection = page?.sections.find(s => s.id === selected) || null;

  const select = useCallback((id) => {
    setSelected(id);
    setInsertAt(null);
    if (id) setPanel('block');
    else setPanel(p => (p === 'block' ? 'insert' : p));
  }, []);

  const insert = (type, props = {}) => {
    const s = makeSection(type, structuredClone(props));
    const at = insertAt ?? (selected ? page.sections.findIndex(x => x.id === selected) + 1 : page.sections.length);
    const next = page.sections.slice();
    next.splice(Math.max(0, Math.min(at, next.length)), 0, s);
    setSections(next);
    setSelected(s.id);
    setInsertAt(null);
    setPanel('block');
    setScrollTo(s.id);
    setSheetOpen(false);
  };

  useEffect(() => {
    if (!scrollTo) return;
    const el = canvasRef.current?.querySelector(`[data-edit-section="${scrollTo}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setScrollTo(null);
  }, [scrollTo, site]);

  // Keyboard: undo / redo, and Escape to clear the selection (not while typing).
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
      if (typing) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key === 'Escape') select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, select]);

  // Links on the canvas never navigate. Menu and footer links switch the page
  // being edited instead.
  const onCanvasClickCapture = (e) => {
    const a = e.target.closest?.('a');
    if (!a) return;
    e.preventDefault();
    if (!a.closest('.ss-nav, .ss-sheet, .ss-footer')) return;
    const href = a.getAttribute('href') || '';
    if (!href.startsWith(PREVIEW_BASE)) return;
    const path = href.slice(PREVIEW_BASE.length) || '/';
    const target = site.pages.find(p => p.slug === path);
    if (target) setPageId(target.id);
  };

  const editCtx = useMemo(() => ({
    selected,
    select,
    setProp: (sectionId, path, value) => {
      lastPush.current = 0;
      setDoc(d => ({
        site: {
          ...d.site,
          pages: d.site.pages.map(p => (p.sections.some(s => s.id === sectionId)
            ? { ...p, sections: p.sections.map(s => (s.id === sectionId ? { ...s, props: setIn(s.props, path, value) } : s)) }
            : p)),
        },
        past: [...d.past.slice(-79), d.site],
        future: [],
      }));
      setTouched(true);
    },
    renderTools: (section, index) => (section.id !== selected ? null : (
      <BlockTools section={section} index={index} count={page.sections.length}
        onSettings={() => { setPanel('block'); setSheetOpen(true); }}
        onMove={d => { setSections(move(page.sections, index, d)); setScrollTo(section.id); }}
        onDuplicate={() => {
          const copy = { ...structuredClone(section), id: newId('s') };
          const next = page.sections.slice(); next.splice(index + 1, 0, copy); setSections(next); setSelected(copy.id); setScrollTo(copy.id);
        }}
        onToggleHidden={() => setSections(page.sections.map(x => (x.id === section.id ? { ...x, hidden: !x.hidden } : x)))}
        onDelete={() => { setSections(page.sections.filter(x => x.id !== section.id)); select(null); }}
        onAddBelow={() => { setInsertAt(index + 1); setSelected(null); setPanel('insert'); setSheetOpen(true); }} />
    )),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [selected, select, page, site]);

  const siteCtx = useMemo(() => (site ? { info: site.info, base: PREVIEW_BASE, pages: site.pages } : null), [site]);

  if (state.loading || permsLoading) return <AdminPageSkeleton variant="detail" label="Loading your site" />;
  if (state.error) return <div className="p-8 text-sm text-red-500">{state.error}</div>;
  if (!canEditSite(can('edit_website'), user?.uid, state.editors)) {
    return (
      <div className="p-6 md:p-8">
        <h1 className="text-3xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white mb-3">School Site</h1>
        <p className="text-sm text-slate-500">Only roles with the &ldquo;Edit website&rdquo; permission, and people they pick, can edit the school site.</p>
      </div>
    );
  }

  const liveUrl = state.school ? schoolSiteUrl(state.school.slug) : '#';
  const panels = PANELS.filter(t => !t.instructors || level >= 95);
  const status = saving ? 'Saving…' : dirty ? (touched ? 'Unsaved changes' : 'Ready-made site') : 'All changes saved to draft';
  const where = insertAt !== null
    ? `Adds a block at position ${insertAt + 1} on “${page.title}”.`
    : selectedSection ? 'Adds a block below the selected one.' : `Adds a block to the end of “${page.title}”.`;
  const showPanel = panel === 'block' && !selectedSection ? 'insert' : panel;

  const panelBody = (
    <>
      {showPanel === 'block' && selectedSection && (
        <BlockPanel section={selectedSection} pages={site.pages} onClose={() => select(null)}
          onChange={next => setSections(page.sections.map(x => (x.id === next.id ? next : x)))} />
      )}
      {showPanel === 'insert' && <InsertPanel onInsert={insert} where={where} />}
      {showPanel === 'pages' && <PagesPanel site={site} page={page} setPageId={setPageId} setPages={setPages} />}
      {showPanel === 'theme' && <ThemePanel site={site} update={update} />}
      {showPanel === 'info' && <InfoPanel site={site} update={update} />}
      {showPanel === 'editors' && level >= 95 && <EditorsTab editors={state.editors || []} onSaved={eds => setState(s => ({ ...s, editors: eds }))} />}
    </>
  );

  const tabRow = (
    <div className="flex border-b border-slate-200 dark:border-white/5 shrink-0" role="tablist">
      {selectedSection && (
        <button type="button" role="tab" aria-selected={showPanel === 'block'} onClick={() => { setPanel('block'); setSheetOpen(true); }}
          className={`flex-1 inline-flex flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-bold uppercase tracking-wider border-b-2 -mb-px ${showPanel === 'block' ? 'border-[#1B6CA8] text-[#1B6CA8] dark:text-blue-300' : 'border-transparent text-slate-500'}`}>
          <Settings2 size={14} /> Block
        </button>
      )}
      {panels.map(({ id, label: l, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={showPanel === id} onClick={() => { setPanel(id); setSheetOpen(true); }}
          className={`flex-1 inline-flex flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-bold uppercase tracking-wider border-b-2 -mb-px ${showPanel === id ? 'border-[#1B6CA8] text-[#1B6CA8] dark:text-blue-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
          <Icon size={14} /> {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className={embedded ? 'flex flex-col flex-1 min-h-0' : 'flex flex-col h-[calc(100dvh-57px)] lg:h-screen'}>
      {/* Top bar */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 lg:px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-white/5 shrink-0">
        <Link to="/admin/dashboard" className={barBtn} title="Back to the portal" aria-label="Back to the portal"><ArrowLeft size={18} /></Link>
        <div className="hidden sm:block min-w-0 mr-auto">
          <p className="font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white leading-tight truncate">School Site</p>
          <p className="text-[11px] text-slate-500 truncate" role="status">
            {status}
            {' · '}
            {state.publishedAt
              ? <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 inline-flex items-center gap-0.5">Live site <ExternalLink size={10} /></a>
              : 'Not published yet'}
          </p>
        </div>
        <label className="sr-only" htmlFor="sb-page">Page</label>
        <div className="relative flex-1 sm:flex-none min-w-0">
          <select id="sb-page" value={page.id} onChange={e => setPageId(e.target.value)}
            className="appearance-none bg-slate-100 dark:bg-white/5 rounded-lg pl-3 pr-8 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-auto sm:max-w-[180px]">
            {site.pages.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
        </div>
        <button type="button" className={barBtn} onClick={undo} disabled={!doc.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={18} /></button>
        <button type="button" className={`${barBtn} hidden sm:inline-flex`} onClick={redo} disabled={!doc.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={18} /></button>
        <button type="button" className={`${barBtn} hidden sm:inline-flex`} onClick={() => setGuideOpen(true)} title="Setup guide" aria-label="Setup guide"><Rocket size={18} /></button>
        <button type="button" className={btnGhost} disabled={!!busy} onClick={onPreview}>
          {busy === 'preview' ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} <span className="hidden sm:inline">Preview</span>
        </button>
        <button type="button" className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`} disabled={!!busy} onClick={onPublish}>
          {busy === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />} Publish
        </button>
      </div>
      {note && (
        <div className={`px-4 py-2 text-sm flex items-center gap-2 shrink-0 ${note.bad ? 'bg-red-50 dark:bg-red-500/10 text-red-600' : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`} role="status">
          <span className="flex-1">{note.text}</span>
          <button type="button" className={iconBtn} onClick={() => setNote(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Canvas: the real page, editable in place */}
        <div ref={canvasRef} className="flex-1 min-w-0 overflow-auto bg-slate-200/70 dark:bg-slate-950 p-0 sm:p-4 lg:p-6 pb-28 lg:pb-6" onClick={() => select(null)}>
          <div className="mx-auto max-w-[1280px] rounded-none sm:rounded-lg overflow-hidden shadow-xl ring-1 ring-black/5 bg-white">
            <SiteContext.Provider value={siteCtx}>
              <EditContext.Provider value={editCtx}>
                <div className="ss ss-canvas" style={accentVars(site.theme?.accent)} onClickCapture={onCanvasClickCapture}>
                  <SiteNav site={site} base={PREVIEW_BASE} currentPath={page.slug} />
                  <main className="ss-main">
                    {page.sections.map((s, i) => <Section key={s.id} section={s} index={i} />)}
                    {page.sections.length === 0 && (
                      <div className="ss-wrap" style={{ padding: '96px 20px', textAlign: 'center', color: 'var(--muted)' }}>
                        This page is empty. Add a block from the Insert panel.
                      </div>
                    )}
                    <div className="flex justify-center py-6 bg-[var(--bg)]">
                      <button type="button" onClick={(e) => { e.stopPropagation(); setInsertAt(page.sections.length); setSelected(null); setPanel('insert'); setSheetOpen(true); }}
                        className="inline-flex items-center gap-2 border-2 border-dashed border-slate-300 hover:border-[#1B6CA8] hover:text-[#1B6CA8] text-slate-500 rounded-lg px-5 py-3 text-sm font-semibold">
                        <Plus size={16} /> Add a block
                      </button>
                    </div>
                  </main>
                  <SiteFooter site={site} base={PREVIEW_BASE} />
                </div>
              </EditContext.Provider>
            </SiteContext.Provider>
          </div>
          <p className="text-xs text-slate-500 text-center mt-4 px-4">
            Calendar, announcements, leadership and photos fill themselves from the portal. Leadership comes from the roster
            (pick its positions in the block&rsquo;s settings); photos from the{' '}
            <Link to="/admin/site?tab=photos" className="text-blue-600 dark:text-blue-400">Photo Gallery</Link> tab above.
          </p>
        </div>

        {/* Side panel (desktop) */}
        <aside className="hidden lg:flex w-[340px] shrink-0 flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-white/5" aria-label="Editor panel">
          {tabRow}
          <div className="flex-1 overflow-y-auto p-4">{panelBody}</div>
        </aside>
      </div>

      {/* Bottom sheet (phones and tablets) */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 pb-safe bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-white/10 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] rounded-t-2xl flex flex-col" style={{ maxHeight: sheetOpen ? '72dvh' : undefined }}>
        <div className="flex items-center">
          <div className="flex-1 min-w-0">{tabRow}</div>
          {sheetOpen && <button type="button" className={`${iconBtn} mx-1`} onClick={() => setSheetOpen(false)} aria-label="Close panel"><ChevronDown size={18} /></button>}
        </div>
        {sheetOpen && <div className="flex-1 overflow-y-auto p-4 pb-8">{panelBody}</div>}
      </div>

      {guideOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setGuideOpen(false)}>
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Setup guide">
            <GuideTab site={site} update={update} publishedAt={state.publishedAt} busy={!!busy}
              onClose={() => setGuideOpen(false)}
              go={(p) => { setPanel(p); setSheetOpen(true); setGuideOpen(false); }}
              onPreview={onPreview} onPublish={() => { setGuideOpen(false); onPublish(); }} />
          </div>
        </div>
      )}
    </div>
  );
}

const PREVIEW_BASE = '/admin/site/preview';
