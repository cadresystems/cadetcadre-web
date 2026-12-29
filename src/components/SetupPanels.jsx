// src/components/SetupPanels.jsx
//
// The sections of a school's setup: school info, companies or clubs, roles,
// features, and how cadets join. The setup wizard (src/pages/SchoolSetup.jsx)
// shows them one step at a time; Unit Settings (src/pages/UnitSettings.jsx)
// shows each one on its own once the school is set up.
//
// Sections with a form hand their save function to registerSave, and the page
// around them owns the Save button. Clubs, Roles and Features save as you go.

import React, { useEffect, useState } from 'react';
import {
  Check, Loader2, Plus, Trash2, Upload, RotateCcw, Power, Copy, Pipette,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { resetCurrentSchool, getSetting, setSetting, must } from '../lib/db';
import { safeFileName, uploadToR2 } from '../utils/r2Upload';
import { featuresFor } from '../lib/permissions';
import { platformUrl } from '../lib/site';
import { DISPLAY, card, input, label, ghost } from '../lib/setupUi';
import RoleEditor, { Toggle } from './RoleEditor';
import { RowsSkeleton } from './Skeleton';
import Avatar from './Avatar';

const DEFAULT_COMPANIES = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
const ACCENTS = ['#1B6CA8', '#0D1B2A', '#C9A84C', '#7A1F2B', '#1F6B3A', '#5B2A86', '#B8461B', '#2B2B2B'];

function Field({ title, hint, children }) {
  return (
    <div>
      <label className={label}>{title}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

// ── School info ─────────────────────────────────────────────────────
export function SchoolInfo({ school, onSaved, registerSave, adminSchool }) {
  const [f, setF] = useState(() => ({
    name: school.name || '', shortName: school.short_name || '',
    logo: school.branding?.logo || '', accent: school.branding?.accent || '#1B6CA8',
    description: school.about?.description || '', address: school.about?.address || '',
    contactEmail: school.about?.contact_email || '', phone: school.about?.phone || '',
    website: school.about?.website || '',
  }));
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => registerSave(async () => {
    if (f.name.trim().length < 2) throw new Error('Enter your school\'s name.');
    must(await supabase.rpc('save_school_profile', {
      p_name: f.name, p_short_name: f.shortName,
      p_about: { description: f.description.trim(), address: f.address.trim(), contact_email: f.contactEmail.trim(), phone: f.phone.trim(), website: f.website.trim() },
      p_branding: { logo: f.logo.trim(), accent: f.accent },
      ...(adminSchool ? { p_school: adminSchool } : {}),
    }));
    resetCurrentSchool();
    onSaved();
  }), [f]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (file) => {
    if (!file) return;
    setUploading(true); setErr('');
    try {
      const { url } = await uploadToR2(file, `media/branding/${Date.now()}-${safeFileName(file.name)}`, { school: adminSchool || undefined });
      setF(v => ({ ...v, logo: url }));
    } catch (e) { setErr(e.message); } finally { setUploading(false); }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_260px] gap-6">
      <div className="space-y-4">
        <div className="grid sm:grid-cols-[1fr_180px] gap-4">
          <Field title="School name"><input className={input} value={f.name} onChange={set('name')} placeholder="Lincoln High School" maxLength={120} /></Field>
          <Field title="Short name" hint="Shown where space is tight."><input className={input} value={f.shortName} onChange={set('shortName')} placeholder="LHS" maxLength={40} /></Field>
        </div>
        <Field title="About your program" hint="A sentence or two. It shows on your school's page.">
          <textarea className={`${input} min-h-[88px]`} value={f.description} onChange={set('description')} maxLength={1000}
            placeholder="We're a JROTC battalion of 150 cadets focused on service, leadership and drill." />
        </Field>
        <Field title="Address"><input className={input} value={f.address} onChange={set('address')} placeholder="123 Main St, Springfield, FL 32000" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field title="Contact email"><input className={input} type="email" value={f.contactEmail} onChange={set('contactEmail')} placeholder="jrotc@school.edu" /></Field>
          <Field title="Phone"><input className={input} type="tel" value={f.phone} onChange={set('phone')} placeholder="(954) 555-0100" /></Field>
        </div>
        <Field title="School website (optional)"><input className={input} value={f.website} onChange={set('website')} placeholder="https://" /></Field>
        {err && <p className="text-sm text-red-500">{err}</p>}
      </div>

      <div className="space-y-4">
        <Field title="Logo">
          <div className="flex items-center gap-3">
            {f.logo ? (
              <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex items-center justify-center overflow-hidden shrink-0">
                <img src={f.logo} alt="School logo preview" className="w-full h-full object-contain" />
              </div>
            ) : (
              <Avatar shape="unit" name={f.name} size={64} />
            )}
            <label className={`${ghost} border border-slate-200 dark:border-white/10 cursor-pointer`}>
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Upload
              <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={e => upload(e.target.files?.[0])} />
            </label>
          </div>
          <input className={`${input} mt-2`} value={f.logo} onChange={set('logo')} placeholder="or paste a link to the logo" />
        </Field>
        <Field title="Accent color" hint="Used on buttons and headings on your school's page.">
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map(c => (
              <button key={c} type="button" aria-label={c} onClick={() => setF({ ...f, accent: c })}
                className={`w-8 h-8 rounded-full border-2 ${f.accent.toLowerCase() === c.toLowerCase() ? 'border-[#C9A84C] scale-110' : 'border-transparent'} transition-transform`}
                style={{ background: c }} />
            ))}
            {/* Native color inputs draw a square swatch, so the input is hidden over a round swatch. */}
            {(() => {
              const custom = !ACCENTS.some(c => c.toLowerCase() === f.accent.toLowerCase());
              return (
                <label title="Pick any color"
                  className={`relative w-8 h-8 rounded-full border-2 cursor-pointer flex items-center justify-center transition-transform focus-within:ring-2 focus-within:ring-[#C9A84C]/60 ${custom ? 'border-[#C9A84C] scale-110' : 'border-transparent'}`}
                  style={{ background: custom ? f.accent : 'conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)' }}>
                  {!custom && <Pipette size={13} className="text-white drop-shadow" aria-hidden="true" />}
                  <input type="color" value={f.accent} onChange={set('accent')} aria-label="Pick any color"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                </label>
              );
            })()}
          </div>
        </Field>
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
          <div className="h-2" style={{ background: f.accent }} />
          <div className="p-3 flex items-center gap-2">
            {f.logo && <img src={f.logo} alt="" className="w-8 h-8 object-contain" />}
            <span className="font-bold text-slate-900 dark:text-white truncate" style={DISPLAY}>{f.shortName || f.name || 'Your school'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Companies and clubs ─────────────────────────────────────────────
export function Companies({ registerSave }) {
  const [names, setNames] = useState(null);
  const [add, setAdd] = useState('');
  useEffect(() => {
    getSetting('companies').then(v => setNames(Array.isArray(v?.names) && v.names.length ? v.names : DEFAULT_COMPANIES))
      .catch(() => setNames(DEFAULT_COMPANIES));
  }, []);
  useEffect(() => registerSave(async () => {
    if (!names) return;
    const clean = [...new Set(names.map(n => n.trim()).filter(Boolean))];
    if (!clean.length) throw new Error('Add at least one company.');
    if (clean.some(n => n.toLowerCase() === 'battalion')) throw new Error('"Battalion" is the HQ staff, not a company.');
    await setSetting('companies', { names: clean }, { merge: false });
  }), [names]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!names) return <div className={card}><RowsSkeleton rows={4} avatar={false} /></div>;
  const addOne = () => { if (add.trim()) { setNames([...names, add.trim()]); setAdd(''); } };
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div>
        <h3 className="font-bold text-slate-900 dark:text-white">Companies</h3>
        <p className="text-sm text-slate-500">The companies cadets sign up into. Battalion staff is separate and always there.</p>
      </div>
      <ul className="space-y-2">
        {names.map((n, i) => (
          <li key={i} className="flex items-center gap-2">
            <input className={input} value={n} onChange={e => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Company ${i + 1}`} />
            <button type="button" className={`${ghost} px-2.5`} aria-label={`Remove ${n}`} onClick={() => setNames(names.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className={input} value={add} onChange={e => setAdd(e.target.value)} placeholder="Add a company, e.g. Echo"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOne(); } }} />
        <button type="button" className={`${ghost} border border-slate-200 dark:border-white/10`} onClick={addOne}><Plus size={15} /> Add</button>
      </div>
    </div>
  );
}

export function Clubs({ orgs, adminSchool }) {
  const clubs = (orgs || []).filter(o => o.template !== 'jrotc');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');
  const run = async (key, fn) => {
    setBusy(key); setErr('');
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  const create = () => run('new', async () => {
    if (name.trim().length < 2) throw new Error('Enter the club\'s name.');
    must(await supabase.rpc('create_organization', { p_name: name.trim(), ...(adminSchool ? { p_school: adminSchool } : {}) }));
    setName('');
  });
  const rename = (o, v) => run(o.id, async () => {
    if (v.trim().length < 2 || v.trim() === o.name) return;
    must(await supabase.from('organizations').update({ name: v.trim() }).eq('id', o.id));
  });
  const setStatus = (o, status) => run(o.id, async () => {
    must(await supabase.from('organizations').update({ status }).eq('id', o.id));
  });

  return (
    <div className={`${card} p-4 space-y-3`}>
      <div>
        <h3 className="font-bold text-slate-900 dark:text-white">Clubs</h3>
        <p className="text-sm text-slate-500">Each club gets its own roles, members and features. Turning a club off hides it; you can turn it back on later.</p>
      </div>
      {clubs.length === 0 && <p className="text-sm text-slate-500 italic">No clubs yet.</p>}
      <ul className="space-y-2">
        {clubs.map(o => (
          <li key={o.id} className={`flex items-center gap-2 ${o.status === 'archived' ? 'opacity-60' : ''}`}>
            <input className={input} defaultValue={o.name} onBlur={e => rename(o, e.target.value)} aria-label={`${o.name} name`} disabled={o.status === 'archived'} />
            {o.status === 'archived' ? (
              <button type="button" className={`${ghost} whitespace-nowrap`} disabled={busy === o.id} onClick={() => setStatus(o, 'active')}><RotateCcw size={15} /> Turn on</button>
            ) : (
              <button type="button" className={`${ghost} whitespace-nowrap`} disabled={busy === o.id} onClick={() => setStatus(o, 'archived')}><Power size={15} /> Turn off</button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className={input} value={name} onChange={e => setName(e.target.value)} placeholder="Add a club, e.g. National Honor Society"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create(); } }} />
        <button type="button" className={`${ghost} border border-slate-200 dark:border-white/10 whitespace-nowrap`} disabled={busy === 'new'} onClick={create}>
          {busy === 'new' ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add club
        </button>
      </div>
      {err && <p className="text-sm text-red-500">{err}</p>}
    </div>
  );
}

// Organizations this setup covers: a JROTC unit's setup covers only the JROTC
// program (clubs are set up by the school's admin, outside it); a clubs-only
// school's setup covers its clubs.
const mine = (orgs, status) => (orgs || []).filter(o => o.status === 'active' && (
  status.jrotc_lead ? o.template === 'jrotc' : o.template !== 'jrotc' && status.school_admin));

function OrgPicker({ list, value, onChange }) {
  if (list.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mb-4" role="tablist">
      {list.map(o => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${value === o.id
            ? 'bg-[#0D1B2A] text-white dark:bg-white dark:text-[#0D1B2A]'
            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'}`}>
          {o.template === 'jrotc' ? 'JROTC program' : o.name}
        </button>
      ))}
    </div>
  );
}

// ── Roles ───────────────────────────────────────────────────────────
export function Roles({ orgs, status }) {
  const list = mine(orgs, status);
  const [orgId, setOrgId] = useState(null);
  const org = list.find(o => o.id === orgId) || list[0];
  if (!org) return <p className="text-sm text-slate-500">Add a club in the last step to set up its roles.</p>;
  return (
    <div>
      <OrgPicker list={list} value={org.id} onChange={setOrgId} />
      <RoleEditor key={org.id} org={org} />
    </div>
  );
}

// ── Features ────────────────────────────────────────────────────────
export function Features({ orgs, status }) {
  const list = mine(orgs, status);
  const [orgId, setOrgId] = useState(null);
  const [err, setErr] = useState('');
  const org = list.find(o => o.id === orgId) || list[0];
  if (!org) return <p className="text-sm text-slate-500">Nothing to set up here yet.</p>;
  const all = featuresFor(org.template);
  const on = org.modules || all.map(f => f.key);
  const flip = async (key, v) => {
    setErr('');
    const next = v ? [...new Set([...on, key])] : on.filter(k => k !== key);
    try { must(await supabase.from('organizations').update({ modules: all.map(f => f.key).filter(k => next.includes(k)) }).eq('id', org.id)); }
    catch (e) { setErr(e.message); }
  };
  return (
    <div>
      <OrgPicker list={list} value={org.id} onChange={setOrgId} />
      <div className={`${card} divide-y divide-slate-100 dark:divide-white/5`}>
        {all.map(f => (
          <label key={f.key} className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-slate-800 dark:text-slate-100">{f.label}</span>
              <span className="block text-xs text-slate-500">{f.help}</span>
            </span>
            <Toggle on={on.includes(f.key)} label={f.label} onChange={v => flip(f.key, v)} />
          </label>
        ))}
      </div>
      {err && <p className="mt-2 text-sm text-red-500">{err}</p>}
    </div>
  );
}

// ── How cadets join ─────────────────────────────────────────────────
// Cadets create their own account with the unit access code (only its
// SHA-256 is stored, as setting 'signupCode'; check_signup_code() compares
// it). Until a code is set no cadet can sign up, so the first setup asks for
// one. Changing it later lives in Personnel Hub, Accounts too.
const MIN_CODE_LENGTH = 6;
async function hashSignupCode(code) {
  const bytes = new TextEncoder().encode(code.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}
const signupLink = (slug) => platformUrl(`/admin/signup?unit=${encodeURIComponent(slug)}`);

export function JoinCode({ school, registerSave, onCodeSet, asAdmin, updatedBy = 'School setup' }) {
  const [hasCode, setHasCode] = useState(null);
  const [code, setCode] = useState('');
  const [savedCode, setSavedCode] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    getSetting('signupCode').then(v => setHasCode(!!v?.hash)).catch(() => setHasCode(false));
  }, []);
  useEffect(() => registerSave(async () => {
    const c = code.trim();
    if (!c) {
      if (hasCode || asAdmin) return false; // nothing typed; an admin can leave the code to the instructor
      throw new Error('Choose an access code so cadets can create their accounts.');
    }
    if (c.length < MIN_CODE_LENGTH) throw new Error(`Make the access code at least ${MIN_CODE_LENGTH} characters.`);
    await setSetting('signupCode', { hash: await hashSignupCode(c), updatedAt: new Date().toISOString(), updatedBy }, { merge: false });
    setHasCode(true); setSavedCode(c); setCode(''); onCodeSet?.();
    return true;
  }), [code, hasCode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (hasCode === null) return <div className={card}><RowsSkeleton rows={2} avatar={false} /></div>;
  const link = signupLink(school.slug);
  const copy = () => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); };
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className={`${card} p-4 space-y-3`}>
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white">Unit access code</h3>
          <p className="text-sm text-slate-500">
            {hasCode
              ? 'A code is set. Type a new one only if you want to change it; cadets who already joined aren\u2019t affected.'
              : 'Cadets enter this code when they create their account, so only your cadets can join. You approve each account after.'}
          </p>
        </div>
        {asAdmin && !hasCode && (
          <p className="text-sm text-amber-600 dark:text-amber-400">
            Optional for you. Leave it blank and the instructor picks one when they look over the setup.
            If you set it, tell them what it is: we only keep a scrambled copy.
          </p>
        )}
        <Field title={hasCode || asAdmin ? `${hasCode ? 'New access code' : 'Access code'} (optional)` : 'Access code'} hint={`At least ${MIN_CODE_LENGTH} characters. Write it down: we only keep a scrambled copy, so we can't show it again.`}>
          <input className={input} value={code} onChange={e => setCode(e.target.value)} autoComplete="off" spellCheck={false}
            placeholder="e.g. EAGLES-2027" maxLength={64} aria-label="Unit access code" />
        </Field>
        {savedCode && <p className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold">Saved. Your code is <b className="font-mono">{savedCode}</b></p>}
      </div>
      <div className={`${card} p-4 space-y-3`}>
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white">Share with your cadets</h3>
          <p className="text-sm text-slate-500">Send them this link and the code. They pick <b>Cadet</b>, fill in their details, then confirm their email.</p>
        </div>
        <div className="flex gap-2">
          <input className={`${input} font-mono text-xs`} value={link} readOnly aria-label="Cadet sign-up link" onFocus={e => e.target.select()} />
          <button type="button" className={`${ghost} border border-slate-200 dark:border-white/10 shrink-0`} onClick={copy}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="text-sm text-slate-500">New accounts wait for you under <b>Personnel Hub, Accounts</b>, where you approve them and can change the code later.</p>
      </div>
    </div>
  );
}
