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
import { takeOAuthError, destinationAfterSignIn, OAUTH_PENDING_KEY } from '../lib/oauth';
import { passkeysAvailable, faceIdLabel, secondStepFactors, verifyWithFaceId, passkeyErrorMessage } from '../lib/passkeys';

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

  // Second-step state: { totp, webauthn } (each a verified factor or null)
  // when the account has two-step verification (Supabase MFA, aal2).
  const [mfaResolver, setMfaResolver] = useState(null);
  // Which second step is showing: 'faceid' (Face ID / passkey) or 'code'
  // (authenticator app). Face ID first when the account has it.
  const [mfaMode, setMfaMode] = useState('code');
  const [faceIdOk] = useState(() => passkeysAvailable());
  const openSecondStep = (factors) => {
    setMfaMode(factors.webauthn && (faceIdOk || !factors.totp) ? 'faceid' : 'code');
    setMfaResolver(factors);
  };
  // True while the password form is working, so the effect below leaves the
  // sign-in (and its 2FA step) to handleLogin.
  const passwordBusy = useRef(false);

  // A signed-in visitor (already signed in, or back from Google/Microsoft)
  // goes straight on: to the 2FA step if their account has an authenticator
  // app, else to their portal, network dashboard or the finish-sign-up page.
  const { user: currentUser, loading: authLoading } = useAuth();
  useEffect(() => {
    if (authLoading || !currentUser || passwordBusy.current || mfaResolver) return undefined;
    let alive = true;
    (async () => {
      const factors = await secondStepFactors();
      if (!alive) return;
      if (factors) { openSecondStep(factors); return; }
      if (sessionStorage.getItem(OAUTH_PENDING_KEY)) { finishSignIn(currentUser, { replace: true }); return; }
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
    const provider = sessionStorage.getItem(OAUTH_PENDING_KEY);
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
    const dest = await destinationAfterSignIn(authUser.id);
    if (dest !== '/admin/signup') {
      writeLog({
        type: 'auth', action: 'login',
        description: provider === 'google' ? 'Signed in to the admin portal with Google'
          : provider === 'azure' ? 'Signed in to the admin portal with Microsoft'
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

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setUnconfirmed('');
    setLoading(true);
    passwordBusy.current = true;
    const cleanEmail = email.trim();

    try {
      const captchaToken = await captchaRef.current?.getToken();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail, password, options: { captchaToken },
      });
      if (signInError) throw signInError;

      // Accounts with two-step verification (Face ID or an authenticator
      // app) must pass a second step.
      const factors = await secondStepFactors();
      if (factors) {
        openSecondStep(factors);
        setLoading(false);
        return;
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
      const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaResolver.totp.id, code: mfaCode });
      if (mfaError) throw mfaError;
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (rememberDevice && authUser?.id) trustDevice(authUser.id);
      await finishSignIn(authUser);
    } catch {
      setError('Incorrect code. Check your authenticator app and try again.');
      setLoading(false);
    }
  };

  // Second step: confirm with Face ID (a WebAuthn factor).
  const handleFaceId = async () => {
    setLoading(true);
    setError('');
    try {
      await verifyWithFaceId(mfaResolver.webauthn.id);
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (rememberDevice && authUser?.id) trustDevice(authUser.id);
      await finishSignIn(authUser);
    } catch (err) {
      const msg = passkeyErrorMessage(err, { hasCode: !!mfaResolver.totp });
      if (msg) setError(msg);
      setLoading(false);
    }
  };

  // "Back": the first step already signed in (aal1); undo it so Back really
  // starts over instead of skipping the second step.
  const backToStart = async () => {
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
    await supabase.auth.signOut();
    setMfaResolver(null); setMfaCode(''); setError('');
  };

  const rememberBox = (
    // Remember this device: stores a 30-day trust token so the idle
    // soft-lock window extends from 30 min to 30 days.
    <label className="cc-check">
      <input type="checkbox" checked={rememberDevice} onChange={(e) => setRememberDevice(e.target.checked)} />
      <span>Remember this device for 30 days<small>You'll be asked for a second step less often.</small></span>
    </label>
  );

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
              <OAuthButtons returnPath="/admin" onError={setError} />
              <form onSubmit={handleLogin} className="cc-form">
                <label className="cc-field">
                  <span>Email</span>
                  <span className="cc-input">
                    <Mail size={17} aria-hidden />
                    <input type="email" autoComplete="email" value={email}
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

          {/* ── STEP 2a: Face ID (accounts with a Face ID / passkey factor) ── */}
          {mfaResolver && mfaMode === 'faceid' && (
            <div className="cc-form">
              <p className="cc-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Fingerprint size={20} aria-hidden />
                {faceIdOk
                  ? `Confirm it's you with ${faceIdLabel()}.`
                  : 'Your account uses Face ID or a passkey for two-step verification, which only works on cadetcadre.com.'}
              </p>

              {faceIdOk && rememberBox}

              {faceIdOk && (
                <button type="button" onClick={handleFaceId} disabled={loading} className="cc-btn cc-btn--primary cc-btn--block">
                  {loading ? <Loader2 className="animate-spin" size={18} /> : <><Fingerprint size={18} aria-hidden /> Verify with {faceIdLabel()}</>}
                </button>
              )}
              {mfaResolver.totp && (
                <button type="button" className="cc-btn cc-btn--ghost cc-btn--block"
                  onClick={() => { setMfaMode('code'); setError(''); }}>
                  <Smartphone size={18} aria-hidden /> Use my authenticator app instead
                </button>
              )}
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--block" onClick={backToStart}>Back</button>
            </div>
          )}

          {/* ── STEP 2b: authenticator-app code ── */}
          {mfaResolver && mfaMode === 'code' && (
            <form onSubmit={handleMfaVerify} className="cc-form">
              <p className="cc-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Smartphone size={20} aria-hidden /> Enter the 6-digit code from your authenticator app.
              </p>

              <OtpBoxes value={mfaCode} onChange={setMfaCode} />

              {rememberBox}

              <button type="submit" disabled={loading || mfaCode.length < 6} className="cc-btn cc-btn--primary cc-btn--block">
                {loading ? <Loader2 className="animate-spin" size={18} /> : 'Verify'}
              </button>
              {mfaResolver.webauthn && faceIdOk && (
                <button type="button" className="cc-btn cc-btn--ghost cc-btn--block"
                  onClick={() => { setMfaMode('faceid'); setError(''); }}>
                  <Fingerprint size={18} aria-hidden /> Use {faceIdLabel()} instead
                </button>
              )}
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--block" onClick={backToStart}>Back</button>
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