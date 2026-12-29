// src/components/SmsEnroll.jsx
//
// Two-step verification setup with text message codes (Supabase MFA phone
// factor). The person enters their mobile number, we text a 6-digit code,
// they type it back. Calls onDone() once the code is verified; the session is
// then at assurance level aal2. Shared by My Profile and the welcome wizard.
// Logic lives in src/lib/smsTwoStep.js.

import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, MessageSquare, Send } from 'lucide-react';
import SmoothInput from './SmoothInput';
import StepSlide from './StepSlide';
import { useShake } from '../hooks/useShake';
import {
  normalizePhone, maskPhone, smsErrorMessage, startPhoneEnroll, sendSmsCode, verifySmsCode, RESEND_SECONDS,
} from '../lib/smsTwoStep';

const inputClass = 'w-full bg-black/40 border border-white/10 rounded-xl py-3 px-4 text-white focus:border-yellow-500 outline-none transition-all';

const SmsEnroll = ({ defaultPhone = '', onDone, onSkip, skipLabel = 'Skip for now' }) => {
  const [phone, setPhone] = useState(defaultPhone);
  const [pending, setPending] = useState(null); // { factorId, challengeId, phone }
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(''); // '' | 'send' | 'verify' | 'resend'
  const [error, setError] = useState('');
  const [codeRef, shakeCode] = useShake();
  const [wait, setWait] = useState(0); // seconds until a new code can be sent

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (e) => {
    e.preventDefault();
    setError('');
    const e164 = normalizePhone(phone);
    if (!e164) { setError('Enter a mobile number with its area code, like (561) 555-0123.'); return; }
    setBusy('send');
    try {
      setPending(await startPhoneEnroll(e164));
      setCode('');
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(smsErrorMessage(err, { action: 'enroll' }));
    } finally {
      setBusy('');
    }
  };

  const resend = async () => {
    if (!pending || wait > 0) return;
    setError('');
    setBusy('resend');
    try {
      const challengeId = await sendSmsCode(pending.factorId);
      setPending((p) => ({ ...p, challengeId }));
      setCode('');
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(smsErrorMessage(err, { action: 'send' }));
    } finally {
      setBusy('');
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (!pending) return;
    setError('');
    setBusy('verify');
    try {
      await verifySmsCode(pending.factorId, pending.challengeId, code);
      onDone?.();
    } catch (err) {
      setError(smsErrorMessage(err, { action: 'verify' }));
      shakeCode();
      setBusy('');
    }
  };

  const skip = onSkip && (
    <button
      type="button"
      onClick={onSkip}
      className="w-full text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors"
    >
      {skipLabel}
    </button>
  );

  const errorLine = error && <p className="text-[10px] font-bold text-red-400" role="alert">{error}</p>;

  // Step 1: the phone number.
  let body;
  if (!pending) {
    body = (
      <form onSubmit={send} className="space-y-4">
        <p className="text-xs text-slate-400 font-medium">
          Enter your mobile number. Each time you log in, we'll text you a 6-digit code to type in after your password.
        </p>
        <label className="block">
          <span className="sr-only">Mobile number</span>
          <SmoothInput
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(561) 555-0123"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={`${inputClass} text-lg font-bold`}
            autoFocus
          />
        </label>
        {errorLine}
        <button
          type="submit"
          disabled={busy === 'send' || !phone.trim()}
          className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-50 transition-all"
        >
          {busy === 'send'
            ? <><Loader2 className="animate-spin" size={14} /> Sending code…</>
            : <><Send size={14} /> Text Me a Code</>}
        </button>
        <p className="text-[10px] text-slate-500 font-medium">
          Message and data rates may apply. We only text sign-in codes.
        </p>
        {skip}
      </form>
    );
  } else {
    // Step 2: the code we texted.
    body = (
      <form onSubmit={verify} className="space-y-4">
        <p className="text-xs text-slate-400 font-medium flex items-start gap-2">
          <MessageSquare size={14} className="shrink-0 mt-0.5 text-yellow-500" aria-hidden />
          <span>We texted a 6-digit code to {maskPhone(pending.phone)}. Enter it below.</span>
        </p>
        <div ref={codeRef}>
          <SmoothInput
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className={`${inputClass} text-2xl font-black text-center tracking-[0.5em]`}
            autoFocus
          />
        </div>
        {errorLine}
        <button
          type="submit"
          disabled={busy === 'verify' || code.length < 6}
          className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-50 transition-all"
        >
          {busy === 'verify'
            ? <><Loader2 className="animate-spin" size={14} /> Verifying…</>
            : <><ShieldCheck size={14} /> Turn On Text Message Codes</>}
        </button>
        <div className="flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-widest">
          <button
            type="button"
            onClick={() => { setPending(null); setCode(''); setError(''); }}
            className="text-slate-500 hover:text-slate-300 transition-colors"
          >
            Change number
          </button>
          <button
            type="button"
            onClick={resend}
            disabled={wait > 0 || busy === 'resend'}
            className="text-slate-500 hover:text-yellow-500 disabled:hover:text-slate-500 disabled:opacity-60 transition-colors"
          >
            {busy === 'resend' ? 'Sending…' : wait > 0 ? `Send a new code (${wait}s)` : 'Send a new code'}
          </button>
        </div>
        {skip}
      </form>
    );
  }

  return <StepSlide step={pending ? 1 : 0}>{body}</StepSlide>;
};

export default SmsEnroll;
