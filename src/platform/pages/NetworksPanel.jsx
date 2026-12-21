import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useUndoableDelete } from '../../contexts/UndoContext';
import { LEVELS, BRANCH_NAMES, canGoUnder, isTopLevel, levelLabel } from '../networkLevels';

// Platform console tab: the levels above schools, lowest to highest
// Regiment / District -> Brigade -> National Organization, plus Other.
// Schools are placed under them from the school setup form, or join with a
// network's code. The network's admin does the rest from /admin/network.
// See docs/NETWORKS.md and 20261220200000_network_levels.sql.

// What the admin can make, lowest to highest, Other last: [level, default branch].
const MAKE = {
  regiment: ['regiment', ''],
  district: ['district', ''],
  brigade: ['brigade', 'army'],
  national: ['national', ''],
  other: ['other', ''],
};
const PLACEHOLDER = {
  regiment: 'Broward County Regiment', district: 'Broward County District', brigade: '6th Brigade',
  national: 'U.S. Army Cadet Command', other: 'Florida JROTC Association',
};

export default function NetworksPanel({ onChange }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({ make: 'regiment', name: '', branch: '', parent: '', email: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const [level] = MAKE[form.make];
  const nets = useUndoableDelete('networks');

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);
  useEffect(() => {
    let alive = true;
    supabase.from('networks').select('id, kind, name, branch, level, parent_id, status, created_at').order('name')
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setMsg(error.message);
        setRows(data || []);
      });
    return () => { alive = false; };
  }, [tick]);
  const changed = () => { load(); onChange?.(); };

  const choose = (make) => setForm(f => ({ ...f, make, branch: MAKE[make][1], parent: '' }));

  const create = async () => {
    setBusy(true); setMsg('');
    const { data: id, error } = await supabase.rpc('create_network', {
      p_kind: 'jrotc_command', p_name: form.name.trim(), p_branch: form.branch || null,
      p_parent: form.parent || null, p_level: level,
    });
    if (error) { setMsg(error.message); setBusy(false); return; }
    if (form.email.trim()) {
      const r = await supabase.rpc('network_add_member', { p_network: id, p_email: form.email.trim(), p_role: 'network_admin' });
      if (r.error) setMsg(`Created, but the commander wasn't added: ${r.error.message}`);
    }
    if (!form.email.trim()) setMsg(`${form.name.trim()} added. Pick it under "Part of" when you set up a school.`);
    setForm(f => ({ ...f, name: '', email: '' }));
    setBusy(false);
    changed();
  };

  // Add an admin right on the card: { id, email, msg, busy }.
  const [adding, setAdding] = useState(null);
  const addAdmin = async (n) => {
    const email = adding.email.trim();
    setAdding(a => ({ ...a, busy: true, msg: '' }));
    const { error } = await supabase.rpc('network_add_member', { p_network: n.id, p_email: email, p_role: 'network_admin' });
    setAdding(a => (error
      ? { ...a, busy: false, msg: error.message }
      : { id: n.id, email: '', busy: false, msg: `${email} is now a commander of ${n.name}.`, ok: true }));
  };

  const move = async (n, parent) => {
    setMsg('');
    const { error } = await supabase.rpc('set_network_parent', { p_network: n.id, p_parent: parent || null });
    if (error) setMsg(error.message);
    changed();
  };

  const removeNetwork = (n) => nets.removeLater(n, {
    message: `${n.name} deleted`,
    commit: async () => {
      const { error } = await supabase.rpc('delete_network', { p_network: n.id });
      if (error) throw error;
      changed();
    },
    onError: (e) => setMsg(e.message),
  });
  const all = rows || [];
  const byId = Object.fromEntries(all.map(n => [n.id, n]));
  const hasChildren = new Set(all.map(n => n.parent_id).filter(Boolean));
  const parentsFor = (n) => all.filter(p => p.id !== n.id && (n.kind === 'jrotc_command'
    ? canGoUnder(n.level, n.branch, p)
    : p.kind === 'national_org'));
  const parents = all.filter(p => canGoUnder(level, form.branch, p));
  const describe = (n) => (n.kind === 'jrotc_command'
    ? `${LEVELS[n.level] || 'Level'} · ${n.branch ? `${BRANCH_NAMES[n.branch]} only` : 'all branches'}`
    : 'Club organization');
  // Top to bottom: each network, then the ones under it.
  const tree = [];
  const walk = (parentId, depth) => nets.visible(all.filter(n => (n.parent_id || null) === parentId))
    .forEach(n => { tree.push({ n, depth }); walk(n.id, depth + 1); });
  walk(null, 0);
  // Anything whose parent is gone still shows.
  const shown = new Set(tree.map(t => t.n.id));
  nets.visible(all).filter(n => !shown.has(n.id)).forEach(n => tree.push({ n, depth: 0 }));

  return (
    <div className="cc-list">
      <article className="cc-card">
        <h3 className="cc-h3">New regiment, district or brigade</h3>
        <p className="cc-listitem__meta" style={{ marginTop: 4 }}>
          Lowest to highest: Regiment or District, then Brigade, then National Organization. Each sees the totals of every school
          under it. Other is a catch-all for anything that doesn't fit. Leave Branches on "All branches" unless it's one service's.
        </p>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 16 }}>
          <label className="cc-field"><span>Level</span>
            <span className="cc-input"><select value={form.make} onChange={e => choose(e.target.value)}>
              {Object.keys(MAKE).map(k => <option key={k} value={k}>{LEVELS[k]}</option>)}
            </select></span>
          </label>
          <label className="cc-field"><span>Name</span>
            <span className="cc-input"><input value={form.name} onChange={e => set('name', e.target.value)} placeholder={PLACEHOLDER[form.make]} /></span>
          </label>
          <label className="cc-field"><span>Branches</span>
            <span className="cc-input"><select value={form.branch} onChange={e => setForm(f => ({ ...f, branch: e.target.value, parent: '' }))}>
              <option value="">All branches</option>
              {Object.entries(BRANCH_NAMES).map(([k, v]) => <option key={k} value={k}>{v} only</option>)}
            </select></span>
          </label>
          {!isTopLevel(level) && (
            <label className="cc-field"><span>Under <small>(optional)</small></span>
              <span className="cc-input"><select value={form.parent} onChange={e => set('parent', e.target.value)}>
                <option value="">Nothing (top level)</option>
                {parents.map(n => <option key={n.id} value={n.id}>{levelLabel(n, byId)}</option>)}
              </select></span>
            </label>
          )}
          <label className="cc-field"><span>Commander's email <small>(optional)</small></span>
            <span className="cc-input"><input type="email" value={form.email} onChange={e => set('email', e.target.value)} /></span>
          </label>
        </div>
        <p style={{ marginTop: 16 }}>
          <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={busy || form.name.trim().length < 2} onClick={create}>
            Create {LEVELS[level].toLowerCase()}
          </button>
        </p>
        {msg && <p className="cc-listitem__meta" style={{ marginTop: 8 }} role="status">{msg}</p>}
      </article>

      <h3 className="cc-h3" style={{ marginTop: 16 }}>Top to bottom</h3>
      {rows === null && <p className="cc-body">Loading…</p>}
      {rows && tree.length === 0 && <p className="cc-body">None yet.</p>}
      {tree.map(({ n, depth }) => {
        const options = parentsFor(n);
        return (
          <article key={n.id} className="cc-card" style={{ padding: 16, marginLeft: Math.min(depth, 3) * 24 }}>
            <div className="cc-req__head">
              <div style={{ minWidth: 0 }}>
                <h3 className="cc-h3" style={{ fontSize: 18 }}>{n.name}</h3>
                <p className="cc-listitem__meta">{describe(n)}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" aria-expanded={adding?.id === n.id}
                  onClick={() => setAdding(a => (a?.id === n.id ? null : { id: n.id, email: '', msg: '' }))}>Add commander</button>
                <Link to={`/admin/network?n=${n.id}`} className="cc-btn cc-btn--ghost cc-btn--sm">Dashboard</Link>
                {!hasChildren.has(n.id) && (
                  <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" aria-label={`Delete ${n.name}`} onClick={() => removeNetwork(n)}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
            {!isTopLevel(n.level) && (
              <label className="cc-field" style={{ marginTop: 12, maxWidth: 420 }}>
                <span>Under</span>
                <span className="cc-input"><select value={n.parent_id || ''} onChange={e => move(n, e.target.value)}>
                  <option value="">Nothing (top level)</option>
                  {options.map(p => <option key={p.id} value={p.id}>{levelLabel(p, byId)}</option>)}
                </select></span>
              </label>
            )}
            {adding?.id === n.id && (
              <form className="cc-addadmin" onSubmit={(e) => { e.preventDefault(); addAdmin(n); }}>
                <label className="cc-field">
                  <span>Commander's email <small>(they need a CadetCadre account)</small></span>
                  <span className="cc-input">
                    <input type="email" autoFocus value={adding.email} placeholder="name@example.org"
                      onChange={e => setAdding(a => ({ ...a, email: e.target.value, msg: '' }))} />
                  </span>
                </label>
                <button type="submit" className="cc-btn cc-btn--primary cc-btn--sm" disabled={adding.busy || !adding.email.includes('@')}>Add</button>
                <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => setAdding(null)}>{adding.ok ? 'Done' : 'Cancel'}</button>
                {adding.msg && <p className="cc-listitem__meta" role="status" style={{ gridColumn: '1 / -1', margin: 0 }}>{adding.msg}</p>}
              </form>
            )}
          </article>
        );
      })}

    </div>
  );
}
