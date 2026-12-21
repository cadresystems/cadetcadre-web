// src/pages/TwoStepRequired.jsx
//
// The only page an account sees when it can reach other people's
// information but hasn't set up two-step verification yet (2026-12-21,
// Arthuro: no skipping, no CadetCadre features until it's done). Who that is:
// app.two_step_required_of in
// supabase/migrations/20261221030000_two_step_for_data_access.sql.
//
// The database refuses all of this account's data until then, so this page
// uses nothing but Supabase Auth. Finishing setup turns the session aal2;
// useAuth then loads the profile again and App shows the page that was asked
// for. There's no skip button on purpose.

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import TotpEnroll from '../components/TotpEnroll';
import SmsEnroll from '../components/SmsEnroll';
import { SMS_2FA_ON } from '../lib/smsTwoStep';
import { FaceIdSetupButton } from '../components/PasskeyManager';
import { passkeysAvailable } from '../lib/passkeys';
import { BRAND } from '../platform/brand';
import { Lockup } from '../platform/Brand';
import PageLoader from '../platform/Loading';

const DISPLAY_FONT = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };

export default function TwoStepRequired() {
  const navigate = useNavigate();
  const [method, setMethod] = useState(SMS_2FA_ON ? 'sms' : 'app'); // 'sms' | 'app'
  const [done, setDone] = useState(false);
  const faceId = passkeysAvailable();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate('/admin', { replace: true });
  };

  // The session is aal2 now; useAuth reloads and this page goes away.
  if (done) return <PageLoader />;

  return (
    <div className="min-h-screen bg-[#080F18] flex flex-col items-center justify-center p-4">
      <div className="mb-8 text-center">
        <Lockup size={30} wordSize={22} />
        <h1 className="mt-4 text-[26px] leading-8 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>
          Set up two-step verification
        </h1>
      </div>

      <div className="w-full max-w-md bg-[#0D1B2A] border border-[#1F3247] rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex gap-3">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/25 flex items-center justify-center">
            <ShieldCheck size={18} className="text-[#C9A84C]" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#C9A84C]">Required before you continue</p>
            <p className="text-xs text-slate-400 font-medium mt-1 leading-5">
              Your role can see other people's information, so your account needs a second step at sign in.
              CadetCadre stays locked until it's set up. It takes about a minute.
            </p>
          </div>
        </div>

        {faceId && (
          <>
            <FaceIdSetupButton onDone={() => setDone(true)} />
            <p className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-slate-500 before:flex-1 before:h-px before:bg-white/10 after:flex-1 after:h-px after:bg-white/10">
              {method === 'sms' ? 'or get a code by text' : 'or use an authenticator app'}
            </p>
          </>
        )}

        {method === 'sms'
          ? <SmsEnroll onDone={() => setDone(true)} />
          : <TotpEnroll onDone={() => setDone(true)} />}

        {SMS_2FA_ON && (
          <button
            type="button"
            onClick={() => setMethod(method === 'sms' ? 'app' : 'sms')}
            className="w-full text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-[#C9A84C] transition-colors"
          >
            {method === 'sms' ? 'Use an authenticator app instead' : 'Get codes by text message instead'}
          </button>
        )}

        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center justify-center gap-2 pt-4 border-t border-white/10 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors"
        >
          <LogOut size={12} /> Sign out
        </button>
      </div>

      <p className="text-[10px] font-black uppercase tracking-widest text-slate-700 mt-8">
        {BRAND.company}
      </p>
    </div>
  );
}
