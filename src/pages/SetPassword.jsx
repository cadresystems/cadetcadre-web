// src/pages/SetPassword.jsx — /admin/set-password
//
// Where password-reset and staff-invite emails land. Supabase signs the
// visitor in from the link (detectSessionInUrl), then they choose a password.
// Without a session it offers to email a reset link instead.

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, Mail, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { authRedirectUrl } from '../lib/site';
import SmoothInput from '../components/SmoothInput';
import Turnstile from '../components/Turnstile';
import { isStrongPassword, isLeakedPassword, LEAKED_MSG } from '../platform/validate';
import { PasswordChecklist } from '../platform/FormBits';
import { useLeakCheck } from '../platform/useTouched';
import { useShake } from '../hooks/useShake';
import '../platform/platform.css';

const inputClass = 'w-full bg-black/40 border border-white/10 rounded-xl py-3 px-4 text-sm font-bold text-white focus:border-yellow-500 outline-none transition-all';
const wrongClass = '!border-red-400';
const buttonClass = 'w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-50 transition-all';

const SetPassword = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState(undefined); // undefined = checking
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null); // null | 'saving' | 'sent' | error string
  const leak = useLeakCheck(password);
  const [pwRef, shakePw] = useShake();
  const [confirmRef, shakeConfirm] = useShake();
  const [wrong, setWrong] = useState(''); // '' | 'password' | 'confirm'
  const [confirmLeft, setConfirmLeft] = useState(false); // they've left the confirm field
  const captchaRef = useRef(null);
  const expired = new URLSearchParams(window.location.search).has('expired');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const refuse = (field, message) => {
      setStatus(message);
      setWrong(field);
      (field === 'confirm' ? shakeConfirm : shakePw)();
    };
    setWrong('');
    if (!isStrongPassword(password)) { refuse('password', 'Your password needs everything on the list.'); return; }
    setStatus('saving'); // also while checking for leaks, so it can't be sent twice
    if (await isLeakedPassword(password)) { refuse('password', LEAKED_MSG); return; }
    if (password !== confirm) { refuse('confirm', 'The two passwords don\'t match.'); return; }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setStatus(/aal2|assurance/i.test(error.message)
        ? 'Sign in with your authenticator code first, then change your password from My Profile.'
        : error.message);
      return;
    }
    navigate('/admin/welcome', { replace: true });
  };

  const sendLink = async (e) => {
    e.preventDefault();
    setStatus('saving');
    try {
      // Supabase's bot check (Attack Protection → CAPTCHA) covers reset emails too.
      const captchaToken = await captchaRef.current?.getToken();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectUrl('/admin/set-password'),
        captchaToken,
      });
      // Same message whether or not the address has an account.
      setStatus(error && !/not found/i.test(error.message) ? error.message : 'sent');
    } catch (err) {
      setStatus(err.message || 'Could not send the email. Try again in a minute.');
    } finally {
      captchaRef.current?.reset();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-white/5 rounded-3xl p-6 shadow-2xl space-y-5">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500 mb-1">Command Portal</p>
          <h1 className="text-xl font-display font-bold uppercase tracking-wide text-white">
            {session ? 'Choose a Password' : 'Reset Your Password'}
          </h1>
        </div>

        {session === undefined && (
          <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1.5">
            <Loader2 className="animate-spin" size={12} /> Checking your link…
          </p>
        )}

        {session && (
          <form onSubmit={save} className="space-y-4">
            <p className="text-xs text-slate-400 font-medium">Signed in as <span className="text-white font-bold">{session.user.email}</span>.</p>
            <div ref={pwRef}>
              <SmoothInput type="password" required autoFocus autoComplete="new-password" placeholder="New password"
                aria-label="New password" aria-invalid={wrong === 'password' || undefined}
                value={password} onChange={(e) => { setPassword(e.target.value); setWrong(''); }} className={`${inputClass} ${wrong === 'password' ? wrongClass : ''}`} />
            </div>
            <div ref={confirmRef}>
              <SmoothInput type="password" required autoComplete="new-password" placeholder="Confirm new password"
                aria-label="Confirm new password" aria-invalid={wrong === 'confirm' || undefined}
                onBlur={() => setConfirmLeft(true)}
                value={confirm} onChange={(e) => { setConfirm(e.target.value); setWrong(''); }} className={`${inputClass} ${wrong === 'confirm' ? wrongClass : ''}`} />
            </div>
            <PasswordChecklist password={password} confirm={confirm} showMatch={!!confirm && (confirmLeft || confirm === password)} leak={leak} />
            {status && status !== 'saving' && <p className="text-[10px] font-bold text-red-400">{status}</p>}
            <button type="submit" disabled={status === 'saving'} className={buttonClass}>
              {status === 'saving' ? <><Loader2 className="animate-spin" size={14} /> Saving…</> : <><KeyRound size={14} /> Save Password</>}
            </button>
          </form>
        )}

        {session === null && status !== 'sent' && (
          <form onSubmit={sendLink} className="space-y-4">
            {expired && (
              <p className="text-[10px] font-bold text-red-400">That link has expired or was already used. Send yourself a new one below.</p>
            )}
            <p className="text-xs text-slate-400 font-medium">Enter your account email and we'll send you a link to set a new password.</p>
            <SmoothInput type="email" required autoFocus autoComplete="email" placeholder="you@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            <Turnstile ref={captchaRef} className="flex justify-center" />
            {status && status !== 'saving' && <p className="text-[10px] font-bold text-red-400">{status}</p>}
            <button type="submit" disabled={status === 'saving' || !email} className={buttonClass}>
              {status === 'saving' ? <><Loader2 className="animate-spin" size={14} /> Sending…</> : <><Mail size={14} /> Email Me a Link</>}
            </button>
          </form>
        )}

        {session === null && status === 'sent' && (
          <p className="text-xs text-green-400 font-bold flex items-start gap-2">
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
            If that email has an account, a reset link is on its way. Check spam if you don't see it.
          </p>
        )}

        <Link to="/admin" className="block text-center text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-yellow-500">
          Back to sign in
        </Link>
      </div>
    </div>
  );
};

export default SetPassword;
