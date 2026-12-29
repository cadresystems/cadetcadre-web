// District portal > Policy letters and MOIs. The Commander (DAI) uploads PDFs
// and chooses who at the schools sees each one (everyone, instructors only,
// SAI only). A new upload becomes the current version and the earlier ones
// are kept here; schools only ever see the current version (/admin/policies).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollText, Plus, Upload, Eye, Pencil, Trash2, History, ChevronDown, ChevronRight, Users, GraduationCap, Shield } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { must } from '../lib/db';
import { useUndoableDelete } from '../contexts/UndoContext';
import AdminPageHeader from '../components/AdminPageHeader';
import AsyncButton from '../components/AsyncButton';
import { RowsSkeleton } from '../components/Skeleton';
import { uploadPrivateFile, openPrivateFile, privateFileProblem } from '../lib/privateFiles';
import { useDistrict } from './DistrictContext';
import { DOC_KINDS, DOC_VISIBILITY, docLabel } from './districts';
import { card, btnPrimary, btnGhost, btnDanger, input, label, muted, fmtDate } from './ui';
import { useLoadRetry } from '../hooks/useLoadRetry';

const ERR = 'mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300';
const PDF = { pdfOnly: true, maxMb: 20 };
const VIS_ICON = { everyone: Users, instructors: GraduationCap, sai: Shield };
const fileInput = 'block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 dark:file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:uppercase file:text-slate-700 dark:file:text-slate-200';

export function VisibilityBadge({ value }) {
  const Icon = VIS_ICON[value] || Users;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
      <Icon size={12} /> {DOC_VISIBILITY[value]?.short || value}
    </span>
  );
}

function VisibilityPicker({ value, onChange, idPrefix }) {
  return (
    <fieldset>
      <legend className={label}>Who at the schools sees it</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {Object.entries(DOC_VISIBILITY).map(([key, v]) => (
          <label key={key} htmlFor={`${idPrefix}-${key}`}
            className={`flex gap-2 rounded-md border px-3 py-2 cursor-pointer transition-colors ${
              value === key ? 'border-[#1B6CA8] bg-[#1B6CA8]/5' : 'border-slate-200 dark:border-white/10'}`}>
            <input id={`${idPrefix}-${key}`} type="radio" name={`${idPrefix}-vis`} className="mt-1" checked={value === key} onChange={() => onChange(key)} />
            <span>
              <span className="block text-sm font-semibold text-slate-900 dark:text-white">{v.label}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{v.help}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DocFields({ doc, setDoc, idPrefix }) {
  return (
    <>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Type">
        {Object.entries(DOC_KINDS).map(([key, text]) => (
          <button key={key} type="button" role="radio" aria-checked={doc.kind === key} onClick={() => setDoc({ ...doc, kind: key })}
            className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide border transition-colors ${
              doc.kind === key ? 'bg-[#1B6CA8] text-white border-[#1B6CA8]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}>
            {text}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <div>
          <label className={label} htmlFor={`${idPrefix}-num`}>Number (optional)</label>
          <input id={`${idPrefix}-num`} className={input} value={doc.number} maxLength={40} placeholder="e.g. PL #4"
            onChange={(e) => setDoc({ ...doc, number: e.target.value })} />
        </div>
        <div>
          <label className={label} htmlFor={`${idPrefix}-title`}>Title</label>
          <input id={`${idPrefix}-title`} className={input} value={doc.title} maxLength={200} placeholder="e.g. Uniform wear and appearance"
            onChange={(e) => setDoc({ ...doc, title: e.target.value })} />
        </div>
      </div>
      <VisibilityPicker idPrefix={idPrefix} value={doc.visibility} onChange={(visibility) => setDoc({ ...doc, visibility })} />
    </>
  );
}

function NewDocument({ districtId, onDone, onError }) {
  const [doc, setDoc] = useState({ kind: 'policy_letter', number: '', title: '', visibility: 'everyone' });
  const [file, setFile] = useState(null);
  const ref = useRef(null);
  const save = async () => {
    try {
      const up = await uploadPrivateFile('district_doc', file, PDF);
      const row = must(await supabase.from('district_docs').insert({
        network_id: districtId, kind: doc.kind, number: doc.number.trim() || null, title: doc.title.trim(), visibility: doc.visibility,
      }).select('id').single());
      must(await supabase.from('district_doc_versions').insert({ doc_id: row.id, file_key: up.fileKey, file_name: up.fileName, bytes: up.bytes }));
      setDoc({ ...doc, number: '', title: '' }); setFile(null);
      if (ref.current) ref.current.value = '';
      await onDone();
    } catch (e) { onError(e.message); }
  };
  return (
    <section className={`${card} space-y-4`} aria-labelledby="new-doc">
      <h2 id="new-doc" className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">Upload a document</h2>
      <DocFields doc={doc} setDoc={setDoc} idPrefix="new" />
      <div>
        <label className={label} htmlFor="new-file">PDF (up to 20 MB)</label>
        <input id="new-file" ref={ref} type="file" accept=".pdf,application/pdf" className={fileInput}
          onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); onError(f ? privateFileProblem(f, PDF) || '' : ''); }} />
      </div>
      <div className="flex justify-end">
        <AsyncButton className={btnPrimary} onClick={save} disabled={!doc.title.trim() || !file || !!privateFileProblem(file, PDF)} icon={<Upload size={14} />}>
          Upload
        </AsyncButton>
      </div>
    </section>
  );
}

function DocRow({ doc, isCommander, onChanged, onError, removeLater }) {
  const [mode, setMode] = useState(null); // 'version' | 'edit' | 'history'
  const [versions, setVersions] = useState(null);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState({ kind: doc.kind, number: doc.number || '', title: doc.title, visibility: doc.visibility });
  const versionsUndo = useUndoableDelete('district_doc_versions');

  const loadVersions = useCallback(async () => {
    try {
      setVersions(must(await supabase.from('district_doc_versions').select('*').eq('doc_id', doc.id).order('version', { ascending: false })) || []);
    } catch (e) { onError(e.message); setVersions([]); }
  }, [doc.id, onError]);
  useEffect(() => { if (mode === 'history') loadVersions(); }, [mode, loadVersions, doc.version_id]);

  const open = async (id) => { try { await openPrivateFile('district_doc', id); } catch (e) { onError(e.message); } };
  const toggle = (m) => setMode((cur) => (cur === m ? null : m));

  const uploadVersion = async () => {
    try {
      const up = await uploadPrivateFile('district_doc', file, PDF);
      must(await supabase.from('district_doc_versions').insert({
        doc_id: doc.id, file_key: up.fileKey, file_name: up.fileName, bytes: up.bytes, note: note.trim() || null,
      }));
      setFile(null); setNote(''); setMode(null);
      await onChanged();
    } catch (e) { onError(e.message); }
  };
  const saveEdit = async () => {
    try {
      must(await supabase.from('district_docs').update({
        kind: draft.kind, number: draft.number.trim() || null, title: draft.title.trim(), visibility: draft.visibility,
      }).eq('id', doc.id));
      setMode(null);
      await onChanged();
    } catch (e) { onError(e.message); }
  };
  const makeCurrent = async (v) => {
    try {
      must(await supabase.from('district_docs').update({ current_version_id: v.id }).eq('id', doc.id));
      await onChanged();
    } catch (e) { onError(e.message); }
  };

  const shownVersions = versionsUndo.visible(versions || []);

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start gap-3">
        <ScrollText size={20} className="text-slate-400 shrink-0 mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900 dark:text-white">{docLabel(doc)}</span>
          <span className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
            <VisibilityBadge value={doc.visibility} />
            {doc.version_id ? <span>Version {doc.version} · {fmtDate(doc.uploaded_at)}</span> : <span>No file yet</span>}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          {doc.version_id && <button type="button" className={btnGhost} onClick={() => open(doc.version_id)}><Eye size={14} /> View</button>}
          <button type="button" className={btnGhost} aria-expanded={mode === 'history'} onClick={() => toggle('history')}>
            <History size={14} /> {doc.versions} version{doc.versions === 1 ? '' : 's'}
          </button>
          {isCommander && (
            <>
              <button type="button" className={btnGhost} aria-expanded={mode === 'version'} onClick={() => toggle('version')}><Upload size={14} /> New version</button>
              <button type="button" className={btnGhost} aria-label={`Edit ${doc.title}`} aria-expanded={mode === 'edit'} onClick={() => toggle('edit')}><Pencil size={14} /></button>
              <button type="button" className={btnDanger} aria-label={`Delete ${doc.title}`}
                onClick={() => removeLater(doc, {
                  message: `${doc.title} deleted, with all its versions`,
                  commit: async () => { must(await supabase.from('district_docs').delete().eq('id', doc.id)); await onChanged(); },
                })}>
                <Trash2 size={14} />
              </button>
            </>
          )}
        </span>
      </div>

      {mode === 'version' && (
        <div className="mt-3 ml-8 rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
          <p className={muted}>The new file becomes the current version. The earlier ones stay in the version history.</p>
          <div>
            <label className={label} htmlFor={`v-${doc.id}`}>PDF (up to 20 MB)</label>
            <input id={`v-${doc.id}`} type="file" accept=".pdf,application/pdf" className={fileInput}
              onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); onError(f ? privateFileProblem(f, PDF) || '' : ''); }} />
          </div>
          <div>
            <label className={label} htmlFor={`vn-${doc.id}`}>What changed (optional)</label>
            <input id={`vn-${doc.id}`} className={input} value={note} maxLength={300} placeholder="e.g. Updated for SY 2026-27"
              onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={() => setMode(null)}>Cancel</button>
            <AsyncButton className={btnPrimary} onClick={uploadVersion} disabled={!file || !!privateFileProblem(file, PDF)} icon={<Upload size={14} />}>Upload version</AsyncButton>
          </div>
        </div>
      )}

      {mode === 'edit' && (
        <div className="mt-3 ml-8 rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
          <DocFields doc={draft} setDoc={setDraft} idPrefix={`e-${doc.id}`} />
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={() => setMode(null)}>Cancel</button>
            <AsyncButton className={btnPrimary} onClick={saveEdit} disabled={!draft.title.trim()}>Save</AsyncButton>
          </div>
        </div>
      )}

      {mode === 'history' && (
        <div className="mt-3 ml-8">
          {versions === null ? <RowsSkeleton rows={2} avatar={false} /> : (
            <ul className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
              {shownVersions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-slate-800 dark:text-slate-200 truncate">
                      Version {v.version} · {v.file_name}
                      {v.id === doc.version_id && <span className="ml-2 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Current</span>}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{fmtDate(v.uploaded_at)}{v.note ? ` · ${v.note}` : ''}</span>
                  </span>
                  <button type="button" className={btnGhost} onClick={() => open(v.id)}><Eye size={14} /> View</button>
                  {isCommander && v.id !== doc.version_id && (
                    <>
                      <AsyncButton className={btnGhost} onClick={() => makeCurrent(v)}>Make current</AsyncButton>
                      <button type="button" className={btnDanger} aria-label={`Delete version ${v.version}`}
                        onClick={() => versionsUndo.removeLater(v, {
                          message: `Version ${v.version} deleted`,
                          commit: async () => { must(await supabase.from('district_doc_versions').delete().eq('id', v.id)); await onChanged(); await loadVersions(); },
                        })}>
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

export default function DistrictPolicies() {
  const { district, isCommander } = useDistrict();
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState('');
  const [openKinds, setOpenKinds] = useState({ policy_letter: true, moi: true });
  const { visible, removeLater } = useUndoableDelete('district_docs');
  const retry = useLoadRetry();

  const load = useCallback(async function load() {
    try { setDocs(must(await supabase.rpc('district_doc_list', { p_network: district.id })) || []); retry.ok(); }
    catch (e) { setError(e.message); setDocs((d) => d || []); retry.failed(e, () => { setError(''); return load(); }); }
  }, [district.id, retry]);
  useEffect(() => { load(); }, [load]);

  const shown = visible(docs || []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl w-full">
      <AdminPageHeader icon={ScrollText} title="Policy letters and MOIs"
        meta={isCommander ? 'Upload PDFs and choose who at the schools sees each one.' : 'The Commander uploads these. Schools see the current version of each.'} />
      {error && <div className={ERR} role="alert">{error}</div>}

      <div className="space-y-5">
        {docs === null ? <div className={card}><RowsSkeleton rows={4} avatar={false} /></div> : Object.entries(DOC_KINDS).map(([kind, text]) => {
          const list = shown.filter((d) => d.kind === kind);
          const Chevron = openKinds[kind] ? ChevronDown : ChevronRight;
          return (
            <section key={kind} className={card} aria-labelledby={`k-${kind}`}>
              <button type="button" className="flex w-full items-center gap-2 text-left" aria-expanded={!!openKinds[kind]}
                onClick={() => setOpenKinds((o) => ({ ...o, [kind]: !o[kind] }))}>
                <Chevron size={16} className="text-slate-400" />
                <h2 id={`k-${kind}`} className="text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 flex-1">{text}s</h2>
                <span className="text-xs font-bold text-slate-500">{list.length}</span>
              </button>
              {openKinds[kind] && (list.length === 0 ? (
                <p className={`${muted} mt-3`}>None yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-white/5 mt-1">
                  {list.map((d) => (
                    <DocRow key={d.id} doc={d} isCommander={isCommander} onChanged={load} onError={setError} removeLater={removeLater} />
                  ))}
                </ul>
              ))}
            </section>
          );
        })}
        {isCommander && <NewDocument districtId={district.id} onDone={load} onError={setError} />}
      </div>
    </div>
  );
}
