// src/clubcadre/ClubManage.jsx
//
// ClubCadre officer and school-admin tools:
//   /club/:orgId/manage   Join requests, roles, removal, club settings and
//                         the sign-up code (officers whose role has those
//                         permissions; school admins for any club)
//   /club/school          School admins: every club at the school, add a
//                         club, and the school's other admins
// Restored from the CadetCadre Clubs page (src/pages/Organizations.jsx before
// clubs left CadetCadre). The database checks every change
// (supabase/migrations/*_enforce_permissions.sql, docs/ORGANIZATIONS.md).

import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, Loader2, Plus, Settings, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useUndoableDelete } from '../contexts/UndoContext';
import { hasPermission } from '../lib/permissions';
import { useOrgRoles, managesOrg, hoursRules } from '../lib/orgs';
import { usePageMeta } from '../hooks/usePageMeta';
import { ListSkeleton } from '../components/Skeleton';
import AsyncButton from '../components/AsyncButton';
import { useClubs } from './ClubLayout';
import { ClubPage, ClubHeader } from './ClubPages';
import { card, input, inputInline, btn, JOIN_LABEL, sectionTitle } from './ui';
import { isClubHost, CLUB_APP_ORIGIN } from './product';

// Where new members sign up: this address's /club/signup.
const clubSignupUrl = () => `${isClubHost() ? window.location.origin : CLUB_APP_ORIGIN}/club/signup`;

// The club's full row (description, join policy, settings) for the tools.
function useOrgRow(orgId) {
  const [state, setState] = useState({ id: null, row: null });
  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.from('organizations').select('*').eq('id', orgId).maybeSingle(),
      ['organizations'],
      (row) => setState({ id: orgId, row }),
      () => setState({ id: orgId, row: null }),
    );
  }, [orgId]);
  return state.id === orgId ? state.row : null;
}

// ── /club/:orgId/manage ────────────────────────────────────────────────────

function ClubManageBody({ club }) {
  usePageMeta({ title: `Manage ${club.name}` });
  const { isSchoolAdmin } = useClubs();
  const row = useOrgRow(club.id);
  const roles = useOrgRoles();
  if (!managesOrg(club) && !isSchoolAdmin) return <Navigate to={`/club/${club.id}`} replace />;
  return (
    <div>
      <ClubHeader club={club} subtitle="Members, roles and settings" />
      {row
        ? <ManageOrg key={row.id} org={row} me={club} roles={roles} isSchoolAdmin={isSchoolAdmin} defaultOpen />
        : <ListSkeleton rows={3} avatar={false} />}
    </div>
  );
}

export const ClubManage = () => <ClubPage>{(club) => <ClubManageBody key={club.id} club={club} />}</ClubPage>;

// ── /club/school ───────────────────────────────────────────────────────────

export function SchoolClubs() {
  usePageMeta({ title: 'School clubs' });
  const { userData } = useAuth();
  const { clubs, isSchoolAdmin } = useClubs();
  const roles = useOrgRoles();
  const [all, setAll] = useState(null);
  useEffect(() => live(
    () => supabase.from('organizations').select('*').eq('status', 'active').neq('template', 'jrotc').order('name'),
    ['organizations'],
    (data) => setAll(data || []),
    () => setAll([]),
  ), []);
  if (!isSchoolAdmin) {
    return (
      <div className="text-center py-16 text-slate-500">
        <p className="font-bold">Only your school's ClubCadre admins can open this page.</p>
        <Link to="/club" className="text-sm underline mt-2 inline-block">Back to my clubs</Link>
      </div>
    );
  }
  const mine = Object.fromEntries(clubs.map(c => [c.id, c]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">School clubs</h1>
        <p className="text-sm text-slate-500 mt-1">Add clubs, approve members and name officers. School admins never see JROTC records.</p>
      </div>
      <CreateClub />
      <section className="space-y-2">
        <h2 className={sectionTitle}>Clubs {all && `(${all.length})`}</h2>
        {all === null ? <ListSkeleton rows={3} avatar={false} /> : all.length === 0
          ? <p className="text-sm text-slate-400">No clubs yet. Add the first one above.</p>
          : all.map(o => <ManageOrg key={o.id} org={o} me={mine[o.id]} roles={roles} isSchoolAdmin />)}
      </section>
      {userData?.schoolId && <SchoolAdmins schoolId={userData.schoolId} />}
    </div>
  );
}

function ManageOrg({ org, me, roles, isSchoolAdmin, defaultOpen = false }) {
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
    if (!open) return undefined;
    return live(
      () => supabase.rpc('org_members', { p_org: org.id }),
      ['memberships'],
      (rows) => setMembers(rows || []),
      () => setMembers([]),
    );
  }, [open, org.id]);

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
          {(
            <>
              {pending.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-black text-slate-400">Requests ({pending.length})</p>
                  {pending.map(m => (
                    <div key={m.membership_id} className="flex items-center gap-2 text-sm">
                      <span className="flex-1 text-slate-700 dark:text-slate-300">{m.full_name}</span>
                      {canApprove && (<>
                        <AsyncButton className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-white`} spinnerSize={12} icon={<Check size={12} />} onClick={() => setMember(m.membership_id, { status: 'active' })}>Approve</AsyncButton>
                        <AsyncButton className={`${btn} bg-red-500 hover:bg-red-400 text-white`} onClick={() => remove(m, 'Declined')} icon={<X size={12} />}>Decline</AsyncButton>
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
                          <select className={`${inputInline} w-auto max-w-[12rem] py-1`} value={m.role} onChange={e => setMember(m.membership_id, { role: e.target.value })}>
                            {myRoles.map(r => <option key={r.role} value={r.role}>{r.label}</option>)}
                          </select>
                        ) : <span className="text-xs text-slate-500">{m.role_label}</span>}
                        {canRemove && <AsyncButton className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => remove(m)}>Remove</AsyncButton>}
                      </>
                    ) : <span className="text-xs text-slate-500">{m.role_label}</span>}
                  </div>
                ))}
              </div>
            </>
          )}
          {canEdit && <OrgSettings org={org} />}
          {canApprove && <SignupCode org={org} />}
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
        {(
          <select className={input} value={form.joinPolicy} onChange={e => set('joinPolicy', e.target.value)} aria-label="Who can join">
            {Object.entries(JOIN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
        <input className={`${input} sm:col-span-2`} placeholder="Short description" value={form.description} onChange={e => set('description', e.target.value)} />
        <label className="text-xs text-slate-500 sm:col-span-2 flex items-center gap-2">
          Service hours required each school year
          <input className={`${inputInline} w-24`} type="number" min="0" step="1" value={form.required} onChange={e => set('required', e.target.value)} placeholder="none" />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <AsyncButton className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-slate-950`} onClick={save}>Save</AsyncButton>
        {saved && <span className="text-xs text-slate-500">{saved}</span>}
      </div>
    </div>
  );
}

// New members create a ClubCadre account with the school and this code
// (/club/signup). The code is stored hashed and never shown again.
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
      setMsg(value.trim() ? `Code saved. Share it with new members along with ${clubSignupUrl()}` : 'Code removed. New sign-ups with the old code stop working.');
    } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
      <p className="text-[10px] uppercase font-black text-slate-400">Sign-up code for new members</p>
      <p className="text-xs text-slate-500">
        {hasCode === null ? 'Checking…' : hasCode
          ? 'A code is set. New members can create a ClubCadre account with it. Enter a new one to replace it.'
          : 'No code yet. Set one so new members can create a ClubCadre account and ask to join.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <input className={`${inputInline} flex-1 min-w-[10rem]`} placeholder="6 to 40 characters, e.g. NHS-2027"
               value={code} onChange={e => setCode(e.target.value)} autoComplete="off" />
        <button className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-slate-950`} disabled={code.trim().length < 6} onClick={() => save(code)}>Save code</button>
        {hasCode && <AsyncButton className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => save('')}>Remove</AsyncButton>}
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
      setMsg('Club created. Open it below to set it up; students can ask to join from My clubs.');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <section className={`${card} p-4 space-y-2`}>
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">Add a club</h2>
      <div className="flex gap-2">
        <input className={input} placeholder="e.g. National Honor Society" value={name} onChange={e => setName(e.target.value)} />
        <button className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-slate-950 shrink-0`} disabled={busy} onClick={create}>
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
                <AsyncButton className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => remove(a)} icon={<X size={12} />}>Remove</AsyncButton>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <input className={`${inputInline} flex-1 min-w-[12rem]`} type="email" placeholder="Their account email"
               value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" />
        <input className={`${inputInline} flex-1 min-w-[10rem]`} placeholder="Title (optional), e.g. Activities Director"
               value={title} onChange={e => setTitle(e.target.value)} />
        <button className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-slate-950`} disabled={busy || !email.includes('@')} onClick={add}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
        </button>
      </div>
      <p className="text-[11px] text-slate-400">They need a ClubCadre or CadetCadre account first. Someone with no account at this school yet gets a clubs-only one.</p>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
    </section>
  );
}
