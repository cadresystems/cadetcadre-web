import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import AsyncButton from '../../components/AsyncButton';

// Platform console tab: name each school's first school admin (an activities
// director or assistant principal). School admins run the school's clubs,
// never JROTC records, and add the rest themselves in ClubCadre (/club/school).
// See docs/ORGANIZATIONS.md.

export default function SchoolAdminsPanel() {
  const [schools, setSchools] = useState(null);
  const [schoolId, setSchoolId] = useState('');
  const [admins, setAdmins] = useState(null);
  const [form, setForm] = useState({ email: '', title: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = () => setTick(t => t + 1);

  useEffect(() => {
    let alive = true;
    supabase.rpc('school_admin_overview').then(({ data, error }) => {
      if (!alive) return;
      if (error) setMsg(error.message);
      setSchools(data || []);
    });
    return () => { alive = false; };
  }, [tick]);

  useEffect(() => {
    let alive = true;
    if (!schoolId) return undefined;
    supabase.rpc('school_admin_list', { p_school: schoolId }).then(({ data, error }) => {
      if (!alive) return;
      if (error) setMsg(error.message);
      setAdmins({ schoolId, rows: data || [] });
    });
    return () => { alive = false; };
  }, [schoolId, tick]);

  const add = async () => {
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('add_school_admin', { p_school: schoolId, p_email: form.email.trim(), p_title: form.title.trim() || null });
    setMsg(error ? error.message : `${form.email.trim()} is now a school admin.`);
    if (!error) setForm({ email: '', title: '' });
    setBusy(false);
    reload();
  };

  const remove = async (a) => {
    if (!window.confirm(`Remove ${a.full_name || a.email} as a school admin? Their account stays.`)) return;
    setMsg('');
    const { error } = await supabase.rpc('remove_school_admin', { p_school: schoolId, p_user: a.user_id });
    if (error) setMsg(error.message);
    reload();
  };

  const rows = admins && admins.schoolId === schoolId ? admins.rows : null;

  return (
    <div className="cc-list">
      <article className="cc-card">
        <h3 className="cc-h3">School admins</h3>
        <p className="cc-listitem__meta" style={{ marginTop: 4 }}>
          School admins create and run a school's clubs. They never see JROTC records, and a JROTC instructor is not one
          unless named here. Name the first one; they can add others in ClubCadre. The person needs a CadetCadre
          account (invite them in Supabase Auth first if they have none).
        </p>
        <label className="cc-field" style={{ marginTop: 16 }}><span>School</span>
          <span className="cc-input"><select value={schoolId} onChange={e => { setSchoolId(e.target.value); setMsg(''); }}>
            <option value="">{schools === null ? 'Loading…' : 'Choose a school'}</option>
            {(schools || []).map(s => (
              <option key={s.school_id} value={s.school_id}>
                {s.name}{s.status !== 'active' ? ` (${s.status})` : ''} · {Number(s.admins) === 0 ? 'no admin' : `${s.admins} admin${Number(s.admins) === 1 ? '' : 's'}`}
              </option>
            ))}
          </select></span>
        </label>

        {schoolId && (
          <>
            {rows === null && <p className="cc-body" style={{ marginTop: 12 }}>Loading…</p>}
            {rows && rows.length === 0 && <p className="cc-body" style={{ marginTop: 12 }}>No school admin yet, so nobody here can create clubs.</p>}
            {rows && rows.map(a => (
              <div key={a.user_id} className="cc-req__head" style={{ marginTop: 12 }}>
                <div>
                  <strong>{a.full_name || a.email}</strong>
                  <p className="cc-listitem__meta">{[a.title, a.email].filter(Boolean).join(' · ')}</p>
                </div>
                <AsyncButton className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => remove(a)}>Remove</AsyncButton>
              </div>
            ))}
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 16 }}>
              <label className="cc-field"><span>Account email</span>
                <span className="cc-input"><input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="director@school.org" /></span>
              </label>
              <label className="cc-field"><span>Title (optional)</span>
                <span className="cc-input"><input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Activities Director" /></span>
              </label>
            </div>
            <p style={{ marginTop: 12 }}>
              <button type="button" className="cc-btn cc-btn--sm" disabled={busy || !form.email.includes('@')} onClick={add}>Add school admin</button>
            </p>
          </>
        )}
        {msg && <p className="cc-listitem__meta" role="status" style={{ marginTop: 12 }}>{msg}</p>}
      </article>
    </div>
  );
}
