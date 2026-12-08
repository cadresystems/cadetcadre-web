// src/components/TosGate.jsx
//
// Full-screen Terms of Service + Privacy Policy acceptance wall.
// Rendered by ProtectedRoute over any page when needsTermsAcceptance(userData)
// is true (never agreed, or agreed to an older version). It cannot be
// dismissed: the user must agree before reaching the portal.
//
// On agree: writes { tosAccepted, tosAcceptedAt, tosVersion } to
//   profiles.extra. useAuth's realtime profile subscription refreshes
//   userData, so the wall disappears by itself. The database then stamps
//   profiles.tos_accepted_at / tos_version with its own clock and adds a row
//   to public.terms_acceptances (migration 20261208014000_terms_acceptance).

import React, { useState, useEffect } from 'react';
import { updateProfile } from '../lib/profiles';
import { Lockup } from '../platform/Brand';
import TermsAcceptance from './TermsAcceptance';
import { CURRENT_TOS_VERSION, termsAcceptedFields } from '../lib/terms';

const DISPLAY_FONT = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };

const TosGate = ({ userData }) => {
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  // Block Escape: the gate cannot be dismissed.
  useEffect(() => {
    const block = (e) => { if (e.key === 'Escape') e.preventDefault(); };
    window.addEventListener('keydown', block, true);
    return () => window.removeEventListener('keydown', block, true);
  }, []);

  const updated = userData?.tosAccepted === true; // agreed to an older version

  const handleAgree = async () => {
    setSaving(true);
    setError('');
    try {
      const uid = userData?.uid;
      if (!uid) throw new Error('Not signed in');
      await updateProfile(uid, termsAcceptedFields());
      // The profile subscription updates userData and this gate unmounts.
    } catch (err) {
      console.error('TOS accept error:', err);
      setError('Your agreement could not be saved. Check your connection and try again.');
      setSaving(false);
    }
  };

  const who = userData?.fullName || userData?.email;

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center bg-[#050B12]/90 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tos-gate-title"
    >
      <div className="w-full max-w-[520px] max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-[#1F3247] bg-[#0D1B2A] shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
        {/* Brass rule, like the brand kit's navy bands */}
        <div className="h-1 shrink-0 bg-[#C9A84C]" aria-hidden="true" />

        <div className="px-7 pt-6 pb-5 border-b border-[#1F3247] shrink-0">
          <Lockup size={26} wordSize={20} />
          <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C9A84C]" style={DISPLAY_FONT}>
            {updated ? 'Updated terms' : 'Before you continue'}
          </p>
          <h2 id="tos-gate-title" className="mt-1 text-[28px] leading-8 font-bold tracking-[0.02em] text-white" style={DISPLAY_FONT}>
            {updated ? 'Our terms have changed' : 'Terms of Service & Privacy'}
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-6">
          <TermsAcceptance
            onAgree={handleAgree}
            saving={saving}
            error={error}
            buttonLabel="Agree and continue"
          />
        </div>

        <div className="px-7 py-3.5 border-t border-[#1F3247] bg-[#0A1622] text-[12px] leading-5 text-[#6B8099] flex flex-wrap justify-between gap-x-4 gap-y-1">
          <span>Terms version {CURRENT_TOS_VERSION}</span>
          {who && <span>Signed in as <span className="text-[#B4C0CF]">{who}</span></span>}
        </div>
      </div>
    </div>
  );
};

export default TosGate;
