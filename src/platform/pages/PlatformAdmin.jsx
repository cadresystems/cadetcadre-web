import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2, Check, X, ExternalLink, Send, Copy, Reply, Plus, Wand2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { schoolSiteUrl } from '../../lib/site';
import { useAuth } from '../../contexts/AuthContext';
import { Lockup } from '../Brand';
import NetworksPanel from './NetworksPanel';
import SchoolSetupForm from './SchoolSetupForm';
import { MessageThread, ReplyBox } from './LeadConversation';
import SchoolAdminsPanel from './SchoolAdminsPanel';
import DeletionRequestsPanel, { loadDeletionRequests } from './DeletionRequestsPanel';
import AsyncButton from '../../components/AsyncButton';
import '../platform.css';
import { useLoadRetry } from '../../hooks/useLoadRetry';
import LoadRetry from '../../components/LoadRetry';

// CadetCadre owner console: review school requests. Only platform admins
// (public.platform_admins) get in; the Worker and the RPCs check again.
//
// Requests come from the password-free form (public.school_leads). On each
// one the admin can email the school (the conversation is kept with it),
// accept it (the setup form opens filled in with their answers, then creates
// the school and its instructor's login and emails them a link to set up
// their account), or let them set it up (emails them the request form,
// filled in, to check and send). "New school" uses the same setup form for a
// school that never sent a request. All through Worker /api/school-request.
// "Unfinished" lists people who stopped partway, for follow-up. Older requests made with the
// account-first form (public.school_requests, pending school) still show
// with their own Approve / Decline.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };
const SIZE = { under_50: 'Under 50', '50_100': '50 to 100', '100_200': '100 to 200', '200_plus': 'More than 200' };
const STEP = { program: 'program', school: 'school', size: 'size', you: 'name', email: 'email', finish: 'notes' };
const LEAD_COLUMNS = 'id, status, last_step, branch, school_name, city, state, district_name, cadet_range, first_name, last_name, '
  + 'title, email, phone, message, created_at, updated_at, submitted_at, school_id, reviewed_at, decision_note, invited_at, accepted_at, '
  + 'source, setup_sent_at, district_id, network_id';
const PRODUCT_NAMES = { cadetcadre: 'CadetCadre', clubcadre: 'ClubCadre', cadresystems: 'Cadre Systems' };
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

function LeadCard({ l, messages, places, onPlacesChanged, onSetUp, onSendForm, onReply, onLog, onDecline, onResend, busy, result }) {
  // Which panel is open under the request: the setup form or the reply box.
  const [panel, setPanel] = useState(null);
  const open = l.status === 'submitted' || l.status === 'draft' || l.status === 'declined';
  const name = [l.first_name, l.last_name].filter(Boolean).join(' ');
  const sentToCheck = l.status === 'draft' && l.setup_sent_at;
  const badge = l.status === 'approved' ? 'active' : ['draft', 'submitted'].includes(l.status) ? 'pending' : l.status;
  const label = sentToCheck ? 'Sent to check' : l.status === 'draft' ? `Stopped at ${STEP[l.last_step] || 'start'}`
    : l.status === 'submitted' ? 'waiting' : l.status;
  const toggle = (p) => setPanel((cur) => (cur === p ? null : p));
  const done = (ok) => { if (ok) setPanel(null); };
  return (
    <article className="cc-card cc-req">
      <div className="cc-req__head">
        <div>
          <h3 className="cc-h3">{l.school_name || 'School not given yet'}</h3>
          <p className="cc-listitem__meta">
            {[l.branch && `${BRANCH[l.branch]} JROTC`, [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Only the first answer so far'}
            {l.source === 'admin' && ' · Added by an admin'}
          </p>
        </div>
        <span className={`cc-badge cc-badge--${badge}`}>{label}</span>
      </div>
      <dl className="cc-req__grid">
        {name && <div><dt>{l.source === 'admin' ? 'Contact' : 'Requested by'}</dt><dd>{name}{l.title ? `, ${l.title}` : ''}</dd></div>}
        {l.email && <div><dt>Email</dt><dd><a className="cc-link" href={`mailto:${l.email}`}>{l.email}</a></dd></div>}
        {l.phone && <div><dt>Phone</dt><dd>{l.phone}</dd></div>}
        {l.district_name && <div><dt>District</dt><dd>{l.district_name}</dd></div>}
        {l.cadet_range && <div><dt>Cadets</dt><dd>{SIZE[l.cadet_range]}</dd></div>}
        <div><dt>{l.submitted_at ? 'Sent' : 'Last change'}</dt><dd>{fmt(l.submitted_at || l.updated_at)}</dd></div>
        {sentToCheck && <div><dt>Form sent to check</dt><dd>{fmt(l.setup_sent_at)}</dd></div>}
        {l.reviewed_at && <div><dt>Reviewed</dt><dd>{fmt(l.reviewed_at)}</dd></div>}
        {(l.district_id || l.network_id) && (
          <div><dt>Part of</dt><dd>{[
            places?.districts.find((d) => d.id === l.district_id)?.name,
            places?.networks.find((n) => n.id === l.network_id)?.name,
          ].filter(Boolean).join(' · ')}</dd></div>
        )}
        {l.invited_at && <div><dt>Invite sent</dt><dd>{fmt(l.invited_at)}</dd></div>}
        {l.status === 'approved' && <div><dt>Account</dt><dd>{l.accepted_at ? `Opened the link ${fmt(l.accepted_at)}` : 'Hasn’t opened the link yet'}</dd></div>}
      </dl>
      {l.message && <p className="cc-req__msg">{l.message}</p>}
      {l.decision_note && <p className="cc-req__msg"><b>Note:</b> {l.decision_note}</p>}

      <MessageThread messages={messages} lead={l} />

      {result && <ResultNote result={result} email={l.email} />}

      <div className="cc-req__bar">
        {open && (
          <button type="button" className={`cc-btn cc-btn--sm ${panel === 'setup' ? 'cc-btn--ghost' : 'cc-btn--primary'}`} disabled={busy} onClick={() => toggle('setup')}>
            <Check size={14} /> {l.status === 'submitted' ? 'Accept and set up' : 'Set up school'}
          </button>
        )}
        {l.email && (
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => toggle('reply')}>
            <Reply size={14} /> Reply
          </button>
        )}
        {open && l.email && (
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => onSendForm(l, {})}
            title="Email them the request form with every answer filled in, to check and send">
            {busy ? <Loader2 className="animate-spin" size={14} /> : <Send size={14} />} {sentToCheck ? 'Send the form again' : 'Let them set it up'}
          </button>
        )}
        {l.status === 'approved' && l.school_id && (
          <Link to={`/admin/platform/setup?school=${l.school_id}`} className="cc-btn cc-btn--primary cc-btn--sm"
            title="Run the school's setup steps (info, units, roles, features, cadets) for them">
            <Wand2 size={14} /> Set up their portal
          </Link>
        )}
        {l.status === 'approved' && !l.accepted_at && (
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => onResend(l)}>
            {busy ? <Loader2 className="animate-spin" size={14} /> : <Send size={14} />} Send the invite again
          </button>
        )}
        {(l.status === 'submitted' || l.status === 'draft') && (
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={() => onDecline(l, null)}>
            <X size={14} /> {l.status === 'submitted' ? 'Decline' : 'Dismiss'}
          </button>
        )}
      </div>

      {panel === 'setup' && (
        <SchoolSetupForm lead={l} busy={busy} places={places} onPlacesChanged={onPlacesChanged} onCancel={() => setPanel(null)}
          onSetUp={async (payload) => done(await onSetUp(l, payload))}
          onSendForm={async (payload) => done(await onSendForm(l, payload))} />
      )}
      {panel === 'reply' && (
        <ReplyBox lead={l} busy={busy} onClose={() => setPanel(null)}
          onSend={(payload) => onReply(l, payload)} onLog={(payload) => onLog(l, payload)} />
      )}
    </article>
  );
}

// What happened after an admin action that emails the school: sent, or the
// link to send by hand when Resend isn't set up or failed.
function ResultNote({ result, email }) {
  if (!result.link && result.emailed !== false) return null;
  const what = result.setup ? 'The filled-in request form' : 'The invite';
  return (
    <div className={result.emailed ? 'cc-req__msg' : 'cc-alert'} role="status" style={{ marginTop: 14 }}>
      {result.emailed
        ? `${what} was emailed to ${email}.`
        : `The email didn't go out (${result.emailError || 'unknown error'}). Send this link to ${email} yourself:`}
      {result.link && (
        <p style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <code style={{ wordBreak: 'break-all', fontSize: 12 }}>{result.link}</code>
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => navigator.clipboard?.writeText(result.link)}>
            <Copy size={14} /> Copy
          </button>
        </p>
      )}
    </div>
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
  const [leadMessages, setLeadMessages] = useState({});
  const [adding, setAdding] = useState(false);
  const [places, setPlaces] = useState({ districts: [], networks: [] });

  // Districts, regiments and brigades, for the setup form's "Part of".
  const loadPlaces = useCallback(async () => {
    const [{ data: d }, { data: n }] = await Promise.all([
      supabase.from('districts').select('id, name, state').order('name'),
      supabase.from('networks').select('id, kind, name, branch, level, parent_id, status').order('name'),
    ]);
    setPlaces({ districts: d || [], networks: n || [] });
  }, []);

  // Emails with each school, oldest first, grouped by request.
  const loadLeadMessages = useCallback(async () => {
    const { data, error: err } = await supabase.from('school_lead_messages').select('*').order('sent_at').limit(2000);
    if (err) { setError(err.message); return; }
    const by = {};
    for (const m of data || []) (by[m.lead_id] ||= []).push(m);
    setLeadMessages(by);
  }, []);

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

  const retry = useLoadRetry();
  const load = useCallback(async function load() {
    const [{ data, error: err }, { data: ls, error: lErr }] = await Promise.all([
      supabase.from('school_requests')
        .select('*, schools(id, slug, name, branch, city, state, status)')
        .order('created_at', { ascending: false }),
      supabase.from('school_leads').select(LEAD_COLUMNS).order('updated_at', { ascending: false }).limit(500),
    ]);
    const failure = err || lErr;
    if (failure) { setError(failure.message); retry.failed(failure, () => { setError(''); return load(); }); } else retry.ok();
    setRows(data || []);
    setLeads(ls || []);
  }, [retry]);

  // Everything that creates a login or sends email goes through the Worker.
  // Returns true when it worked (so a form can close), false otherwise.
  const leadAction = async (l, payload) => {
    const key = l?.id || 'new';
    setBusyId(key);
    setError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...(l?.id ? { id: l.id } : {}), ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.id && !l?.id) await load(); // a new school's answers were saved before it failed
        throw new Error(data.error || 'That didn\'t work. Try again.');
      }
      const id = data.id || l?.id;
      if (data.placeError) setError(`The school is set up, but it couldn't be placed under its district or regiment: ${data.placeError}`);
      if (id && data.link) setResults((r) => ({ ...r, [id]: data }));
      await Promise.all([load(), loadLeadMessages()]);
      // Follow the school to the tab it moved to, so the "emailed" note (or
      // the link to send by hand) stays in view.
      if (payload.action === 'approve') setTab('reviewed');
      if (payload.action === 'send_setup') setTab('unfinished');
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };
  const setUpLead = (l, payload) => leadAction(l, { action: 'approve', ...payload });
  const sendFormLead = (l, payload = {}) => leadAction(l, { action: 'send_setup', ...payload });
  const replyLead = (l, { subject, body }) => leadAction(l, { action: 'reply', subject, body });
  const logReplyLead = (l, { body }) => leadAction(l, { action: 'log_reply', body });
  const resendLead = (l) => leadAction(l, { action: 'resend' });
  const newSchool = async (action, payload) => {
    const ok = await leadAction(null, { action, ...payload });
    if (ok) setAdding(false);
    return ok;
  };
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
        load(); loadMessages(); loadLeadMessages(); loadPlaces();
        loadDeletionRequests().then(({ data: d }) => live && setOpenDeletions((d || []).filter(r => !r.completed_at).length));
      }
    });
    return () => { live = false; };
  }, [user, load, loadMessages, loadLeadMessages, loadPlaces]);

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
        <LoadRetry />
        <div className="cc-wrap cc-narrow" style={{ maxWidth: 880 }}>
          <p className="cc-eyebrow">CadetCadre admin</p>
          <h1 className="cc-h2">Schools, requests, messages, networks and admins</h1>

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
                  Districts & networks
                </button>
                <button role="tab" aria-selected={tab === 'admins'} className={tab === 'admins' ? 'on' : ''} onClick={() => setTab('admins')}>
                  ClubCadre admins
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
                        <AsyncButton className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => markHandled(m)}>
                          {m.handled_at ? 'Mark not handled' : 'Mark handled'}
                        </AsyncButton>
                      </p>
                    </article>
                  ))}
                </div>
              )}
              {tab === 'deletions' && <DeletionRequestsPanel onChange={setOpenDeletions} />}
              {tab === 'networks' && <NetworksPanel onChange={loadPlaces} />}
              {tab === 'admins' && <SchoolAdminsPanel />}
              {LIST_TABS.includes(tab) && !adding && (
                <p className="cc-newschool">
                  <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" onClick={() => setAdding(true)}>
                    <Plus size={14} /> New school
                  </button>
                  <span className="cc-listitem__meta">Set up a school that didn't send a request.</span>
                </p>
              )}
              {LIST_TABS.includes(tab) && adding && (
                <article className="cc-card cc-req cc-newschool">
                  <h3 className="cc-h3">New school</h3>
                  <SchoolSetupForm busy={busyId === 'new'} places={places} onPlacesChanged={loadPlaces} onCancel={() => setAdding(false)}
                    onSetUp={(payload) => newSchool('approve', payload)}
                    onSendForm={(payload) => newSchool('send_setup', payload)} />
                </article>
              )}
              {LIST_TABS.includes(tab) && (rows === null || leads === null) && <p className="cc-body">Loading…</p>}
              {LIST_TABS.includes(tab) && rows && leads && shown.length + shownLeads.length === 0 && (
                <p className="cc-body">{{ pending: 'No requests are waiting.', unfinished: 'Nobody has stopped partway.', reviewed: 'Nothing reviewed yet.' }[tab]}</p>
              )}
              {tab === 'unfinished' && shownLeads.length > 0 && (
                <p className="cc-body" style={{ marginTop: 16 }}>People who started a request and stopped, and schools you sent the form to check. Reach out to the ones who left an email.</p>
              )}
              <div className="cc-list" hidden={!LIST_TABS.includes(tab)}>
                {shownLeads.map(l => (
                  <LeadCard key={l.id} l={l} busy={busyId === l.id} result={results[l.id]} messages={leadMessages[l.id]}
                    onSetUp={setUpLead} onSendForm={sendFormLead} onReply={replyLead} onLog={logReplyLead}
                    onDecline={declineLead} onResend={resendLead} places={places} onPlacesChanged={loadPlaces} />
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
