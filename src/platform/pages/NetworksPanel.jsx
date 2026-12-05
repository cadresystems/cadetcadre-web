import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

// Platform console tab: create brigades / regions and national organizations,
// and add each one's first admin. The network's admin does the rest from
// /admin/network. See docs/NETWORKS.md.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };

export default function NetworksPanel() {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({ kind: 'jrotc_command', name: '', branch: 'army', parent: '', email: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);
  useEffect(() => {
    let alive = true;
    supabase.from('networks').select('id, kind, name, branch, parent_id, status, created_at').order('name')
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setMsg(error.message);
        setRows(data || []);
      });
    return () => { alive = false; };
  }, [tick]);

  const create = async () => {
    setBusy(true); setMsg('');
    const { data: id, error } = await supabase.rpc('create_network', {
      p_kind: form.kind, p_name: form.name.trim(),
      p_branch: form.kind === 'jrotc_command' ? form.branch : null,
      p_parent: form.parent || null,
    });
    if (error) { setMsg(error.message); setBusy(false); return; }
    if (form.email.trim()) {
      const r = await supabase.rpc('network_add_member', { p_network: id, p_email: form.email.trim(), p_role: 'network_admin' });
      if (r.error) setMsg(`Created, but the admin wasn't added: ${r.error.message}`);
    }
    setForm(f => ({ ...f, name: '', email: '' }));
    setBusy(false);
    load();
  };

  const addAdmin = async (n) => {
    const email = window.prompt(`Email of an admin for ${n.name} (they need a Cadet Cadre account):`);
    if (!email) return;
    const { error } = await supabase.rpc('network_add_member', { p_network: n.id, p_email: email, p_role: 'network_admin' });
    setMsg(error ? error.message : `${email} is now an admin of ${n.name}.`);
  };

  const byId = Object.fromEntries((rows || []).map(n => [n.id, n]));

  return (
    <div className="cc-list">
      <article className="cc-card">
        <h3 className="cc-h3">New network</h3>
        <p className="cc-listitem__meta" style={{ marginTop: 4 }}>
          A JROTC brigade or region sees linked JROTC units of its branch. A national organization sees linked club chapters.
          The admin needs a Cadet Cadre account (invite them in Supabase Auth first if they have none).
        </p>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 16 }}>
          <label className="cc-field"><span>Kind</span>
            <span className="cc-input"><select value={form.kind} onChange={e => set('kind', e.target.value)}>
              <option value="jrotc_command">JROTC brigade or region</option>
              <option value="national_org">National or state organization</option>
            </select></span>
          </label>
          <label className="cc-field"><span>Name</span>
            <span className="cc-input"><input value={form.name} onChange={e => set('name', e.target.value)} placeholder={form.kind === 'jrotc_command' ? '6th Brigade' : 'National Honor Society'} /></span>
          </label>
          {form.kind === 'jrotc_command' && (
            <label className="cc-field"><span>Branch</span>
              <span className="cc-input"><select value={form.branch} onChange={e => set('branch', e.target.value)}>
                {Object.entries(BRANCH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></span>
            </label>
          )}
          <label className="cc-field"><span>Under <small>(optional)</small></span>
            <span className="cc-input"><select value={form.parent} onChange={e => set('parent', e.target.value)}>
              <option value="">Nothing (top level)</option>
              {(rows || []).filter(n => n.kind === form.kind).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select></span>
          </label>
          <label className="cc-field"><span>First admin's email <small>(optional)</small></span>
            <span className="cc-input"><input type="email" value={form.email} onChange={e => set('email', e.target.value)} /></span>
          </label>
        </div>
        <p style={{ marginTop: 16 }}>
          <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || form.name.trim().length < 2} onClick={create}>Create network</button>
        </p>
        {msg && <p className="cc-listitem__meta" style={{ marginTop: 8 }}>{msg}</p>}
      </article>

      {rows === null && <p className="cc-body">Loading…</p>}
      {rows && rows.length === 0 && <p className="cc-body">No networks yet.</p>}
      {(rows || []).map(n => (
        <article key={n.id} className="cc-card" style={{ padding: 16 }}>
          <div className="cc-req__head">
            <div>
              <h3 className="cc-h3" style={{ fontSize: 18 }}>{n.name}</h3>
              <p className="cc-listitem__meta">
                {n.kind === 'jrotc_command' ? `${BRANCH[n.branch]} JROTC command` : 'National organization'}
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
    </div>
  );
}
