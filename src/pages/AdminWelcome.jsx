import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { updateProfile } from '../lib/profiles';
import TotpEnroll from '../components/TotpEnroll';
import { ROLE_HIERARCHY, STAFF_LEVEL } from '../constants';
import { CheckCircle, Shield, CheckCircle2 } from 'lucide-react';
import { CURRENT_TOS_VERSION } from '../components/TosGate';

// ─────────────────────────────────────────────
// Step indicator pip
// ─────────────────────────────────────────────
const StepPip = ({ number, active, done, label }) => (
  <div className="flex flex-col items-center gap-1.5">
    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all
      ${done ? 'bg-green-500 text-white' : active ? 'bg-yellow-500 text-slate-950' : 'bg-white/10 text-slate-500'}`}>
      {done ? <CheckCircle size={14} /> : number}
    </div>
    <span className={`text-[9px] font-black uppercase tracking-widest transition-colors
      ${active ? 'text-yellow-500' : done ? 'text-green-500' : 'text-slate-600'}`}>
      {label}
    </span>
  </div>
);

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────
const AdminWelcome = () => {
  const { user, userData, role } = useAuth();
  const navigate = useNavigate();

  // 'loading' | 'tos' | 'mfa' | 'completing'
  // Email is already confirmed: Supabase won't sign in an unconfirmed address.
  const [step, setStep] = useState('loading');

  // TOS step state
  const [tosChecked,     setTosChecked]     = useState(false);
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [tosScrolled,    setTosScrolled]    = useState(false);
  const [tosCountdown,   setTosCountdown]   = useState(30);
  const tosScrollRef = useRef(null);

  // Countdown starts when TOS step becomes active
  useEffect(() => {
    if (step !== 'tos') return;
    if (tosCountdown <= 0) return;
    const id = setTimeout(() => setTosCountdown(c => c - 1), 1000);
    return () => clearTimeout(id);
  }, [step, tosCountdown]);

  const userLevel = ROLE_HIERARCHY[role] || 0;
  const mfaMandatory = userLevel >= STAFF_LEVEL;

  // ── Finish onboarding ────────────────────────
  const finishOnboarding = async () => {
    setStep('completing');
    try {
      await updateProfile(user.uid, {
        onboardingComplete: true,
        tosAccepted:        true,  // safety net in case TOS write was missed
        tosAcceptedAt:      new Date().toISOString(),
        tosVersion:         CURRENT_TOS_VERSION,
      });
    } catch { /* best-effort */ }
    navigate('/admin/dashboard');
  };

  // ── Determine starting step ──────────────────
  // Order: TOS → two-step verification (authenticator app).
  useEffect(() => {
    if (!user) return;
    if (userData?.tosAccepted !== true) {
      setStep('tos');
      return;
    }
    const alreadyEnrolled = (user.factors || []).some(f => f.status === 'verified');
    if (alreadyEnrolled) {
      finishOnboarding();
      return;
    }
    setStep('mfa');
  }, [user, userData]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Accept TOS and advance ───────────────────
  // Persists tosAccepted immediately so a page reload resumes at the 2FA step.
  const acceptTos = async () => {
    try {
      await updateProfile(user.uid, {
        tosAccepted:   true,
        tosAcceptedAt: new Date().toISOString(),
        tosVersion:    CURRENT_TOS_VERSION,
      });
    } catch { /* best-effort */ }
    setStep('mfa');
  };

  // ─────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────
  if (step === 'loading' || step === 'completing') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-yellow-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      {/* Wordmark */}
      <div className="mb-8 text-center">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500 mb-1">PBHS</p>
        <h1 className="text-2xl font-black uppercase italic tracking-tighter text-white">
          Battalion <span className="text-yellow-500">Portal</span>
        </h1>
      </div>

      {/* Card */}
      <div className="w-full max-w-sm bg-slate-900 border border-white/5 rounded-3xl p-6 shadow-2xl">

        {/* Step indicators */}
        <div className="flex items-center gap-2 mb-8">
          <StepPip number={1} active={step === 'tos'} done={step === 'mfa'} label="Terms" />
          <div className="flex-1 h-px bg-white/10" />
          <StepPip number={2} active={step === 'mfa'} done={false} label="2FA" />
        </div>

        {/* ── Step 2: Two-step verification ── */}
        {step === 'mfa' && (
          <div className="space-y-5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500 mb-1">Step 2 of 2</p>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-white">Secure Your Account</h2>
              <p className="text-xs text-slate-400 font-medium mt-1">
                {mfaMandatory
                  ? 'Two-step verification is required for your role. Link an authenticator app to continue.'
                  : 'Link an authenticator app to enter a code every time you sign in.'}
              </p>
            </div>

            {mfaMandatory && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500">Required for your role</p>
              </div>
            )}

            <TotpEnroll onDone={finishOnboarding} onSkip={mfaMandatory ? undefined : finishOnboarding} />
          </div>
        )}

        {/* ── Step 1: Terms of Service ── */}
        {step === 'tos' && (
          <div className="space-y-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500 mb-1">Step 1 of 2</p>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-white">Terms & Privacy</h2>
              <p className="text-xs text-slate-400 font-medium mt-1">
                Review and agree before entering the portal.
              </p>
            </div>

            {/* Scrollable summary */}
            <div
              ref={tosScrollRef}
              onScroll={() => {
                const el = tosScrollRef.current;
                if (!el) return;
                if (el.scrollTop / (el.scrollHeight - el.clientHeight) >= 0.85) setTosScrolled(true);
              }}
              className="h-44 overflow-y-auto bg-black/30 border border-white/8 rounded-2xl px-4 py-3 text-xs text-slate-400 leading-relaxed space-y-3"
            >
              <p><strong className="text-white">Restricted Access —</strong> This portal is for authorized PBHS JROTC personnel only. Unauthorized access is prohibited and may result in school disciplinary action.</p>
              <p><strong className="text-white">Credential Security —</strong> Your login credentials are yours alone. Never share your password or allow anyone else to use your account. Treat this portal the same way you treat Canvas or Focus Student Portal.</p>
              <p><strong className="text-white">Cadet Data Confidentiality —</strong> The portal contains personally identifiable information (PII). You must not share cadet data, screenshots, or records outside the portal in any form. Violations may constitute a FERPA breach.</p>
              <p><strong className="text-white">Acceptable Use —</strong> Use the portal only for its intended JROTC operational purposes. Submitting false information, bypassing security controls, or harassing cadets or staff is strictly prohibited.</p>
              <p><strong className="text-white">Privacy —</strong> Your actions are logged for accountability. Data is stored securely in Firebase (Google Cloud) and is not sold or shared with third parties.</p>
              <p><strong className="text-white">Violations</strong> may result in immediate access suspension, school disciplinary referral, and JROTC chain-of-command proceedings.</p>
              <p className="text-slate-600 text-[10px] pt-1">Version {CURRENT_TOS_VERSION} · August 2026</p>
            </div>

            {/* Countdown / scroll status */}
            {tosCountdown > 0 ? (
              <div className="flex items-center justify-between bg-white/3 border border-white/8 rounded-xl px-3 py-2">
                <span className="text-[10px] font-bold text-slate-500">Please read before agreeing</span>
                <span className="text-sm font-black text-yellow-500 tabular-nums">{tosCountdown}s</span>
              </div>
            ) : !tosScrolled ? (
              <p className="text-[10px] text-slate-600 font-bold text-center">↓ Scroll to the bottom to enable</p>
            ) : null}

            {/* TOS checkbox */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <div className="mt-0.5 shrink-0">
                <input type="checkbox" checked={tosChecked} onChange={e => setTosChecked(e.target.checked)} disabled={!(tosScrolled && tosCountdown === 0)} className="sr-only" />
                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${
                  tosChecked ? 'bg-yellow-500 border-yellow-500' : (tosScrolled && tosCountdown === 0) ? 'border-slate-500 group-hover:border-yellow-500/60' : 'border-slate-700 opacity-40 cursor-not-allowed'
                }`}>
                  {tosChecked && <CheckCircle2 size={10} className="text-slate-950" />}
                </div>
              </div>
              <span className={`text-xs leading-relaxed ${(tosScrolled && tosCountdown === 0) ? 'text-slate-300' : 'text-slate-600'}`}>
                I agree to the <strong className="text-white">Terms of Use</strong> — no sharing cadet data, screenshots, or credentials.
              </span>
            </label>

            {/* Privacy checkbox */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <div className="mt-0.5 shrink-0">
                <input type="checkbox" checked={privacyChecked} onChange={e => setPrivacyChecked(e.target.checked)} disabled={!(tosScrolled && tosCountdown === 0)} className="sr-only" />
                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${
                  privacyChecked ? 'bg-yellow-500 border-yellow-500' : (tosScrolled && tosCountdown === 0) ? 'border-slate-500 group-hover:border-yellow-500/60' : 'border-slate-700 opacity-40 cursor-not-allowed'
                }`}>
                  {privacyChecked && <CheckCircle2 size={10} className="text-slate-950" />}
                </div>
              </div>
              <span className={`text-xs leading-relaxed ${(tosScrolled && tosCountdown === 0) ? 'text-slate-300' : 'text-slate-600'}`}>
                I acknowledge the <strong className="text-white">Privacy Policy</strong> — I understand my actions are logged.
              </span>
            </label>

            <button
              onClick={acceptTos}
              disabled={!tosChecked || !privacyChecked || !tosScrolled || tosCountdown > 0}
              className="w-full py-3.5 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 bg-yellow-500 text-slate-950 hover:bg-yellow-400 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <Shield size={14} /> Agree &amp; Continue
            </button>
          </div>
        )}
      </div>

      {/* Battalion footer */}
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-700 mt-8">
        Above and Beyond
      </p>
    </div>
  );
};

export default AdminWelcome;
