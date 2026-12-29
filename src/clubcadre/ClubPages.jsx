// src/clubcadre/ClubPages.jsx
//
// ClubCadre member pages:
//   /club                      My clubs, and clubs at my school to join
//   /club/:orgId               A club's home: next events, latest news
//   /club/:orgId/announcements Announcements (posters write, members read)
//   /club/:orgId/calendar      Meetings, events, attendance (ClubEventsPanel)
//   /club/:orgId/members       Who's in the club
// Officers' tools are in ClubManage.jsx. The database decides what each
// person can read and change (supabase/migrations/*_club_announcements.sql,
// *_club_events_attendance.sql, *_organizations.sql).

import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, Clock, Loader2, LogOut, Megaphone, MapPin, Pencil, Pin, PinOff, Plus, Trash2, Users2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useUndoableDelete } from '../contexts/UndoContext';
import { hasPermission } from '../lib/permissions';
import { usePageMeta } from '../hooks/usePageMeta';
import { ListSkeleton } from '../components/Skeleton';
import { ClubEventsPanel } from './ClubEventsPanel';
import { useClubs } from './ClubLayout';
import { card, input, btn, btnPrimary, sectionTitle, JOIN_LABEL, fmtDate, fmtWhen } from './ui';
import AsyncButton from '../components/AsyncButton';

// ── Data hooks ─────────────────────────────────────────────────────────────

function useLive(key, load, tables) {
  const [state, setState] = useState({ key: null, data: null, error: '' });
  useEffect(() => {
    if (!key) return undefined;
    return live(load, tables,
      (data) => setState({ key, data: data || [], error: '' }),
      (e) => setState({ key, data: [], error: e?.message || 'Could not load' }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { data: null, error: '' };
}

const useSchoolClubs = (schoolKey) => useLive(schoolKey, () => supabase.from('organizations')
  .select('id, name, short_name, description, join_policy, template, status')
  .eq('status', 'active').neq('template', 'jrotc').order('name'), ['organizations']);

export const useAnnouncements = (orgId) => useLive(orgId, () => supabase.from('org_announcements')
  .select('*').eq('organization_id', orgId)
  .order('pinned', { ascending: false }).order('created_at', { ascending: false }), ['org_announcements']);

const useUpcoming = (orgId) => useLive(orgId, () => supabase.from('org_events')
  .select('id, title, kind, starts_at, ends_at, all_day, location, cancelled')
  .eq('organization_id', orgId).eq('cancelled', false)
  .gte('starts_at', new Date(Date.now() - 3 * 3600e3).toISOString())
  .order('starts_at').limit(3), ['org_events']);

export const useMembers = (orgId) => useLive(orgId, () => supabase.rpc('org_members', { p_org: orgId }), ['memberships']);

// The club picked in the URL, once the person's clubs have loaded.
function useCurrentClub() {
  const { orgId } = useParams();
  const { clubs, current, orgsLoading } = useClubs();
  const pending = clubs.find(c => c.id === orgId && c.membershipStatus === 'pending');
  return { orgId, club: current, loading: orgsLoading, pending };
}

// Wraps a club page: loading, "not a member" and "request pending" states.
function ClubPage({ children }) {
  const { club, loading, pending } = useCurrentClub();
  if (loading) return <ListSkeleton rows={4} />;
  if (!club) {
    return (
      <div className="text-center py-16 text-slate-500">
        <Users2 size={32} className="mx-auto mb-3 opacity-40" />
        <p className="font-bold">{pending ? `Your request to join ${pending.name} is waiting for its officers` : "You're not a member of this club"}</p>
        <Link to="/club" className="text-sm underline mt-2 inline-block">Back to my clubs</Link>
      </div>
    );
  }
  return children(club);
}

const Empty = ({ icon: Icon, title, hint }) => (
  <div className={`${card} text-center py-10 px-4 text-slate-400`}>
    <Icon size={28} className="mx-auto mb-2 opacity-40" />
    <p className="text-sm font-bold text-slate-500">{title}</p>
    {hint && <p className="text-xs mt-1">{hint}</p>}
  </div>
);

// ── /club: my clubs + join ─────────────────────────────────────────────────

export function ClubsIndex() {
  usePageMeta({ title: 'My clubs' });
  const { user, userData } = useAuth();
  const confirm = useConfirm();
  const { clubs, orgsLoading, isSchoolAdmin } = useClubs();
  const school = useSchoolClubs(userData?.schoolId || 'school');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');

  const mine = clubs;
  const mineIds = new Set(mine.map(c => c.id));
  const others = (school.data || []).filter(o => !mineIds.has(o.id));

  const run = async (key, fn) => {
    setBusy(key); setErr('');
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  // A past membership ("left") is reopened as a request; otherwise a new row.
  const join = (org) => run(org.id, async () => {
    const { data: old } = await supabase.from('memberships').select('id')
      .eq('organization_id', org.id).eq('user_id', user.uid).maybeSingle();
    if (old) must(await supabase.from('memberships').update({ status: 'pending' }).eq('id', old.id));
    else must(await supabase.from('memberships').insert({ organization_id: org.id, user_id: user.uid }));
  });
  const leave = async (org) => {
    const pendingReq = org.membershipStatus === 'pending';
    const ok = await confirm(pendingReq ? 'You can ask again later.' : 'Your attendance and service hours stay on record.',
      { title: pendingReq ? `Cancel your request to ${org.name}?` : `Leave ${org.name}?`, destructive: true });
    if (!ok) return;
    run(org.id, async () => {
      const q = supabase.from('memberships');
      must(pendingReq
        ? await q.delete().eq('organization_id', org.id).eq('user_id', user.uid)
        : await q.update({ status: 'left' }).eq('organization_id', org.id).eq('user_id', user.uid));
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">My clubs</h1>
        <p className="text-sm text-slate-500 mt-1">{userData?.fullName ? `Signed in as ${userData.fullName}` : ''}</p>
      </div>
      {err && <p className="text-sm text-red-500" role="alert">{err}</p>}

      <section className="space-y-2">
        {orgsLoading ? <ListSkeleton rows={2} /> : mine.length === 0 ? (
          <Empty icon={Users2} title="You're not in a club yet" hint="Pick one below to join, or ask your club's officers to add you." />
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {mine.map(c => (
              <div key={c.id} className={`${card} p-4 flex items-start gap-3`}>
                <span className="w-10 h-10 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Users2 size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{c.name}</p>
                  <p className="text-xs text-slate-500">
                    {c.membershipStatus === 'pending' ? 'Request waiting for approval'
                      : c.membershipStatus === 'suspended' ? 'Suspended'
                      : [c.roleLabel, c.title].filter(Boolean).join(' · ') || 'Member'}
                  </p>
                  {c.membershipStatus === 'active' && (
                    <Link to={`/club/${c.id}`} className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      Open <ArrowRight size={12} />
                    </Link>
                  )}
                </div>
                <button type="button" className={`${btn} text-slate-400 hover:text-red-500`} disabled={busy === c.id} onClick={() => leave(c)}>
                  <LogOut size={12} /> {c.membershipStatus === 'pending' ? 'Cancel' : 'Leave'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className={sectionTitle}>Clubs at your school</h2>
        {school.data === null ? <ListSkeleton rows={2} avatar={false} /> : others.length === 0 ? (
          <p className="text-sm text-slate-400">{(school.data || []).length === 0
            ? "Your school hasn't added any clubs to ClubCadre yet."
            : "You're in every club here."}</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {others.map(o => (
              <div key={o.id} className={`${card} p-4 flex items-start gap-3`}>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{o.name}</p>
                  {o.description && <p className="text-xs text-slate-500 line-clamp-2">{o.description}</p>}
                  <p className="text-[10px] uppercase font-bold text-slate-400 mt-1">{JOIN_LABEL[o.join_policy]}</p>
                </div>
                {o.join_policy !== 'invite' && (
                  <button type="button" className={btnPrimary} disabled={busy === o.id} onClick={() => join(o)}>
                    {busy === o.id ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                    {o.join_policy === 'open' ? 'Join' : 'Ask to join'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {isSchoolAdmin && (
        <p className="text-sm">
          <Link to="/club/school" className="font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
            Manage your school's clubs <ArrowRight size={14} />
          </Link>
        </p>
      )}
    </div>
  );
}

// ── /club/:orgId ───────────────────────────────────────────────────────────

const ClubHeader = ({ club, subtitle }) => (
  <div className="mb-6">
    <h1 className="text-3xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">{club.name}</h1>
    <p className="text-sm text-slate-500 mt-1">{subtitle ?? ([club.roleLabel, club.title].filter(Boolean).join(' · ') || 'Member')}</p>
  </div>
);

function ClubOverviewBody({ club }) {
  usePageMeta({ title: club.name });
  const news = useAnnouncements(club.id);
  const upcoming = useUpcoming((club.modules || []).includes('events') ? club.id : null);
  const members = useMembers(club.id);
  const [description, setDescription] = useState('');
  useEffect(() => {
    let alive = true;
    supabase.from('organizations').select('description').eq('id', club.id).maybeSingle()
      .then(({ data }) => { if (alive) setDescription(data?.description || ''); });
    return () => { alive = false; };
  }, [club.id]);
  const activeCount = (members.data || []).filter(m => m.status === 'active').length;
  const pendingCount = (members.data || []).filter(m => m.status === 'pending').length;
  const hasEvents = (club.modules || []).includes('events');

  return (
    <div className="space-y-6">
      <ClubHeader club={club} />
      {description && <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl -mt-3">{description}</p>}

      <div className="grid sm:grid-cols-3 gap-3">
        <Link to="members" className={`${card} p-4 hover:border-emerald-500/40 transition-colors`}>
          <p className={sectionTitle}>{club.terminology?.members || 'Members'}</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{members.data ? activeCount : '–'}</p>
          {pendingCount > 0 && <p className="text-xs text-emerald-600 mt-1">{pendingCount} waiting to join</p>}
        </Link>
        {hasEvents && (
          <Link to="calendar" className={`${card} p-4 hover:border-emerald-500/40 transition-colors sm:col-span-2`}>
            <p className={sectionTitle}>Next up</p>
            {upcoming.data === null ? <p className="text-sm text-slate-400 mt-2">Loading…</p>
              : upcoming.data.length === 0 ? <p className="text-sm text-slate-400 mt-2">Nothing on the calendar yet.</p>
              : (
                <ul className="mt-2 space-y-1.5">
                  {upcoming.data.map(ev => (
                    <li key={ev.id} className="text-sm flex flex-wrap gap-x-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{ev.title}</span>
                      <span className="text-slate-500 inline-flex items-center gap-1"><Clock size={12} /> {fmtWhen(ev.starts_at, ev.all_day)}</span>
                      {ev.location && <span className="text-slate-500 inline-flex items-center gap-1"><MapPin size={12} /> {ev.location}</span>}
                    </li>
                  ))}
                </ul>
              )}
          </Link>
        )}
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Latest announcements</h2>
          <Link to="announcements" className="text-xs font-bold text-emerald-600 dark:text-emerald-400">See all</Link>
        </div>
        {news.data === null ? <ListSkeleton rows={2} avatar={false} />
          : news.data.length === 0 ? <Empty icon={Megaphone} title="No announcements yet" />
          : news.data.slice(0, 3).map(a => <AnnouncementCard key={a.id} a={a} />)}
      </section>
    </div>
  );
}

export const ClubOverview = () => <ClubPage>{(club) => <ClubOverviewBody key={club.id} club={club} />}</ClubPage>;

// ── Announcements ──────────────────────────────────────────────────────────

function AnnouncementCard({ a, actions }) {
  return (
    <article className={`${card} p-4 ${a.pinned ? 'border-emerald-500/40' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            {a.pinned && <Pin size={13} className="text-emerald-500 shrink-0" aria-label="Pinned" />} {a.title}
          </h3>
          <p className="text-xs text-slate-500">{[a.author_name, fmtDate(a.created_at)].filter(Boolean).join(' · ')}</p>
        </div>
        {actions}
      </div>
      {a.body && <p className="text-sm text-slate-700 dark:text-slate-300 mt-2 whitespace-pre-line">{a.body}</p>}
    </article>
  );
}

function AnnouncementForm({ club, editing, onDone }) {
  const [title, setTitle] = useState(editing?.title || '');
  const [body, setBody] = useState(editing?.body || '');
  const [pinned, setPinned] = useState(!!editing?.pinned);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setErr('Add a title.'); return; }
    setBusy(true); setErr('');
    try {
      const row = { title: title.trim(), body: body.trim(), pinned };
      must(editing
        ? await supabase.from('org_announcements').update(row).eq('id', editing.id)
        : await supabase.from('org_announcements').insert({ ...row, organization_id: club.id }));
      onDone();
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className={`${card} p-4 space-y-2`}>
      <input className={input} placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} maxLength={160} aria-label="Title" />
      <textarea className={`${input} min-h-[110px]`} placeholder="What do members need to know?" value={body}
        onChange={e => setBody(e.target.value)} maxLength={8000} aria-label="Announcement" />
      <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} /> Pin to the top
      </label>
      {err && <p className="text-xs text-red-500" role="alert">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" className={`${btnPrimary} text-sm px-4 py-2`} disabled={busy}>
          {busy && <Loader2 size={14} className="animate-spin" />} {editing ? 'Save' : 'Post'}
        </button>
        <button type="button" className={`${btn} text-slate-500`} onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function ClubAnnouncementsBody({ club }) {
  usePageMeta({ title: `${club.name} announcements` });
  const { isSchoolAdmin } = useClubs();
  const news = useAnnouncements(club.id);
  const canPost = isSchoolAdmin || hasPermission(club.perms, 'post_announcements');
  const [editing, setEditing] = useState(null);  // null | 'new' | row
  const [err, setErr] = useState('');
  const { visible, removeLater } = useUndoableDelete('org_announcements');
  const shown = useMemo(() => visible(news.data || []), [visible, news.data]);

  const togglePin = async (a) => {
    setErr('');
    const { error } = await supabase.from('org_announcements').update({ pinned: !a.pinned }).eq('id', a.id);
    if (error) setErr(error.message);
  };
  const remove = (a) => removeLater(a, {
    message: `Deleted "${a.title}"`,
    commit: async () => must(await supabase.from('org_announcements').delete().eq('id', a.id)),
    onError: (e) => setErr(e.message),
  });

  return (
    <div className="space-y-4">
      <ClubHeader club={club} subtitle="Announcements" />
      {canPost && !editing && (
        <button type="button" className={`${btnPrimary} text-sm px-4 py-2`} onClick={() => setEditing('new')}>
          <Plus size={14} /> New announcement
        </button>
      )}
      {editing && <AnnouncementForm key={editing === 'new' ? 'new' : editing.id} club={club}
        editing={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      {err && <p className="text-sm text-red-500" role="alert">{err}</p>}
      {news.data === null ? <ListSkeleton rows={3} avatar={false} />
        : shown.length === 0 ? <Empty icon={Megaphone} title="No announcements yet"
            hint={canPost ? 'Post the first one so members know what is coming up.' : 'Your officers will post news here.'} />
        : shown.map(a => (
          <AnnouncementCard key={a.id} a={a} actions={canPost && (
            <div className="flex gap-1 shrink-0">
              <AsyncButton className={`${btn} text-slate-400 hover:text-emerald-600`} onClick={() => togglePin(a)}
                aria-label={a.pinned ? 'Unpin' : 'Pin'} title={a.pinned ? 'Unpin' : 'Pin'} icon={a.pinned ? <PinOff size={13} /> : <Pin size={13} />} />
              <button type="button" className={`${btn} text-slate-400 hover:text-slate-700`} onClick={() => setEditing(a)} aria-label="Edit" title="Edit">
                <Pencil size={13} />
              </button>
              <button type="button" className={`${btn} text-slate-400 hover:text-red-500`} onClick={() => remove(a)} aria-label="Delete" title="Delete">
                <Trash2 size={13} />
              </button>
            </div>
          )} />
        ))}
    </div>
  );
}

export const ClubAnnouncements = () => <ClubPage>{(club) => <ClubAnnouncementsBody key={club.id} club={club} />}</ClubPage>;

// ── Calendar ───────────────────────────────────────────────────────────────

function ClubCalendarBody({ club }) {
  usePageMeta({ title: `${club.name} calendar` });
  if (!(club.modules || []).includes('events')) return <Navigate to={`/club/${club.id}`} replace />;
  return (
    <div>
      <ClubHeader club={club} subtitle="Meetings, events and attendance" />
      <ClubEventsPanel org={club} />
    </div>
  );
}

export const ClubCalendar = () => <ClubPage>{(club) => <ClubCalendarBody key={club.id} club={club} />}</ClubPage>;

// ── Members ────────────────────────────────────────────────────────────────

function ClubMembersBody({ club }) {
  usePageMeta({ title: `${club.name} members` });
  const members = useMembers(club.id);
  const active = (members.data || []).filter(m => m.status === 'active');
  return (
    <div className="space-y-4">
      <ClubHeader club={club} subtitle={`${club.terminology?.members || 'Members'}${members.data ? ` · ${active.length}` : ''}`} />
      {members.data === null ? <ListSkeleton rows={5} /> : (
        <div className={`${card} divide-y divide-slate-100 dark:divide-white/5`}>
          {active.map(m => (
            <div key={m.membership_id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center shrink-0">
                {(m.full_name || '?').split(/[\s,]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-slate-800 dark:text-slate-200 truncate">{m.full_name}</span>
                {m.email && <span className="block text-xs text-slate-500 truncate">{m.email}</span>}
              </span>
              <span className="text-xs text-slate-500 text-right">{[m.role_label, m.title].filter(Boolean).join(' · ')}</span>
            </div>
          ))}
        </div>
      )}
      {members.error && <p className="text-sm text-red-500">{members.error}</p>}
    </div>
  );
}

export const ClubMembers = () => <ClubPage>{(club) => <ClubMembersBody key={club.id} club={club} />}</ClubPage>;

// Re-exported for ClubManage.jsx.
export { ClubPage, ClubHeader, CalendarDays };
