// src/pages/Organizations.jsx
//
// Clubs and organizations at the user's school: the ones they belong to, the
// ones they can join, and tools for leaders (70+: requests, roles, removal;
// 80+: settings) and school admins (create a club). JROTC membership is shown
// but managed on the Users page, since it follows each account's JROTC role.
// See docs/ORGANIZATIONS.md.

import React, { useEffect, useMemo, useState } from 'react';
import { hasPermission } from '../lib/permissions';
import { Link, useNavigate } from 'react-router-dom';
import { useActiveOrg } from '../contexts/OrgContext';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useMyOrganizations, useIsSchoolAdmin, useOrgRoles, managesOrg, hoursRules } from '../lib/orgs';
import AdminPageHeader from '../components/AdminPageHeader';
import { platformUrl } from '../lib/site';
import { Users2, Plus, Loader2, Check, X, LogOut, Settings, Clock, ChevronDown, ChevronUp, ArrowRight, CalendarDays } from 'lucide-react';
import { ListSkeleton } from '../components/Skeleton';
import { useUndoableDelete } from '../contexts/UndoContext';
import AsyncButton from '../components/AsyncButton';

const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-yellow-500 outline-none';
const btn = 'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50';
const JOIN_LABEL = { open: 'Anyone can join', request: 'Join by request', invite: 'Invite only' };

function useSchoolOrganizations() {
  const [rows, setRows] = useState([]);
  useEffect(() => live(
    () => supabase.from('organizations').select('*').eq('status', 'active').order('name'),
    ['organizations'],
    (data) => setRows(data || []),
    () => setRows([]),
  ), []);
  return rows;
}

export default function Organizations() {
  const { user, userData } = useAuth();
  const confirm = useConfirm();
  const { orgs: mine, loading } = useMyOrganizations();
  const { setActiveOrg } = useActiveOrg();
  const navigate = useNavigate();
  // Opens an organization: picks it in the switcher and goes to its pages.
  const openOrg = (org, path) => { setActiveOrg(org.id); navigate(path); };
  const all = useSchoolOrganizations();
  const roles = useOrgRoles();
  const isSchoolAdmin = useIsSchoolAdmin();
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');

  const mineById = useMemo(() => Object.fromEntries(mine.map(o => [o.id, o])), [mine]);
  const others = all.filter(o => !mineById[o.id] || mineById[o.id].membershipStatus === 'left');

  const run = async (key, fn) => {
    setBusy(key); setErr('');
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };

  const join = (org) => run(org.id, async () => {
    const existing = mineById[org.id];
    if (existing) {
      must(await supabase.from('memberships').update({ status: 'pending' })
        .eq('organization_id', org.id).eq('user_id', user.uid));
    } else {
      must(await supabase.from('memberships').insert({ organization_id: org.id, user_id: user.uid }));
    }
  });

  const leave = async (org) => {
    const ok = await confirm('Your logged service hours stay on record.', { title: `Leave ${org.name}?`, destructive: true });
    if (!ok) return;
    run(org.id, async () => {
      if (org.membershipStatus === 'pending') {
        must(await supabase.from('memberships').delete().eq('organization_id', org.id).eq('user_id', user.uid));
      } else {
        must(await supabase.from('memberships').update({ status: 'left' }).eq('organization_id', org.id).eq('user_id', user.uid));
      }
    });
  };

  // School admins run ordinary clubs only; JROTC is managed inside its own chain of command.
  const managed = all.filter(o => managesOrg(mineById[o.id]) || (isSchoolAdmin && o.template !== 'jrotc'));

  return (
    <div className="p-4 md:p-6 space-y-6">
      <AdminPageHeader title="Clubs" subtitle="Your school's clubs and organizations" icon={Users2} />
      {err && <p className="text-sm text-red-500">{err}</p>}

      <section className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">My organizations</h2>
        {loading ? <ListSkeleton rows={2} /> : (
          mine.filter(o => o.membershipStatus !== 'left').length === 0
            ? <p className="text-sm text-slate-400">You haven't joined any yet.</p>
            : (
              <div className="grid sm:grid-cols-2 gap-2">
                {mine.filter(o => o.membershipStatus !== 'left').map(o => (
                  <div key={o.id} className={`${card} p-4 flex items-start gap-3`}>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{o.name}</p>
                      <p className="text-xs text-slate-500">
                        {o.membershipStatus === 'pending' ? 'Request pending'
                          : o.membershipStatus === 'suspended' ? 'Suspended'
                          : [o.roleLabel, o.title].filter(Boolean).join(' · ')}
                      </p>
                      {o.membershipStatus === 'active' && (
                        <div className="flex flex-wrap gap-3 mt-2">
                          <button type="button" onClick={() => openOrg(o, o.template === 'jrotc' ? '/admin/my' : '/admin/club')}
                            className="text-xs font-bold text-yellow-600 dark:text-yellow-400 inline-flex items-center gap-1">
                            <ArrowRight size={11} /> Open
                          </button>
                          {o.modules.includes('service_hours') && (
                            <button type="button" onClick={() => openOrg(o, '/admin/service-hours')}
                              className="text-xs font-bold text-yellow-600 dark:text-yellow-400 inline-flex items-center gap-1">
                              <Clock size={11} /> Service hours
                            </button>
                          )}
                          {o.template !== 'jrotc' && o.modules.includes('events') && (
                            <button type="button" onClick={() => openOrg(o, '/admin/club/events')}
                              className="text-xs font-bold text-yellow-600 dark:text-yellow-400 inline-flex items-center gap-1">
                              <CalendarDays size={11} /> Calendar
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {o.template !== 'jrotc' && (
                      <button className={`${btn} text-slate-500 hover:text-red-500`} disabled={busy === o.id} onClick={() => leave(o)}>
                        <LogOut size={12} /> {o.membershipStatus === 'pending' ? 'Cancel' : 'Leave'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">Join a club</h2>
        {others.filter(o => o.template !== 'jrotc').length === 0
          ? <p className="text-sm text-slate-400">No other clubs at your school use this yet.</p>
          : (
            <div className="grid sm:grid-cols-2 gap-2">
              {others.filter(o => o.template !== 'jrotc').map(o => (
                <div key={o.id} className={`${card} p-4 flex items-start gap-3`}>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{o.name}</p>
                    {o.description && <p className="text-xs text-slate-500 line-clamp-2">{o.description}</p>}
                    <p className="text-[10px] uppercase font-bold text-slate-400 mt-1">{JOIN_LABEL[o.join_policy]}</p>
                  </div>
                  {o.join_policy !== 'invite' && (
                    <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`} disabled={busy === o.id} onClick={() => join(o)}>
                      {busy === o.id ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                      {o.join_policy === 'open' ? 'Join' : 'Ask to join'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
      </section>

      {managed.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">Manage</h2>
          {managed.map(o => (
            <ManageOrg key={o.id} org={o} me={mineById[o.id]} roles={roles} isSchoolAdmin={isSchoolAdmin && o.template !== 'jrotc'} />
          ))}
        </section>
      )}

      {isSchoolAdmin && <CreateClub />}
      {isSchoolAdmin && userData?.schoolId && <SchoolAdmins schoolId={userData.schoolId} />}
      <MyNetworksLink />
    </div>
  );
}

export function ManageOrg({ org, me, roles, isSchoolAdmin, defaultOpen = false }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const [members, setMembers] = useState([]);
  const [err, setErr] = useState('');
  const myLevel = me?.level || 0;
  // Role permissions (Roles & Permissions); the database checks the same boxes.
  const has = (key) => isSchoolAdmin || hasPermission(me?.perms, key);
  const canEdit = has('manage_settings');
  const canApprove = has('approve_members');
  const canAssign = has('assign_roles');
  const canRemove = has('remove_members');
  // This organization's own roles (src/lib/permissions.js); turned-off roles can't be given out.
  const orgRoles = roles.filter(r => r.organization_id === org.id);
  const myRoles = orgRoles.filter(r => r.enabled && (isSchoolAdmin || r.level < myLevel));
  const levelOf = (role) => orgRoles.find(r => r.role === role)?.level || 0;

  useEffect(() => {
    if (!open || org.template === 'jrotc') return undefined;
    return live(
      () => supabase.rpc('org_members', { p_org: org.id }),
      ['memberships'],
      (rows) => setMembers(rows || []),
      () => setMembers([]),
    );
  }, [open, org.id, org.template]);

  const act = async (fn) => {
    setErr('');
    try { must(await fn()); } catch (e) { setErr(e.message); }
  };
  const setMember = (id, patch) => act(() => supabase.from('memberships').update(patch).eq('id', id));
  // Removing (or declining) a member hides them at once with an Undo toast;
  // the membership is deleted 5 seconds later.
  const { visible: visibleMembers, removeLater } = useUndoableDelete('memberships');
  const remove = (m, verb = 'Removed') => removeLater(m, {
    idField: 'membership_id',
    message: `${verb} ${m.full_name || 'member'}`,
    commit: async () => must(await supabase.from('memberships').delete().eq('id', m.membership_id)),
    onError: (e) => setErr(e.message),
  });

  const shownMembers = visibleMembers(members, 'membership_id');
  const pending = shownMembers.filter(m => m.status === 'pending');
  const active = shownMembers.filter(m => m.status !== 'pending');
  const canTouch = (m) => isSchoolAdmin || (m.user_id !== user?.uid && levelOf(m.role) < myLevel);

  return (
    <div className={card}>
      <button className="w-full flex items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(v => !v)}>
        <span className="flex-1 font-bold text-slate-900 dark:text-white">{org.name}</span>
        {open ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-slate-100 dark:border-white/5 pt-3">
          {err && <p className="text-xs text-red-500">{err}</p>}
          {org.template === 'jrotc' ? (
            <p className="text-sm text-slate-500">JROTC membership follows each cadet's role. Manage it on the <Link className="underline" to="/admin/personnel">Personnel Hub</Link>.</p>
          ) : (
            <>
              {pending.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-black text-slate-400">Requests ({pending.length})</p>
                  {pending.map(m => (
                    <div key={m.membership_id} className="flex items-center gap-2 text-sm">
                      <span className="flex-1 text-slate-700 dark:text-slate-300">{m.full_name}</span>
                      {canApprove && (<>
                        <AsyncButton className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-white`} spinnerSize={12} icon={<Check size={12} />} onClick={() => setMember(m.membership_id, { status: 'active' })}>Approve</AsyncButton>
                        <button className={`${btn} bg-red-500 hover:bg-red-400 text-white`} onClick={() => remove(m, 'Declined')}><X size={12} /> Decline</button>
                      </>)}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-black text-slate-400">Members ({active.length})</p>
                {active.map(m => (
                  <div key={m.membership_id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="flex-1 min-w-[8rem] text-slate-700 dark:text-slate-300">
                      {m.full_name}{m.status === 'suspended' && <span className="text-xs text-red-500"> · suspended</span>}
                    </span>
                    {canTouch(m) && (canAssign || canRemove) ? (
                      <>
                        {canAssign ? (
                          <select className={`${input} w-auto py-1`} value={m.role} onChange={e => setMember(m.membership_id, { role: e.target.value })}>
                            {myRoles.map(r => <option key={r.role} value={r.role}>{r.label}</option>)}
                          </select>
                        ) : <span className="text-xs text-slate-500">{m.role_label}</span>}
                        {canRemove && <button className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => remove(m)}>Remove</button>}
                      </>
                    ) : <span className="text-xs text-slate-500">{m.role_label}</span>}
                  </div>
                ))}
              </div>
            </>
          )}
          {canEdit && <OrgSettings org={org} />}
          {canApprove && org.template !== 'jrotc' && <SignupCode org={org} />}
          {(org.template === 'jrotc' ? myLevel >= 95 : canEdit) && <OrgNetworks org={org} />}
        </div>
      )}
    </div>
  );
}

function OrgSettings({ org }) {
  const rules = hoursRules(org);
  const [form, setForm] = useState({
    name: org.name, description: org.description || '', joinPolicy: org.join_policy,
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
        name: form.name.trim(), description: form.description.trim() || null,
        join_policy: form.joinPolicy, settings,
      }).eq('id', org.id));
      setSaved('Saved');
    } catch (e) { setSaved(e.message); }
  };
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
      <p className="text-[10px] uppercase font-black text-slate-400 flex items-center gap-1"><Settings size={11} /> Settings</p>
      <div className="grid sm:grid-cols-2 gap-2">
        <input className={input} value={form.name} onChange={e => set('name', e.target.value)} aria-label="Name" />
        {org.template !== 'jrotc' && (
          <select className={input} value={form.joinPolicy} onChange={e => set('joinPolicy', e.target.value)} aria-label="Who can join">
            {Object.entries(JOIN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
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

// Students who aren't in JROTC create an account with the school and this
// code (Sign up > Club member). The code is stored hashed and never shown again.
function SignupCode({ org }) {
  const [hasCode, setHasCode] = useState(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let alive = true;
    supabase.rpc('org_has_signup_code', { p_org: org.id }).then(({ data }) => { if (alive) setHasCode(!!data); });
    return () => { alive = false; };
  }, [org.id]);
  const save = async (value) => {
    setMsg('');
    try {
      must(await supabase.rpc('set_org_signup_code', { p_org: org.id, p_code: value }));
      setHasCode(!!value.trim());
      setCode('');
      setMsg(value.trim() ? `Code saved. Share it with new members along with ${platformUrl('/admin/signup?type=club')}` : 'Code removed. New sign-ups with the old code stop working.');
    } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
      <p className="text-[10px] uppercase font-black text-slate-400">Sign-up code for new members</p>
      <p className="text-xs text-slate-500">
        {hasCode === null ? 'Checking…' : hasCode
          ? 'A code is set. Students not in JROTC can create an account with it. Enter a new one to replace it.'
          : 'No code yet. Set one so students who aren\'t in JROTC can create an account and ask to join.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <input className={`${input} w-auto flex-1 min-w-[10rem]`} placeholder="6 to 40 characters, e.g. NHS-2027"
               value={code} onChange={e => setCode(e.target.value)} autoComplete="off" />
        <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`} disabled={code.trim().length < 6} onClick={() => save(code)}>Save code</button>
        {hasCode && <button className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => save('')}>Remove</button>}
      </div>
      {msg && <p className="text-xs text-slate-500 break-all">{msg}</p>}
    </div>
  );
}

function CreateClub() {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (name.trim().length < 2) { setMsg('Enter a club name.'); return; }
    setBusy(true); setMsg('');
    try {
      must(await supabase.rpc('create_organization', { p_name: name.trim(), p_template: 'club' }));
      setName('');
      setMsg('Club created. Open it under Manage to set it up; members can ask to join from this page.');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <section className={`${card} p-4 space-y-2`}>
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">Add a club</h2>
      <div className="flex gap-2">
        <input className={input} placeholder="e.g. National Honor Society" value={name} onChange={e => setName(e.target.value)} />
        <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950 shrink-0`} disabled={busy} onClick={create}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Create
        </button>
      </div>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
    </section>
  );
}

// School admins name and remove the school's other admins (people who run
// clubs without a JROTC role). A school always keeps at least one.
function SchoolAdmins({ schoolId }) {
  const confirm = useConfirm();
  const [rows, setRows] = useState(null);
  const [tick, setTick] = useState(0);
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    supabase.rpc('school_admin_list', { p_school: schoolId }).then(({ data, error }) => {
      if (!alive) return;
      if (error) setMsg(error.message);
      setRows(data || []);
    });
    return () => { alive = false; };
  }, [schoolId, tick]);
  const add = async () => {
    setBusy(true); setMsg('');
    try {
      must(await supabase.rpc('add_school_admin', { p_school: schoolId, p_email: email.trim(), p_title: title.trim() || null }));
      setMsg(`${email.trim()} is now a school admin.`);
      setEmail(''); setTitle('');
      setTick(t => t + 1);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const remove = async (a) => {
    if (!(await confirm(`${a.full_name || a.email} will no longer manage the school's clubs. Their account and club memberships stay.`, { title: 'Remove school admin?', destructive: true }))) return;
    setMsg('');
    try { must(await supabase.rpc('remove_school_admin', { p_school: schoolId, p_user: a.user_id })); setTick(t => t + 1); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <section className={`${card} p-4 space-y-2`}>
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">School admins</h2>
      <p className="text-xs text-slate-500">School admins create and run clubs. They never see JROTC records.</p>
      {rows === null ? <p className="text-xs text-slate-400">Loading…</p> : (
        <div className="divide-y divide-slate-100 dark:divide-white/5">
          {rows.map(a => (
            <div key={a.user_id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold truncate">{a.full_name || a.email}{a.is_me && <span className="text-slate-400 font-normal"> (you)</span>}</p>
                <p className="text-xs text-slate-500 truncate">{[a.title, a.email].filter(Boolean).join(' · ')}</p>
              </div>
              {rows.length > 1 && (
                <button className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => remove(a)}><X size={12} /> Remove</button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <input className={`${input} w-auto flex-1 min-w-[12rem]`} type="email" placeholder="Their CadetCadre account email"
               value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" />
        <input className={`${input} w-auto flex-1 min-w-[10rem]`} placeholder="Title (optional), e.g. Activities Director"
               value={title} onChange={e => setTitle(e.target.value)} />
        <button className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`} disabled={busy || !email.includes('@')} onClick={add}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
        </button>
      </div>
      <p className="text-[11px] text-slate-400">They need a CadetCadre account first. Someone with no account at this school yet gets a clubs-only one.</p>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
    </section>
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

// Links this organization to a JROTC brigade / region or a national
// organization. Only the school side chooses what is shared. See docs/NETWORKS.md.
function OrgNetworks({ org }) {
  const confirm = useConfirm();
  const isJrotc = org.template === 'jrotc';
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
        `${l.network_name} will see each member's name, role and service hours, in addition to totals. You can turn this off at any time, and you'll see each time they look.`,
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
      <p className="text-[10px] uppercase font-black text-slate-400">{isJrotc ? 'Brigade or region' : 'National or state organization'}</p>
      <p className="text-xs text-slate-500">
        {isJrotc
          ? 'Link the unit to your JROTC brigade or region so its staff see unit totals (members, hours, attendance). Names are shared only if you turn them on.'
          : 'Link this chapter to its national or state office so it sees chapter totals. Names are shared only if you turn them on.'}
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
