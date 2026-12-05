import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2, Check, X, ExternalLink } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { schoolSiteUrl } from '../../lib/site';
import { useAuth } from '../../contexts/AuthContext';
import { Lockup } from '../Brand';
import NetworksPanel from './NetworksPanel';
import SchoolAdminsPanel from './SchoolAdminsPanel';
import '../platform.css';

// Cadet Cadre owner console: review school requests. Only platform admins
// (public.platform_admins) get in; review_school_request() checks again.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };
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

export default function PlatformAdmin() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(null);
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('pending');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState(null);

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
    const { data, error: err } = await supabase.from('school_requests')
      .select('*, schools(id, slug, name, branch, city, state, status)')
      .order('created_at', { ascending: false });
    if (err) setError(err.message);
    setRows(data || []);
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    supabase.rpc('is_platform_admin').then(({ data }) => {
      if (!live) return;
      setIsAdmin(!!data);
      if (data) { load(); loadMessages(); }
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

  const pending = (rows || []).filter(r => r.schools?.status === 'pending');
  const shown = tab === 'pending' ? pending : (rows || []).filter(r => r.schools?.status !== 'pending');

  return (
    <div className="cc">
      <header className="cc-nav">
        <div className="cc-wrap cc-nav__row">
          <Link to="/" aria-label="Cadet Cadre home"><Lockup /></Link>
          <Link to="/admin/my" className="cc-btn cc-btn--ghost cc-btn--sm">Back to portal</Link>
        </div>
      </header>
      <main className="cc-band">
        <div className="cc-wrap cc-narrow" style={{ maxWidth: 880 }}>
          <p className="cc-eyebrow">Cadet Cadre admin</p>
          <h1 className="cc-h2">School requests, messages, networks and admins</h1>

          {isAdmin === null && <p className="cc-body">Checking access…</p>}
          {isAdmin === false && <p className="cc-body">This page is only for Cadet Cadre admins.</p>}

          {isAdmin && (
            <>
              <div className="cc-tabs" role="tablist">
                <button role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'on' : ''} onClick={() => setTab('pending')}>
                  Waiting ({pending.length})
                </button>
                <button role="tab" aria-selected={tab === 'reviewed'} className={tab === 'reviewed' ? 'on' : ''} onClick={() => setTab('reviewed')}>
                  Reviewed
                </button>
                <button role="tab" aria-selected={tab === 'messages'} className={tab === 'messages' ? 'on' : ''} onClick={() => setTab('messages')}>
                  Messages ({(messages || []).filter(m => !m.handled_at).length})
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
              {tab === 'networks' && <NetworksPanel />}
              {tab === 'admins' && <SchoolAdminsPanel />}
              {!['messages', 'networks', 'admins'].includes(tab) && rows === null && <p className="cc-body">Loading…</p>}
              {!['messages', 'networks', 'admins'].includes(tab) && rows && shown.length === 0 && (
                <p className="cc-body">{tab === 'pending' ? 'No requests are waiting.' : 'Nothing reviewed yet.'}</p>
              )}
              <div className="cc-list" hidden={['messages', 'networks', 'admins'].includes(tab)}>
                {shown.map(r => <RequestCard key={r.school_id} r={r} busy={busyId === r.school_id} onReview={review} />)}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
