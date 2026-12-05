// src/components/PasskeyManager.jsx
//
// My Profile card: add, rename and remove passkeys (Face ID, Touch ID,
// Windows Hello, security keys). Renders nothing unless passkeys are switched
// on for this site (src/lib/passkeys.js). A passkey replaces the password at
// sign-in; it does not replace the authenticator app that staff must keep.

import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Loader2, Pencil, Trash2, Check, X, Plus } from 'lucide-react';
import { useConfirm } from '../contexts/ConfirmContext';
import {
  passkeysAvailable, unlockMethodName, passkeyErrorMessage,
  listPasskeys, registerPasskey, renamePasskey, deletePasskey,
} from '../lib/passkeys';

const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const PasskeyManager = ({ staffNote = false }) => {
  const confirm = useConfirm();
  const [available] = useState(() => passkeysAvailable());
  const [passkeys, setPasskeys] = useState(null); // null while loading
  const [hidden, setHidden] = useState(false);    // passkeys switched off in Supabase
  const [busy, setBusy] = useState('');           // '' | 'add' | passkey id
  const [status, setStatus] = useState(null);     // null | { ok, text }
  const [editing, setEditing] = useState(null);   // { id, name }

  const load = useCallback(async () => {
    try {
      setPasskeys(await listPasskeys());
    } catch (err) {
      if (err?.code === 'passkey_disabled') setHidden(true);
      else { setPasskeys([]); setStatus({ ok: false, text: 'Could not load your passkeys. Reload to try again.' }); }
    }
  }, []);

  useEffect(() => { if (available) load(); }, [available, load]);

  if (!available || hidden) return null;

  const add = async () => {
    setStatus(null);
    setBusy('add');
    try {
      await registerPasskey();
      await load();
      setStatus({ ok: true, text: 'Passkey added. Next time, choose it on the log in page.' });
    } catch (err) {
      const msg = passkeyErrorMessage(err, { action: 'register' });
      if (msg) setStatus({ ok: false, text: msg });
    } finally {
      setBusy('');
    }
  };

  const saveName = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(editing.id);
    try {
      await renamePasskey(editing.id, editing.name);
      setEditing(null);
      await load();
    } catch (err) {
      setStatus({ ok: false, text: err?.message === 'Give the passkey a name.' ? err.message : 'Could not rename the passkey. Try again.' });
    } finally {
      setBusy('');
    }
  };

  const remove = async (pk) => {
    const ok = await confirm(
      `Remove "${pk.friendly_name || 'this passkey'}"? It will stop working for CadetCadre. You can add it again later.`,
      { title: 'Remove Passkey', destructive: true },
    );
    if (!ok) return;
    setStatus(null);
    setBusy(pk.id);
    try {
      await deletePasskey(pk.id);
      await load();
      setStatus({ ok: true, text: 'Passkey removed. Also delete it from your device\'s password manager if you like.' });
    } catch {
      setStatus({ ok: false, text: 'Could not remove the passkey. Try again.' });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-blue-100 dark:border-white/10 rounded-3xl p-8 shadow-sm dark:shadow-none mt-6">
      <div className="flex items-center justify-between mb-2 flex-wrap gap-3">
        <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">Passkeys</h2>
        <button
          type="button"
          onClick={add}
          disabled={!!busy}
          className="px-5 py-3 rounded-xl font-black uppercase text-xs flex items-center gap-2 transition-all disabled:opacity-50 bg-yellow-500 text-slate-950 hover:bg-yellow-400"
        >
          {busy === 'add' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          {unlockMethodName() ? `Add ${unlockMethodName()}` : 'Add a passkey'}
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-5 max-w-xl">
        Log in with Face ID, Touch ID, Windows Hello or a security key instead of typing your password.
        {staffNote && ' Your role still needs the 6-digit code from your authenticator app after.'}
      </p>

      {passkeys === null ? (
        <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1.5">
          <Loader2 className="animate-spin" size={12} /> Loading…
        </p>
      ) : passkeys.length === 0 ? (
        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">No passkeys yet</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {passkeys.map((pk) => (
            <li key={pk.id} className="py-3 flex items-center justify-between gap-3 flex-wrap">
              {editing?.id === pk.id ? (
                <form onSubmit={saveName} className="flex items-center gap-2 flex-1 min-w-0">
                  <input
                    value={editing.name}
                    maxLength={120}
                    autoFocus
                    aria-label="Passkey name"
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="flex-1 min-w-0 bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm font-bold outline-none focus:border-yellow-500"
                  />
                  <button type="submit" disabled={busy === pk.id} aria-label="Save name"
                    className="p-2 rounded-lg text-green-600 hover:bg-green-500/10 disabled:opacity-50">
                    {busy === pk.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  </button>
                  <button type="button" onClick={() => setEditing(null)} aria-label="Cancel"
                    className="p-2 rounded-lg text-slate-400 hover:bg-slate-500/10">
                    <X size={14} />
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <Fingerprint size={18} className="text-yellow-500 shrink-0" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{pk.friendly_name || 'Passkey'}</p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                        Added {fmtDate(pk.created_at)}
                        {pk.last_used_at ? ` · Last used ${fmtDate(pk.last_used_at)}` : ' · Not used yet'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" disabled={!!busy} aria-label={`Rename ${pk.friendly_name || 'passkey'}`}
                      onClick={() => setEditing({ id: pk.id, name: pk.friendly_name || '' })}
                      className="p-2 rounded-lg text-slate-400 hover:text-yellow-600 hover:bg-yellow-500/10 disabled:opacity-50">
                      <Pencil size={14} />
                    </button>
                    <button type="button" disabled={!!busy} aria-label={`Remove ${pk.friendly_name || 'passkey'}`}
                      onClick={() => remove(pk)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 disabled:opacity-50">
                      {busy === pk.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {status && (
        <p className={`text-[10px] font-bold mt-3 ${status.ok ? 'text-green-500' : 'text-red-500'}`}>{status.text}</p>
      )}
    </div>
  );
};

export default PasskeyManager;
