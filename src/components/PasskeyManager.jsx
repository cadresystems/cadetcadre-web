// src/components/PasskeyManager.jsx
//
// Face ID / Touch ID / Windows Hello as a two-step method (Supabase MFA
// WebAuthn factors). People log in with their password, then confirm with
// Face ID instead of typing an authenticator code. Renders nothing unless
// Face ID is switched on for this site (src/lib/passkeys.js).
//
//   <PasskeyManager mandatory otherMethods={1} onCount={...} />   My Profile card
//   <FaceIdSetupButton onDone={...} />                            welcome wizard

import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Loader2, Trash2, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useConfirm } from '../contexts/ConfirmContext';
import {
  passkeysAvailable, faceIdLabel, unlockMethodName, passkeyErrorMessage,
  faceIdFactors, addFaceId, removeFactor,
} from '../lib/passkeys';

const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const addLabel = () => (unlockMethodName() ? `Add ${unlockMethodName()}` : 'Add a passkey');

// One button that sets up Face ID as the account's two-step method.
export const FaceIdSetupButton = ({ onDone, className = '' }) => {
  const [available] = useState(() => passkeysAvailable());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!available) return null;

  const go = async () => {
    setError('');
    setBusy(true);
    try {
      await addFaceId();
      onDone?.();
    } catch (err) {
      const msg = passkeyErrorMessage(err, { action: 'register' });
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-50 transition-all"
      >
        {busy ? <Loader2 className="animate-spin" size={14} /> : <Fingerprint size={14} />}
        Use {faceIdLabel()} for two-step
      </button>
      {error && <p className="text-[10px] font-bold text-red-400 mt-2">{error}</p>}
    </div>
  );
};

// My Profile card. mandatory: the role must keep a two-step method, so the
// last one can't be removed here. otherMethods: how many non-Face ID methods
// (authenticator apps) the account has. onCount(n) runs after every load.
const PasskeyManager = ({ mandatory = false, otherMethods = 0, onCount }) => {
  const confirm = useConfirm();
  const [available] = useState(() => passkeysAvailable());
  const [factors, setFactors] = useState(null); // null while loading
  const [busy, setBusy] = useState('');          // '' | 'add' | factor id
  const [status, setStatus] = useState(null);    // null | { ok, text }

  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) { setFactors([]); setStatus({ ok: false, text: 'Could not load your Face ID keys. Reload to try again.' }); return; }
    const list = faceIdFactors(data?.all);
    setFactors(list);
    onCount?.(list.length);
  }, [onCount]);

  useEffect(() => { if (available) load(); }, [available, load]);

  if (!available) return null;

  const add = async () => {
    setStatus(null);
    setBusy('add');
    try {
      await addFaceId();
      await load();
      setStatus({ ok: true, text: `${faceIdLabel()} is set up. Next time, confirm with it after your password.` });
    } catch (err) {
      const msg = passkeyErrorMessage(err, { action: 'register' });
      if (msg) setStatus({ ok: false, text: msg });
    } finally {
      setBusy('');
    }
  };

  const remove = async (f) => {
    const ok = await confirm(
      `Remove "${f.friendly_name || 'this key'}"? You won't be able to use it for two-step verification any more.`,
      { title: 'Remove Face ID', destructive: true },
    );
    if (!ok) return;
    setStatus(null);
    setBusy(f.id);
    try {
      await removeFactor(f.id);
      await load();
      setStatus({ ok: true, text: 'Removed.' });
    } catch (err) {
      setStatus({ ok: false, text: err?.code === 'insufficient_aal'
        ? passkeyErrorMessage(err, { action: 'register' })
        : 'Could not remove it. Try again.' });
    } finally {
      setBusy('');
    }
  };

  const total = (factors?.length || 0) + otherMethods;
  const canRemove = !mandatory || total > 1;

  return (
    <div className="bg-white dark:bg-slate-900 border border-blue-100 dark:border-white/10 rounded-3xl p-8 shadow-sm dark:shadow-none mt-6">
      <div className="flex items-center justify-between mb-2 flex-wrap gap-3">
        <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">Face ID Two-Step</h2>
        <button
          type="button"
          onClick={add}
          disabled={!!busy}
          className="px-5 py-3 rounded-md font-black uppercase text-xs flex items-center gap-2 transition-all disabled:opacity-50 bg-yellow-500 text-slate-950 hover:bg-yellow-400"
        >
          {busy === 'add' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          {addLabel()}
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-5 max-w-xl">
        After your password, confirm with Face ID, Touch ID or Windows Hello instead of typing a 6-digit code.
        Keep your authenticator app as a backup in case you lose this device.
      </p>

      {factors === null ? (
        <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1.5">
          <Loader2 className="animate-spin" size={12} /> Loading…
        </p>
      ) : factors.length === 0 ? (
        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">Not set up</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {factors.map((f) => (
            <li key={f.id} className="py-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <Fingerprint size={18} className="text-yellow-500 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{f.friendly_name || 'Face ID'}</p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                    Added {fmtDate(f.created_at)}
                    {f.last_challenged_at ? ` · Last used ${fmtDate(f.last_challenged_at)}` : ''}
                  </p>
                </div>
              </div>
              {canRemove ? (
                <button type="button" disabled={!!busy} aria-label={`Remove ${f.friendly_name || 'Face ID'}`}
                  onClick={() => remove(f)}
                  className="p-2 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-500/10 disabled:opacity-50">
                  {busy === f.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </button>
              ) : (
                <span className="text-[10px] text-slate-400 dark:text-slate-600 font-bold uppercase tracking-widest">
                  Add another method to remove
                </span>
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
