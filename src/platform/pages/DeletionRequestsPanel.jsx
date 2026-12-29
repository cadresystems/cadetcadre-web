import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

// Platform console tab: account deletion requests people sent from My Profile
// (public.deletion_requests). Approving one erases the person right away
// (worker/lib/erase.js, docs/ACCOUNT_DELETION.md): there is no waiting period,
// so the card asks once more and says what goes. "Mark done" is for a request
// whose data was removed another way.

const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const SCOPE_LABEL = { account: 'account deleted', everything: 'account and school records deleted' };

export async function loadDeletionRequests() {
  return supabase.from('deletion_requests')
    .select('*, profiles(full_name, role), schools(name, slug)')
    .order('requested_at', { ascending: false })
    .limit(300);
}

function ApproveBox({ request, busy, onCancel, onApprove }) {
  const [records, setRecords] = useState(false);
  const cancelRef = useRef(null);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  const name = request.profiles?.full_name || request.email || 'this person';
  const school = request.schools?.name || 'the school';
  return (
    <div className="cc-erase" role="group" aria-label={`Delete ${name}`}>
      <p className="cc-body" style={{ margin: 0 }}><b>Delete {name} now? This can't be undone.</b></p>
      <ul className="cc-erase__list">
        <li>Login, password, two-step verification and signed-in devices</li>
        <li>Name, email, phone, photo, bio and settings on their profile</li>
        <li>Uniform sizes, private files, messages they sent, poll and form answers</li>
      </ul>
      <label className="cc-check">
        <input type="checkbox" checked={records} disabled={busy} onChange={(e) => setRecords(e.target.checked)} />
        <span>
          Also delete {school}'s records about them
          <small>Roster entry, attendance, awards and service hours. These belong to the school, so tick this only if the school agreed.</small>
        </span>
      </label>
      <div className="cc-erase__actions">
        <button ref={cancelRef} type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className="cc-btn cc-btn--sm cc-btn--danger" disabled={busy} onClick={() => onApprove(records)}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} {busy ? 'Deleting…' : 'Delete for good'}
        </button>
      </div>
    </div>
  );
}

export default function DeletionRequestsPanel({ onChange }) {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [approving, setApproving] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await loadDeletionRequests();
    if (err) setError(err.message);
    setRows(data || []);
    onChange?.((data || []).filter(r => !r.completed_at).length);
  }, [onChange]);

  useEffect(() => { load(); }, [load]);

  const run = async (id, work) => {
    setBusyId(id);
    setError('');
    setNote('');
    try {
      await work();
    } catch (err) {
      setError(err.message || 'That didn\'t work. Try again.');
    }
    await load();
    setBusyId(null);
  };

  const account = async (body) => {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin-update-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'That didn\'t work. Try again.');
    return data;
  };

  const approve = (r, records) => run(r.id, async () => {
    const data = await account({ type: 'delete-account', targetUid: r.user_id, eraseRecords: records });
    setApproving(null);
    setNote([
      data.emailed ? 'Deleted. We emailed them that it\'s done.' : 'Deleted. The email telling them so couldn\'t be sent.',
      data.filesPending && 'Some of their files couldn\'t be removed yet. We\'ll try again tonight.',
      records && data.nameShared && 'Someone else at the school has the same name, so check announcements and notes for mentions by hand.',
    ].filter(Boolean).join(' '));
  });

  const markDone = (r) => run(r.id, async () => {
    const { error: err } = await supabase.rpc('complete_deletion_request', { p_id: r.id });
    if (err) throw err;
  });

  const replay = () => run('replay', async () => {
    const d = await account({ type: 'replay-erasures', targetUid: user.id });
    setNote(`Checked ${d.checked} past deletion${d.checked === 1 ? '' : 's'}. ${d.erased ? `${d.erased} had come back and ${d.erased === 1 ? 'was' : 'were'} deleted again.` : 'Nobody had come back.'}`);
    if (d.failed) throw new Error(`${d.failed} couldn't be deleted again. Try once more.`);
  });

  return (
    <div className="cc-list">
      <p className="cc-body">
        Approving a request deletes the person's account and personal data right away.
        Use Mark done only when the data was removed another way.
      </p>
      {error && <div className="cc-alert" role="alert">{error}</div>}
      {note && <div className="cc-note" role="status">{note}</div>}
      {rows === null && <p className="cc-body">Loading…</p>}
      {rows && rows.length === 0 && <p className="cc-body">No deletion requests.</p>}
      {(rows || []).map(r => (
        <article key={r.id} className="cc-card cc-req" style={r.completed_at ? { opacity: 0.7 } : undefined}>
          <div className="cc-req__head">
            <div>
              <h3 className="cc-h3">{r.profiles?.full_name || r.email || 'Deleted account'}</h3>
              <p className="cc-listitem__meta">
                {r.email && <a className="cc-link" href={`mailto:${r.email}`}>{r.email}</a>}
                {[r.profiles?.role, r.schools?.name].filter(Boolean).map((x, i) => `${i || r.email ? ' · ' : ''}${x}`).join('')} · asked {fmt(r.requested_at)}
                {r.completed_at && ` · ${SCOPE_LABEL[r.scope] || 'done'} ${fmt(r.completed_at)}`}
              </p>
            </div>
            <span className={`cc-badge ${r.completed_at ? '' : 'cc-badge--pending'}`}>{r.completed_at ? 'Done' : 'Open'}</span>
          </div>
          {r.reason && <p className="cc-req__msg">{r.reason}</p>}
          {!r.completed_at && (approving === r.id ? (
            <ApproveBox request={r} busy={busyId === r.id} onCancel={() => setApproving(null)} onApprove={(records) => approve(r, records)} />
          ) : (
            <p className="cc-erase__actions" style={{ marginTop: 14, justifyContent: 'flex-start' }}>
              <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={!!busyId || !r.user_id} onClick={() => { setNote(''); setApproving(r.id); }}>
                Approve and delete
              </button>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={!!busyId} onClick={() => markDone(r)}>
                Mark done
              </button>
            </p>
          ))}
        </article>
      ))}
      {rows && (
        <details className="cc-erase__restore">
          <summary>Restored a database backup?</summary>
          <p className="cc-body">
            A restore brings back people who were deleted after that backup was made. Run this once after every restore to delete them again.
          </p>
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={!!busyId} onClick={replay}>
            {busyId === 'replay' && <Loader2 size={14} className="animate-spin" />} Repeat past deletions
          </button>
        </details>
      )}
    </div>
  );
}
