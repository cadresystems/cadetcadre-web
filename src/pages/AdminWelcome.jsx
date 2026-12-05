import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { updateProfile } from '../lib/profiles';
import TotpEnroll from '../components/TotpEnroll';
import { ROLE_HIERARCHY, STAFF_LEVEL } from '../constants';
import { CheckCircle } from 'lucide-react';
import TermsAcceptance from '../components/TermsAcceptance';
import { needsTermsAcceptance, termsAcceptedFields } from '../lib/terms';
import { BRAND } from '../platform/brand';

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
  const [tosSaving, setTosSaving] = useState(false);
  const [tosError,  setTosError]  = useState('');

  const userLevel = ROLE_HIERARCHY[role] || 0;
  const mfaMandatory = userLevel >= STAFF_LEVEL;

  // ── Finish onboarding ────────────────────────
  const finishOnboarding = async () => {
    setStep('completing');
    try {
      await updateProfile(user.uid, {
        onboardingComplete: true,
        ...termsAcceptedFields(),  // safety net in case the TOS write was missed
      });
    } catch { /* best-effort */ }
    navigate('/admin/dashboard');
  };

  // ── Determine starting step ──────────────────
  // Order: TOS → two-step verification (authenticator app).
  useEffect(() => {
    if (!user) return;
    if (needsTermsAcceptance(userData)) {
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
    setTosSaving(true);
    setTosError('');
    try {
      await updateProfile(user.uid, termsAcceptedFields());
      setStep('mfa');
    } catch {
      setTosError('Your agreement could not be saved. Check your connection and try again.');
    }
    setTosSaving(false);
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
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500 mb-1">{BRAND.wordmark[0]} <span className="text-yellow-500">{BRAND.wordmark[1]}</span></p>
        <h1 className="text-2xl font-black uppercase italic tracking-tighter text-white">
          Welcome to the <span className="text-yellow-500">Portal</span>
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

            <TermsAcceptance onAgree={acceptTos} saving={tosSaving} error={tosError} buttonLabel="Agree & Continue" />
          </div>
        )}
      </div>

      <p className="text-[10px] font-black uppercase tracking-widest text-slate-700 mt-8">
        {BRAND.company}
      </p>
    </div>
  );
};

export default AdminWelcome;
