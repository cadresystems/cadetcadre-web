// src/components/TotpEnroll.jsx
//
// Two-step verification setup with an authenticator app (Google
// Authenticator, Microsoft Authenticator, 1Password, ...). Replaces the PBHS
// Firebase SMS enrollment: Supabase Auth supports TOTP with no SMS provider or
// reCAPTCHA. Calls onDone() once the code is verified; the session is then at
// assurance level aal2.

import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, Copy, Check, RotateCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import SmoothInput from './SmoothInput';
import { useShake } from '../hooks/useShake';

const TotpEnroll = ({ onDone, onSkip, skipLabel = 'Skip for now' }) => {
  const [factor, setFactor] = useState(null); // { id, qr, secret }
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'verifying' | error string
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0); // goes up on "Try again"
  const [codeRef, shakeCode] = useShake();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Drop half-finished enrollments from earlier attempts first;
        // Supabase refuses a second unverified factor with the same name.
        const { data: list } = await supabase.auth.mfa.listFactors();
        for (const f of list?.all || []) {
          if (f.factor_type === 'totp' && f.status !== 'verified') {
            await supabase.auth.mfa.unenroll({ factorId: f.id });
          }
        }
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
        });
        if (error) throw error;
        if (cancelled) return;
        setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
        setStatus('ready');
      } catch (err) {
        if (!cancelled) setStatus(err.message || 'Could not start setup. Reload and try again.');
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);

  const verify = async (e) => {
    e.preventDefault();
    if (!factor) return;
    setStatus('verifying');
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) {
      setStatus(/invalid|expired/i.test(error.message)
        ? 'That code didn\'t match. Use the newest code in your app and try again.'
        : error.message);
      shakeCode();
      return;
    }
    onDone?.();
  };

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(factor.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };

  if (status === 'loading') {
    return (
      <p className="text-[10px] font-bold text-slate-400 text-center flex items-center justify-center gap-1.5 py-6">
        <Loader2 className="animate-spin" size={12} /> Preparing setup…
      </p>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-4">
      {factor && (
        <>
          <p className="text-xs text-slate-400 font-medium text-center">
            1. Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password) and scan this code.
          </p>
          <div className="bg-white rounded-2xl p-3 w-44 h-44 mx-auto">
            <img src={factor.qr} alt="QR code for your authenticator app" className="w-full h-full" />
          </div>
          <button
            type="button"
            onClick={copySecret}
            className="w-full text-[10px] font-bold text-slate-500 hover:text-yellow-500 transition-colors flex flex-col items-center gap-1"
          >
            {/* Label and key on their own lines, so the long key stays centered. */}
            <span className="flex items-center gap-1.5">
              {copied ? <Check size={10} /> : <Copy size={10} />}
              {copied ? 'Key copied' : "Can't scan? Enter this key:"}
            </span>
            <span className="font-mono text-slate-300 break-all text-center">{factor.secret}</span>
          </button>
          <p className="text-xs text-slate-400 font-medium text-center">2. Enter the 6-digit code the app shows.</p>
          <div ref={codeRef}>
            <SmoothInput
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="w-full bg-black/40 border border-white/10 rounded-xl py-3 pr-4 pl-[calc(1rem+0.5em)] text-2xl font-black text-white text-center tracking-[0.5em] focus:border-yellow-500 outline-none transition-all"
              autoFocus
            />
          </div>
        </>
      )}

      {status !== 'ready' && status !== 'verifying' && (
        <p className="text-[10px] font-bold text-red-400" role="alert">{status}</p>
      )}
      {!factor && (
        <button
          type="button"
          onClick={() => { setStatus('loading'); setAttempt(a => a + 1); }}
          className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 transition-all"
        >
          <RotateCw size={14} aria-hidden /> Try again
        </button>
      )}

      {factor && (
        <button
          type="submit"
          disabled={status === 'verifying' || code.length < 6}
          className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-50 transition-all"
        >
          {status === 'verifying'
            ? <><Loader2 className="animate-spin" size={14} /> Verifying…</>
            : <><ShieldCheck size={14} /> Turn On Two-Step Verification</>}
        </button>
      )}

      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors"
        >
          {skipLabel}
        </button>
      )}
    </form>
  );
};

export default TotpEnroll;
