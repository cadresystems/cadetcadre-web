// src/pages/UnitSettings.jsx
//
// Settings of the school's JROTC unit (its organizations row): name,
// description, yearly service-hour goal, and the link to the unit's brigade
// or region. These used to live on the Clubs page, which left CadetCadre when
// clubs moved to their own product (ClubCadre). Membership follows each
// cadet's role and is managed on the Personnel Hub. See docs/ORGANIZATIONS.md.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { useConfirm } from '../contexts/ConfirmContext';
import { useActiveOrg } from '../contexts/OrgContext';
import { hoursRules, canManageUnit } from '../lib/orgs';
import { hasPermission } from '../lib/permissions';
import AdminPageHeader from '../components/AdminPageHeader';
import { ListSkeleton } from '../components/Skeleton';
import { Settings } from 'lucide-react';

const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-yellow-500 outline-none';
const btn = 'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50';

export default function UnitSettings() {
  const { activeOrg: unit, loading } = useActiveOrg();
  const canEdit = hasPermission(unit?.perms, 'manage_settings');
  const canLink = (unit?.level || 0) >= 95;

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-4xl">
      <AdminPageHeader title="Unit settings" icon={Settings} />
      {loading && !unit ? (
        <ListSkeleton rows={3} avatar={false} />
      ) : !canManageUnit(unit) ? (
        <p className="text-sm text-slate-500">Your role can't change the unit's settings.</p>
      ) : (
        <div className={`${card} p-4 space-y-4`}>
          <p className="text-sm text-slate-500">Cadets join the unit with its access code, and their role decides what they see. Manage people on the <Link className="underline" to="/admin/personnel">Personnel Hub</Link>.</p>
          {canEdit && <OrgSettings key={unit.id} org={unit} />}
          {canLink && <OrgNetworks org={unit} />}
        </div>
      )}
      <MyNetworksLink />
    </div>
  );
}

function OrgSettings({ org }) {
  const rules = hoursRules(org);
  const [form, setForm] = useState({
    name: org.name, description: org.description || '',
    required: rules.required ?? '',
  });
  const [saved, setSaved] = useState('');
  const save = async () => {
    setSaved('');
    try {
      const settings = { ...(org.settings || {}) };
      settings.service_hours = { ...(settings.service_hours || {}) };
      if (form.required === '' || form.required === null) delete settings.service_hours.required;
      else settings.service_hours.required = Number(form.required);
      must(await supabase.from('organizations').update({
        name: form.name.trim(), description: form.description.trim() || null, settings,
      }).eq('id', org.id));
      setSaved('Saved');
    } catch (e) { setSaved(e.message); }
  };
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
      <p className="text-[10px] uppercase font-black text-slate-400 flex items-center gap-1"><Settings size={11} /> Settings</p>
      <div className="grid sm:grid-cols-2 gap-2">
        <input className={input} value={form.name} onChange={e => set('name', e.target.value)} aria-label="Unit name" />
        <input className={`${input} sm:col-span-2`} placeholder="Short description" value={form.description} onChange={e => set('description', e.target.value)} />
        <label className="text-xs text-slate-500 sm:col-span-2 flex items-center gap-2">
          Service hours required each school year
          <input className={`${input} w-24`} type="number" min="0" step="1" value={form.required} onChange={e => set('required', e.target.value)} placeholder="none" />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`} onClick={save}>Save</button>
        {saved && <span className="text-xs text-slate-500">{saved}</span>}
      </div>
    </div>
  );
}

// Staff of a brigade, national office or district who also have a school
// account get a way to their network dashboard.
function MyNetworksLink() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    supabase.rpc('my_networks').then(({ data }) => { if (alive) setCount((data || []).length); });
    return () => { alive = false; };
  }, []);
  if (!count) return null;
  return (
    <p className="text-sm">
      <Link to="/admin/network" className="font-bold text-yellow-600 dark:text-yellow-400 underline">Open your network dashboard</Link>
      <span className="text-slate-500"> (brigade, district or national organization)</span>
    </p>
  );
}

const NETWORK_STATUS = { requested: 'Waiting for the network to approve', active: 'Linked', declined: 'Declined by the network', ended: 'Ended' };

// Links the unit to its JROTC brigade or region. Only the school side chooses what is shared. See docs/NETWORKS.md.
function OrgNetworks({ org }) {
  const confirm = useConfirm();
  const [links, setLinks] = useState(null);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState(null);
  const [msg, setMsg] = useState('');
  const [audit, setAudit] = useState(null);

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);
  useEffect(() => {
    let alive = true;
    supabase.rpc('org_networks', { p_org: org.id }).then(({ data, error }) => {
      if (!alive) return;
      if (error) setMsg(error.message);
      setLinks(data || []);
    });
    return () => { alive = false; };
  }, [org.id, tick]);

  const check = async () => {
    setMsg(''); setPreview(null);
    const { data, error } = await supabase.rpc('check_network_code', { p_org: org.id, p_code: code });
    if (error) { setMsg(error.message); return; }
    setPreview(data?.[0] || null);
  };
  const request = async () => {
    setMsg('');
    const { error } = await supabase.rpc('request_network_link', { p_org: org.id, p_code: code });
    if (error) { setMsg(error.message); return; }
    setCode(''); setPreview(null);
    setMsg('Request sent. The network sees nothing until it approves, and then only totals unless you turn on names.');
    load();
  };
  const share = async (l, level) => {
    if (level === 'roster') {
      const ok = await confirm(
        `${l.network_name} will see each cadet's name, role and service hours, in addition to totals. You can turn this off at any time, and you'll see each time they look.`,
        { title: 'Share names with this network?' });
      if (!ok) return;
    }
    const { error } = await supabase.rpc('set_network_share_level', { p_link: l.link_id, p_level: level });
    if (error) setMsg(error.message);
    load();
  };
  const end = async (l) => {
    const ok = await confirm(`${l.network_name} stops seeing ${org.name} right away.`, { title: l.status === 'requested' ? 'Withdraw this request?' : 'Unlink from this network?', destructive: true });
    if (!ok) return;
    const { error } = await supabase.rpc('end_network_link', { p_link: l.link_id });
    if (error) setMsg(error.message);
    load();
  };
  const showAudit = async () => {
    if (audit) { setAudit(null); return; }
    const { data } = await supabase.rpc('org_network_audit', { p_org: org.id });
    setAudit(data || []);
  };

  const current = (links || []).filter(l => l.status === 'active' || l.status === 'requested');
  const ACTION = { rollup: 'Viewed totals', roster: 'Viewed names', link_requested: 'Link requested', link_approved: 'Link approved',
    link_declined: 'Link declined', link_ended: 'Link ended', share_changed: 'Sharing changed' };

  return (
    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
      <p className="text-[10px] uppercase font-black text-slate-400">Brigade or region</p>
      <p className="text-xs text-slate-500">
        Link the unit to your JROTC brigade or region so its staff see unit totals (members, hours, attendance). Names are shared only if you turn them on.
      </p>
      {current.map(l => (
        <div key={l.link_id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="flex-1 min-w-[10rem] text-slate-700 dark:text-slate-300">
            <b>{l.network_name}</b>
            <span className="block text-xs text-slate-500">
              {NETWORK_STATUS[l.status]}
              {l.status === 'active' && l.roster_views_30d > 0 && ` · names viewed ${l.roster_views_30d} times in 30 days`}
              {l.status === 'active' && l.last_viewed_at && ` · last looked ${new Date(l.last_viewed_at).toLocaleDateString()}`}
            </span>
          </span>
          {l.status === 'active' && (
            <select className={`${input} w-auto py-1`} value={l.share_level} onChange={e => share(l, e.target.value)} aria-label="What this network sees">
              <option value="rollup">Totals only</option>
              <option value="roster">Totals and names</option>
            </select>
          )}
          <button className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => end(l)}>{l.status === 'requested' ? 'Withdraw' : 'Unlink'}</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <input className={`${input} w-auto flex-1 min-w-[10rem]`} placeholder="Join code from the network"
               value={code} onChange={e => { setCode(e.target.value); setPreview(null); }} autoComplete="off" />
        {preview
          ? <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`} onClick={request}>Ask to join {preview.name}</button>
          : <button className={`${btn} bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-white`} disabled={code.trim().length < 8} onClick={check}>Check code</button>}
      </div>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
      {(links || []).length > 0 && (
        <button className="text-xs font-bold text-slate-500 underline" onClick={showAudit}>{audit ? 'Hide' : 'Show'} network activity</button>
      )}
      {audit && (
        <ul className="text-xs text-slate-500 space-y-0.5 max-h-48 overflow-y-auto">
          {audit.length === 0 && <li>No activity yet.</li>}
          {audit.map((a, i) => (
            <li key={i}>{new Date(a.at).toLocaleString()} · {a.network_name} · {ACTION[a.action] || a.action}{a.viewer_email ? ` · ${a.viewer_email}` : ''}{a.detail ? ` (${a.detail === 'roster' ? 'names on' : 'totals only'})` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
