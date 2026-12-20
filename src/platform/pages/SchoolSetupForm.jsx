import React, { useEffect, useState } from 'react';
import { Loader2, Check, Send, X, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { RESERVED_SLUGS } from '../../lib/site';
import { LEVELS } from '../networkLevels';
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


// The district a school typed, matched to one we have (same name, loosely).
function matchDistrict(districts, typed, state) {
  const norm = (v) => String(v || '').toLowerCase().replace(/\b(school district|public schools|county|schools|district|of)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const t = norm(typed);
  if (!t) return '';
  const hits = districts.filter((d) => norm(d.name) === t);
  return (hits.find((d) => !state || !d.state || d.state === state) || hits[0])?.id || '';
}

// "Part of": the school's district and the regiment or brigade above it.
// Either can be made right here when it doesn't exist yet.
function PlacementFields({ branch, place, setPlace, places, onPlacesChanged, typedDistrict, state }) {
  const [newDistrict, setNewDistrict] = useState(null); // { name, state } while adding one
  const [newCommand, setNewCommand] = useState(null); // { name, level, parent }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const districts = places?.districts || [];
  const commands = (places?.networks || []).filter((n) => n.kind === 'jrotc_command' && n.status === 'active' && n.branch === branch);
  const byId = Object.fromEntries((places?.networks || []).map((n) => [n.id, n]));
  const commandLabel = (n) => {
    const parent = n.parent_id && byId[n.parent_id];
    return `${n.name} (${LEVELS[n.level] || 'Command'}${parent ? `, under ${parent.name}` : ''})`;
  };

  const pickDistrict = (e) => {
    const v = e.target.value;
    if (v === '__new') { setNewDistrict({ name: typedDistrict || '', state: state || '' }); return; }
    setNewDistrict(null);
    setPlace((p) => ({ ...p, district_id: v }));
  };
  const pickCommand = (e) => {
    const v = e.target.value;
    if (v === '__new') { setNewCommand({ name: '', level: 'regiment', parent: '' }); return; }
    setNewCommand(null);
    setPlace((p) => ({ ...p, network_id: v }));
  };

  const createDistrict = async () => {
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('create_district', { p_name: newDistrict.name.trim(), p_state: newDistrict.state || null });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await onPlacesChanged();
    setPlace((p) => ({ ...p, district_id: data }));
    setNewDistrict(null);
  };
  const createCommand = async () => {
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('create_network', {
      p_kind: 'jrotc_command', p_name: newCommand.name.trim(), p_branch: branch, p_parent: newCommand.parent || null, p_level: newCommand.level,
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await onPlacesChanged();
    setPlace((p) => ({ ...p, network_id: data }));
    setNewCommand(null);
  };

  return (
    <fieldset className="cc-place">
      <legend>Part of <small>(optional)</small></legend>
      <div className="cc-row2">
        <label className="cc-field">
          <span>School district</span>
          <span className="cc-input">
            <select value={newDistrict ? '__new' : place.district_id} onChange={pickDistrict}>
              <option value="">None</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name}{d.state ? `, ${d.state}` : ''}</option>)}
              <option value="__new">+ New district…</option>
            </select>
          </span>
        </label>
        <label className="cc-field">
          <span>Regiment or brigade</span>
          <span className="cc-input">
            <select value={newCommand ? '__new' : place.network_id} onChange={pickCommand} disabled={!branch}>
              <option value="">None</option>
              {commands.map((n) => <option key={n.id} value={n.id}>{commandLabel(n)}</option>)}
              <option value="__new">+ New regiment or brigade…</option>
            </select>
          </span>
          {!branch && <small>Pick the program first.</small>}
        </label>
      </div>
      {newDistrict && (
        <div className="cc-place__new">
          <div className="cc-row2">
            <label className="cc-field">
              <span>New district's name</span>
              <span className="cc-input"><input autoFocus value={newDistrict.name} maxLength={120} placeholder="Broward County Public Schools"
                onChange={(e) => setNewDistrict((d) => ({ ...d, name: e.target.value }))} /></span>
            </label>
            <label className="cc-field">
              <span>State</span>
              <span className="cc-input">
                <select value={newDistrict.state} onChange={(e) => setNewDistrict((d) => ({ ...d, state: e.target.value }))}>
                  <option value="">Choose a state</option>
                  {US_STATES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  {US_TERRITORIES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </span>
            </label>
          </div>
          <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
            <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || newDistrict.name.trim().length < 3} onClick={createDistrict}>
              {busy ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />} Add district
            </button>
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => setNewDistrict(null)}>Cancel</button>
          </div>
        </div>
      )}
      {newCommand && (
        <div className="cc-place__new">
          <div className="cc-row2">
            <label className="cc-field">
              <span>Name</span>
              <span className="cc-input"><input autoFocus value={newCommand.name} maxLength={120}
                placeholder={newCommand.level === 'brigade' ? '6th Brigade' : 'Broward County Regiment'}
                onChange={(e) => setNewCommand((c) => ({ ...c, name: e.target.value }))} /></span>
            </label>
            <label className="cc-field">
              <span>It's a</span>
              <span className="cc-input">
                <select value={newCommand.level} onChange={(e) => setNewCommand((c) => ({ ...c, level: e.target.value }))}>
                  {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </span>
            </label>
          </div>
          <label className="cc-field">
            <span>Under <small>(optional)</small></span>
            <span className="cc-input">
              <select value={newCommand.parent} onChange={(e) => setNewCommand((c) => ({ ...c, parent: e.target.value }))}>
                <option value="">Nothing (top level)</option>
                {commands.map((n) => <option key={n.id} value={n.id}>{commandLabel(n)}</option>)}
              </select>
            </span>
          </label>
          <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
            <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || newCommand.name.trim().length < 2} onClick={createCommand}>
              {busy ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />} Add {LEVELS[newCommand.level].toLowerCase()}
            </button>
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => setNewCommand(null)}>Cancel</button>
          </div>
        </div>
      )}
      {error && <div className="cc-alert" role="alert">{error}</div>}
      <small className="cc-listitem__meta">
        The regiment or brigade sees the school's totals (not names) right away, and anything above it, like the brigade over a regiment, does too. The school can share names or leave later from its own settings.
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
    district_id: lead?.district_id || matchDistrict(places?.districts || [], lead?.district_name, toStateCode(lead?.state)),
    network_id: lead?.network_id || '',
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
    return { district_id: place.district_id || null, network_id: n && n.branch === f.branch ? n.id : null };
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
        onPlacesChanged={onPlacesChanged} typedDistrict={f.district_name} state={f.state} />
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
