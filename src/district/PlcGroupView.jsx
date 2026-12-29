// One PLC: its leader and people, and its meetings with attendance and notes.
// Used by the district portal (/admin/district/plcs/:id) and by instructors
// in their school portal (/admin/plc). What each person may do is checked by
// the database (20261221040000_district_plcs.sql); the page only hides what
// they can't use:
//   canManage (the district's Commander): rename, change leader, move people,
//     delete the group;
//   leader or Commander: record meetings, attendance and notes;
//   everyone else who sees it: read.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown, UserPlus, Trash2, Plus, ChevronDown, ChevronUp, Save, Pencil, X, Check, CalendarDays, NotebookPen,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useUndoableDelete } from '../contexts/UndoContext';
import { useOptimistic } from '../hooks/useOptimistic';
import AsyncButton from '../components/AsyncButton';
import { SkeletonBlock, RowsSkeleton } from '../components/Skeleton';
import { attendanceSummary } from './districts';
import { card, btnPrimary, btnGhost, btnDanger, input, label, muted, fmtDate } from './ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

const STATUS = [
  { key: 'present', label: 'Present', on: 'bg-emerald-600 text-white border-emerald-600' },
  { key: 'absent', label: 'Absent', on: 'bg-red-600 text-white border-red-600' },
  { key: 'excused', label: 'Excused', on: 'bg-amber-500 text-slate-950 border-amber-500' },
];
const today = () => new Date().toLocaleDateString('en-CA');

export default function PlcGroupView({ groupId, networkId, canManage = false, onDeleted }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [group, setGroup] = useState(null);
  const [people, setPeople] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [marks, setMarks] = useState({});
  const [instructors, setInstructors] = useState([]);
  const [groupNames, setGroupNames] = useState({});
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [openMeeting, setOpenMeeting] = useState(null);
  const members = useUndoableDelete('plc_members');
  const meetingDeletes = useUndoableDelete('plc_meetings');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try {
      const g = must(await supabase.from('plc_groups').select('*').eq('id', groupId).maybeSingle());
      if (!g) { setError('This PLC no longer exists, or you are not part of it.'); setLoaded(true); retry.ok(); return; }
      const [p, m] = await Promise.all([
        supabase.rpc('plc_group_people', { p_group: groupId }),
        supabase.from('plc_meetings').select('*').eq('group_id', groupId).order('met_on', { ascending: false }),
      ]);
      const ms = must(m) || [];
      const a = ms.length
        ? must(await supabase.from('plc_attendance').select('meeting_id, user_id, status').in('meeting_id', ms.map(x => x.id)))
        : [];
      const byMeeting = {};
      for (const r of a || []) (byMeeting[r.meeting_id] ||= {})[r.user_id] = r.status;
      setGroup(g); setPeople(must(p) || []); setMeetings(ms); setMarks(byMeeting); setError('');
      if (canManage && networkId) {
        const [ins, groups] = await Promise.all([
          supabase.rpc('district_instructors', { p_network: networkId }),
          supabase.from('plc_groups').select('id, name').eq('network_id', networkId),
        ]);
        setInstructors(must(ins) || []);
        setGroupNames(Object.fromEntries((must(groups) || []).map(x => [x.id, x.name])));
      }
      retry.ok();
    } catch (e) {
      setError(e.message || String(e));
      retry.failed(e, () => { setError(''); return load(); });
    } finally {
      setLoaded(true);
    }
  }, [groupId, canManage, networkId, retry]);

  useEffect(() => { load(); }, [load]);

  const canLead = !!group && (group.leader_id === user?.id || canManage);
  const leader = people.find(p => p.is_leader);
  const others = members.visible(people.filter(p => !p.is_leader), 'user_id');
  // Attendance is taken for the leader and the members.
  const roll = [leader, ...others].filter(Boolean);

  if (!loaded) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-28 rounded-2xl" />
        <div className={card}><RowsSkeleton rows={4} /></div>
      </div>
    );
  }
  if (!group) return <div className={`${card} ${muted}`} role="alert">{error}</div>;

  const removeMember = (p) => members.removeLater(p, {
    idField: 'user_id',
    message: `${p.full_name} removed from ${group.name}`,
    commit: async () => { must(await supabase.from('plc_members').delete().eq('group_id', groupId).eq('user_id', p.user_id)); await load(); },
  });

  const deleteGroup = async () => {
    const ok = await confirm(`${group.name}, its ${meetings.length} meeting(s), attendance and notes will be deleted for good.`,
      { title: `Delete ${group.name}?`, destructive: true });
    if (!ok) return;
    try {
      must(await supabase.from('plc_groups').delete().eq('id', groupId));
      onDeleted?.();
    } catch (e) { setError(e.message); }
  };

  const newMeeting = async () => {
    try {
      const row = must(await supabase.from('plc_meetings').insert({ group_id: groupId, met_on: today() }).select().single());
      setMeetings(ms => [row, ...ms]);
      setOpenMeeting(row.id);
    } catch (e) { setError(e.message); }
  };

  const visibleMeetings = meetingDeletes.visible(meetings);

  return (
    <div className="space-y-5">
      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      <GroupHeader group={group} leader={leader} canManage={canManage} instructors={instructors}
        onSaved={load} onDelete={deleteGroup} setError={setError} />

      {/* People */}
      <section className={card} aria-labelledby="plc-people">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="plc-people" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
            People <span className="text-slate-400 font-bold">({roll.length})</span>
          </h2>
        </div>
        {roll.length === 0 && <p className={muted}>No one is in this group yet.</p>}
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {roll.map(p => (
            <li key={p.user_id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                  {p.full_name}
                  {p.is_leader && <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#B8932F] dark:text-[#C9A84C]"><Crown size={12} /> Leader</span>}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{[p.role_label, p.school_name].filter(Boolean).join(' · ')}</p>
              </div>
              {canManage && !p.is_leader && (
                <button type="button" className={btnDanger} onClick={() => removeMember(p)} aria-label={`Remove ${p.full_name}`}>
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {canManage && (
          <AddPeople groupId={groupId} group={group} instructors={instructors} groupNames={groupNames}
            inGroup={new Set(roll.map(p => p.user_id))} onAdded={load} setError={setError} />
        )}
      </section>

      {/* Meetings */}
      <section className={card} aria-labelledby="plc-meetings">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="plc-meetings" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
            Meetings <span className="text-slate-400 font-bold">({visibleMeetings.length})</span>
          </h2>
          {canLead && (
            <AsyncButton className={btnPrimary} onClick={newMeeting} icon={<Plus size={14} />}>Record a meeting</AsyncButton>
          )}
        </div>
        {visibleMeetings.length === 0 && (
          <p className={muted}>{canLead ? 'No meetings yet. Record one to take attendance and write notes.' : 'No meetings recorded yet.'}</p>
        )}
        <ul className="space-y-2">
          {visibleMeetings.map(m => (
            <Meeting key={m.id} meeting={m} roll={roll} marks={marks[m.id] || {}} canLead={canLead}
              open={openMeeting === m.id} onToggle={() => setOpenMeeting(o => (o === m.id ? null : m.id))}
              onSaved={(row) => setMeetings(ms => ms.map(x => (x.id === row.id ? row : x)))}
              onMarked={(uid, status) => setMarks(all => ({ ...all, [m.id]: { ...(all[m.id] || {}), [uid]: status } }))}
              onDelete={() => meetingDeletes.removeLater(m, {
                message: `Meeting of ${fmtDate(m.met_on)} deleted`,
                commit: async () => { must(await supabase.from('plc_meetings').delete().eq('id', m.id)); setMeetings(ms => ms.filter(x => x.id !== m.id)); },
              })} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function GroupHeader({ group, leader, canManage, instructors, onSaved, onDelete, setError }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description || '');
  const [leaderId, setLeaderId] = useState(group.leader_id || '');

  const startEditing = () => {
    setName(group.name); setDescription(group.description || ''); setLeaderId(group.leader_id || '');
    setEditing(true);
  };

  const save = async () => {
    try {
      must(await supabase.from('plc_groups').update({
        name: name.trim(), description: description.trim() || null, leader_id: leaderId || null,
      }).eq('id', group.id));
      setEditing(false);
      await onSaved();
    } catch (e) { setError(e.code === '23505' ? 'Another group in the district already has that name.' : e.message); }
  };

  if (!editing) {
    return (
      <div className={`${card} flex flex-wrap items-start gap-4`}>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white">{group.name}</h2>
          {group.description && <p className={`${muted} mt-1`}>{group.description}</p>}
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Crown size={14} className="text-[#C9A84C]" />
            {leader ? <>Led by <strong>{leader.full_name}</strong>{leader.school_name ? ` (${leader.school_name})` : ` (${leader.role_label})`}</> : 'No leader yet'}
          </p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={startEditing}><Pencil size={14} /> Edit</button>
            <button type="button" className={btnDanger} onClick={onDelete}><Trash2 size={14} /> Delete</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`${card} space-y-3`}>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="plc-name">Name</label>
          <input id="plc-name" className={input} value={name} maxLength={80} onChange={e => setName(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="plc-leader">Leader</label>
          <LeaderSelect id="plc-leader" value={leaderId} onChange={setLeaderId} instructors={instructors} />
        </div>
      </div>
      <div>
        <label className={label} htmlFor="plc-desc">Description (optional)</label>
        <input id="plc-desc" className={input} value={description} maxLength={500} placeholder="Focus, meeting place, schedule..."
          onChange={e => setDescription(e.target.value)} />
      </div>
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={() => setEditing(false)}><X size={14} /> Cancel</button>
        <AsyncButton className={btnPrimary} onClick={save} disabled={!name.trim()} icon={<Save size={14} />}>Save</AsyncButton>
      </div>
    </div>
  );
}

// Instructors (by school) and the district's own people.
export function LeaderSelect({ id, value, onChange, instructors }) {
  const ins = instructors.filter(i => i.kind === 'instructor');
  const staff = instructors.filter(i => i.kind === 'district');
  return (
    <select id={id} className={input} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">No leader yet</option>
      {staff.length > 0 && (
        <optgroup label="District staff">
          {staff.map(i => <option key={i.user_id} value={i.user_id}>{i.full_name} ({i.role_label})</option>)}
        </optgroup>
      )}
      {ins.length > 0 && (
        <optgroup label="Instructors">
          {ins.map(i => <option key={i.user_id} value={i.user_id}>{i.full_name} ({i.school_name})</option>)}
        </optgroup>
      )}
    </select>
  );
}

function AddPeople({ groupId, group, instructors, groupNames, inGroup, onAdded, setError }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const choices = instructors
    .filter(i => i.kind === 'instructor' && !inGroup.has(i.user_id))
    .sort((a, b) => (a.group_id ? 1 : 0) - (b.group_id ? 1 : 0) || (a.school_name || '').localeCompare(b.school_name || '') || a.full_name.localeCompare(b.full_name));

  const toggle = (uid) => setPicked(s => { const n = new Set(s); if (n.has(uid)) n.delete(uid); else n.add(uid); return n; });
  const add = async () => {
    try {
      must(await supabase.rpc('plc_add_members', { p_group: groupId, p_users: [...picked] }));
      setPicked(new Set()); setOpen(false);
      await onAdded();
    } catch (e) { setError(e.message); }
  };

  if (!open) {
    return (
      <button type="button" className={`${btnGhost} mt-3`} onClick={() => setOpen(true)}><UserPlus size={14} /> Add instructors</button>
    );
  }
  return (
    <div className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3">
      <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Add instructors to {group.name}</p>
      {choices.length === 0 && <p className={muted}>Every instructor in the district is already in this group.</p>}
      <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
        {choices.map(i => (
          <li key={i.user_id}>
            <label className="flex items-center gap-3 py-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#1B6CA8]" checked={picked.has(i.user_id)} onChange={() => toggle(i.user_id)} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{i.full_name}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                  {i.role_label} · {i.school_name}
                  {i.group_id && <span className="text-amber-600 dark:text-amber-400"> · now in {groupNames[i.group_id] || 'another group'}, will move</span>}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 justify-end mt-3">
        <button type="button" className={btnGhost} onClick={() => { setOpen(false); setPicked(new Set()); }}>Cancel</button>
        <AsyncButton className={btnPrimary} onClick={add} disabled={picked.size === 0} icon={<Check size={14} />}>
          Add {picked.size || ''}
        </AsyncButton>
      </div>
    </div>
  );
}

function Meeting({ meeting, roll, marks, canLead, open, onToggle, onSaved, onMarked, onDelete }) {
  const opt = useOptimistic();
  const [metOn, setMetOn] = useState(meeting.met_on);
  const [topic, setTopic] = useState(meeting.topic || '');
  const [notes, setNotes] = useState(meeting.notes || '');
  const [saved, setSaved] = useState(false);
  const dirty = metOn !== meeting.met_on || topic !== (meeting.topic || '') || notes !== (meeting.notes || '');
  const shown = Object.fromEntries(roll.map(p => [p.user_id, opt.read(`${meeting.id}:${p.user_id}`, marks[p.user_id])]));
  const sum = attendanceSummary(roll, shown);

  const save = async () => {
    const row = must(await supabase.from('plc_meetings').update({ met_on: metOn, topic: topic.trim() || null, notes: notes.trim() || null })
      .eq('id', meeting.id).select().single());
    onSaved(row);
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  };

  const mark = (uid, status) => opt.set(`${meeting.id}:${uid}`, marks[uid], status, async () => {
    must(await supabase.from('plc_attendance').upsert({ meeting_id: meeting.id, user_id: uid, status }, { onConflict: 'meeting_id,user_id' }));
    onMarked(uid, status);
  });

  return (
    <li className="rounded-xl border border-slate-200 dark:border-white/10">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] rounded-xl transition-colors">
        <CalendarDays size={16} className="text-slate-400 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
            {fmtDate(meeting.met_on)}{meeting.topic ? ` · ${meeting.topic}` : ''}
          </span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {sum.present} present · {sum.absent} absent · {sum.excused} excused{sum.unmarked ? ` · ${sum.unmarked} not marked` : ''}
            {meeting.notes ? ' · has notes' : ''}
          </span>
        </span>
        {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-4 border-t border-slate-100 dark:border-white/5">
          {canLead ? (
            <div className="grid sm:grid-cols-[180px_1fr] gap-3 pt-3">
              <div>
                <label className={label} htmlFor={`d-${meeting.id}`}>Date</label>
                <input id={`d-${meeting.id}`} type="date" className={input} value={metOn} onChange={e => setMetOn(e.target.value)} />
              </div>
              <div>
                <label className={label} htmlFor={`t-${meeting.id}`}>Topic</label>
                <input id={`t-${meeting.id}`} className={input} value={topic} maxLength={200} placeholder="What the meeting was about"
                  onChange={e => setTopic(e.target.value)} />
              </div>
            </div>
          ) : null}

          {/* Attendance */}
          <div>
            <p className={label}>Attendance</p>
            {roll.length === 0 && <p className={muted}>No one is in this group yet.</p>}
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {roll.map(p => {
                const s = shown[p.user_id];
                return (
                  <li key={p.user_id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-200 truncate">
                      {p.full_name} <span className="text-xs text-slate-400">{p.school_name || p.role_label}</span>
                    </span>
                    {canLead ? (
                      <span className="flex gap-1" role="group" aria-label={`Attendance for ${p.full_name}`}>
                        {STATUS.map(st => (
                          <button key={st.key} type="button" aria-pressed={s === st.key} onClick={() => mark(p.user_id, st.key)}
                            className={`px-2.5 py-1.5 min-h-[32px] rounded-md border text-[11px] font-bold uppercase tracking-wide transition-colors ${
                              s === st.key ? st.on : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'}`}>
                            {st.label}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {STATUS.find(st => st.key === s)?.label || 'Not marked'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Notes */}
          <div>
            <label className={`${label} flex items-center gap-1.5`} htmlFor={`n-${meeting.id}`}><NotebookPen size={12} /> Meeting notes</label>
            {canLead ? (
              <textarea id={`n-${meeting.id}`} className={`${input} min-h-[140px] resize-y`} value={notes} maxLength={20000}
                placeholder="What was discussed, decisions, follow-ups..." onChange={e => setNotes(e.target.value)} />
            ) : (
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{meeting.notes || 'No notes yet.'}</p>
            )}
          </div>

          {canLead && (
            <div className="flex flex-wrap gap-2 justify-between">
              <button type="button" className={btnDanger} onClick={onDelete}><Trash2 size={14} /> Delete meeting</button>
              <AsyncButton className={btnPrimary} onClick={save} disabled={!dirty || !metOn} icon={saved ? <Check size={14} /> : <Save size={14} />}>
                {saved ? 'Saved' : 'Save meeting'}
              </AsyncButton>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
