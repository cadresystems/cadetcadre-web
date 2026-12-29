// src/pages/UnitSettings.jsx
//
// Everything about the unit that can be changed after setup, one section at a
// time (?section=info | companies | clubs | roles | features | join):
//   Unit info      school name, logo, contact details, plus the JROTC program's
//                  name, yearly service-hour goal, and a place for a network's
//                  join code (brigade, region, district)
//   Companies      (or Clubs, for a school without JROTC)
//   Roles          the Discord-style role editor
//   Features       which portal features the unit uses
//   Cadet sign-up  the unit access code and sign-up link
// New schools go through the same sections once in the setup wizard
// (src/pages/SchoolSetup.jsx); School Setup and Roles & Permissions used to be
// pages of their own. Each person sees only the sections they can change.
// See docs/SCHOOL_SETUP.md and docs/ORGANIZATIONS.md.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Settings, Building2, Users2, ShieldCheck, LayoutGrid, KeyRound, Check, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getCurrentSchool, must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useActiveOrg } from '../contexts/OrgContext';
import { hoursRules } from '../lib/orgs';
import { hasPermission } from '../lib/permissions';
import { usePerms } from '../lib/usePerms';
import { useSetupStatus } from '../lib/setup';
import { announceCodeChange } from '../lib/accessCode';
import { card, input, label, primary, useOrganizations } from '../lib/setupUi';
import AdminPageHeader from '../components/AdminPageHeader';
import RoleEditor from '../components/RoleEditor';
import { SchoolInfo, Companies, Clubs, Roles, Features, JoinCode } from '../components/SetupPanels';
import { ListSkeleton } from '../components/Skeleton';
import AsyncButton from '../components/AsyncButton';

const small = 'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50';

export default function UnitSettings() {
  const { activeOrg: unit, loading: unitLoading } = useActiveOrg();
  const { status, loading: statusLoading } = useSetupStatus();
  const { can, loading: permsLoading } = usePerms();
  const [params, setParams] = useSearchParams();
  // Sections already opened stay mounted, so switching between them keeps
  // anything typed but not saved yet.
  const [opened, setOpened] = useState([]);

  const canSetup = !!status?.can_setup;
  const jrotc = !!status?.jrotc_lead;
  const canEdit = hasPermission(unit?.perms, 'manage_settings');
  const canLink = (unit?.level || 0) >= 95;
  const sections = [
    { key: 'info', label: jrotc || !canSetup ? 'Unit info' : 'School info', icon: Building2, show: canSetup || canEdit || canLink,
      help: 'What cadets, parents and visitors see.' },
    { key: 'companies', label: 'Companies', icon: Users2, show: canSetup && jrotc, help: 'The companies in your battalion.' },
    { key: 'clubs', label: 'Clubs', icon: Users2, show: canSetup && !jrotc, help: 'The clubs at your school.' },
    { key: 'roles', label: 'Roles & permissions', icon: ShieldCheck, show: canSetup || can('manage_roles'),
      help: 'Pick a role to rename it, turn it off, or choose what it can do. Built-in roles can be turned off and back on; roles you create can be deleted.' },
    { key: 'features', label: 'Features', icon: LayoutGrid, show: canSetup,
      help: 'Turn off anything you don\'t use. It disappears from the portal, and you can turn it back on later. Changes save right away.' },
    { key: 'join', label: 'Cadet sign-up', icon: KeyRound, show: canSetup && jrotc,
      help: 'Cadets create their own accounts with your unit\'s access code, then you approve them.' },
  ].filter(s => s.show);

  const current = sections.find(s => s.key === params.get('section')) || sections[0];
  const currentKey = current?.key;
  const loading = (unitLoading && !unit) || statusLoading || permsLoading;
  if (!loading && currentKey && !opened.includes(currentKey)) setOpened([...opened, currentKey]);

  const body = {
    info: () => <InfoSection canSetup={canSetup} unit={canEdit ? unit : null} linkOrg={canLink ? unit : null} />,
    companies: () => <div className="max-w-xl"><SaveSection>{save => <Companies registerSave={save} />}</SaveSection></div>,
    clubs: () => <div className="max-w-xl"><WithOrgs>{orgs => <Clubs orgs={orgs} />}</WithOrgs></div>,
    // Someone who only has "Manage roles" edits their own unit's roles.
    roles: () => (!jrotc && can('manage_roles') && unit
      ? <RoleEditor key={unit.id} org={unit} />
      : <WithOrgs>{orgs => <Roles orgs={orgs} status={status} />}</WithOrgs>),
    features: () => <div className="max-w-3xl"><WithOrgs>{orgs => <Features orgs={orgs} status={status} />}</WithOrgs></div>,
    join: () => <JoinSection />,
  };

  return (
    <div className="flex-1 p-6 md:p-10 w-full">
      <AdminPageHeader title="Unit settings" icon={Settings} />
      {loading ? (
        <ListSkeleton rows={3} avatar={false} />
      ) : !current ? (
        <p className="text-sm text-slate-500">Your role can't change the unit's settings.</p>
      ) : (
        <>
          {sections.length > 1 && (
            <div className="flex gap-2 mb-6 flex-wrap -mt-4" role="tablist" aria-label="Unit settings sections">
              {sections.map(({ key, label: text, icon: Icon }) => (
                <button key={key} type="button" role="tab" id={`unit-tab-${key}`} aria-controls={`unit-panel-${key}`}
                  aria-selected={key === currentKey} onClick={() => setParams({ section: key }, { replace: true })}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                    key === currentKey
                      ? 'bg-yellow-500 text-slate-950 shadow-md shadow-yellow-500/20'
                      : 'bg-white dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-white/5 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}>
                  <Icon size={13} /> {text}
                </button>
              ))}
            </div>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl mb-5">{current.help}</p>
          {sections.filter(s => opened.includes(s.key)).map(s => (
            <div key={s.key} role="tabpanel" id={`unit-panel-${s.key}`} aria-labelledby={`unit-tab-${s.key}`} hidden={s.key !== currentKey}>
              {body[s.key]()}
            </div>
          ))}
        </>
      )}
      <MyNetworksLink />
    </div>
  );
}

// A section with its own Save button. children(registerSave) hands over the
// function that saves it; it returns false when there was nothing to save.
function SaveSection({ children }) {
  const fn = useRef(null);
  const registerSave = useCallback((f) => { fn.current = f; return () => { fn.current = null; }; }, []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const save = async () => {
    if (!fn.current) return;
    setBusy(true); setMsg(null);
    try {
      const result = await fn.current();
      setMsg(result === false ? { ok: true, text: 'Nothing to change' } : { ok: true, text: 'Saved' });
    } catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  };
  const edited = () => { if (msg) setMsg(null); };
  return (
    <div className="space-y-4">
      <div onChange={edited} onClick={edited}>{children(registerSave)}</div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${primary} w-40`} onClick={save} disabled={busy} aria-busy={busy || undefined}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save changes
        </button>
        {msg && <span role={msg.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${msg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function WithOrgs({ children }) {
  const orgs = useOrganizations();
  return orgs === null ? <ListSkeleton rows={3} avatar={false} /> : children(orgs);
}

function useSchool() {
  const [school, setSchool] = useState(null);
  const reload = useCallback(() => getCurrentSchool().then(setSchool), []);
  useEffect(() => { reload(); }, [reload]);
  return [school, reload];
}

function InfoSection({ canSetup, unit, linkOrg }) {
  const [school, reload] = useSchool();
  return (
    <div className="space-y-6 max-w-5xl">
      {canSetup && (
        <div className={`${card} p-4 sm:p-5`}>
          {school
            ? <SaveSection>{save => <SchoolInfo school={school} registerSave={save} onSaved={reload} />}</SaveSection>
            : <ListSkeleton rows={3} avatar={false} />}
        </div>
      )}
      {unit && (
        <div className={`${card} p-4 sm:p-5`}>
          <SaveSection>{save => <ProgramSettings key={unit.id} org={unit} registerSave={save} />}</SaveSection>
        </div>
      )}
      {linkOrg && <OrgNetworks org={linkOrg} />}
    </div>
  );
}

function JoinSection() {
  const [school] = useSchool();
  const { user, userData, role } = useAuth();
  if (!school) return <ListSkeleton rows={2} avatar={false} />;
  return (
    <div className="max-w-5xl">
      <SaveSection>
        {save => <JoinCode school={school} registerSave={save} updatedBy={userData?.fullName || 'admin'}
          onCodeSet={() => announceCodeChange({ user, userData, role })} />}
      </SaveSection>
    </div>
  );
}

// The JROTC program itself (its organizations row).
function ProgramSettings({ org, registerSave }) {
  const [form, setForm] = useState(() => ({
    name: org.name,
    required: hoursRules(org).required ?? '',
  }));
  useEffect(() => registerSave(async () => {
    if (form.name.trim().length < 2) throw new Error('Enter the program\'s name.');
    const settings = { ...(org.settings || {}) };
    settings.service_hours = { ...(settings.service_hours || {}) };
    if (form.required === '' || form.required === null) delete settings.service_hours.required;
    else settings.service_hours.required = Number(form.required);
    must(await supabase.from('organizations').update({
      name: form.name.trim(), settings,
    }).eq('id', org.id));
  }), [form, org, registerSave]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-bold text-slate-900 dark:text-white">JROTC program</h2>
        <p className="text-sm text-slate-500">Cadets join with the unit's access code, and their role decides what they see. Manage people on the <Link className="underline" to="/admin/personnel">Personnel Hub</Link>.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label><span className={label}>Program name</span>
          <input className={input} value={form.name} onChange={set('name')} maxLength={120} /></label>
        <label><span className={label}>Service hours required each school year</span>
          <input className={input} type="number" min="0" step="1" value={form.required} onChange={set('required')} placeholder="none" /></label>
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

// A place for a join code from the unit's brigade, region or district. Networks
// already linked are listed under it. Only the school side chooses what is shared. See docs/NETWORKS.md.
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
    <div className={`${card} p-4 sm:p-5 space-y-3`}>
      <div>
        <h2 className="font-bold text-slate-900 dark:text-white">Network join code</h2>
        <p className="text-sm text-slate-500">Got a code from your brigade, region or district? Enter it here. They see unit totals only, unless you turn on names.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className={`${input} w-auto flex-1 min-w-[10rem] max-w-sm`} placeholder="Join code" aria-label="Network join code"
               value={code} onChange={e => { setCode(e.target.value); setPreview(null); }} autoComplete="off" />
        {preview
          ? <AsyncButton className={`${small} bg-[#1B6CA8] hover:bg-[#175d91] text-white`} onClick={request}>Ask to join {preview.name}</AsyncButton>
          : <button className={`${small} bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-white`} disabled={code.trim().length < 8} onClick={check}>Check code</button>}
      </div>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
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
          <AsyncButton className={`${small} text-slate-400 hover:text-red-500`} onClick={() => end(l)}>{l.status === 'requested' ? 'Withdraw' : 'Unlink'}</AsyncButton>
        </div>
      ))}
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
