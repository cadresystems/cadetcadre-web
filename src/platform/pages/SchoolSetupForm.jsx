import React, { useEffect, useState } from 'react';
import { Loader2, Check, Send, X, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { RESERVED_SLUGS } from '../../lib/site';
import { LEVELS, BRANCH_NAMES, canGoUnder, isTopLevel, levelLabel, rankOf } from '../networkLevels';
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


// The district a school typed, matched to a Regiment or District level of
// the same name (loosely), for its branch or all branches.
function matchLevel(levels, typed) {
  const norm = (v) => String(v || '').toLowerCase()
    .replace(/\b(school district|public schools|county|schools|district|regiment|of)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const t = norm(typed);
  if (!t) return '';
  return levels.find((n) => rankOf(n.level) === 1 && norm(n.name) === t)?.id || '';
}

// "Part of": the level right above the school (a regiment or district,
// usually), which can be made right here when it doesn't exist yet. Every
// level above that one sees the school too.
function PlacementFields({ branch, place, setPlace, places, onPlacesChanged }) {
  const [adding, setAdding] = useState(null); // { name, level, allBranches, parent } while adding one
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const jrotc = (places?.networks || []).filter((n) => n.kind === 'jrotc_command' && n.status === 'active');
  // Levels this school can sit under: its branch's, or ones for all branches.
  const options = jrotc.filter((n) => !n.branch || n.branch === branch)
    .sort((x, y) => rankOf(x.level) - rankOf(y.level) || x.name.localeCompare(y.name));
  const byId = Object.fromEntries((places?.networks || []).map((n) => [n.id, n]));
  const label = (n) => levelLabel(n, byId);
  const addBranch = adding && !adding.allBranches ? branch : null;
  const parents = adding ? jrotc.filter((n) => canGoUnder(adding.level, addBranch, n)) : [];
  // Brigades usually belong to one branch; the rest take every branch.
  const setLevel = (level) => setAdding((c) => ({ ...c, level, allBranches: level !== 'brigade', parent: '' }));

  const pick = (e) => {
    const v = e.target.value;
    if (v === '__new') { setAdding({ name: '', level: 'regiment', allBranches: true, parent: '' }); return; }
    setAdding(null);
    setPlace((p) => ({ ...p, network_id: v }));
  };
  const create = async () => {
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('create_network', {
      p_kind: 'jrotc_command', p_name: adding.name.trim(), p_branch: addBranch, p_parent: adding.parent || null, p_level: adding.level,
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await onPlacesChanged();
    setPlace((p) => ({ ...p, network_id: data }));
    setAdding(null);
  };

  return (
    <fieldset className="cc-place">
      <legend>Part of <small>(optional)</small></legend>
      <label className="cc-field">
        <span>Regiment, district or brigade</span>
        <span className="cc-input">
          <select value={adding ? '__new' : place.network_id} onChange={pick} disabled={!branch}>
            <option value="">None</option>
            {options.map((n) => <option key={n.id} value={n.id}>{label(n)}</option>)}
            <option value="__new">+ New…</option>
          </select>
        </span>
        {!branch && <small>Pick the program first.</small>}
      </label>
      {adding && (
        <div className="cc-place__new">
          <div className="cc-row2">
            <label className="cc-field">
              <span>Name</span>
              <span className="cc-input"><input autoFocus value={adding.name} maxLength={120}
                placeholder={{ district: 'Broward County District', brigade: '6th Brigade', national: 'U.S. Army Cadet Command', other: 'Florida JROTC Association' }[adding.level] || 'Broward County Regiment'}
                onChange={(e) => setAdding((c) => ({ ...c, name: e.target.value }))} /></span>
            </label>
            <label className="cc-field">
              <span>Level</span>
              <span className="cc-input">
                <select value={adding.level} onChange={(e) => setLevel(e.target.value)}>
                  {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </span>
            </label>
          </div>
          <div className="cc-row2">
            <label className="cc-field">
              <span>Branches</span>
              <span className="cc-input">
                <select value={adding.allBranches ? 'all' : 'one'}
                  onChange={(e) => setAdding((c) => ({ ...c, allBranches: e.target.value === 'all', parent: '' }))}>
                  <option value="all">All branches</option>
                  <option value="one">{BRANCH_NAMES[branch]} only</option>
                </select>
              </span>
            </label>
            {!isTopLevel(adding.level) && (
              <label className="cc-field">
                <span>Under <small>(optional)</small></span>
                <span className="cc-input">
                  <select value={adding.parent} onChange={(e) => setAdding((c) => ({ ...c, parent: e.target.value }))}>
                    <option value="">Nothing (top level)</option>
                    {parents.map((n) => <option key={n.id} value={n.id}>{label(n)}</option>)}
                  </select>
                </span>
              </label>
            )}
          </div>
          <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
            <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || adding.name.trim().length < 2} onClick={create}>
              {busy ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />} Add {LEVELS[adding.level].toLowerCase()}
            </button>
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => setAdding(null)}>Cancel</button>
          </div>
        </div>
      )}
      {error && <div className="cc-alert" role="alert">{error}</div>}
      <small className="cc-listitem__meta">
        It sees the school's totals (not names) right away, and so does every level above it. The school can share names or leave later from its own settings.
      </small>
    </fieldset>
  );
}

export default function SchoolSetupForm({ lead, onSetUp, onSendForm, onCancel, busy, places, onPlacesChanged }) {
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
  const [place, setPlace] = useState(() => ({
    district_id: lead?.district_id || '',
    network_id: lead?.network_id || matchLevel((places?.networks || []).filter((n) => n.kind === 'jrotc_command'
      && (!n.branch || n.branch === lead?.branch)), lead?.district_name),
  }));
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

  // A regiment or brigade of another branch is dropped if the program changes.
  const placement = () => {
    const n = (places?.networks || []).find((x) => x.id === place.network_id);
    return { district_id: place.district_id || null, network_id: n && (!n.branch || n.branch === f.branch) ? n.id : null };
  };
  const setUp = (e) => {
    e.preventDefault();
    setTried(true);
    if (missing || problem || available === false) return;
    onSetUp({ fields: fields(), slug: s, note: note.trim() || null, ...placement() });
  };
  const sendForm = () => {
    if (!EMAIL_RE.test(f.email.trim())) { setTried(true); return; }
    onSendForm({ fields: fields(), note: note.trim() || null, ...placement() });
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
      <PlacementFields branch={f.branch} place={place} setPlace={setPlace} places={places}
        onPlacesChanged={onPlacesChanged} />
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
