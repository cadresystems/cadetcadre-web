import React, { useEffect, useState } from 'react';
import { Loader2, Check, Send, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { RESERVED_SLUGS } from '../../lib/site';
import { US_STATES, US_TERRITORIES, OVERSEAS, toStateCode, roleOptions } from '../requestOptions';

// One form for every way an admin sets up a school (/admin/platform):
//   - "New school": a school that never sent a request. Starts empty.
//   - "Set up school" on a request: starts with everything the school typed.
// Either way the admin can change any answer, picks the school's address and
// then either sets the school up now (login + school + "set up your account"
// email) or sends the school the request form, filled in, to check and send.

const PROGRAMS = [
  { value: 'army', label: 'Army JROTC' },
  { value: 'air_force', label: 'Air Force JROTC' },
  { value: 'navy', label: 'Navy JROTC' },
  { value: 'marine_corps', label: 'Marine Corps JROTC' },
];
const SIZES = [
  { value: '', label: 'Not sure' },
  { value: 'under_50', label: 'Under 50' },
  { value: '50_100', label: '50 to 100' },
  { value: '100_200', label: '100 to 200' },
  { value: '200_plus', label: 'More than 200' },
];
const FIELDS = ['branch', 'school_name', 'city', 'state', 'district_name', 'cadet_range',
  'first_name', 'last_name', 'title', 'email', 'phone', 'message'];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function suggestSlug(name) {
  return String(name || '').toLowerCase()
    .replace(/\b(high school|senior high|school|jrotc|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, 40);
}

function slugProblem(slug) {
  if (!slug) return 'Pick an address.';
  if (!SLUG_RE.test(slug) || /--/.test(slug) || slug.endsWith('-')) return 'Use 2 to 63 lowercase letters, numbers or single dashes.';
  if (RESERVED_SLUGS.includes(slug)) return 'That address is reserved.';
  return null;
}

// What must be filled in to set the school up now (the Worker checks again).
function setupProblem(f) {
  if (!f.branch) return 'Pick the program.';
  if (f.school_name.trim().length < 3) return 'Enter the school\'s full name.';
  if (!f.first_name.trim() || !f.last_name.trim()) return 'Enter the contact\'s first and last name.';
  if (!EMAIL_RE.test(f.email.trim())) return 'Enter the contact\'s email.';
  return '';
}

export default function SchoolSetupForm({ lead, onSetUp, onSendForm, onCancel, busy }) {
  const [f, setF] = useState(() => {
    const v = Object.fromEntries(FIELDS.map((k) => [k, lead?.[k] ?? '']));
    v.state = toStateCode(v.state) || '';
    return v;
  });
  const [slug, setSlug] = useState(() => suggestSlug(lead?.school_name));
  const [slugEdited, setSlugEdited] = useState(false);
  const [available, setAvailable] = useState(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const s = slug.trim().toLowerCase();
  const problem = slugProblem(s);
  const missing = setupProblem(f);

  useEffect(() => {
    if (problem) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('school_slug_available', { p_slug: s });
      if (live) setAvailable(error ? null : !!data);
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [s, problem]);

  const set = (k) => (e) => {
    const v = e.target.value;
    setF((p) => ({ ...p, [k]: v }));
    // The address follows the school's name until the admin types their own.
    if (k === 'school_name' && !slugEdited) { setSlug(suggestSlug(v)); setAvailable(null); }
  };
  const fields = () => Object.fromEntries(FIELDS.map((k) => [k, k === 'branch' || k === 'cadet_range' ? f[k] : f[k].trim()])
    .filter(([k, v]) => v !== '' || (lead && k !== 'branch')));

  const setUp = (e) => {
    e.preventDefault();
    setTried(true);
    if (missing || problem || available === false) return;
    onSetUp({ fields: fields(), slug: s, note: note.trim() || null });
  };
  const sendForm = () => {
    if (!EMAIL_RE.test(f.email.trim())) { setTried(true); return; }
    onSendForm({ fields: fields(), note: note.trim() || null });
  };

  const roles = roleOptions(f.branch);
  const listId = `roles-${lead?.id || 'new'}`;
  return (
    <form className="cc-req__actions cc-form" onSubmit={setUp} noValidate>
      <p className="cc-body" style={{ margin: 0 }}>
        {lead
          ? 'Everything the school sent is filled in. Change anything you agreed on, pick the address, then set it up.'
          : 'For a school that didn\'t send a request. Fill in what you know; only the program, school, name and email are needed to set it up.'}
      </p>
      <div className="cc-row2">
        <label className="cc-field">
          <span>Program</span>
          <span className="cc-input">
            <select value={f.branch} onChange={set('branch')} required>
              <option value="" disabled>Choose a program</option>
              {PROGRAMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </span>
        </label>
        <label className="cc-field">
          <span>About how many cadets</span>
          <span className="cc-input">
            <select value={f.cadet_range} onChange={set('cadet_range')}>
              {SIZES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </span>
        </label>
      </div>
      <label className="cc-field">
        <span>School name</span>
        <span className="cc-input"><input value={f.school_name} onChange={set('school_name')} maxLength={120} placeholder="Lincoln High School" /></span>
      </label>
      <div className="cc-row2">
        <label className="cc-field">
          <span>City</span>
          <span className="cc-input"><input value={f.city} onChange={set('city')} maxLength={80} /></span>
        </label>
        <label className="cc-field">
          <span>State</span>
          <span className="cc-input">
            <select value={f.state} onChange={set('state')}>
              <option value="">Choose a state</option>
              {US_STATES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              <optgroup label="U.S. territories">
                {US_TERRITORIES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </optgroup>
              <optgroup label="Overseas">
                {OVERSEAS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </optgroup>
            </select>
          </span>
        </label>
      </div>
      <label className="cc-field">
        <span>School district <small>(optional)</small></span>
        <span className="cc-input"><input value={f.district_name} onChange={set('district_name')} maxLength={120} /></span>
      </label>
      <div className="cc-row2">
        <label className="cc-field">
          <span>Contact first name</span>
          <span className="cc-input"><input value={f.first_name} onChange={set('first_name')} maxLength={60} /></span>
        </label>
        <label className="cc-field">
          <span>Contact last name</span>
          <span className="cc-input"><input value={f.last_name} onChange={set('last_name')} maxLength={60} /></span>
        </label>
      </div>
      <label className="cc-field">
        <span>Role</span>
        <span className="cc-input"><input value={f.title} onChange={set('title')} maxLength={80} list={listId} placeholder="Senior Army Instructor (SAI)" /></span>
        <datalist id={listId}>{roles.map((r) => <option key={r} value={r} />)}</datalist>
      </label>
      <div className="cc-row2">
        <label className="cc-field">
          <span>Contact email</span>
          <span className="cc-input"><input type="email" value={f.email} onChange={set('email')} maxLength={254} placeholder="sai@school.edu" /></span>
          <small>Their login, and where the invite goes.</small>
        </label>
        <label className="cc-field">
          <span>Phone <small>(optional)</small></span>
          <span className="cc-input"><input type="tel" value={f.phone} onChange={set('phone')} maxLength={40} /></span>
        </label>
      </div>
      <label className="cc-field">
        <span>Their notes <small>(optional)</small></span>
        <span className="cc-input"><textarea value={f.message} onChange={set('message')} maxLength={2000} rows={2} /></span>
      </label>
      <label className="cc-field">
        <span>School address</span>
        <span className="cc-input">
          <input value={slug} maxLength={63} autoCapitalize="none" spellCheck={false}
            onChange={(e) => { setSlug(e.target.value); setSlugEdited(true); setAvailable(null); }} />
          <span className="cc-input__suffix">.cadetcadre.com</span>
        </span>
        {problem && <small className="cc-hint cc-hint--bad">{problem}</small>}
        {!problem && available === true && <small className="cc-hint cc-hint--ok">{s}.cadetcadre.com is available.</small>}
        {!problem && available === false && <small className="cc-hint cc-hint--bad">{s}.cadetcadre.com is taken.</small>}
      </label>
      <label className="cc-field">
        <span>Note <small>(optional, for your records)</small></span>
        <span className="cc-input"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Agreed on the Unit plan by phone" /></span>
      </label>
      {tried && missing && <div className="cc-alert" role="alert">{missing}</div>}
      <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
        <button type="submit" className="cc-btn cc-btn--primary" disabled={busy || available === false}>
          {busy ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Set up school and email invite
        </button>
        <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={sendForm}
          title="Email them the request form with all of this filled in, to check and send">
          <Send size={16} /> Let them check it instead
        </button>
        {onCancel && (
          <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={onCancel}>
            <X size={16} /> Cancel
          </button>
        )}
      </div>
    </form>
  );
}
