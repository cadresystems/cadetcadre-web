// src/components/RoleEditor.jsx
//
// Discord-style role editor for one organization (the JROTC program or a
// club): a list of roles on the left, the picked role's name, on/off switch
// and permission toggles on the right. Built-in roles can be renamed and
// turned off but not deleted; custom roles can be deleted. The database
// checks every change (save_org_role / add_org_role / delete_org_role).

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Lock, Trash2, Loader2, Check, ShieldCheck, ChevronLeft } from 'lucide-react';
import {
  PERMISSION_GROUPS, permissionsFor, roleLock,
  useRolesOf, saveRole, addRole, deleteRole,
} from '../lib/permissions';
import { useConfirm } from '../contexts/ConfirmContext';
import { ListSkeleton } from './Skeleton';

const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#1B6CA8] outline-none';
const btn = 'inline-flex items-center justify-center gap-1.5 text-sm font-bold px-3.5 py-2 rounded-md transition-colors disabled:opacity-50';

// On/off switch.
export function Toggle({ on, onChange, disabled, label }) {
  return (
    <button
      type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative shrink-0 w-10 h-6 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed
        ${on ? 'bg-[#1B6CA8]' : 'bg-slate-300 dark:bg-white/15'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
    </button>
  );
}

const sameRole = (a, b) => !!a && !!b && a.label === b.label && a.enabled === b.enabled && a.level === b.level
  && [...(a.permissions || [])].sort().join() === [...(b.permissions || [])].sort().join();

export default function RoleEditor({ org }) {
  const { roles, loading } = useRolesOf(org?.id);
  const confirm = useConfirm();
  const [picked, setPicked] = useState(null);       // role key, or 'new'
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const [mobilePanel, setMobilePanel] = useState(false);

  const perms = useMemo(() => permissionsFor(org?.template), [org?.template]);
  const current = roles.find(r => r.role === picked) || null;
  const builtins = roles.filter(r => r.builtin && r.level < 100);

  // Start on the first role; keep the draft in step when the list reloads.
  useEffect(() => {
    if (!picked && roles.length) setPicked(roles[0].role);
  }, [roles, picked]);
  useEffect(() => {
    if (picked === 'new') return;
    if (current && (!draft || draft.role !== current.role)) setDraft({ ...current });
  }, [current, picked]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = picked === 'new' ? true : !!draft && !!current && !sameRole(draft, current);
  const lock = roleLock(draft, org?.template);
  const isAdmin = (draft?.permissions || []).includes('administrator');

  const pick = (key) => {
    setErr(''); setSaved(false); setMobilePanel(true);
    if (key === 'new') {
      const base = builtins.find(r => r.level <= 45) || builtins[builtins.length - 1];
      setDraft({ role: 'new', label: '', level: base?.level || 10, permissions: [], enabled: true, builtin: false });
    }
    setPicked(key);
  };

  const togglePerm = (key, on) => {
    const list = new Set(draft.permissions || []);
    if (on) list.add(key); else list.delete(key);
    setDraft({ ...draft, permissions: [...list] });
  };

  const run = async (fn) => {
    setBusy(true); setErr(''); setSaved(false);
    try { await fn(); setSaved(true); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const save = () => run(async () => {
    if (!draft.label.trim()) throw new Error('Give the role a name.');
    if (picked === 'new') {
      const key = await addRole(org.id, draft.label.trim(), draft.level, draft.permissions);
      setPicked(key);
      setDraft(null);
    } else {
      await saveRole(org.id, draft);
    }
  });

  const remove = async () => {
    const ok = await confirm('This custom role will be gone for good. Give anyone who holds it another role first.',
      { title: `Delete ${current.label}?`, destructive: true });
    if (!ok) return;
    await run(async () => {
      await deleteRole(org.id, current.role);
      setPicked(null); setDraft(null);
    });
  };

  if (!org) return null;
  if (loading) {
    return <ListSkeleton rows={4} avatar={false} />;
  }

  return (
    <div className="grid md:grid-cols-[240px_1fr] gap-4">
      {/* ── Role list ─────────────────────────────────────────────────── */}
      <div className={`${mobilePanel ? 'hidden md:block' : ''} space-y-1`}>
        <button type="button" onClick={() => pick('new')}
          className={`${btn} w-full mb-2 border border-dashed border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:border-[#1B6CA8] hover:text-[#1B6CA8]`}>
          <Plus size={15} /> Create role
        </button>
        <ul className="space-y-0.5 max-h-[60vh] overflow-y-auto pr-1">
          {roles.map(r => (
            <li key={r.role}>
              <button type="button" onClick={() => pick(r.role)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors
                  ${picked === r.role ? 'bg-[#1B6CA8] text-white' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'}
                  ${r.enabled ? '' : 'opacity-60'}`}>
                <span className={`flex-1 truncate font-semibold ${r.enabled ? '' : 'line-through'}`}>{r.label}</span>
                {!r.builtin && <span className={`text-[9px] font-black uppercase tracking-wider ${picked === r.role ? 'text-white/80' : 'text-[#C9A84C]'}`}>Custom</span>}
                {!r.enabled && <span className="text-[9px] font-black uppercase tracking-wider">Off</span>}
                {(r.permissions || []).includes('administrator') && <ShieldCheck size={13} className="shrink-0 opacity-70" aria-label="Administrator" />}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* ── Picked role ───────────────────────────────────────────────── */}
      {draft && (
        <div className={`${mobilePanel ? '' : 'hidden md:block'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl p-4 sm:p-5 space-y-5`}>
          <button type="button" className="md:hidden inline-flex items-center gap-1 text-sm font-semibold text-slate-500" onClick={() => setMobilePanel(false)}>
            <ChevronLeft size={16} /> All roles
          </button>

          <div className="flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-[12rem]">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">Role name</label>
              <input className={input} value={draft.label} maxLength={60}
                placeholder="e.g. Club Historian" onChange={e => setDraft({ ...draft, label: e.target.value })} />
            </div>
            {draft.builtin ? (
              <div className="flex items-center gap-3 pt-6">
                <Toggle on={draft.enabled} disabled={lock.noDisable} label="Role is on"
                  onChange={v => setDraft({ ...draft, enabled: v })} />
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{draft.enabled ? 'On' : 'Off'}</span>
              </div>
            ) : null}
          </div>

          {lock.noDisable && (
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock size={12} />
              {lock.keepsAdmin ? 'This role runs the program, so it stays on and keeps Administrator.' : 'Everyone who joins gets this role, so it stays on.'}
            </p>
          )}
          {draft.builtin && !draft.enabled && (
            <p className="text-xs text-slate-500">Turned off: nobody can be given this role. Turn it back on any time.</p>
          )}

          {!draft.builtin && (
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">Ranks the same as</label>
              <select className={input} value={draft.level}
                onChange={e => setDraft({ ...draft, level: Number(e.target.value) })}>
                {[...new Map(builtins.map(r => [r.level, r])).values()].map(r => (
                  <option key={r.level} value={r.level}>{r.label}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">People can only manage roles ranked below their own.</p>
            </div>
          )}

          {/* Permissions, grouped like Discord */}
          <div className="space-y-4">
            {PERMISSION_GROUPS.map(g => {
              const list = perms.filter(p => p.group === g.key);
              if (!list.length) return null;
              return (
                <div key={g.key}>
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">{g.label}</p>
                  <div className="divide-y divide-slate-100 dark:divide-white/5 border border-slate-100 dark:border-white/5 rounded-md">
                    {list.map(p => {
                      const own = (draft.permissions || []).includes(p.key);
                      const implied = p.key !== 'administrator' && isAdmin;
                      const locked = p.key === 'administrator' && lock.keepsAdmin;
                      return (
                        <label key={p.key} className="flex items-center gap-3 px-3 py-2.5">
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{p.label}</span>
                            {p.help && <span className="block text-xs text-slate-500">{p.help}</span>}
                          </span>
                          <Toggle on={own || implied} disabled={implied || locked} label={p.label}
                            onChange={v => togglePerm(p.key, v)} />
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {err && <p className="text-sm text-red-500">{err}</p>}

          <div className="flex flex-wrap items-center gap-2 sticky bottom-0 bg-white dark:bg-slate-900 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
            <button type="button" className={`${btn} bg-[#1B6CA8] hover:bg-[#175d91] text-white`} disabled={busy || !dirty} onClick={save}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {picked === 'new' ? 'Create role' : 'Save changes'}
            </button>
            {dirty && picked !== 'new' && (
              <button type="button" className={`${btn} text-slate-500 hover:text-slate-800 dark:hover:text-white`} onClick={() => setDraft({ ...current })}>Undo</button>
            )}
            {saved && !dirty && <span className="text-sm text-emerald-600 font-semibold">Saved</span>}
            {!draft.builtin && picked !== 'new' && (
              <button type="button" className={`${btn} ml-auto text-red-500 hover:bg-red-500/10`} disabled={busy} onClick={remove}>
                <Trash2 size={15} /> Delete role
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
