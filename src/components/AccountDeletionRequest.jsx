// src/components/AccountDeletionRequest.jsx
//
// "Request account deletion" in My Profile. Opens a confirmation dialog that
// says what will be deleted, then records a request in
// public.deletion_requests (request_account_deletion RPC). Nothing is
// deleted right away: CadetCadre or the school's admins process it. While a
// request is open the card shows it and lets the person withdraw it.

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const DISPLAY_FONT = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };
const fmt = (d) => new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' });

function ConfirmDialog({ onClose, onSubmit, busy, error }) {
  const [reason, setReason] = useState('');
  const cancelRef = useRef(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const esc = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-request-title">
      <div className="absolute inset-0 bg-[#050B12]/80 backdrop-blur-sm" onClick={busy ? undefined : onClose} aria-hidden="true" />
      <div className="relative w-full max-w-[480px] max-h-[92vh] overflow-y-auto rounded-2xl border border-[#1F3247] bg-[#0D1B2A] text-[#B4C0CF] shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
        <div className="h-1 bg-[#C9A84C]" aria-hidden="true" />
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="absolute top-4 right-4 p-1.5 rounded-lg text-[#6B8099] hover:text-white">
          <X size={18} />
        </button>
        <div className="px-7 pt-6 pb-7">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C9A84C]" style={DISPLAY_FONT}>Request account deletion</p>
          <h2 id="delete-request-title" className="mt-1 text-[26px] leading-8 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>
            Delete your account?
          </h2>
          <p className="mt-4 text-[14px] leading-6">When your request is processed, we delete:</p>
          <ul className="mt-2 space-y-1.5 text-[14px] leading-6 list-disc pl-5">
            <li>Your login, password, two-step verification and passkeys</li>
            <li>Your profile: name, email, phone, photo, bio and settings</li>
            <li>Your uniform measurements, private files and answers to polls and forms</li>
            <li>The messages you sent</li>
          </ul>
          <p className="mt-3 text-[14px] leading-6">
            Your school may keep records it needs, such as attendance, awards and service hours on its roster, without
            your login attached. Ask your instructors if you want those removed or a copy first.
          </p>
          <p className="mt-3 text-[14px] leading-6 text-white">
            Nothing is deleted right away. You can keep using your account and withdraw the request until it is processed. After that it can't be undone. We'll email you when it's done.
          </p>
          <label className="block mt-5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#8296AD]" style={DISPLAY_FONT}>Reason (optional)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={3}
              className="mt-1.5 w-full rounded-xl border border-[#1F3247] bg-[#0A1622] px-3.5 py-2.5 text-[14px] text-white placeholder-[#4F6680] focus:outline-none focus:border-[#1B6CA8]"
              placeholder="For example, I graduated or left the program"
            />
          </label>
          {error && <p className="mt-3 text-[13px] text-red-400" role="alert">{error}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-2.5">
            <button ref={cancelRef} type="button" onClick={onClose} disabled={busy}
              className="px-5 py-2.5 rounded-xl border border-[#36506B] text-white text-[13px] font-semibold hover:border-[#C9A84C] hover:text-[#C9A84C] disabled:opacity-50">
              Keep my account
            </button>
            <button type="button" onClick={() => onSubmit(reason)} disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-[13px] font-semibold hover:bg-red-500 disabled:opacity-50 inline-flex items-center gap-2">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Send request
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AccountDeletionRequest({ uid }) {
  const [request, setRequest] = useState(undefined); // undefined = loading, null = none
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const { data } = await supabase.from('deletion_requests')
      .select('id, requested_at').eq('user_id', uid).is('completed_at', null).maybeSingle();
    setRequest(data || null);
  };
  useEffect(() => { if (uid) load(); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (reason) => {
    setBusy(true);
    setError('');
    const { error: err } = await supabase.rpc('request_account_deletion', { p_reason: reason || null });
    if (err) setError('Your request could not be sent. Check your connection and try again.');
    else { setOpen(false); await load(); }
    setBusy(false);
  };

  const withdraw = async () => {
    setBusy(true);
    setError('');
    const { error: err } = await supabase.rpc('cancel_account_deletion');
    if (err) setError('That didn\'t work. Try again.');
    await load();
    setBusy(false);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="text-sm font-bold">{request ? 'Deletion requested' : 'Request account deletion'}</p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">
            {request
              ? `Sent ${fmt(request.requested_at)}. CadetCadre or your school will process it.`
              : 'Ask us to delete your login and personal information.'}
          </p>
        </div>
        {request ? (
          <button onClick={withdraw} disabled={busy}
            className="px-6 py-3 rounded-xl font-black uppercase text-xs flex items-center gap-2 transition-all disabled:opacity-50 bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} Withdraw request
          </button>
        ) : (
          <button onClick={() => { setError(''); setOpen(true); }} disabled={request === undefined}
            className="px-6 py-3 rounded-xl font-black uppercase text-xs flex items-center gap-2 transition-all disabled:opacity-50 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white">
            <Trash2 size={16} /> Request deletion
          </button>
        )}
      </div>
      {error && !open && <p className="text-[10px] text-red-500 font-bold mt-4">{error}</p>}
      {open && <ConfirmDialog onClose={() => setOpen(false)} onSubmit={submit} busy={busy} error={error} />}
    </>
  );
}
