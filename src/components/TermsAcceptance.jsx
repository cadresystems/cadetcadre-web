// src/components/TermsAcceptance.jsx
//
// The short "agree to the Terms and Privacy Policy" block shown to every
// signed-in user: by TosGate (over any portal page) and by step 1 of the
// onboarding wizard (AdminWelcome). The full text lives on the platform's
// /terms and /privacy pages (src/platform/legal), so this block only
// summarises and links to them.

import React, { useState } from 'react';
import { Shield, Loader2, CheckCircle2, ExternalLink } from 'lucide-react';
import { BRAND } from '../platform/brand';

const DocLink = ({ href, children }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 font-bold text-yellow-500 hover:text-yellow-400 underline underline-offset-2"
  >
    {children}<ExternalLink size={11} className="shrink-0" aria-hidden="true" />
  </a>
);

const TermsAcceptance = ({ onAgree, saving = false, error = '', buttonLabel = 'I Agree' }) => {
  const [checked, setChecked] = useState(false);

  return (
    <div className="space-y-4">
      <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
        <p>
          {BRAND.name} is run by {BRAND.company}. Before you use the portal, please read
          our <DocLink href="/terms">Terms of Service</DocLink> and{' '}
          <DocLink href="/privacy">Privacy Policy</DocLink>. In short:
        </p>
        <ul className="space-y-1.5 pl-1">
          {[
            'Your school controls its records. Only people your school approves can sign in.',
            'Keep your password to yourself, and tell your instructors if your account may be at risk.',
            'Student information in the portal stays in the portal. Don’t share records or screenshots outside it.',
            'Important actions are logged so your school can see who changed what.',
            'We never sell student data or use it for advertising.',
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="text-yellow-500 font-black shrink-0" aria-hidden="true">·</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <label className="flex items-start gap-3 cursor-pointer group">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="sr-only peer"
        />
        <span
          aria-hidden="true"
          className={`mt-0.5 w-4 h-4 shrink-0 rounded border-2 flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-500/60 ${
            checked ? 'bg-yellow-500 border-yellow-500' : 'border-slate-500 group-hover:border-yellow-500/60'
          }`}
        >
          {checked && <CheckCircle2 size={10} className="text-slate-950" />}
        </span>
        <span className="text-xs leading-relaxed text-slate-300">
          I have read and agree to the {BRAND.company} Terms of Service and Privacy Policy.
        </span>
      </label>

      {error && <p role="alert" className="text-xs font-bold text-red-400">{error}</p>}

      <button
        type="button"
        onClick={onAgree}
        disabled={!checked || saving}
        className="w-full py-3.5 rounded-2xl text-sm font-black uppercase tracking-widest transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-yellow-500 hover:bg-yellow-400 text-slate-950 shadow-lg shadow-yellow-500/20 flex items-center justify-center gap-2"
      >
        {saving
          ? <><Loader2 size={14} className="animate-spin" /> Saving…</>
          : <><Shield size={14} /> {buttonLabel}</>}
      </button>
    </div>
  );
};

export default TermsAcceptance;
