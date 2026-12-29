// src/components/SessionLockScreen.jsx
//
// Shown when the idle timer fires instead of signing the user out.
// Re-checks the password; no authenticator code or Face ID is needed
// because the session itself was never ended. Styled like the CadetCadre
// login page so pausing and signing in look like the same place.
//
// The overlay sits on top of AdminLayout so the underlying page is preserved;
// when the user unlocks, they continue exactly where they left off.

import React, { useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { clearDeviceTrust } from '../hooks/useIdleLogout';
import { Lock, LogOut, Loader2, Eye, EyeOff } from 'lucide-react';
import { getInitials } from '../utils/getInitials';
import Turnstile from './Turnstile';
import { Lockup } from '../platform/Brand';
import { useShake } from '../hooks/useShake';
import '../platform/platform.css';

const SessionLockScreen = ({ onUnlock }) => {
  const { user, userData } = useAuth();
  const [password,  setPassword]  = useState('');
  const [showPw,    setShowPw]    = useState(false);
  const [error,     setError]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [wrong, setWrong] = useState(false); // the password itself was refused
  const [fieldRef, shake] = useShake();
  const captchaRef = useRef(null);
  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError('');
    try {
      // Re-checks the password. A correct password unlocks even when the
      // account has 2FA: the session itself was never ended by the soft-lock.
      const captchaToken = await captchaRef.current?.getToken();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: user.email, password, options: { captchaToken },
      });
      if (authError) throw authError;
      sessionStorage.removeItem('sessionLocked');
      setPassword('');
      onUnlock();
    } catch (err) {
      if (err?.code === 'invalid_credentials') {
        setError('Incorrect password — try again.');
        setWrong(true);
        shake();
      } else if (err?.status === 429) {
        setError('Too many attempts. Wait a moment then try again.');
      } else {
        console.error('Session unlock error:', err?.code, err?.message);
        setError('Unlock failed. Try signing out and back in.');
      }
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    sessionStorage.removeItem('sessionLocked');
    clearDeviceTrust();
    await supabase.auth.signOut();
  };

  const name = userData?.fullName || user?.email;
  return (
    <div className="cc cc-auth cc-lock" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <div className="cc-auth__inner">
        <div className="cc-auth__brand"><Lockup size={34} /></div>

        <div className="cc-card cc-auth__card cc-lock__card">
          <div className="cc-lock__who">
            <span className="cc-lock__avatar" aria-hidden>
              {userData?.portrait
                ? <img src={userData.portrait} alt="" />
                : getInitials(userData?.fullName) || <Lock size={20} />}
            </span>
            <span className="cc-lock__name">
              <span className="cc-eyebrow" style={{ margin: 0 }}><Lock size={11} aria-hidden /> Session paused</span>
              <strong title={name}>{name}</strong>
            </span>
          </div>

          <h1 id="lock-title" className="cc-h2" style={{ marginTop: 20 }}>Welcome back</h1>
          <p className="cc-body">
            You were away for a while, so we paused your session.{' '}
            Enter your password to pick up where you left off. No code needed.
          </p>

          {error && <div className="cc-alert" role="alert">{error}</div>}

          <form onSubmit={handleUnlock} className="cc-form" style={{ marginTop: 24 }}>
            <label className="cc-field">
              <span>Password</span>
              <span className="cc-input" ref={fieldRef}>
                <Lock size={17} aria-hidden />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(''); setWrong(false); }}
                  aria-invalid={wrong || undefined}
                  autoFocus
                />
                <button type="button" onClick={() => setShowPw(v => !v)} className="cc-input__btn"
                  aria-label={showPw ? 'Hide password' : 'Show password'}>
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>

            <Turnstile ref={captchaRef} className="flex justify-center" />
            <button type="submit" disabled={loading || !password} className="cc-btn cc-btn--primary cc-btn--block">
              {loading
                ? <><Loader2 size={16} className="animate-spin" /> Unlocking…</>
                : 'Continue session'}
            </button>
          </form>

          <div className="cc-auth__alt">
            <button type="button" onClick={handleSignOut} disabled={signingOut} className="cc-link cc-lock__out">
              {signingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
              Not you? Sign out instead
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SessionLockScreen;
