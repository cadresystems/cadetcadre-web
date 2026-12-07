// src/pages/AdminServiceHours.jsx
// Service hours for any organization the user belongs to (JROTC, NHS, Key Club…).
// Each organization sets who logs and who reviews (organizations.settings.service_hours);
// JROTC keeps its rules: command 45+ log their own, staff 70+ review.

import React, { useState, useEffect, useMemo } from 'react';
import { hasPermission } from '../lib/permissions';
import { supabase } from '../lib/supabase';
import { live, must } from '../lib/db';
import { rowsToDocs } from '../lib/rows';
import { useAuth } from '../contexts/AuthContext';
import AdminPageHeader from '../components/AdminPageHeader';
import { writeLog } from '../lib/writeLog';
import { useActiveOrg } from '../contexts/OrgContext';
import { useMyOrganizations, hoursRules, hoursYearStart, downloadCsv } from '../lib/orgs';
import {
  Clock, CheckCircle, XCircle, Plus, User, Calendar,
  Phone, ChevronDown, ChevronUp, Loader2, Award, Download, FileText,
} from 'lucide-react';

const STATUS_STYLES = {
  pending:  'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300',
  approved: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300',
  rejected: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
};

const StatusChip = ({ status }) => (
  <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${STATUS_STYLES[status] || STATUS_STYLES.pending}`}>
    {status === 'pending'  && <Clock size={9} />}
    {status === 'approved' && <CheckCircle size={9} />}
    {status === 'rejected' && <XCircle size={9} />}
    {status}
  </span>
);

const fmt = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// ── Submit form ────────────────────────────────────────────────────────────────
const SubmitForm = ({ userData, user, org, onDone }) => {
  const [form, setForm] = useState({
    activityName: '', date: '', timeIn: '', timeOut: '',
    totalHours: '', contactName: '', contactPhone: '', description: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.activityName || !form.date || !form.totalHours || !form.contactName) {
      setErr('Fill in all required fields.');
      return;
    }
    const hrs = parseFloat(form.totalHours);
    if (isNaN(hrs) || hrs <= 0) { setErr('Total hours must be a positive number.'); return; }
    setSaving(true); setErr('');
    try {
      must(await supabase.from('service_hours').insert({
        organization_id: org.id,
        submitted_by: user.uid,
        linked_user_id: user.uid,
        cadet_name: userData?.fullName || '',
        company: org.template === 'jrotc' ? (userData?.company || '') : null,
        activity_name: form.activityName.trim(),
        date: form.date,
        time_in: form.timeIn,
        time_out: form.timeOut,
        total_hours: hrs,
        contact_name: form.contactName.trim(),
        contact_phone: form.contactPhone.trim(),
        description: form.description.trim() || null,
        status: 'pending',
      }));
      onDone();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const field = (label, key, type = 'text', required = false, placeholder = '') => (
    <div>
      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <input
        type={type}
        value={form[key]}
        onChange={e => set(key, e.target.value)}
        placeholder={placeholder}
        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-yellow-500 focus:border-transparent outline-none"
      />
    </div>
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl p-5 space-y-4">
      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">Submit Service Hours</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">{field('Activity / Event Name', 'activityName', 'text', true)}</div>
        {field('Date', 'date', 'date', true)}
        {field('Time In', 'timeIn', 'text', false, 'e.g. 9:00 AM')}
        {field('Time Out', 'timeOut', 'text', false, 'e.g. 1:00 PM')}
        <div>
          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
            Total Hours<span className="text-red-500 ml-0.5">*</span>
          </label>
          <input
            type="number"
            value={form.totalHours}
            onChange={e => set('totalHours', e.target.value)}
            min="0.1"
            step="0.5"
            placeholder="0.5"
            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-yellow-500 focus:border-transparent outline-none"
          />
        </div>
        {field('Contact Person Name', 'contactName', 'text', true)}
        {field('Contact Phone', 'contactPhone', 'tel')}
        <div className="sm:col-span-2">{field('What did you do? (optional)', 'description')}</div>
      </div>
      {err && <p className="text-xs text-red-500">{err}</p>}
      <button
        onClick={submit}
        disabled={saving}
        className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
      >
        {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
        Submit Hours
      </button>
    </div>
  );
};

// ── Entry card ─────────────────────────────────────────────────────────────────
const EntryCard = ({ entry, canReview: canReviewOrg, isOwn, onApprove, onReject }) => {
  const canReview = canReviewOrg && !isOwn;
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);

  const act = async (action) => {
    setLoading(true);
    await action();
    setLoading(false);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer select-none"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{entry.activityName}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs text-slate-500">{fmt(entry.submittedAt)}</span>
            {canReviewOrg && <span className="text-xs text-slate-400 dark:text-slate-500">· {entry.cadetName}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-sm font-black text-yellow-600 dark:text-yellow-400">{entry.totalHours}h</span>
          <StatusChip status={entry.status} />
          {expanded ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 border-t border-slate-100 dark:border-white/5 pt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <Info icon={Calendar} label="Date" value={entry.date || '—'} />
            <Info icon={Clock} label="Hours" value={`${entry.timeIn || '—'} → ${entry.timeOut || '—'}`} />
            <Info icon={User} label="Contact" value={entry.contactName || '—'} />
            <Info icon={Phone} label="Phone" value={entry.contactPhone || '—'} />
            {entry.description && <div className="col-span-2"><Info icon={FileText} label="Details" value={entry.description} /></div>}
            {entry.reviewNote && <div className="col-span-2"><Info icon={CheckCircle} label="Reviewer note" value={entry.reviewNote} /></div>}
          </div>

          {canReview && entry.status === 'pending' && (
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => act(onApprove)}
                disabled={loading}
                className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle size={12} />}
                Approve
              </button>
              <button
                onClick={() => act(onReject)}
                disabled={loading}
                className="flex items-center gap-1.5 bg-red-500 hover:bg-red-400 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                <XCircle size={12} />
                Reject
              </button>
            </div>
          )}
          {canReview && entry.status !== 'pending' && (
            <div className="pt-1">
              <button
                onClick={() => act(() => onApprove('pending'))}
                disabled={loading}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 underline"
              >
                Reset to Pending
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Info = ({ icon: Icon, label, value }) => (
  <div className="flex items-start gap-1.5">
    <Icon size={11} className="text-slate-400 mt-0.5 shrink-0" />
    <div>
      <span className="block text-[9px] text-slate-400 uppercase font-bold">{label}</span>
      <span className="text-slate-700 dark:text-slate-300">{value}</span>
    </div>
  </div>
);

// ── Main page ──────────────────────────────────────────────────────────────────
const HOURS_TIMESTAMPS = ['submittedAt', 'reviewedAt'];

export default function AdminServiceHours({ hideHeader = false }) {
  const { user, userData } = useAuth();
  const { orgs, loading: orgsLoading } = useMyOrganizations();
  const hoursOrgs = useMemo(
    () => orgs.filter(o => o.membershipStatus === 'active' && o.level > 0 && o.modules.includes('service_hours')),
    [orgs],
  );
  // On its own page the organization follows the portal's switcher; inside
  // the JROTC staff hub (hideHeader) it starts on JROTC and switches locally,
  // so the hub's nav stays on JROTC.
  const { activeOrg, setActiveOrg } = useActiveOrg();
  const [localOrgId, setLocalOrgId] = useState(null);
  const orgId = hideHeader ? localOrgId : activeOrg?.id;
  const setOrgId = hideHeader ? setLocalOrgId : setActiveOrg;
  const org = hoursOrgs.find(o => o.id === orgId) || hoursOrgs.find(o => o.template === 'jrotc') || hoursOrgs[0] || null;
  const rules = hoursRules(org);
  // "Manage service hours" (Roles & Permissions) reviews and logs for others.
  const canReview = !!org && hasPermission(org.perms, 'manage_service_hours');
  const canSubmit = !!org && org.level >= rules.submitLevel;

  const uid = user?.uid;
  const orgKey = org?.id;
  const listKey = orgKey ? `${orgKey}:${canReview}` : null;
  const [list, setList] = useState({ key: null, rows: [] });
  const [sum, setSum] = useState({ key: null, rows: [] });
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('entries');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!uid || !orgKey) return undefined;
    const key = `${orgKey}:${canReview}`;
    return live(
      () => {
        let q = supabase.from('service_hours').select('*').eq('organization_id', orgKey);
        if (!canReview) q = q.eq('linked_user_id', uid);
        return q.order('submitted_at', { ascending: false });
      },
      ['service_hours'],
      rows => setList({ key, rows: rowsToDocs(rows, HOURS_TIMESTAMPS) }),
      () => setList({ key, rows: [] }),
    );
  }, [uid, orgKey, canReview]);

  useEffect(() => {
    if (!orgKey || !canReview) return undefined;
    return live(
      () => supabase.rpc('org_hours_summary', { p_org: orgKey }),
      ['service_hours', 'memberships'],
      rows => setSum({ key: orgKey, rows: rows || [] }),
      () => setSum({ key: orgKey, rows: [] }),
    );
  }, [orgKey, canReview]);

  const entries = useMemo(() => (list.key === listKey ? list.rows : []), [list, listKey]);
  const loading = orgsLoading || (!!listKey && list.key !== listKey);
  const summary = canReview && sum.key === orgKey ? sum.rows : [];

  const setStatus = async (id, status) => {
    must(await supabase.from('service_hours').update({ status }).eq('id', id));
    if (status !== 'pending') writeLog(`${status === 'approved' ? 'Approved' : 'Rejected'} service hours: ${id}`);
  };

  const filtered = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter(e => e.status === filter);
  }, [entries, filter]);

  const yearStart = hoursYearStart(rules.yearStart);
  const mine = entries.filter(e => e.linkedUid === user?.uid);
  const myApproved = mine.filter(e => e.status === 'approved').reduce((s, e) => s + Number(e.totalHours || 0), 0);
  const myApprovedYear = mine.filter(e => e.status === 'approved' && (e.date || '') >= yearStart)
    .reduce((s, e) => s + Number(e.totalHours || 0), 0);
  const totalPending = entries.filter(e => e.status === 'pending').length;
  // The organization's own yearly requirement (Clubs page / unit settings).
  // No built-in state goal: requirements differ by state and district.
  const goal = rules.required;
  const goalLabel = `Goal (${rules.required}h)`;

  const exportEntries = () => downloadCsv(
    `${org.slug}-service-hours.csv`,
    ['Name', 'Activity', 'Date', 'Hours', 'Status', 'Contact', 'Contact phone', 'Details', 'Submitted'],
    filtered.map(e => [e.cadetName, e.activityName, e.date, e.totalHours, e.status, e.contactName,
                       e.contactPhone, e.description, e.submittedAt?.toDate?.().toISOString().slice(0, 10)]),
  );
  const exportSummary = () => downloadCsv(
    `${org.slug}-service-hours-totals.csv`,
    ['Name', 'Approved this year', 'Pending this year', 'Approved all time', 'Required', 'Met'],
    summary.map(r => [r.full_name, r.approved_year, r.pending_year, r.approved_total, r.required ?? '',
                      r.required == null ? '' : Number(r.approved_year) >= Number(r.required) ? 'yes' : 'no']),
  );

  const header = !hideHeader && (
    <AdminPageHeader
      title="Service Hours"
      subtitle={!org ? 'Log and track community service hours'
        : canReview ? `Review ${org.name} service hours` : `Log and track your ${org.name} service hours`}
      icon={Award}
    />
  );

  if (!orgsLoading && !org) {
    return (
      <div className={hideHeader ? 'w-full' : 'p-4 md:p-6 space-y-6'}>
        {header}
        <div className="text-center py-12 text-slate-400 dark:text-slate-600">
          <Award size={32} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-bold">No organizations with service hours</p>
          <p className="text-xs mt-1">Join a club on the Clubs page to log hours with it.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={hideHeader ? 'w-full space-y-6' : 'p-4 md:p-6 space-y-6'}>
      {header}

      {hoursOrgs.length > 1 && (
        <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-white/5 rounded-lg p-1 w-fit">
          {hoursOrgs.map(o => (
            <button
              key={o.id}
              onClick={() => { setOrgId(o.id); setShowForm(false); setFilter('all'); setView('entries'); }}
              className={`text-xs font-bold px-3 py-1 rounded-md transition-colors ${org?.id === o.id ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              {o.shortName || o.name}
            </button>
          ))}
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {canReview ? (
          <>
            <Stat label="Total Submissions" value={entries.length} />
            <Stat label="Pending Review" value={totalPending} accent />
            <Stat label="Approved" value={entries.filter(e=>e.status==='approved').length} />
            <Stat label={goal != null ? 'Members at goal' : 'Rejected'}
                  value={goal != null
                    ? `${summary.filter(r => Number(r.approved_year) >= Number(r.required)).length}/${summary.length}`
                    : entries.filter(e=>e.status==='rejected').length} />
          </>
        ) : (
          <>
            <Stat label="My Total" value={mine.reduce((s,e)=>s+Number(e.totalHours||0),0).toFixed(1) + 'h'} />
            <Stat label="Approved" value={myApproved.toFixed(1) + 'h'} accent />
            <Stat label="Pending" value={mine.filter(e=>e.status==='pending').length} />
            {goal != null
              ? <Stat label={goalLabel} value={`${Math.min(100, Math.round(myApprovedYear / goal * 100))}%`} />
              : <Stat label="This year" value={myApprovedYear.toFixed(1) + 'h'} />}
          </>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {canReview && (
          <div className="flex gap-1 bg-slate-100 dark:bg-white/5 rounded-lg p-1">
            {[['entries', 'Entries'], ['members', 'Member totals']].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setView(k)}
                className={`text-xs font-bold px-3 py-1 rounded-md transition-colors ${view === k ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {view === 'entries' && (
          <div className="flex gap-1 bg-slate-100 dark:bg-white/5 rounded-lg p-1">
            {['all', 'pending', 'approved', 'rejected'].map(s => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`text-xs font-bold px-3 py-1 rounded-md capitalize transition-colors ${filter === s ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex gap-2">
          {canReview && (
            <button
              onClick={view === 'members' ? exportSummary : exportEntries}
              className="flex items-center gap-1.5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 font-bold text-xs px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              <Download size={13} />
              Export CSV
            </button>
          )}
          {canSubmit && (
            <button
              onClick={() => setShowForm(f => !f)}
              className="flex items-center gap-1.5 bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black text-xs px-3 py-2 rounded-lg transition-colors"
            >
              <Plus size={13} />
              {showForm ? 'Cancel' : 'Log Hours'}
            </button>
          )}
        </div>
      </div>

      {canSubmit && showForm && org && (
        <SubmitForm userData={userData} user={user} org={org} onDone={() => setShowForm(false)} />
      )}

      {view === 'members' && canReview ? (
        <MemberTotals rows={summary} />
      ) : loading ? (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-yellow-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-400 dark:text-slate-600">
          <Award size={32} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-bold">No submissions</p>
          <p className="text-xs mt-1">{filter !== 'all' ? `No ${filter} entries` : 'No service hours logged yet'}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(e => (
            <EntryCard
              key={e.id}
              entry={e}
              canReview={canReview}
              isOwn={e.linkedUid === user?.uid}
              onApprove={(status = 'approved') => setStatus(e.id, status)}
              onReject={() => setStatus(e.id, 'rejected')}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const MemberTotals = ({ rows }) => (
  rows.length === 0 ? (
    <p className="text-center py-12 text-sm text-slate-400">No active members yet.</p>
  ) : (
    <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-white/5">
            <th className="px-4 py-2">Member</th>
            <th className="px-4 py-2 text-right">This year</th>
            <th className="px-4 py-2 text-right">Pending</th>
            <th className="px-4 py-2 text-right">All time</th>
            <th className="px-4 py-2 text-right">Goal</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const met = r.required != null && Number(r.approved_year) >= Number(r.required);
            return (
              <tr key={r.user_id} className="border-b last:border-0 border-slate-100 dark:border-white/5 text-slate-700 dark:text-slate-300">
                <td className="px-4 py-2 font-bold">{r.full_name}</td>
                <td className="px-4 py-2 text-right">{Number(r.approved_year).toFixed(1)}h</td>
                <td className="px-4 py-2 text-right text-slate-400">{Number(r.pending_year).toFixed(1)}h</td>
                <td className="px-4 py-2 text-right">{Number(r.approved_total).toFixed(1)}h</td>
                <td className={`px-4 py-2 text-right font-bold ${met ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {r.required == null ? '—' : met ? 'Met' : `${Math.max(0, Number(r.required) - Number(r.approved_year)).toFixed(1)}h to go`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  )
);

const Stat = ({ label, value, accent }) => (
  <div className={`rounded-xl p-3 border ${accent ? 'bg-yellow-50 dark:bg-yellow-500/10 border-yellow-200 dark:border-yellow-500/20' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10'}`}>
    <p className={`text-lg font-black ${accent ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-800 dark:text-slate-200'}`}>{value}</p>
    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5">{label}</p>
  </div>
);
