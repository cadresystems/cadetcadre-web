// src/pages/SchoolSetup.jsx
//
// The setup wizard a new school goes through before the rest of the portal
// opens (see SetupGate in src/platform/PortalGate.jsx):
//   1. School info   name, logo, color, description, contact details
//   2. Units         JROTC companies, or clubs for a school without JROTC
//   3. Roles         Discord-style roles and permissions per organization
//   4. Features      which portal features each organization uses
//   5. Cadets        the unit access code cadets sign up with, and the link
//                    to share with them
//   6. Done          opens the portal for everyone at the school
// Every step saves as it goes, so leaving and coming back picks up where they
// were. Instructors and school admins can come back later at /admin/setup.
// CadetCadre admins run it for a school at /admin/platform/setup?school=<id>;
// then the school's instructors land here once to look it over ("Set up by
// CadetCadre") and can still change anything. See
// 20261221041000_admin_runs_setup.sql.
// See docs/SCHOOL_SETUP.md.

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2, Users2, ShieldCheck, LayoutGrid, PartyPopper, Check, ChevronLeft, ChevronRight,
  Loader2, Plus, Trash2, Upload, RotateCcw, Power, KeyRound, Copy, Pipette,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getCurrentSchool, resetCurrentSchool, setSchoolOverride, getSetting, setSetting, live, must } from '../lib/db';
import { safeFileName, uploadToR2 } from '../utils/r2Upload';
import { featuresFor } from '../lib/permissions';
import { useSetupStatus } from '../lib/setup';
import RoleEditor, { Toggle } from '../components/RoleEditor';
import { Lockup } from '../platform/Brand';
import { platformUrl } from '../lib/site';
import { PageSkeleton, RowsSkeleton } from '../components/Skeleton';

const DISPLAY = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };
const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#1B6CA8] outline-none';
const label = 'block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';
const btn = 'inline-flex items-center justify-center gap-1.5 text-sm font-bold px-4 py-2.5 rounded-md transition-colors disabled:opacity-50';
const primary = `${btn} bg-[#1B6CA8] hover:bg-[#175d91] text-white`;
const ghost = `${btn} text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5`;

const STEPS = [
  { key: 'info', label: 'School', icon: Building2 },
  { key: 'units', label: 'Units', icon: Users2 },
  { key: 'roles', label: 'Roles', icon: ShieldCheck },
  { key: 'features', label: 'Features', icon: LayoutGrid },
  { key: 'join', label: 'Cadets', icon: KeyRound },
  { key: 'done', label: 'Done', icon: PartyPopper },
];
const DEFAULT_COMPANIES = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
const ACCENTS = ['#1B6CA8', '#0D1B2A', '#C9A84C', '#7A1F2B', '#1F6B3A', '#5B2A86', '#B8461B', '#2B2B2B'];
const stepKey = (sid) => `cc:setup-step:${sid}`;

function Field({ title, hint, children }) {
  return (
    <div>
      <label className={label}>{title}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

// Organizations at the school (JROTC program and clubs, archived too).
// schoolId: the school a CadetCadre admin is setting up (they can read every
// school's), else the user's own.
function useOrganizations(schoolId) {
  const [rows, setRows] = useState(null);
  useEffect(() => live(
    () => {
      let q = supabase.from('organizations').select('*');
      if (schoolId) q = q.eq('school_id', schoolId);
      return q.order('template', { ascending: false }).order('name');
    },
    ['organizations'],
    (data) => setRows(data || []),
    () => setRows([]),
  ), [schoolId]);
  return rows;
}

// ── Step 1: school info ─────────────────────────────────────────────────────
function SchoolInfo({ school, onSaved, registerSave, adminSchool }) {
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
            <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex items-center justify-center overflow-hidden shrink-0">
              {f.logo ? <img src={f.logo} alt="School logo preview" className="w-full h-full object-contain" /> : <Building2 className="text-slate-400" />}
            </div>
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

// ── Step 2: companies and clubs ─────────────────────────────────────────────
function Companies({ registerSave }) {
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

function Clubs({ orgs, adminSchool }) {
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

// ── Step 3: roles ───────────────────────────────────────────────────────────
function Roles({ orgs, status }) {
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

// ── Step 4: features ────────────────────────────────────────────────────────
function Features({ orgs, status }) {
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

// ── Step 5: how cadets join ─────────────────────────────────────────────────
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

function JoinCode({ school, registerSave, onCodeSet, asAdmin }) {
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
      if (hasCode || asAdmin) return; // an admin can leave the code to the instructor
      throw new Error('Choose an access code so cadets can create their accounts.');
    }
    if (c.length < MIN_CODE_LENGTH) throw new Error(`Make the access code at least ${MIN_CODE_LENGTH} characters.`);
    await setSetting('signupCode', { hash: await hashSignupCode(c), updatedAt: new Date().toISOString(), updatedBy: 'School setup' }, { merge: false });
    setHasCode(true); setSavedCode(c); setCode(''); onCodeSet?.();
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

// ── The wizard ──────────────────────────────────────────────────────────────
export default function SchoolSetup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Set only on /admin/platform/setup?school=<id> (CadetCadre admins).
  const adminSchool = params.get('school') || null;
  const [overrideReady, setOverrideReady] = useState(!adminSchool);
  useEffect(() => {
    if (!adminSchool) return undefined;
    setSchoolOverride(adminSchool);
    setOverrideReady(true);
    return () => setSchoolOverride(null);
  }, [adminSchool]);
  const { status, loading } = useSetupStatus(adminSchool);
  const orgs = useOrganizations(adminSchool);
  const [school, setSchool] = useState(null);
  const [step, setStep] = useState(0);
  const [saveFn, setSaveFn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { if (overrideReady) getCurrentSchool().then(setSchool); }, [overrideReady, adminSchool]);
  useEffect(() => {
    if (!school) return;
    const saved = Number(localStorage.getItem(stepKey(school.id)));
    if (saved > 0 && saved < STEPS.length) setStep(saved);
  }, [school]);
  useEffect(() => { if (school) localStorage.setItem(stepKey(school.id), String(step)); }, [school, step]);

  // Each step hands over a save function that runs on "Save and continue".
  const registerSave = useMemo(() => (fn) => { setSaveFn(() => fn); return () => setSaveFn(null); }, []);
  const go = (n) => { setErr(''); setSaveFn(null); setStep(n); window.scrollTo(0, 0); };

  const next = async () => {
    setBusy(true); setErr('');
    try {
      if (saveFn) await saveFn();
      if (step === STEPS.length - 1) {
        must(await supabase.rpc('complete_school_setup', asAdmin ? { p_school: adminSchool } : {}));
        localStorage.removeItem(stepKey(school.id));
        if (asAdmin) {
          setSchoolOverride(null);
          navigate('/admin/platform', { replace: true });
          return;
        }
        resetCurrentSchool();
        navigate('/admin/dashboard', { replace: true });
        window.location.reload();
        return;
      }
      go(step + 1);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (loading || !school || orgs === null) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080F18]">
        <div className="max-w-5xl mx-auto px-4 py-8"><PageSkeleton variant="detail" label="Loading school setup" /></div>
      </div>
    );
  }
  if (!status?.can_setup) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080F18] flex items-center justify-center p-6 text-center">
        <div><p className="text-slate-700 dark:text-slate-200">Only your school's instructors and school admins can change the school setup.</p>
          <Link to="/admin/my" className="mt-3 inline-block text-[#1B6CA8] font-semibold">Back to the portal</Link></div>
      </div>
    );
  }

  const done = status.complete;
  const asAdmin = !!status.as_admin;
  // Set up by CadetCadre and not yet looked over by the school.
  const toReview = status.by_cadetcadre && !asAdmin;
  const looksGood = async () => {
    setBusy(true); setErr('');
    try {
      if (saveFn) await saveFn();
      must(await supabase.rpc('complete_school_setup'));
      resetCurrentSchool();
      localStorage.removeItem(stepKey(school.id));
      navigate('/admin/dashboard', { replace: true });
      window.location.reload();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const cur = STEPS[step];
  // A JROTC unit's setup is about the unit only: clubs are set up separately
  // by the school's admin, so they don't appear here.
  const jrotc = !!status.jrotc_lead;
  const stepLabel = (s) => (jrotc && s.key === 'info' ? 'Unit' : jrotc && s.key === 'units' ? 'Companies' : !jrotc && s.key === 'units' ? 'Clubs' : s.label);
  const header = {
    info: [jrotc ? 'Tell us about your unit' : 'Tell us about your school', 'This is what cadets, parents and visitors see. You can change it any time.'],
    units: jrotc ? ['Companies', 'Set up the companies in your battalion.'] : ['Clubs', 'Add the clubs at your school.'],
    roles: ['Roles and permissions', 'These are the default roles. Keep them as they are, rename them, turn some off, or create your own. Pick a role to choose what it can do.'],
    features: ['Pick your features', 'Turn off anything you don\'t use. It disappears from the portal, and you can turn it back on later.'],
    join: ['How cadets join', status.jrotc_lead ? 'Cadets create their own accounts with your unit\'s access code, then you approve them.' : 'Club members join with each club\'s own code, set on the Clubs page.'],
    done: [done ? 'All set' : 'You\'re ready', done ? 'Your school is set up. Change anything here whenever you need to.'
      : status.as_admin ? 'Finish to open the school\'s portal. Its instructors look it over the first time they sign in.'
      : 'Finish setup to open the portal for everyone at your school.'],
  }[cur.key];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080F18] text-slate-900 dark:text-white">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#0D1B2A]/95 backdrop-blur border-b border-slate-200 dark:border-[#1F3247]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
          <Lockup size={24} wordSize={18} />
          <span className="hidden sm:block text-sm font-semibold text-slate-500 dark:text-[#8296AD]">{jrotc ? 'Unit setup' : 'School setup'}</span>
          {asAdmin && <span className="hidden sm:block text-sm font-semibold text-[#C9A84C]">for {school.name}</span>}
          {asAdmin
            ? <Link to="/admin/platform" className="ml-auto text-sm font-semibold text-[#1B6CA8]">Back to the platform console</Link>
            : done && !toReview && <Link to="/admin/dashboard" className="ml-auto text-sm font-semibold text-[#1B6CA8]">Back to the portal</Link>}
        </div>
        <ol className="max-w-5xl mx-auto px-4 pb-3 flex items-center gap-1 sm:gap-2" aria-label="Setup steps">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = i < step ? 'done' : i === step ? 'now' : 'todo';
            return (
              <React.Fragment key={s.key}>
                {i > 0 && <span className={`flex-1 h-px ${i <= step ? 'bg-[#1B6CA8]' : 'bg-slate-200 dark:bg-white/10'}`} />}
                <li>
                  <button type="button" onClick={() => (i < step || done) && go(i)} disabled={!(i < step || done)}
                    aria-current={state === 'now' ? 'step' : undefined}
                    className="flex items-center gap-1.5 disabled:cursor-default">
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black
                      ${state === 'done' ? 'bg-emerald-500 text-white' : state === 'now' ? 'bg-[#1B6CA8] text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-500'}`}>
                      {state === 'done' ? <Check size={14} /> : <Icon size={14} />}
                    </span>
                    <span className={`hidden md:inline text-xs font-bold uppercase tracking-wider ${state === 'now' ? 'text-[#C9A84C]' : 'text-slate-500'}`}>{stepLabel(s)}</span>
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8 pb-28">
        {asAdmin && (
          <div className={`${card} p-4 mb-6 border-[#C9A84C]/40`} role="note">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              You're setting up <b>{school.name}</b>{jrotc ? '\'s JROTC unit' : ''} for its instructors. Everything saves as you go. When you finish, their portal
              opens and they see this setup once, marked as done by CadetCadre, so they can look it over and change anything.
            </p>
          </div>
        )}
        {toReview && (
          <div className={`${card} p-4 mb-6 border-emerald-500/40`} role="note">
            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2"><Check size={16} className="text-emerald-500" /> Set up by CadetCadre</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              CadetCadre filled in your school's setup for you. Look over each step and change anything you like, or go straight to
              your portal. You can come back to this page any time.
            </p>
            <button type="button" className={`${primary} mt-3`} onClick={looksGood} disabled={busy}>
              Looks good, go to the portal <ChevronRight size={16} />
            </button>
          </div>
        )}
        <p className="text-xs font-bold uppercase tracking-wider text-[#C9A84C]">Step {step + 1} of {STEPS.length}</p>
        <h1 className="mt-1 text-[28px] leading-8 font-bold" style={DISPLAY}>{header[0]}</h1>
        <p className="mt-1 mb-6 text-slate-600 dark:text-slate-400 max-w-2xl">{header[1]}</p>

        {cur.key === 'info' && <SchoolInfo school={school} adminSchool={adminSchool} registerSave={registerSave} onSaved={() => getCurrentSchool().then(setSchool)} />}
        {cur.key === 'units' && (
          <div className="max-w-xl">
            {jrotc ? <Companies registerSave={registerSave} /> : <Clubs orgs={orgs} adminSchool={adminSchool} />}
          </div>
        )}
        {cur.key === 'roles' && <Roles orgs={orgs} status={status} />}
        {cur.key === 'features' && <Features orgs={orgs} status={status} />}
        {cur.key === 'join' && (status.jrotc_lead ? <JoinCode school={school} registerSave={registerSave} asAdmin={asAdmin} /> : (
          <div className={`${card} p-4 max-w-xl`}>
            <p className="text-sm text-slate-500">Each club sets its own join code on the <b>Clubs</b> page once the portal is open.</p>
          </div>
        ))}
        {cur.key === 'done' && (
          <div className={`${card} p-6 max-w-xl`}>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> School info saved</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> {status.jrotc_lead ? 'Companies' : 'Clubs'} set up</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Roles and permissions ready</li>
              <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Features picked</li>
              {status.jrotc_lead && <li className="flex gap-2"><Check size={16} className="text-emerald-500 shrink-0 mt-0.5" /> {asAdmin ? 'Cadet access code set, or left for the instructor' : 'Cadet access code set'}</li>}
            </ul>
            <p className="mt-4 text-sm text-slate-500">You can change all of this later from <b>School setup</b> and <b>Roles and permissions</b> in the sidebar.</p>
          </div>
        )}
      </main>

      {/* Action bar, pinned to the bottom of the screen on every step. Each
          button keeps one fixed size and place whatever the step: Back holds
          its slot even on step 1 (hidden, not removed), Continue has a fixed
          width with one icon slot (chevron, check, or the spinner while
          saving), and an error shows above the bar rather than beside the
          buttons, so nothing moves under the user's thumb. */}
      <footer className="fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-[#0D1B2A]/95 backdrop-blur border-t border-slate-200 dark:border-[#1F3247] pb-safe pl-safe pr-safe">
        {err && (
          <p role="alert" className="absolute bottom-full inset-x-0 mx-auto max-w-5xl px-4 pb-2">
            <span className="block rounded-md bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3 py-2 text-sm text-red-600 dark:text-red-300">{err}</span>
          </p>
        )}
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button type="button" className={`${ghost} w-28 ${step === 0 ? 'invisible' : ''}`} onClick={() => go(step - 1)}
            disabled={busy || step === 0} aria-hidden={step === 0 || undefined} tabIndex={step === 0 ? -1 : undefined}>
            <ChevronLeft size={16} /> Back
          </button>
          <button type="button" className={`${primary} w-48`} onClick={next} disabled={busy} aria-busy={busy || undefined}>
            {cur.key === 'done' ? (asAdmin ? (done ? 'Save and close' : 'Finish for them') : done ? 'Go to the portal' : 'Finish setup') : 'Save and continue'}
            {busy ? <Loader2 size={16} className="animate-spin shrink-0" aria-hidden />
              : cur.key === 'done' ? <Check size={16} className="shrink-0" aria-hidden /> : <ChevronRight size={16} className="shrink-0" aria-hidden />}
          </button>
        </div>
      </footer>
    </div>
  );
}
