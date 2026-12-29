// School portal > My certifications (/admin/certifications): an instructor
// uploads their First Aid / CPR / AED card and (Army units only) their Good
// Teacher Certificate with the expiration date. Only they and their district's
// Commander, MPC and Staff can open them. Reminder emails go to the instructor
// and the district 90 and 30 days before a certificate expires.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, Upload, Eye, Trash2, ShieldCheck, BellRing } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must, getCurrentSchool } from '../lib/db';
import { useUndoableDelete } from '../contexts/UndoContext';
import AdminPageHeader from '../components/AdminPageHeader';
import AsyncButton from '../components/AsyncButton';
import { RowsSkeleton } from '../components/Skeleton';
import { uploadPrivateFile, openPrivateFile, privateFileProblem, PRIVATE_ACCEPT, PRIVATE_MAX_MB } from '../lib/privateFiles';
import { card, btnPrimary, btnGhost, btnDanger, input, label, muted, fmtDate } from '../district/ui';
import { CERT_TYPES } from '../district/districts';
import CertBadge from '../district/CertBadge';
import { useLoadRetry } from '../hooks/useLoadRetry';

// Newest expiry first: the first of a type is the current one.
const byExpiry = (a, b) => b.expires_on.localeCompare(a.expires_on) || b.uploaded_at.localeCompare(a.uploaded_at);

function CertCard({ type, certs, onSaved, onError, removeLater, reload }) {
  const [file, setFile] = useState(null);
  const [expiresOn, setExpiresOn] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [adding, setAdding] = useState(false);
  const inputRef = useRef(null);
  const current = certs[0];
  const showForm = adding || !current;
  const id = `cert-${type.key}`;

  const dateProblem = !expiresOn ? 'Enter the expiration date.'
    : issuedOn && issuedOn > expiresOn ? 'The expiration date is before the issue date.' : null;

  const save = async () => {
    try {
      const up = await uploadPrivateFile('cert', file);
      must(await supabase.from('instructor_certs').insert({
        cert_type: type.key, expires_on: expiresOn, issued_on: issuedOn || null,
        file_key: up.fileKey, file_name: up.fileName, bytes: up.bytes, content_type: up.contentType,
      }));
      setFile(null); setExpiresOn(''); setIssuedOn(''); setAdding(false);
      if (inputRef.current) inputRef.current.value = '';
      await onSaved();
    } catch (e) { onError(e.message); }
  };

  const open = async (c) => {
    try { await openPrivateFile('cert', c.id); } catch (e) { onError(e.message); }
  };

  return (
    <section className={`${card} space-y-4`} aria-labelledby={`${id}-h`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-h`} className="text-base font-black text-slate-900 dark:text-white">{type.label}</h2>
          {current
            ? <p className={`${muted} mt-0.5`}>Current: expires {fmtDate(current.expires_on)}</p>
            : <p className={`${muted} mt-0.5`}>Nothing on file yet.</p>}
        </div>
        <CertBadge expiresOn={current?.expires_on} />
      </div>

      {current && !adding && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={() => open(current)}><Eye size={14} /> View</button>
          <button type="button" className={btnPrimary} onClick={() => setAdding(true)}><Upload size={14} /> Upload renewal</button>
        </div>
      )}

      {showForm && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
          <div>
            <label className={label} htmlFor={`${id}-file`}>Certificate (PDF, JPEG or PNG, up to {PRIVATE_MAX_MB} MB)</label>
            <input id={`${id}-file`} ref={inputRef} type="file" accept={PRIVATE_ACCEPT}
              className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 dark:file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:uppercase file:text-slate-700 dark:file:text-slate-200"
              onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); onError(f ? privateFileProblem(f) || '' : ''); }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor={`${id}-exp`}>Expires on</label>
              <input id={`${id}-exp`} type="date" className={input} value={expiresOn} required onChange={(e) => setExpiresOn(e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor={`${id}-iss`}>Issued on (optional)</label>
              <input id={`${id}-iss`} type="date" className={input} value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />
            </div>
          </div>
          {expiresOn && dateProblem && <p className="text-xs text-red-600 dark:text-red-400">{dateProblem}</p>}
          <div className="flex justify-end gap-2">
            {current && <button type="button" className={btnGhost} onClick={() => setAdding(false)}>Cancel</button>}
            <AsyncButton className={btnPrimary} onClick={save} disabled={!file || !!privateFileProblem(file) || !!dateProblem}
              icon={<Upload size={14} />}>
              Upload
            </AsyncButton>
          </div>
        </div>
      )}

      {certs.length > 1 && (
        <details className="group">
          <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Past certificates ({certs.length - 1})
          </summary>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/5">
            {certs.slice(1).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-slate-800 dark:text-slate-200 truncate">{c.file_name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Earlier certificate · expires {fmtDate(c.expires_on)}</span>
                </span>
                <button type="button" className={btnGhost} onClick={() => open(c)}><Eye size={14} /> View</button>
                <button type="button" className={btnDanger} aria-label={`Delete ${c.file_name}`}
                  onClick={() => removeLater(c, {
                    message: `${c.file_name} deleted`,
                    commit: async () => { must(await supabase.from('instructor_certs').delete().eq('id', c.id)); await reload(); },
                  })}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {current && (
        <button type="button" className="text-xs text-slate-400 hover:text-red-600 dark:hover:text-red-400"
          onClick={() => removeLater(current, {
            message: `${current.file_name} deleted`,
            commit: async () => { must(await supabase.from('instructor_certs').delete().eq('id', current.id)); await reload(); },
          })}>
          Delete the current certificate (uploaded by mistake)
        </button>
      )}
    </section>
  );
}

export default function MyCertifications() {
  const [certs, setCerts] = useState(null);
  const [army, setArmy] = useState(true);
  const [error, setError] = useState('');
  const { visible, removeLater } = useUndoableDelete('instructor_certs');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const rows = must(await supabase.from('instructor_certs').select('*').eq('user_id', user.id)) || [];
      setCerts(rows.sort(byExpiry));
      retry.ok();
    } catch (e) { setError(e.message); setCerts((c) => c || []); retry.failed(e, () => { setError(''); return load(); }); }
  }, [retry]);
  useEffect(() => {
    load();
    getCurrentSchool().then((s) => setArmy(!s || s.branch === 'army'));
  }, [load]);

  const shown = visible(certs || []);
  const types = CERT_TYPES.filter((t) => !t.armyOnly || army);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl w-full">
      <AdminPageHeader icon={BadgeCheck} title="My certifications" meta="Keep your certificates current for your district." />
      <div className={`${muted} mb-5 space-y-1.5`}>
        <p className="flex items-start gap-2">
          <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          Only you and your district's Commander, Military Property Custodian and Staff can open them.
        </p>
        <p className="flex items-start gap-2">
          <BellRing size={16} className="text-amber-500 shrink-0 mt-0.5" />
          You and your district get an email 90 days and 30 days before a certificate expires.
        </p>
      </div>
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      {certs === null ? <div className={card}><RowsSkeleton rows={3} avatar={false} /></div> : (
        <div className="space-y-5">
          {types.map((t) => (
            <CertCard key={t.key} type={t} certs={shown.filter((c) => c.cert_type === t.key)}
              onSaved={load} onError={setError} removeLater={removeLater} reload={load} />
          ))}
        </div>
      )}
    </div>
  );
}
