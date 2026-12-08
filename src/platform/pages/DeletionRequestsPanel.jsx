import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

// Platform console tab: account deletion requests people sent from My Profile
// (public.deletion_requests). Nothing is deleted automatically. Delete the
// account from the school's Users page (that marks the request done by
// itself), or mark it done here when the data was removed another way.

const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

export async function loadDeletionRequests() {
  return supabase.from('deletion_requests')
    .select('*, profiles(full_name, role), schools(name, slug)')
    .order('requested_at', { ascending: false })
    .limit(300);
}

export default function DeletionRequestsPanel({ onChange }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await loadDeletionRequests();
    if (err) setError(err.message);
    setRows(data || []);
    onChange?.((data || []).filter(r => !r.completed_at).length);
  }, [onChange]);

  useEffect(() => { load(); }, [load]);

  const markDone = async (r) => {
    setBusyId(r.id);
    setError('');
    const { error: err } = await supabase.rpc('complete_deletion_request', { p_id: r.id });
    if (err) setError(err.message);
    await load();
    setBusyId(null);
  };

  return (
    <div className="cc-list">
      <p className="cc-body">
        Delete the account from the school's Users page. That marks the request done by itself.
        Use Mark done only when the data was removed another way.
      </p>
      {error && <div className="cc-alert" role="alert">{error}</div>}
      {rows === null && <p className="cc-body">Loading…</p>}
      {rows && rows.length === 0 && <p className="cc-body">No deletion requests.</p>}
      {(rows || []).map(r => (
        <article key={r.id} className="cc-card cc-req" style={r.completed_at ? { opacity: 0.7 } : undefined}>
          <div className="cc-req__head">
            <div>
              <h3 className="cc-h3">{r.profiles?.full_name || r.email || 'Deleted account'}</h3>
              <p className="cc-listitem__meta">
                {r.email && <a className="cc-link" href={`mailto:${r.email}`}>{r.email}</a>}
                {[r.profiles?.role, r.schools?.name].filter(Boolean).map(x => ` · ${x}`).join('')} · asked {fmt(r.requested_at)}
                {r.completed_at && ` · done ${fmt(r.completed_at)}`}
              </p>
            </div>
            <span className={`cc-badge ${r.completed_at ? '' : 'cc-badge--pending'}`}>{r.completed_at ? 'Done' : 'Open'}</span>
          </div>
          {r.reason && <p className="cc-req__msg">{r.reason}</p>}
          {!r.completed_at && (
            <p style={{ marginTop: 14 }}>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" disabled={busyId === r.id} onClick={() => markDone(r)}>
                Mark done
              </button>
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
