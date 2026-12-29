import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { updateProfile } from '../lib/profiles';
import TotpEnroll from '../components/TotpEnroll';
import SmsEnroll from '../components/SmsEnroll';
import { SMS_2FA_ON } from '../lib/smsTwoStep';
import { FaceIdSetupButton } from '../components/PasskeyManager';
import { passkeysAvailable } from '../lib/passkeys';
import { ROLE_HIERARCHY, STAFF_LEVEL } from '../constants';
import { CheckCircle } from 'lucide-react';
import TermsAcceptance from '../components/TermsAcceptance';
import { needsTermsAcceptance, termsAcceptedFields } from '../lib/terms';
import { BRAND } from '../platform/brand';
import { Lockup } from '../platform/Brand';
import PageLoader from '../platform/Loading';
import StepSlide from '../components/StepSlide';

const DISPLAY_FONT = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };

// ─────────────────────────────────────────────
// Step indicator pip
// ─────────────────────────────────────────────
const StepPip = ({ number, active, done, label }) => (
  <div className="flex flex-col items-center gap-1.5">
    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all
      ${done ? 'bg-green-500 text-white' : active ? 'bg-[#1B6CA8] text-white' : 'bg-white/10 text-slate-500'}`}>
      {done ? <CheckCircle size={14} /> : number}
    </div>
    <span className={`text-[9px] font-black uppercase tracking-widest transition-colors
      ${active ? 'text-[#C9A84C]' : done ? 'text-green-500' : 'text-slate-600'}`}>
      {label}
    </span>
  </div>
);

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────
const AdminWelcome = () => {
  const { user, userData, role, twoStepRequired } = useAuth();
  const navigate = useNavigate();

  // 'loading' | 'tos' | 'mfa' | 'completing'
  // Email is already confirmed: Supabase won't sign in an unconfirmed address.
  const [step, setStep] = useState('loading');

  // TOS step state
  const [tosSaving, setTosSaving] = useState(false);
  const [tosError,  setTosError]  = useState('');

  const userLevel = ROLE_HIERARCHY[role] || 0;
  // Accounts that can see other people's information can't skip it (they're
  // normally sent to src/pages/TwoStepRequired.jsx before they get here).
  const mfaMandatory = twoStepRequired || userLevel >= STAFF_LEVEL;
  // Staff (70+) set up text message codes first when they're switched on;
  // the authenticator app stays one tap away.
  const smsOffered = mfaMandatory && SMS_2FA_ON;
  const [method, setMethod] = useState(smsOffered ? 'sms' : 'app'); // 'sms' | 'app'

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
      <PageLoader />
    );
  }

  return (
    <div className="min-h-screen bg-[#080F18] flex flex-col items-center justify-center p-4">
      {/* Wordmark */}
      <div className="mb-8 text-center">
        <Lockup size={30} wordSize={22} />
        <h1 className="mt-4 text-[26px] leading-8 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>
          Welcome to the portal
        </h1>
      </div>

      {/* Card */}
      <div className="w-full max-w-md bg-[#0D1B2A] border border-[#1F3247] rounded-2xl p-6 shadow-2xl overflow-hidden">

        {/* Step indicators */}
        <div className="flex items-center gap-2 mb-8">
          <StepPip number={1} active={step === 'tos'} done={step === 'mfa'} label="Terms" />
          <div className="flex-1 h-px bg-white/10" />
          <StepPip number={2} active={step === 'mfa'} done={false} label="2FA" />
        </div>

        <StepSlide step={step === 'mfa' ? 1 : 0}>
        {/* ── Step 2: Two-step verification ── */}
        {step === 'mfa' && (
          <div className="space-y-5">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C9A84C] mb-1" style={DISPLAY_FONT}>Step 2 of 2</p>
              <h2 className="text-[24px] leading-7 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>Secure your account</h2>
              <p className="text-xs text-slate-400 font-medium mt-1">
                {mfaMandatory
                  ? `Two-step verification is required for your role. ${
                    smsOffered && method === 'sms' ? 'Add your mobile number to get a code by text when you log in'
                      : passkeysAvailable() ? 'Use Face ID or link an authenticator app' : 'Link an authenticator app'} to continue.`
                  : 'Link an authenticator app to enter a code every time you sign in.'}
              </p>
            </div>

            {mfaMandatory && (
              <div className="bg-[#C9A84C]/10 border border-[#C9A84C]/25 rounded-md px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#C9A84C]">Required for your role</p>
              </div>
            )}

            {/* Face ID first where it works (cadetcadre.com, Face ID switched on);
                the authenticator app stays available below. */}
            {passkeysAvailable() && (
              <>
                <FaceIdSetupButton onDone={finishOnboarding} />
                <p className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-slate-500 before:flex-1 before:h-px before:bg-white/10 after:flex-1 after:h-px after:bg-white/10">
                  {method === 'sms' ? 'or get a code by text' : 'or use an authenticator app'}
                </p>
              </>
            )}

            {method === 'sms' ? (
              <SmsEnroll defaultPhone={userData?.phone || ''} onDone={finishOnboarding} />
            ) : (
              <TotpEnroll onDone={finishOnboarding} onSkip={mfaMandatory ? undefined : finishOnboarding} />
            )}

            {smsOffered && (
              <button
                type="button"
                onClick={() => setMethod(method === 'sms' ? 'app' : 'sms')}
                className="w-full text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-[#C9A84C] transition-colors"
              >
                {method === 'sms' ? 'Use an authenticator app instead' : 'Get codes by text message instead'}
              </button>
            )}
          </div>
        )}

        {/* ── Step 1: Terms of Service ── */}
        {step === 'tos' && (
          <div className="space-y-4">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C9A84C] mb-1" style={DISPLAY_FONT}>Step 1 of 2</p>
              <h2 className="text-[24px] leading-7 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>Terms of Service &amp; Privacy</h2>
            </div>

            <TermsAcceptance onAgree={acceptTos} saving={tosSaving} error={tosError} buttonLabel="Agree and continue" />
          </div>
        )}
        </StepSlide>
      </div>

      <p className="text-[10px] font-black uppercase tracking-widest text-slate-700 mt-8">
        {BRAND.company}
      </p>
    </div>
  );
};

export default AdminWelcome;
