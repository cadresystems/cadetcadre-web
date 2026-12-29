// School portal > My DD 3200 (/admin/dd3200): an instructor uploads their own
// DD 3200. Only they and their district's Commander, MPC and Staff can open
// it. Every upload is kept; the newest is the current one.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Upload, Eye, Trash2, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { useUndoableDelete } from '../contexts/UndoContext';
import AdminPageHeader from '../components/AdminPageHeader';
import AsyncButton from '../components/AsyncButton';
import { RowsSkeleton } from '../components/Skeleton';
import { uploadPrivateFile, openPrivateFile, privateFileProblem, PRIVATE_ACCEPT, PRIVATE_MAX_MB } from '../lib/privateFiles';
import { card, btnPrimary, btnGhost, btnDanger, input, label, muted } from '../district/ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

const fmt = (d) => new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function MyDd3200() {
  const [forms, setForms] = useState(null);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const { visible, removeLater } = useUndoableDelete('dd3200_forms');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      setForms(must(await supabase.from('dd3200_forms').select('*').eq('user_id', user.id).order('uploaded_at', { ascending: false })) || []);
      retry.ok();
    } catch (e) { setError(e.message); setForms((f) => f || []); retry.failed(e, () => { setError(''); return load(); }); }
  }, [retry]);
  useEffect(() => { load(); }, [load]);

  const upload = async () => {
    setError('');
    try {
      const up = await uploadPrivateFile('dd3200', file);
      must(await supabase.from('dd3200_forms').insert({
        file_key: up.fileKey, file_name: up.fileName, bytes: up.bytes, content_type: up.contentType, note: note.trim() || null,
      }));
      setFile(null); setNote('');
      if (inputRef.current) inputRef.current.value = '';
      await load();
    } catch (e) { setError(e.message); }
  };

  const open = async (f) => {
    try { await openPrivateFile('dd3200', f.id); } catch (e) { setError(e.message); }
  };

  const shown = visible(forms || []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl w-full">
      <AdminPageHeader icon={FileText} title="My DD 3200" meta="Upload your DD 3200 for your district." />
      <p className={`${muted} mb-5 flex items-start gap-2`}>
        <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        Only you and your district's Commander, Military Property Custodian and Staff can open it. Cadets and other instructors can't.
      </p>
      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}

      <section className={`${card} space-y-3 mb-5`} aria-labelledby="dd-upload">
        <h2 id="dd-upload" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
          {shown.length ? 'Upload a new version' : 'Upload your DD 3200'}
        </h2>
        <div>
          <label className={label} htmlFor="dd-file">File (PDF, JPEG or PNG, up to {PRIVATE_MAX_MB} MB)</label>
          <input id="dd-file" ref={inputRef} type="file" accept={PRIVATE_ACCEPT}
            className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 dark:file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:uppercase file:text-slate-700 dark:file:text-slate-200"
            onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); setError(f ? privateFileProblem(f) || '' : ''); }} />
        </div>
        <div>
          <label className={label} htmlFor="dd-note">Note (optional)</label>
          <input id="dd-note" className={input} value={note} maxLength={300} placeholder="e.g. Signed copy, school year 2026-27"
            onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="flex justify-end">
          <AsyncButton className={btnPrimary} onClick={upload} disabled={!file || !!privateFileProblem(file)} icon={<Upload size={14} />}>
            Upload
          </AsyncButton>
        </div>
      </section>

      <section className={card} aria-labelledby="dd-list">
        <h2 id="dd-list" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 mb-2">Your uploads</h2>
        {forms === null ? <RowsSkeleton rows={2} avatar={false} /> : shown.length === 0 ? (
          <p className={muted}>Nothing uploaded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {shown.map((f, i) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                <FileText size={18} className="text-slate-400 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {f.file_name}
                    {i === 0 && <span className="ml-2 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Current</span>}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Uploaded {fmt(f.uploaded_at)}{f.note ? ` · ${f.note}` : ''}</span>
                </span>
                <button type="button" className={btnGhost} onClick={() => open(f)}><Eye size={14} /> View</button>
                <button type="button" className={btnDanger} aria-label={`Delete ${f.file_name}`}
                  onClick={() => removeLater(f, {
                    message: `${f.file_name} deleted`,
                    commit: async () => { must(await supabase.from('dd3200_forms').delete().eq('id', f.id)); await load(); },
                  })}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
