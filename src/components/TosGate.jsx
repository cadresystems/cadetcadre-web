// src/components/TosGate.jsx
//
// Full-screen Terms of Service + Privacy Policy acceptance wall.
// Rendered by ProtectedRoute over any page when needsTermsAcceptance(userData)
// is true (never agreed, or agreed to an older version). It cannot be
// dismissed: the user must agree before reaching the portal.
//
// On agree: writes { tosAccepted, tosAcceptedAt, tosVersion } to
//   profiles.extra. useAuth's realtime profile subscription refreshes
//   userData, so the wall disappears by itself.

import React, { useState, useEffect } from 'react';
import { updateProfile } from '../lib/profiles';
import { Shield } from 'lucide-react';
import { BRAND } from '../platform/brand';
import TermsAcceptance from './TermsAcceptance';
import { CURRENT_TOS_VERSION, termsAcceptedFields } from '../lib/terms';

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

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/95 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tos-gate-title"
    >
      <div className="w-full max-w-lg bg-slate-900 border border-white/10 rounded-3xl shadow-2xl flex flex-col max-h-[92vh]">
        <div className="px-7 pt-7 pb-5 border-b border-white/5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-yellow-500/10 rounded-xl">
              <Shield size={20} className="text-yellow-500" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.25em] text-yellow-500">
                {BRAND.name}
              </p>
              <h2 id="tos-gate-title" className="text-lg font-black uppercase italic tracking-tight text-white leading-none mt-0.5">
                {updated ? 'Our terms have changed' : 'Terms & Privacy'}
              </h2>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-6">
          <TermsAcceptance
            onAgree={handleAgree}
            saving={saving}
            error={error}
            buttonLabel="I Agree, Enter the Portal"
          />
          <p className="mt-4 text-[11px] text-slate-500">
            Version {CURRENT_TOS_VERSION}
            {(userData?.fullName || userData?.email) && <> · Signed in as <span className="text-slate-400">{userData.fullName || userData.email}</span></>}
          </p>
        </div>
      </div>
    </div>
  );
};

export default TosGate;
