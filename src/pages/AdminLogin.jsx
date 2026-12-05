import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowLeft, UserPlus, Loader2, Smartphone, Building2, Fingerprint } from 'lucide-react';
import { Lockup } from '../platform/Brand';
import AuthFooter from '../platform/AuthFooter';
import '../platform/platform.css';
import { trustDevice } from '../hooks/useIdleLogout';
import { useAuth } from '../contexts/AuthContext';
import { writeLog } from '../lib/writeLog';
import { usePageMeta } from '../hooks/usePageMeta';
import Turnstile from '../components/Turnstile';
import ResendConfirmation from '../platform/ResendConfirmation';
import OAuthButtons from '../platform/OAuthButtons';
import { takeOAuthError, destinationAfterSignIn, OAUTH_PENDING_KEY, enabledProviders } from '../lib/oauth';
import {
  passkeysAvailable, conditionalUiAvailable, passkeyButtonLabel, signInWithPasskey,
  passkeyErrorMessage, isPasskeyCancel,
} from '../lib/passkeys';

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
          className="cc-otp"
        />
      ))}
    </div>
  );
};

const AdminLogin = () => {
  usePageMeta({ title: 'Log in' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Second-factor state: set to the account's TOTP factor id when the
  // account has an authenticator app enrolled (Supabase MFA, aal2).
  const [mfaResolver, setMfaResolver] = useState(null);
  // True while the password form is working, so the effect below leaves the
  // sign-in (and its 2FA step) to handleLogin.
  const passwordBusy = useRef(false);
  // 'passkey' while a passkey sign-in is under way. The effect below then
  // finishes it (2FA step or portal), the same as a return from Google.
  const pendingMethod = useRef(null);
  const [passkeysOn] = useState(() => passkeysAvailable());
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  // The autofill passkey request that waits in the email field (conditional
  // UI). Aborted before any other sign-in so only one runs at a time.
  const conditionalAbort = useRef(null);
  // True once that request used up the bot-check token.
  const captchaUsed = useRef(false);

  // A signed-in visitor (already signed in, or back from Google/Microsoft)
  // goes straight on: to the 2FA step if their account has an authenticator
  // app, else to their portal, network dashboard or the finish-sign-up page.
  const { user: currentUser, loading: authLoading } = useAuth();
  useEffect(() => {
    if (authLoading || !currentUser || passwordBusy.current || mfaResolver) return undefined;
    let alive = true;
    (async () => {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!alive) return;
      if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const totp = factors?.totp?.find(f => f.status === 'verified');
        if (alive && totp) { setMfaResolver(totp.id); setLoading(false); setPasskeyBusy(false); return; }
      }
      if (!alive) return;
      if (sessionStorage.getItem(OAUTH_PENDING_KEY) || pendingMethod.current) { finishSignIn(currentUser, { replace: true }); return; }
      // Clear any stale soft-lock so the dashboard doesn't immediately show
      // the lock screen after a fresh sign-in.
      sessionStorage.removeItem('sessionLocked');
      navigate(await destinationAfterSignIn(currentUser.id), { replace: true });
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, authLoading, mfaResolver, navigate]);
  const [mfaCode, setMfaCode] = useState('');
  // "Remember this device" — if checked after successful MFA, saves a 30-day
  // trust token in localStorage so idle soft-locks skip the full signout.
  const [rememberDevice, setRememberDevice] = useState(false);

  // useAuth force-signs-out a suspended account and leaves this flag behind
  // so the login page can explain why, instead of silently landing here.
  useEffect(() => {
    const oauthError = takeOAuthError();
    if (oauthError) setError(oauthError);
    if (sessionStorage.getItem('accountSuspended')) {
      sessionStorage.removeItem('accountSuspended');
      setError("This account has been suspended. Contact your unit's instructors for details.");
    }
  }, []);

  const finishSignIn = async (authUser, opts) => {
    // Clear any stale soft-lock before entering the admin area so the lock
    // screen never appears right after a fresh sign-in.
    sessionStorage.removeItem('sessionLocked');
    const provider = pendingMethod.current || sessionStorage.getItem(OAUTH_PENDING_KEY);
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
    pendingMethod.current = null;
    const dest = await destinationAfterSignIn(authUser.id);
    if (dest !== '/admin/signup') {
      writeLog({
        type: 'auth', action: 'login',
        description: provider === 'google' ? 'Signed in to the admin portal with Google'
          : provider === 'azure' ? 'Signed in to the admin portal with Microsoft'
          : provider === 'passkey' ? 'Signed in to the admin portal with a passkey'
          : 'Signed in to the admin portal',
        userId: authUser.id,
        userFullName: authUser.email,
        userRole: '',
      });
    }
    navigate(dest, opts);
  };

  const captchaRef = useRef(null);
  const [unconfirmed, setUnconfirmed] = useState('');

  // Stops the waiting autofill passkey request, and gets a fresh bot-check
  // token if that request used the current one.
  const stopConditional = () => {
    conditionalAbort.current?.abort();
    conditionalAbort.current = null;
    if (captchaUsed.current) { captchaUsed.current = false; captchaRef.current?.reset(); }
  };

  // Passkeys in the email field's autofill list (Safari, Chrome, Edge). The
  // request waits until the person picks one; Supabase's challenge lasts
  // 5 minutes, so an expired one is quietly renewed a few times.
  useEffect(() => {
    if (!passkeysOn || mfaResolver) return undefined;
    let alive = true;
    (async () => {
      if (!(await conditionalUiAvailable())) return;
      for (let tries = 0; alive && tries < 6; tries++) {
        const ctl = new AbortController();
        conditionalAbort.current = ctl;
        try {
          if (captchaUsed.current) { captchaUsed.current = false; captchaRef.current?.reset(); }
          const captchaToken = await captchaRef.current?.getToken();
          if (!alive || ctl.signal.aborted) return;
          captchaUsed.current = !!captchaToken;
          pendingMethod.current = 'passkey';
          await signInWithPasskey({ captchaToken, conditional: true, signal: ctl.signal });
          return; // signed in: the effect above takes it from here
        } catch (err) {
          // Aborted means another sign-in took over and owns pendingMethod.
          if (!ctl.signal.aborted) pendingMethod.current = null;
          if (!alive || ctl.signal.aborted || isPasskeyCancel(err)) return;
          const code = err?.code || '';
          if (code === 'webauthn_challenge_expired' || code === 'webauthn_challenge_not_found') continue;
          const msg = passkeyErrorMessage(err);
          // Autofill was never asked for, so only show errors about a passkey
          // the person actually picked.
          if (msg && code && code !== 'passkey_disabled') setError(msg);
          return;
        }
      }
    })();
    return () => { alive = false; conditionalAbort.current?.abort(); conditionalAbort.current = null; };
  }, [passkeysOn, mfaResolver]);

  // "Sign in with Face ID / a passkey" button.
  const handlePasskey = async () => {
    setError('');
    stopConditional();
    setLoading(true);
    setPasskeyBusy(true);
    try {
      const captchaToken = await captchaRef.current?.getToken();
      pendingMethod.current = 'passkey';
      await signInWithPasskey({ captchaToken });
      // Signed in: the effect above shows the 2FA step or opens the portal.
    } catch (err) {
      pendingMethod.current = null;
      const msg = passkeyErrorMessage(err);
      if (msg) setError(msg);
      setLoading(false);
      setPasskeyBusy(false);
    } finally {
      captchaRef.current?.reset();
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setUnconfirmed('');
    setLoading(true);
    passwordBusy.current = true;
    stopConditional();
    pendingMethod.current = null;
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
      await finishSignIn(data.user);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'invalid_credentials') {
        setError("Invalid email or password.");
      } else if (code === 'email_not_confirmed') {
        setError("Confirm your email first: check your inbox for the link we sent.");
        setUnconfirmed(cleanEmail);
      } else if (code === 'over_request_rate_limit' || err?.status === 429) {
        setError("Too many attempts. Try again in a few minutes.");
      } else if (code === 'user_banned') {
        setError("This account has been suspended. Contact your unit's instructors for details.");
      } else {
        setError(err?.message?.includes('bot check') ? err.message : "Login failed. Please check your credentials.");
      }
    } finally {
      captchaRef.current?.reset();
      passwordBusy.current = false;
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
      await finishSignIn(authUser);
    } catch {
      setError('Incorrect code. Check your authenticator app and try again.');
      setLoading(false);
    }
  };

  return (
    <div className="cc cc-auth">
      <div className="cc-auth__inner">
        <Link to="/" className="cc-auth__brand" aria-label="CadetCadre home"><Lockup size={34} /></Link>

        <div className="cc-card cc-auth__card">
          <p className="cc-eyebrow">CadetCadre portal</p>
          <h1 className="cc-h2">Log in</h1>

          {error && <div className="cc-alert" role="alert">{error}</div>}
          {unconfirmed && <ResendConfirmation email={unconfirmed} style={{ marginBottom: 16 }} />}

          {/* ── STEP 1: Email + password ─────────────────────────── */}
          {!mfaResolver && (
            <>
              {passkeysOn && (
                <div className="cc-oauth">
                  <button type="button" className="cc-btn cc-btn--ghost cc-btn--block cc-oauth__btn"
                    disabled={loading} onClick={handlePasskey}>
                    {passkeyBusy
                      ? <Loader2 className="animate-spin" size={18} />
                      : <Fingerprint size={18} aria-hidden />}
                    <span>{passkeyButtonLabel()}</span>
                  </button>
                  {enabledProviders.length === 0 && <p className="cc-oauth__or"><span>or use your email</span></p>}
                </div>
              )}
              <OAuthButtons returnPath="/admin" onError={setError} beforeLeave={stopConditional} />
              <form onSubmit={handleLogin} className="cc-form">
                <label className="cc-field">
                  <span>Email</span>
                  <span className="cc-input">
                    <Mail size={17} aria-hidden />
                    <input type="email" autoComplete={passkeysOn ? 'username webauthn' : 'email'} value={email}
                      onChange={(e) => setEmail(e.target.value)} required />
                  </span>
                </label>
                <label className="cc-field">
                  <span>Password</span>
                  <span className="cc-input">
                    <Lock size={17} aria-hidden />
                    <input type="password" autoComplete="current-password" value={password}
                      onChange={(e) => setPassword(e.target.value)} required />
                  </span>
                </label>

                <Turnstile ref={captchaRef} className="flex justify-center" />

                <button type="submit" disabled={loading} className="cc-btn cc-btn--primary cc-btn--block">
                  {loading ? <Loader2 className="animate-spin" size={18} /> : 'Log in'}
                </button>
              </form>

              <div className="cc-auth__alt">
                <Link to="/admin/signup" className="cc-link"><UserPlus size={16} /> Joining your unit? Create a cadet account</Link>
                <Link to="/request" className="cc-link"><Building2 size={16} /> New school? Request your school</Link>
              </div>
            </>
          )}

          {/* ── STEP 2: authenticator-app code (2FA enrolled accounts only) ── */}
          {mfaResolver && (
            <form onSubmit={handleMfaVerify} className="cc-form">
              <p className="cc-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Smartphone size={20} aria-hidden /> Enter the 6-digit code from your authenticator app.
              </p>

              <OtpBoxes value={mfaCode} onChange={setMfaCode} />

              {/* Remember this device: stores a 30-day trust token so the idle
                  soft-lock window extends from 30 min to 30 days. */}
              <label className="cc-check">
                <input type="checkbox" checked={rememberDevice} onChange={(e) => setRememberDevice(e.target.checked)} />
                <span>Remember this device for 30 days<small>You'll be asked for a code less often.</small></span>
              </label>

              <button type="submit" disabled={loading || mfaCode.length < 6} className="cc-btn cc-btn--primary cc-btn--block">
                {loading ? <Loader2 className="animate-spin" size={18} /> : 'Verify'}
              </button>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--block"
                onClick={async () => {
                  // The first step already signed in (aal1); undo it so "Back"
                  // really starts over instead of skipping the code.
                  sessionStorage.removeItem(OAUTH_PENDING_KEY);
                  pendingMethod.current = null;
                  await supabase.auth.signOut();
                  setMfaResolver(null); setMfaCode(''); setError('');
                }}>
                Back
              </button>
            </form>
          )}
        </div>

        <p className="cc-auth__foot"><Link to="/" className="cc-link"><ArrowLeft size={14} /> Back to cadetcadre.com</Link></p>
      </div>
      <AuthFooter />
    </div>
  );
};

export default AdminLogin;