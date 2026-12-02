import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowLeft, UserPlus, Shield, Loader2, Smartphone, CheckSquare, Square } from 'lucide-react';
import { trustDevice } from '../hooks/useIdleLogout';
import { useAuth } from '../contexts/AuthContext';
import { writeLog } from '../lib/writeLog';
import SmoothInput from '../components/SmoothInput';
import Typewriter from '../components/Typewriter';
import { usePageMeta } from '../hooks/usePageMeta';
import Turnstile from '../components/Turnstile';

const OtpBoxes = ({ value, onChange }) => {
  const refs = useRef(Array.from({ length: 6 }, () => ({ current: null })));
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const focus = (i) => refs.current[i]?.current?.focus();

  const handleKey = (i, e) => {
    if (e.key === 'Backspace') {
      if (digits[i]) {
        const next = value.slice(0, i) + value.slice(i + 1);
        onChange(next);
      } else if (i > 0) {
        const next = value.slice(0, i - 1) + value.slice(i);
        onChange(next);
        focus(i - 1);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && i > 0) {
      focus(i - 1);
    } else if (e.key === 'ArrowRight' && i < 5) {
      focus(i + 1);
    }
  };

  const handleChange = (i, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) return;
    const chars = raw.split('').slice(0, 6 - i);
    const next = (value.slice(0, i) + chars.join('') + value.slice(i + chars.length)).slice(0, 6);
    onChange(next);
    const nextIdx = Math.min(i + chars.length, 5);
    focus(nextIdx);
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted) { onChange(pasted); focus(Math.min(pasted.length, 5)); }
    e.preventDefault();
  };

  return (
    <div className="flex gap-2 justify-center">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={refs.current[i]}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={d}
          autoFocus={i === 0}
          onFocus={(e) => e.target.select()}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          className="w-10 h-14 text-center text-xl font-black bg-black/40 border border-white/10 rounded-xl text-white outline-none focus:border-yellow-500 transition-colors caret-transparent"
        />
      ))}
    </div>
  );
};

const AdminLogin = () => {
  usePageMeta({ title: 'Command Login' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // If the user is already authenticated, send them straight to the dashboard.
  // This breaks any redirect loop: if something sends an authenticated user back
  // to /admin (e.g. a momentary auth-state glitch), they bounce right back out.
  const { user: currentUser, loading: authLoading } = useAuth();
  useEffect(() => {
    if (!authLoading && currentUser) {
      // Clear any stale soft-lock so the dashboard doesn't immediately show
      // the lock screen after a fresh sign-in.
      sessionStorage.removeItem('sessionLocked');
      navigate('/admin/dashboard', { replace: true });
    }
  }, [currentUser, authLoading, navigate]);

  // Second-factor state: set to the account's TOTP factor id when the
  // account has an authenticator app enrolled (Supabase MFA, aal2).
  const [mfaResolver, setMfaResolver] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  // "Remember this device" — if checked after successful MFA, saves a 30-day
  // trust token in localStorage so idle soft-locks skip the full signout.
  const [rememberDevice, setRememberDevice] = useState(false);

  // useAuth force-signs-out a suspended account and leaves this flag behind
  // so the login page can explain why, instead of silently landing here.
  useEffect(() => {
    if (sessionStorage.getItem('accountSuspended')) {
      sessionStorage.removeItem('accountSuspended');
      setError('This account has been suspended. Contact battalion staff for details.');
    }
  }, []);

  const finishSignIn = (authUser) => {
    // Clear any stale soft-lock before entering the admin area so the lock
    // screen never appears right after a fresh sign-in.
    sessionStorage.removeItem('sessionLocked');
    writeLog({
      type: 'auth', action: 'login',
      description: `Signed in to the admin portal`,
      userId: authUser.id,
      userFullName: authUser.email,
      userRole: '',
    });
    navigate('/admin/dashboard');
  };

  const captchaRef = useRef(null);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const cleanEmail = email.trim();

    try {
      const captchaToken = await captchaRef.current?.getToken();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail, password, options: { captchaToken },
      });
      if (signInError) throw signInError;

      // Accounts with an authenticator app enrolled must pass a second step.
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const totp = factors?.totp?.find(f => f.status === 'verified');
        if (totp) {
          setMfaResolver(totp.id);
          setLoading(false);
          return;
        }
      }
      finishSignIn(data.user);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'invalid_credentials') {
        setError("Invalid email or password.");
      } else if (code === 'email_not_confirmed') {
        setError("Confirm your email first: check your inbox for the link we sent.");
      } else if (code === 'over_request_rate_limit' || err?.status === 429) {
        setError("Too many attempts. Try again in a few minutes.");
      } else if (code === 'user_banned') {
        setError("This account has been suspended. Contact battalion staff for details.");
      } else {
        setError(err?.message?.includes('bot check') ? err.message : "Login failed. Please check your credentials.");
      }
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  // Second step: verify the 6-digit code from the authenticator app.
  const handleMfaVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaResolver, code: mfaCode });
      if (mfaError) throw mfaError;
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (rememberDevice && authUser?.id) trustDevice(authUser.id);
      finishSignIn(authUser);
    } catch {
      setError('Incorrect code. Check your authenticator app and try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-blue-50 dark:bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden transition-colors duration-300">
      {/* Ambient Glow - Now using Gold/Blue tones */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-yellow-500/10 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="w-full max-w-md z-10">
        <div className="flex justify-between items-center mb-8">
          <Link to="/" className="flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:text-yellow-500 transition-colors text-xs font-black uppercase tracking-widest">
            <ArrowLeft size={16} /> Back to Menu
          </Link>
          <div className="bg-white dark:bg-slate-900 border border-blue-100 dark:border-white/5 px-3 py-1 rounded-full flex items-center gap-2 shadow-sm">
            <Shield size={12} className="text-yellow-500" />
            <span className="text-[10px] font-black text-yellow-500 uppercase tracking-tighter">Secure Access</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-blue-100 dark:border-white/5 p-10 rounded-[2.5rem] shadow-xl transition-all">
          <div className="mb-10 text-center">
            <h1 className="text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-white">
              Command <span className="text-yellow-500">Login</span>
            </h1>
            <p className="text-[10px] text-blue-600 dark:text-slate-500 font-bold uppercase tracking-[0.2em] mt-2">
              <Typewriter text="Personnel Authorization Required" speed={40} />
            </p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-4 rounded-2xl text-[10px] font-black uppercase mb-6 flex items-center gap-3">
              <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
              {error}
            </div>
          )}

          {/* ── STEP 1: Email + password ─────────────────────────── */}
          {!mfaResolver && (
            <>
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="relative group">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-200 group-focus-within:text-yellow-500 transition-colors" size={18} />
                  <SmoothInput
                    type="email"
                    placeholder="CADET EMAIL"
                    className="w-full bg-blue-50/50 dark:bg-black/40 border border-blue-100 dark:border-white/10 rounded-2xl py-4 pl-12 pr-4 text-sm focus:border-yellow-500 dark:focus:border-yellow-500 outline-none transition-all placeholder:text-blue-200 dark:placeholder:text-slate-700 font-bold text-slate-900 dark:text-white"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-200 group-focus-within:text-yellow-500 transition-colors" size={18} />
                  <SmoothInput
                    type="password"
                    placeholder="PASSWORD"
                    className="w-full bg-blue-50/50 dark:bg-black/40 border border-blue-100 dark:border-white/10 rounded-2xl py-4 pl-12 pr-4 text-sm focus:border-yellow-500 dark:focus:border-yellow-500 outline-none transition-all placeholder:text-blue-200 dark:placeholder:text-slate-700 font-bold text-slate-900 dark:text-white"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <Turnstile ref={captchaRef} className="flex justify-center" />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-yellow-500 text-slate-950 font-black uppercase py-4 rounded-2xl hover:bg-yellow-400 transition-all shadow-lg shadow-yellow-500/20 active:scale-[0.98] flex items-center justify-center gap-2 group"
                >
                  {loading ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <>
                      Log In
                      <Shield size={16} className="opacity-50 group-hover:opacity-100 transition-opacity" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-10 pt-8 border-t border-blue-50 dark:border-white/5 flex flex-col items-center gap-4 text-center">
                <p className="text-blue-600 dark:text-slate-500 text-[9px] font-black uppercase tracking-[0.2em]">Deployment Access</p>
                <Link to="/admin/signup" className="flex items-center gap-2 text-slate-900 dark:text-white hover:text-yellow-500 dark:hover:text-yellow-500 transition-colors font-black uppercase text-xs">
                  <UserPlus size={16} className="text-yellow-500" /> Create Cadet Account
                </Link>
              </div>
            </>
          )}

          {/* ── STEP 2: authenticator-app code (2FA enrolled accounts only) ── */}
          {mfaResolver && (
            <form onSubmit={handleMfaVerify} className="space-y-5">
              <div className="flex flex-col items-center gap-3 mb-6">
                <div className="p-4 rounded-2xl bg-yellow-500/10">
                  <Smartphone size={28} className="text-yellow-500" />
                </div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 text-center">
                  Enter the 6-digit code from your authenticator app.
                </p>
              </div>

              <OtpBoxes value={mfaCode} onChange={setMfaCode} />

              {/* Remember this device — stores a 30-day trust token so the idle
                  soft-lock window extends from 30 min to 30 days, meaning
                  returning users on this browser aren't asked for a code as often. */}
              <label className="flex items-center gap-3 cursor-pointer select-none group">
                <button
                  type="button"
                  onClick={() => setRememberDevice(v => !v)}
                  className="shrink-0 text-yellow-500 hover:text-yellow-400 transition-colors"
                  aria-checked={rememberDevice}
                  role="checkbox"
                >
                  {rememberDevice ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-300 dark:text-slate-600 group-hover:text-slate-400" />}
                </button>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-tight">
                  Remember this device for 30 days<br />
                  <span className="text-[10px] font-normal text-slate-400 dark:text-slate-600">
                    Reduces how often you're asked for a verification code
                  </span>
                </span>
              </label>

              <button
                type="submit"
                disabled={loading || mfaCode.length < 6}
                className="w-full bg-yellow-500 text-slate-950 font-black uppercase py-4 rounded-2xl hover:bg-yellow-400 transition-all shadow-lg shadow-yellow-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : 'Verify Identity'}
              </button>

              <button
                type="button"
                onClick={() => { setMfaResolver(null); setMfaCode(''); setError(''); }}
                className="w-full py-3 text-slate-400 dark:text-slate-600 font-black uppercase text-[10px] tracking-widest hover:text-slate-600 dark:hover:text-slate-400 transition-colors"
              >
                ← Back to Login
              </button>
            </form>
          )}
        </div>
        
        <p className="mt-8 text-center text-[9px] font-bold text-blue-200 dark:text-slate-600 uppercase tracking-widest">
          <Typewriter text="Authorized Cadets Only" speed={55} delay={1400} cursor={false} />
        </p>
      </div>
    </div>
  );
};

export default AdminLogin;