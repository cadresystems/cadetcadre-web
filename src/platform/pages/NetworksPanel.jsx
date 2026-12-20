import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { LEVELS } from '../networkLevels';
import { US_STATES, US_TERRITORIES } from '../requestOptions';

// Platform console tab: create school districts, JROTC regiments, brigades
// and other levels, and national organizations, and add each network's first
// admin. Schools are placed under them from the school setup form (or join
// with a network's code). The network's admin does the rest from
// /admin/network. See docs/NETWORKS.md.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };

// What the admin is making: [kind, level].
const MAKE = {
  district: ['district', null, 'School district'],
  regiment: ['jrotc_command', 'regiment', 'JROTC regiment'],
  brigade: ['jrotc_command', 'brigade', 'JROTC brigade'],
  battalion: ['jrotc_command', 'battalion', 'JROTC battalion'],
  region: ['jrotc_command', 'region', 'JROTC region or area'],
  other: ['jrotc_command', 'other', 'Other JROTC level'],
  national: ['national_org', null, 'National or state organization'],
};
const PLACEHOLDER = {
  district: 'Broward County Public Schools', regiment: 'Broward County Regiment', brigade: '6th Brigade',
  battalion: '1st Battalion', region: 'Southeast Region', other: 'Cadet Command', national: 'National Honor Society',
};

export default function NetworksPanel({ onChange }) {
  const [rows, setRows] = useState(null);
  const [districts, setDistricts] = useState(null);
  const [form, setForm] = useState({ make: 'regiment', name: '', branch: 'army', parent: '', email: '', state: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const [kind, level] = MAKE[form.make];

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);
  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase.from('networks').select('id, kind, name, branch, level, parent_id, status, created_at').order('name'),
      supabase.from('districts').select('id, name, state').order('name'),
    ]).then(([n, d]) => {
      if (!alive) return;
      if (n.error || d.error) setMsg((n.error || d.error).message);
      setRows(n.data || []);
      setDistricts(d.data || []);
    });
    return () => { alive = false; };
  }, [tick]);

  const create = async () => {
    setBusy(true); setMsg('');
    if (kind === 'district') {
      const { error } = await supabase.rpc('create_district', { p_name: form.name.trim(), p_state: form.state || null });
      setBusy(false);
      if (error) { setMsg(error.message); return; }
      setMsg(`${form.name.trim()} added. Pick it under "Part of" when you set up a school.`);
      setForm(f => ({ ...f, name: '' }));
      load(); onChange?.();
      return;
    }
    const { data: id, error } = await supabase.rpc('create_network', {
      p_kind: kind, p_name: form.name.trim(),
      p_branch: kind === 'jrotc_command' ? form.branch : null,
      p_parent: form.parent || null,
      p_level: level,
    });
    if (error) { setMsg(error.message); setBusy(false); return; }
    if (form.email.trim()) {
      const r = await supabase.rpc('network_add_member', { p_network: id, p_email: form.email.trim(), p_role: 'network_admin' });
      if (r.error) setMsg(`Created, but the admin wasn't added: ${r.error.message}`);
    }
    setForm(f => ({ ...f, name: '', email: '' }));
    setBusy(false);
    load(); onChange?.();
  };

  const addAdmin = async (n) => {
    const email = window.prompt(`Email of an admin for ${n.name} (they need a CadetCadre account):`);
    if (!email) return;
    const { error } = await supabase.rpc('network_add_member', { p_network: n.id, p_email: email, p_role: 'network_admin' });
    setMsg(error ? error.message : `${email} is now an admin of ${n.name}.`);
  };

  const byId = Object.fromEntries((rows || []).map(n => [n.id, n]));
  const parents = (rows || []).filter(n => n.kind === kind && (kind !== 'jrotc_command' || n.branch === form.branch));
  const describe = (n) => (n.kind === 'jrotc_command'
    ? `${BRANCH[n.branch]} JROTC ${(LEVELS[n.level] || 'command').toLowerCase()}`
    : 'National organization');

  return (
    <div className="cc-list">
      <article className="cc-card">
        <h3 className="cc-h3">New district, regiment or brigade</h3>
        <p className="cc-listitem__meta" style={{ marginTop: 4 }}>
          Make it here, then place schools under it from the school setup form. A regiment can go under a brigade; the brigade then sees
          every school under the regiment. JROTC levels see their branch's units (totals only unless a school shares names). A national
          organization sees linked club chapters. A network's admin needs a CadetCadre account.
        </p>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 16 }}>
          <label className="cc-field"><span>What</span>
            <span className="cc-input"><select value={form.make} onChange={e => setForm(f => ({ ...f, make: e.target.value, parent: '' }))}>
              {Object.entries(MAKE).map(([k, [, , label]]) => <option key={k} value={k}>{label}</option>)}
            </select></span>
          </label>
          <label className="cc-field"><span>Name</span>
            <span className="cc-input"><input value={form.name} onChange={e => set('name', e.target.value)} placeholder={PLACEHOLDER[form.make]} /></span>
          </label>
          {kind === 'district' && (
            <label className="cc-field"><span>State</span>
              <span className="cc-input"><select value={form.state} onChange={e => set('state', e.target.value)}>
                <option value="">Choose a state</option>
                {[...US_STATES, ...US_TERRITORIES].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select></span>
            </label>
          )}
          {kind === 'jrotc_command' && (
            <label className="cc-field"><span>Branch</span>
              <span className="cc-input"><select value={form.branch} onChange={e => setForm(f => ({ ...f, branch: e.target.value, parent: '' }))}>
                {Object.entries(BRANCH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></span>
            </label>
          )}
          {kind !== 'district' && (
            <>
              <label className="cc-field"><span>Under <small>(optional)</small></span>
                <span className="cc-input"><select value={form.parent} onChange={e => set('parent', e.target.value)}>
                  <option value="">Nothing (top level)</option>
                  {parents.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select></span>
              </label>
              <label className="cc-field"><span>First admin's email <small>(optional)</small></span>
                <span className="cc-input"><input type="email" value={form.email} onChange={e => set('email', e.target.value)} /></span>
              </label>
            </>
          )}
        </div>
        <p style={{ marginTop: 16 }}>
          <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || form.name.trim().length < (kind === 'district' ? 3 : 2)} onClick={create}>
            Create {MAKE[form.make][2].replace(/^JROTC /, '').toLowerCase()}
          </button>
        </p>
        {msg && <p className="cc-listitem__meta" style={{ marginTop: 8 }}>{msg}</p>}
      </article>

      <h3 className="cc-h3" style={{ marginTop: 16 }}>Regiments, brigades and organizations</h3>
      {rows === null && <p className="cc-body">Loading…</p>}
      {rows && rows.length === 0 && <p className="cc-body">None yet.</p>}
      {(rows || []).map(n => (
        <article key={n.id} className="cc-card" style={{ padding: 16 }}>
          <div className="cc-req__head">
            <div>
              <h3 className="cc-h3" style={{ fontSize: 18 }}>{n.name}</h3>
              <p className="cc-listitem__meta">
                {describe(n)}
                {n.parent_id && byId[n.parent_id] ? ` · under ${byId[n.parent_id].name}` : ''}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => addAdmin(n)}>Add admin</button>
              <Link to="/admin/network" className="cc-btn cc-btn--ghost cc-btn--sm">Dashboard</Link>
            </div>
          </div>
        </article>
      ))}

      <h3 className="cc-h3" style={{ marginTop: 16 }}>School districts</h3>
      {districts && districts.length === 0 && <p className="cc-body">None yet.</p>}
      {(districts || []).map(d => (
        <article key={d.id} className="cc-card" style={{ padding: 16 }}>
          <h3 className="cc-h3" style={{ fontSize: 18 }}>{d.name}</h3>
          {d.state && <p className="cc-listitem__meta">{d.state}</p>}
        </article>
      ))}
    </div>
  );
}
