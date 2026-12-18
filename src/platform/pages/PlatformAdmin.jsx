import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2, Check, X, ExternalLink, Send, Copy } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { schoolSiteUrl, RESERVED_SLUGS } from '../../lib/site';
import { useAuth } from '../../contexts/AuthContext';
import { Lockup } from '../Brand';
import NetworksPanel from './NetworksPanel';
import SchoolAdminsPanel from './SchoolAdminsPanel';
import DeletionRequestsPanel, { loadDeletionRequests } from './DeletionRequestsPanel';
import '../platform.css';

// CadetCadre owner console: review school requests. Only platform admins
// (public.platform_admins) get in; the Worker and the RPCs check again.
//
// Requests come from the password-free form (public.school_leads): approving
// one creates the school and its instructor's login and emails them a link
// to set up their account (Worker /api/school-request). "Unfinished" lists
// people who stopped partway, for follow-up. Older requests made with the
// account-first form (public.school_requests, pending school) still show
// with their own Approve / Decline.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };
const SIZE = { under_50: 'Under 50', '50_100': '50 to 100', '100_200': '100 to 200', '200_plus': 'More than 200' };
const STEP = { program: 'program', school: 'school', size: 'size', you: 'name', email: 'email', finish: 'notes' };
const LEAD_COLUMNS = 'id, status, last_step, branch, school_name, city, state, district_name, cadet_range, first_name, last_name, '
  + 'title, email, phone, message, created_at, updated_at, submitted_at, school_id, reviewed_at, decision_note, invited_at, accepted_at';
const PRODUCT_NAMES = { cadetcadre: 'CadetCadre', clubcadre: 'ClubCadre', cadresystems: 'Cadre Systems' };
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

function suggestSlug(name) {
  return String(name || '').toLowerCase()
    .replace(/\b(high school|senior high|school|jrotc|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, 40);
}

function slugProblem(slug) {
  if (!slug) return 'Pick an address.';
  if (!SLUG_RE.test(slug) || /--/.test(slug) || slug.endsWith('-')) return 'Use 2 to 63 lowercase letters, numbers or single dashes.';
  if (RESERVED_SLUGS.includes(slug)) return 'That address is reserved.';
  return null;
}

const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

function RequestCard({ r, onReview, busy }) {
  const s = r.schools;
  const [note, setNote] = useState('');
  return (
    <article className="cc-card cc-req">
      <div className="cc-req__head">
        <div>
          <h3 className="cc-h3">{s.name}</h3>
          <p className="cc-listitem__meta">
            {s.slug}.cadetcadre.com · {BRANCH[s.branch] || s.branch} JROTC · {[s.city, s.state].filter(Boolean).join(', ')}
          </p>
        </div>
        <span className={`cc-badge cc-badge--${s.status}`}>{s.status}</span>
      </div>
      <dl className="cc-req__grid">
        <div><dt>Requested by</dt><dd>{r.contact_name}{r.contact_title ? `, ${r.contact_title}` : ''}</dd></div>
        <div><dt>Email</dt><dd><a className="cc-link" href={`mailto:${r.contact_email}`}>{r.contact_email}</a></dd></div>
        {r.contact_phone && <div><dt>Phone</dt><dd>{r.contact_phone}</dd></div>}
        {r.district_name && <div><dt>District</dt><dd>{r.district_name}</dd></div>}
        {r.cadet_count != null && <div><dt>Cadets</dt><dd>About {r.cadet_count}</dd></div>}
        <div><dt>Requested</dt><dd>{fmt(r.created_at)}</dd></div>
        {r.reviewed_at && <div><dt>Reviewed</dt><dd>{fmt(r.reviewed_at)}</dd></div>}
      </dl>
      {r.message && <p className="cc-req__msg">{r.message}</p>}
      {r.decision_note && <p className="cc-req__msg"><b>Note:</b> {r.decision_note}</p>}

      {s.status === 'pending' ? (
        <div className="cc-req__actions">
          <label className="cc-field">
            <span>Note <small>(optional, for your records)</small></span>
            <span className="cc-input"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Verified by phone with the SAI" /></span>
          </label>
          <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
            <button type="button" className="cc-btn cc-btn--primary" disabled={busy} onClick={() => onReview(s.id, true, note)}>
              {busy ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Approve
            </button>
            <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={() => onReview(s.id, false, note)}>
              <X size={16} /> Decline
            </button>
          </div>
        </div>
      ) : s.status === 'active' && (
        <p style={{ marginTop: 16 }}>
          <a className="cc-link" href={schoolSiteUrl(s.slug)} target="_blank" rel="noreferrer">Open public site <ExternalLink size={14} /></a>
        </p>
      )}
    </article>
  );
}

function LeadCard({ l, onApprove, onDecline, onResend, busy, result }) {
  const [note, setNote] = useState('');
  const [slug, setSlug] = useState(() => suggestSlug(l.school_name));
  const [available, setAvailable] = useState(null);
  const s = slug.trim().toLowerCase();
  const problem = slugProblem(s);
  const open = l.status === 'submitted';

  useEffect(() => {
    if (!open || problem) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('school_slug_available', { p_slug: s });
      if (live) setAvailable(error ? null : !!data);
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [s, problem, open]);

  const name = [l.first_name, l.last_name].filter(Boolean).join(' ');
  const badge = l.status === 'draft' ? 'pending' : l.status === 'approved' ? 'active' : l.status === 'submitted' ? 'pending' : l.status;
  const label = l.status === 'draft' ? `Stopped at ${STEP[l.last_step] || 'start'}` : l.status === 'submitted' ? 'waiting' : l.status;
  return (
    <article className="cc-card cc-req">
      <div className="cc-req__head">
        <div>
          <h3 className="cc-h3">{l.school_name || 'School not given yet'}</h3>
          <p className="cc-listitem__meta">
            {[l.branch && `${BRANCH[l.branch]} JROTC`, [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Only the first answer so far'}
          </p>
        </div>
        <span className={`cc-badge cc-badge--${badge}`}>{label}</span>
      </div>
      <dl className="cc-req__grid">
        {name && <div><dt>Requested by</dt><dd>{name}{l.title ? `, ${l.title}` : ''}</dd></div>}
        {l.email && <div><dt>Email</dt><dd><a className="cc-link" href={`mailto:${l.email}`}>{l.email}</a></dd></div>}
        {l.phone && <div><dt>Phone</dt><dd>{l.phone}</dd></div>}
        {l.district_name && <div><dt>District</dt><dd>{l.district_name}</dd></div>}
        {l.cadet_range && <div><dt>Cadets</dt><dd>{SIZE[l.cadet_range]}</dd></div>}
        <div><dt>{l.submitted_at ? 'Sent' : 'Last answer'}</dt><dd>{fmt(l.submitted_at || l.updated_at)}</dd></div>
        {l.reviewed_at && <div><dt>Reviewed</dt><dd>{fmt(l.reviewed_at)}</dd></div>}
        {l.invited_at && <div><dt>Invite sent</dt><dd>{fmt(l.invited_at)}</dd></div>}
        {l.status === 'approved' && <div><dt>Account</dt><dd>{l.accepted_at ? `Opened the link ${fmt(l.accepted_at)}` : 'Hasn’t opened the link yet'}</dd></div>}
      </dl>
      {l.message && <p className="cc-req__msg">{l.message}</p>}
      {l.decision_note && <p className="cc-req__msg"><b>Note:</b> {l.decision_note}</p>}

      {result && (
        <div className={result.emailed ? 'cc-req__msg' : 'cc-alert'} role="status" style={{ marginTop: 14 }}>
          {result.emailed
            ? `Invite emailed to ${l.email}.`
            : `The email didn't go out (${result.emailError || 'unknown error'}). Send this link to ${l.email} yourself:`}
          {result.link && (
            <p style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <code style={{ wordBreak: 'break-all', fontSize: 12 }}>{result.link}</code>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => navigator.clipboard?.writeText(result.link)}>
                <Copy size={14} /> Copy
              </button>
            </p>
          )}
        </div>
      )}

      {(open || l.status === 'draft') && (
        <div className="cc-req__actions">
          {open && (
            <label className="cc-field">
              <span>School address</span>
              <span className="cc-input">
                <input value={slug} maxLength={63} autoCapitalize="none" spellCheck={false} onChange={(e) => { setSlug(e.target.value); setAvailable(null); }} />
                <span className="cc-input__suffix">.cadetcadre.com</span>
              </span>
              {problem && <small className="cc-hint cc-hint--bad">{problem}</small>}
              {!problem && available === true && <small className="cc-hint cc-hint--ok">{s}.cadetcadre.com is available.</small>}
              {!problem && available === false && <small className="cc-hint cc-hint--bad">{s}.cadetcadre.com is taken.</small>}
            </label>
          )}
          <label className="cc-field">
            <span>Note <small>(optional, for your records)</small></span>
            <span className="cc-input"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={open ? 'Verified by phone with the SAI' : 'Emailed them on Monday'} /></span>
          </label>
          <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
            {open && (
              <button type="button" className="cc-btn cc-btn--primary" disabled={busy || !!problem || available === false}
                onClick={() => onApprove(l, s, note)}>
                {busy ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Approve and email invite
              </button>
            )}
            <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={() => onDecline(l, note)}>
              <X size={16} /> {open ? 'Decline' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}
      {l.status === 'approved' && (
        <p style={{ marginTop: 16, display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          {!l.accepted_at && (
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => onResend(l)}>
              {busy ? <Loader2 className="animate-spin" size={14} /> : <Send size={14} />} Send the invite again
            </button>
          )}
        </p>
      )}
    </article>
  );
}

export default function PlatformAdmin() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(null);
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('pending');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState(null);
  const [leads, setLeads] = useState(null);
  const [results, setResults] = useState({});
  const [openDeletions, setOpenDeletions] = useState(null);

  const loadMessages = useCallback(async () => {
    const { data, error: err } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200);
    if (err) setError(err.message);
    setMessages(data || []);
  }, []);

  const markHandled = async (m) => {
    const { error: err } = await supabase.from('contact_messages')
      .update({ handled_at: m.handled_at ? null : new Date().toISOString(), handled_by: m.handled_at ? null : user.id })
      .eq('id', m.id);
    if (err) setError(err.message);
    loadMessages();
  };

  const load = useCallback(async () => {
    const [{ data, error: err }, { data: ls, error: lErr }] = await Promise.all([
      supabase.from('school_requests')
        .select('*, schools(id, slug, name, branch, city, state, status)')
        .order('created_at', { ascending: false }),
      supabase.from('school_leads').select(LEAD_COLUMNS).order('updated_at', { ascending: false }).limit(500),
    ]);
    if (err || lErr) setError((err || lErr).message);
    setRows(data || []);
    setLeads(ls || []);
  }, []);

  // Approve and resend go through the Worker: they create the login and send email.
  const leadAction = async (l, payload) => {
    setBusyId(l.id);
    setError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: l.id, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That didn\'t work. Try again.');
      setResults((r) => ({ ...r, [l.id]: data }));
      await load();
      // An approved request moves to Reviewed: follow it there, so the
      // "emailed" note (or the link to send by hand) stays in view.
      if (payload.action === 'approve') setTab('reviewed');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };
  const approveLead = (l, slug, note) => leadAction(l, { action: 'approve', slug, note: note || null });
  const resendLead = (l) => leadAction(l, { action: 'resend' });
  const declineLead = async (l, note) => {
    setBusyId(l.id);
    setError('');
    const { error: err } = await supabase.rpc('decline_school_lead', { p_lead: l.id, p_note: note || null });
    if (err) setError(err.message);
    await load();
    setBusyId(null);
  };

  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    supabase.rpc('is_platform_admin').then(({ data }) => {
      if (!live) return;
      setIsAdmin(!!data);
      if (data) {
        load(); loadMessages();
        loadDeletionRequests().then(({ data: d }) => live && setOpenDeletions((d || []).filter(r => !r.completed_at).length));
      }
    });
    return () => { live = false; };
  }, [user, load, loadMessages]);

  const review = async (schoolId, approve, note) => {
    setBusyId(schoolId);
    setError('');
    const { error: err } = await supabase.rpc('review_school_request', { p_school: schoolId, p_approve: approve, p_note: note || null });
    if (err) setError(err.message);
    await load();
    setBusyId(null);
  };

  if (loading) return null;
  if (!user) return <Navigate to="/admin" />;

  // Requests approved from the new form also leave a school_requests row; show the lead only.
  const leadSchools = new Set((leads || []).map(l => l.school_id).filter(Boolean));
  const legacy = (rows || []).filter(r => !leadSchools.has(r.school_id));
  const pending = legacy.filter(r => r.schools?.status === 'pending');
  const shown = tab === 'pending' ? pending : tab === 'reviewed' ? legacy.filter(r => r.schools?.status !== 'pending') : [];
  const leadsBy = (st) => (leads || []).filter(l => st.includes(l.status));
  const shownLeads = tab === 'pending' ? leadsBy(['submitted']) : tab === 'unfinished' ? leadsBy(['draft'])
    : tab === 'reviewed' ? leadsBy(['approved', 'declined']) : [];
  const waiting = leadsBy(['submitted']).length + pending.length;
  const LIST_TABS = ['pending', 'unfinished', 'reviewed'];

  return (
    <div className="cc">
      <header className="cc-nav">
        <div className="cc-wrap cc-nav__row">
          <Link to="/" aria-label="CadetCadre home"><Lockup /></Link>
          <Link to="/admin/my" className="cc-btn cc-btn--ghost cc-btn--sm">Back to portal</Link>
        </div>
      </header>
      <main className="cc-band">
        <div className="cc-wrap cc-narrow" style={{ maxWidth: 880 }}>
          <p className="cc-eyebrow">CadetCadre admin</p>
          <h1 className="cc-h2">School requests, messages, networks and admins</h1>

          {isAdmin === null && <p className="cc-body">Checking access…</p>}
          {isAdmin === false && <p className="cc-body">This page is only for CadetCadre admins.</p>}

          {isAdmin && (
            <>
              <div className="cc-tabs" role="tablist">
                <button role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'on' : ''} onClick={() => setTab('pending')}>
                  Waiting ({waiting})
                </button>
                <button role="tab" aria-selected={tab === 'unfinished'} className={tab === 'unfinished' ? 'on' : ''} onClick={() => setTab('unfinished')}>
                  Unfinished ({leadsBy(['draft']).length})
                </button>
                <button role="tab" aria-selected={tab === 'reviewed'} className={tab === 'reviewed' ? 'on' : ''} onClick={() => setTab('reviewed')}>
                  Reviewed
                </button>
                <button role="tab" aria-selected={tab === 'messages'} className={tab === 'messages' ? 'on' : ''} onClick={() => setTab('messages')}>
                  Messages ({(messages || []).filter(m => !m.handled_at).length})
                </button>
                <button role="tab" aria-selected={tab === 'deletions'} className={tab === 'deletions' ? 'on' : ''} onClick={() => setTab('deletions')}>
                  Deletions{openDeletions ? ` (${openDeletions})` : ''}
                </button>
                <button role="tab" aria-selected={tab === 'networks'} className={tab === 'networks' ? 'on' : ''} onClick={() => setTab('networks')}>
                  Networks
                </button>
                <button role="tab" aria-selected={tab === 'admins'} className={tab === 'admins' ? 'on' : ''} onClick={() => setTab('admins')}>
                  School admins
                </button>
              </div>
              {error && <div className="cc-alert" role="alert">{error}</div>}
              {tab === 'messages' && (
                <div className="cc-list">
                  {messages === null && <p className="cc-body">Loading…</p>}
                  {messages && messages.length === 0 && <p className="cc-body">No messages yet.</p>}
                  {(messages || []).map(m => (
                    <article key={m.id} className="cc-card cc-req" style={m.handled_at ? { opacity: 0.7 } : undefined}>
                      <div className="cc-req__head">
                        <div>
                          <h3 className="cc-h3">{m.name}</h3>
                          <p className="cc-listitem__meta">
                            <a className="cc-link" href={`mailto:${m.email}`}>{m.email}</a>
                            {[m.role, m.school].filter(Boolean).map(x => ` · ${x}`).join('')} · {fmt(m.created_at)}
                          </p>
                          {m.updates_opt_in && <p className="cc-listitem__meta">Wants updates about {PRODUCT_NAMES[m.updates_product] || m.updates_product}</p>}
                        </div>
                        <span className={`cc-badge ${m.handled_at ? '' : 'cc-badge--pending'}`}>{m.handled_at ? 'Handled' : m.topic}</span>
                      </div>
                      <p className="cc-req__msg">{m.message}</p>
                      <p style={{ marginTop: 14 }}>
                        <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => markHandled(m)}>
                          {m.handled_at ? 'Mark not handled' : 'Mark handled'}
                        </button>
                      </p>
                    </article>
                  ))}
                </div>
              )}
              {tab === 'deletions' && <DeletionRequestsPanel onChange={setOpenDeletions} />}
              {tab === 'networks' && <NetworksPanel />}
              {tab === 'admins' && <SchoolAdminsPanel />}
              {LIST_TABS.includes(tab) && (rows === null || leads === null) && <p className="cc-body">Loading…</p>}
              {LIST_TABS.includes(tab) && rows && leads && shown.length + shownLeads.length === 0 && (
                <p className="cc-body">{{ pending: 'No requests are waiting.', unfinished: 'Nobody has stopped partway.', reviewed: 'Nothing reviewed yet.' }[tab]}</p>
              )}
              {tab === 'unfinished' && shownLeads.length > 0 && (
                <p className="cc-body" style={{ marginTop: 16 }}>People who started a request and stopped. Their answers so far are below; reach out to the ones who left an email.</p>
              )}
              <div className="cc-list" hidden={!LIST_TABS.includes(tab)}>
                {shownLeads.map(l => (
                  <LeadCard key={l.id} l={l} busy={busyId === l.id} result={results[l.id]}
                    onApprove={approveLead} onDecline={declineLead} onResend={resendLead} />
                ))}
                {shown.map(r => <RequestCard key={r.school_id} r={r} busy={busyId === r.school_id} onReview={review} />)}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
