// src/pages/ClubEvents.jsx
// A club's calendar and attendance (NHS, Key Club…). JROTC keeps its own
// Events and Attendance pages. Database rules: supabase/migrations/*_club_events_attendance.sql.
//
//   * Members see the calendar, check themselves in with the code a leader
//     shows during a meeting, and see their own attendance.
//   * Roles with "Manage events" ticked (Roles & Permissions) add, edit, cancel
//     and delete events; with "Take attendance" or "Manage events" they take
//     attendance, open check-in and see member totals.
//
// ClubEventsPanel takes the club as a prop so a portal-wide org switcher can
// drive it: <ClubEventsPanel org={activeOrg} />. The default export picks the
// club from ?org=<id>, else the user's first club.

import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useActiveOrg } from '../contexts/OrgContext';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import AdminPageHeader from '../components/AdminPageHeader';
import { downloadCsv } from '../lib/orgs';
import { hasPermission } from '../lib/permissions';
import {
  CalendarDays, Plus, MapPin, Clock, Loader2, Pencil, Trash2, Ban, RotateCcw,
  ClipboardCheck, KeyRound, X, Download, CheckCircle,
} from 'lucide-react';
import { KINDS, KIND_LABEL, STATUSES, STATUS_STYLE, STATUS_LABEL, eventTimes, isLive, localDate, localTime } from '../lib/clubEvents';
import { ListSkeleton } from '../components/Skeleton';
import { useUndoableDelete } from '../contexts/UndoContext';
import { useOptimistic } from '../hooks/useOptimistic';
import AsyncButton from '../components/AsyncButton';

const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-yellow-500 focus:border-transparent outline-none';
const label = 'block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1';
const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
const btn = 'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50';

const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const whenText = (ev) => (ev.all_day ? 'All day'
  : `${fmtTime(ev.starts_at)}${ev.ends_at ? ` – ${fmtTime(ev.ends_at)}` : ''}`);

// ── Event form ──────────────────────────────────────────────────────────────

const blankForm = () => ({
  title: '', kind: 'meeting', date: localDate(new Date()), startTime: '15:00', endTime: '16:00',
  allDay: false, location: '', description: '', takeAttendance: true,
});

const formFrom = (ev) => {
  const s = new Date(ev.starts_at);
  return {
    title: ev.title, kind: ev.kind, date: localDate(s), startTime: localTime(s),
    endTime: ev.ends_at ? localTime(new Date(ev.ends_at)) : '', allDay: ev.all_day,
    location: ev.location || '', description: ev.description || '', takeAttendance: ev.take_attendance,
  };
};

const EventForm = ({ org, event, onDone }) => {
  const [form, setForm] = useState(event ? formFrom(event) : blankForm());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.title.trim() || !form.date) { setErr('Add a title and a date.'); return; }
    setSaving(true); setErr('');
    try {
      const row = {
        title: form.title.trim(), kind: form.kind,
        location: form.location.trim() || null, description: form.description.trim() || null,
        take_attendance: form.takeAttendance, ...eventTimes(form),
      };
      if (event) must(await supabase.from('org_events').update(row).eq('id', event.id));
      else must(await supabase.from('org_events').insert({ ...row, organization_id: org.id }));
      onDone();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${card} p-5 space-y-4`}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
          {event ? 'Edit event' : 'Add to the calendar'}
        </h3>
        <button onClick={onDone} className="text-slate-400 hover:text-slate-600" aria-label="Close"><X size={16} /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={label}>Title<span className="text-red-500 ml-0.5">*</span></label>
          <input className={input} value={form.title} maxLength={160} onChange={e => set('title', e.target.value)} placeholder="General meeting" />
        </div>
        <div>
          <label className={label}>Type</label>
          <select className={input} value={form.kind} onChange={e => set('kind', e.target.value)}>
            {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Date<span className="text-red-500 ml-0.5">*</span></label>
          <input type="date" className={input} value={form.date} onChange={e => set('date', e.target.value)} />
        </div>
        {!form.allDay && (
          <>
            <div>
              <label className={label}>Starts</label>
              <input type="time" className={input} value={form.startTime} onChange={e => set('startTime', e.target.value)} />
            </div>
            <div>
              <label className={label}>Ends</label>
              <input type="time" className={input} value={form.endTime} onChange={e => set('endTime', e.target.value)} />
            </div>
          </>
        )}
        <div className="sm:col-span-2">
          <label className={label}>Location</label>
          <input className={input} value={form.location} maxLength={200} onChange={e => set('location', e.target.value)} placeholder="Room 204" />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Details</label>
          <textarea className={input} rows={3} value={form.description} maxLength={4000} onChange={e => set('description', e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={form.allDay} onChange={e => set('allDay', e.target.checked)} /> All day
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={form.takeAttendance} onChange={e => set('takeAttendance', e.target.checked)} /> Take attendance
        </label>
      </div>
      {err && <p className="text-xs text-red-500">{err}</p>}
      <button onClick={save} disabled={saving} className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950 text-sm px-4 py-2`}>
        {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
        {event ? 'Save changes' : 'Add event'}
      </button>
    </div>
  );
};

// ── Check-in (leaders open it, members use it) ──────────────────────────────

function useCheckin(eventId, enabled) {
  const [state, setState] = useState({ id: null, isOpen: false, code: null, openUntil: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled || !eventId) return undefined;
    let alive = true;
    supabase.rpc('event_checkin_status', { p_event: eventId }).then(({ data }) => {
      const r = (data || [])[0] || {};
      if (alive) setState({ id: eventId, isOpen: !!r.is_open, code: r.code || null, openUntil: r.open_until || null });
    });
    const t = setTimeout(() => setTick(x => x + 1), 15000);
    return () => { alive = false; clearTimeout(t); };
  }, [eventId, enabled, tick]);
  const refresh = () => setTick(x => x + 1);
  return [state.id === eventId ? state : { isOpen: false, code: null, openUntil: null }, refresh];
}

const LeaderCheckin = ({ ev }) => {
  const [status, refresh] = useCheckin(ev.id, true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn) => {
    setBusy(true); setErr('');
    try { must(await fn()); refresh(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  if (status.isOpen) {
    return (
      <div className="flex flex-wrap items-center gap-3 bg-yellow-50 dark:bg-yellow-500/10 border border-yellow-300 dark:border-yellow-500/30 rounded-lg px-3 py-2">
        <KeyRound size={16} className="text-yellow-600" />
        <span className="text-xs text-slate-600 dark:text-slate-300">Check-in code</span>
        <span className="text-2xl font-black tracking-[0.3em] text-slate-900 dark:text-white">{status.code}</span>
        <span className="text-xs text-slate-500">open until {fmtTime(status.openUntil)}</span>
        <button disabled={busy} onClick={() => run(() => supabase.rpc('close_event_checkin', { p_event: ev.id }))}
          className={`${btn} bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200 ml-auto`}>Close check-in</button>
        {err && <p className="w-full text-xs text-red-500">{err}</p>}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button disabled={busy} onClick={() => run(() => supabase.rpc('open_event_checkin', { p_event: ev.id, p_minutes: 20 }))}
        className={`${btn} bg-slate-900 dark:bg-white text-white dark:text-slate-900`}>
        {busy ? <Loader2 size={12} className="animate-spin" /> : <KeyRound size={12} />} Open check-in (20 min)
      </button>
      {err && <span className="text-xs text-red-500">{err}</span>}
    </div>
  );
};

const MemberCheckin = ({ ev, myStatus }) => {
  const [status, refresh] = useCheckin(ev.id, !myStatus);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (myStatus || !status.isOpen) return null;
  const submit = async () => {
    setBusy(true); setErr('');
    try { must(await supabase.rpc('check_in_event', { p_event: ev.id, p_code: code })); refresh(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="CODE"
        className={`${input} w-28 tracking-[0.3em] font-black uppercase`} aria-label="Check-in code" />
      <button onClick={submit} disabled={busy || code.trim().length < 6}
        className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`}>
        {busy ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle size={12} />} Check in
      </button>
      {err && <span className="text-xs text-red-500">{err}</span>}
    </div>
  );
};

// ── Attendance sheet (leaders) ──────────────────────────────────────────────

const AttendanceSheet = ({ ev, members, records }) => {
  const [err, setErr] = useState('');
  const byUser = useMemo(() => Object.fromEntries(records.map(r => [r.user_id, r])), [records]);
  // Optimistic: the status button lights up on tap; the save follows and a
  // failure puts the old status back.
  const opt = useOptimistic();
  const statusOf = (userId) => opt.read(`${ev.id}:${userId}`, byUser[userId]?.status ?? null);
  const mark = (userId, status) => {
    setErr('');
    const current = byUser[userId]?.status ?? null;
    const shown = statusOf(userId);
    const next = shown === status ? null : status;
    opt.set(`${ev.id}:${userId}`, current, next, async () => {
      const q = supabase.from('org_attendance');
      // Tap the marked status again to clear it. Only status can be updated.
      if (!next) { if (current) must(await q.delete().eq('event_id', ev.id).eq('user_id', userId)); }
      else if (current) must(await q.update({ status: next }).eq('event_id', ev.id).eq('user_id', userId));
      else must(await q.insert({ event_id: ev.id, user_id: userId, status: next }));
    }, { errorMessage: 'Couldn\'t save attendance. Please try again.' });
  };
  const markRest = async (status) => {
    setErr('');
    const rows = members.filter(m => !byUser[m.user_id]).map(m => ({ event_id: ev.id, user_id: m.user_id, status }));
    if (!rows.length) return;
    try { must(await supabase.from('org_attendance').insert(rows)); } catch (e) { setErr(e.message); }
  };
  const counts = STATUSES.map(([k, l]) => `${records.filter(r => r.status === k).length} ${l.toLowerCase()}`).join(' · ');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>{counts} · {members.length - records.filter(r => members.some(m => m.user_id === r.user_id)).length} not marked</span>
        <AsyncButton onClick={() => markRest('absent')} spinnerSize={12} className="ml-auto inline-flex items-center gap-1.5 underline hover:text-slate-700 dark:hover:text-slate-300 disabled:opacity-60">
          Mark the rest absent
        </AsyncButton>
      </div>
      {err && <p className="text-xs text-red-500">{err}</p>}
      <ul className="divide-y divide-slate-100 dark:divide-white/5">
        {members.map(m => {
          const r = byUser[m.user_id];
          return (
            <li key={m.user_id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="text-sm text-slate-800 dark:text-slate-200 flex-1 min-w-[8rem]">
                {m.full_name}
                {r?.method === 'self' && <span className="ml-1 text-[10px] text-slate-400">(checked in)</span>}
              </span>
              <div className="flex gap-1">
                {STATUSES.map(([k, l, c]) => (
                  <button key={k} onClick={() => mark(m.user_id, k)} title={l} aria-pressed={statusOf(m.user_id) === k}
                    className={`w-8 h-7 text-[11px] font-black rounded-md transition-colors ${statusOf(m.user_id) === k ? c : 'bg-slate-100 dark:bg-white/5 text-slate-500'}`}>
                    {l[0]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// ── Event card ──────────────────────────────────────────────────────────────

const EventCard = ({ ev, canManage, canEditEvents, members, records, myRecord, onEdit }) => {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const liveNow = !ev.cancelled && ev.take_attendance && isLive(ev);
  const act = async (fn) => { setErr(''); try { must(await fn()); } catch (e) { setErr(e.message); } };
  // Hidden at once with an Undo toast; deleted (with its attendance) after 5 seconds.
  const { removeLater } = useUndoableDelete('org_events');
  const remove = () => removeLater(ev, {
    message: `Deleted "${ev.title}"`,
    commit: async () => must(await supabase.from('org_events').delete().eq('id', ev.id)),
    onError: (e) => setErr(e.message),
  });

  return (
    <div className={`${card} p-4 space-y-3 ${ev.cancelled ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="text-center shrink-0 w-12">
          <div className="text-[10px] font-black uppercase text-yellow-600">{new Date(ev.starts_at).toLocaleDateString('en-US', { month: 'short' })}</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white leading-none">{new Date(ev.starts_at).getDate()}</div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-bold text-slate-800 dark:text-slate-200 ${ev.cancelled ? 'line-through' : ''}`}>{ev.title}</p>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500">{KIND_LABEL[ev.kind] || ev.kind}</span>
            {ev.cancelled && <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-100 text-red-700">Cancelled</span>}
            {myRecord && <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${STATUS_STYLE[myRecord.status]}`}>{STATUS_LABEL[myRecord.status]}</span>}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><CalendarDays size={11} />{fmtDay(ev.starts_at)}</span>
            <span className="inline-flex items-center gap-1"><Clock size={11} />{whenText(ev)}</span>
            {ev.location && <span className="inline-flex items-center gap-1"><MapPin size={11} />{ev.location}</span>}
          </div>
          {ev.description && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{ev.description}</p>}
        </div>
      </div>

      {!canManage && liveNow && <MemberCheckin ev={ev} myStatus={myRecord?.status} />}

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
          {ev.take_attendance && !ev.cancelled && (
            <button onClick={() => setOpen(o => !o)} className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950`}>
              <ClipboardCheck size={12} /> Attendance ({records.length}/{members.length})
            </button>
          )}
          {canEditEvents && (<>
            <button onClick={onEdit} className={`${btn} bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300`}><Pencil size={12} /> Edit</button>
            <AsyncButton onClick={() => act(() => supabase.from('org_events').update({ cancelled: !ev.cancelled }).eq('id', ev.id))}
              spinnerSize={12} icon={ev.cancelled ? <RotateCcw size={12} /> : <Ban size={12} />}
              className={`${btn} bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300`}>
              {ev.cancelled ? 'Restore' : 'Cancel'}
            </AsyncButton>
            <button onClick={remove} className={`${btn} text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10`}><Trash2 size={12} /> Delete</button>
          </>)}
          {err && <span className="text-xs text-red-500">{err}</span>}
        </div>
      )}
      {canManage && open && (
        <div className="space-y-3">
          {liveNow && <LeaderCheckin ev={ev} />}
          <AttendanceSheet ev={ev} members={members} records={records} />
        </div>
      )}
    </div>
  );
};

// ── Totals ──────────────────────────────────────────────────────────────────

const Totals = ({ org, rows, canManage }) => {
  if (!rows.length) return <p className="text-sm text-slate-400 text-center py-8">No past events with attendance yet this year.</p>;
  const exportCsv = () => downloadCsv(
    `${org.slug}-attendance.csv`,
    ['Name', 'Present', 'Late', 'Excused', 'Absent', 'Not marked', 'Events', 'Attendance %'],
    rows.map(r => [r.full_name, r.present, r.late, r.excused, r.absent, r.unmarked, r.events, r.rate ?? '']),
  );
  return (
    <div className={`${card} overflow-x-auto`}>
      {canManage && (
        <div className="flex justify-end p-2">
          <button onClick={exportCsv} className={`${btn} bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300`}><Download size={12} /> CSV</button>
        </div>
      )}
      <table className="w-full text-sm">
        <thead className="text-[10px] uppercase text-slate-400">
          <tr>
            <th className="text-left px-3 py-2">Name</th>
            {['Present', 'Late', 'Excused', 'Absent', 'Not marked', 'Rate'].map(h => <th key={h} className="px-2 py-2 text-right">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-slate-700 dark:text-slate-300">
          {rows.map(r => (
            <tr key={r.user_id}>
              <td className="px-3 py-1.5">{r.full_name}</td>
              <td className="px-2 text-right">{r.present}</td>
              <td className="px-2 text-right">{r.late}</td>
              <td className="px-2 text-right">{r.excused}</td>
              <td className="px-2 text-right">{r.absent}</td>
              <td className="px-2 text-right">{r.unmarked}</td>
              <td className="px-2 text-right font-bold">{r.rate == null ? '—' : `${r.rate}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 py-2 text-[11px] text-slate-400">This school year. Rate = present or late, out of past events since joining, not counting excused.</p>
    </div>
  );
};

// ── Panel ───────────────────────────────────────────────────────────────────

export function ClubEventsPanel({ org }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const orgId = org?.id;
  // Role permissions (Roles & Permissions): "Manage events" adds, edits and
  // deletes events; "Take attendance" (or Manage events) runs attendance.
  const canEditEvents = !!org && hasPermission(org.perms, 'manage_events');
  const canManage = canEditEvents || (!!org && hasPermission(org.perms, 'take_attendance'));
  const showAttendance = !!org && (org.modules || []).includes('attendance');

  const [events, setEvents] = useState({ key: null, rows: [] });
  const [att, setAtt] = useState({ key: null, rows: [] });
  const [members, setMembers] = useState({ key: null, rows: [] });
  const [totals, setTotals] = useState({ key: null, rows: [] });
  const [view, setView] = useState('upcoming');
  const [editing, setEditing] = useState(null);  // null | 'new' | event

  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.from('org_events').select('*').eq('organization_id', orgId).order('starts_at'),
      ['org_events'],
      rows => setEvents({ key: orgId, rows: rows || [] }),
      () => setEvents({ key: orgId, rows: [] }),
    );
  }, [orgId]);

  useEffect(() => {
    if (!orgId || !uid || !showAttendance) return undefined;
    return live(
      () => {
        let q = supabase.from('org_attendance').select('*').eq('organization_id', orgId);
        if (!canManage) q = q.eq('user_id', uid);
        return q;
      },
      ['org_attendance'],
      rows => setAtt({ key: orgId, rows: rows || [] }),
      () => setAtt({ key: orgId, rows: [] }),
    );
  }, [orgId, uid, canManage, showAttendance]);

  useEffect(() => {
    if (!orgId || !canManage) return undefined;
    return live(
      () => supabase.rpc('org_members', { p_org: orgId }),
      ['memberships'],
      rows => setMembers({ key: orgId, rows: (rows || []).filter(m => m.status === 'active') }),
      () => setMembers({ key: orgId, rows: [] }),
    );
  }, [orgId, canManage]);

  useEffect(() => {
    if (!orgId || !showAttendance || view !== 'totals') return undefined;
    return live(
      () => supabase.rpc('org_attendance_summary', { p_org: orgId }),
      ['org_attendance', 'org_events', 'memberships'],
      rows => setTotals({ key: orgId, rows: rows || [] }),
      () => setTotals({ key: orgId, rows: [] }),
    );
  }, [orgId, showAttendance, view]);

  const evRows = events.key === orgId ? events.rows : [];
    const memberRows = members.key === orgId ? members.rows : [];
  const totalRows = totals.key === orgId ? totals.rows : [];
  const loading = !!orgId && events.key !== orgId;

  const byEvent = useMemo(() => {
    const out = {};
    for (const r of att.key === orgId ? att.rows : []) (out[r.event_id] ||= []).push(r);
    return out;
  }, [att, orgId]);

  const now = Date.now();
  const { visible: visibleEvents } = useUndoableDelete('org_events');
  const upcoming = evRows.filter(e => isLive(e, now) || new Date(e.starts_at).getTime() > now);
  const past = evRows.filter(e => !upcoming.includes(e)).reverse();
  const shown = visibleEvents(view === 'upcoming' ? upcoming : past);

  if (!org) return null;

  const tabs = [['upcoming', `Upcoming (${upcoming.length})`], ['past', 'Past'], ...(showAttendance ? [['totals', 'Attendance']] : [])];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex bg-slate-100 dark:bg-white/5 rounded-lg p-1">
          {tabs.map(([k, l]) => (
            <button key={k} onClick={() => setView(k)}
              className={`text-xs font-bold px-3 py-1 rounded-md transition-colors ${view === k ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
              {l}
            </button>
          ))}
        </div>
        {canEditEvents && !editing && (
          <button onClick={() => setEditing('new')} className={`${btn} bg-yellow-500 hover:bg-yellow-400 text-slate-950 ml-auto`}>
            <Plus size={12} /> Add event
          </button>
        )}
      </div>

      {editing && (
        <EventForm key={editing === 'new' ? 'new' : editing.id} org={org}
          event={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
      )}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : view === 'totals' ? (
        <Totals org={org} rows={totalRows} canManage={canManage} />
      ) : shown.length === 0 ? (
        <div className="text-center py-12 text-slate-400 dark:text-slate-600">
          <CalendarDays size={32} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-bold">{view === 'upcoming' ? 'Nothing on the calendar yet' : 'No past events'}</p>
          {canEditEvents && view === 'upcoming' && <p className="text-xs mt-1">Add your next meeting so members know when to come.</p>}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map(ev => (
            <EventCard key={ev.id} ev={ev} canManage={canManage} canEditEvents={canEditEvents}
              members={memberRows} records={byEvent[ev.id] || []}
              myRecord={(byEvent[ev.id] || []).find(r => r.user_id === uid)}
              onEdit={() => setEditing(ev)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

// The calendar of the club picked in the sidebar's organization switcher.
export default function ClubEvents() {
  const { activeOrg, loading } = useActiveOrg();
  if (activeOrg && activeOrg.template === 'jrotc') return <Navigate to="/admin/my" replace />;
  const org = activeOrg && activeOrg.level > 0 && (activeOrg.modules || []).includes('events') ? activeOrg : null;

  return (
    <div className="p-4 md:p-6 space-y-6">
      <AdminPageHeader
        title={org ? `${org.shortName || org.name} Calendar` : 'Club Calendar'}
        meta={org ? 'Meetings, events and attendance' : null}
        icon={CalendarDays}
      />
      {loading ? (
        <ListSkeleton rows={4} />
      ) : org ? (
        <ClubEventsPanel key={org.id} org={org} />
      ) : (
        <div className="text-center py-12 text-slate-400 dark:text-slate-600">
          <CalendarDays size={32} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-bold">{activeOrg ? `${activeOrg.name} doesn't use the calendar` : "You're not an active member of a club yet"}</p>
          <Link to="/admin/organizations" className="text-xs underline mt-1 inline-block">{activeOrg ? 'See all clubs' : 'Find a club to join'}</Link>
        </div>
      )}
    </div>
  );
}
