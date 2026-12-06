// src/components/TermsAcceptance.jsx
//
// The short "agree to the Terms and Privacy Policy" block shown to every
// signed-in user: by TosGate (over any portal page) and by step 1 of the
// onboarding wizard (AdminWelcome). The full text lives on the platform's
// /terms and /privacy pages (src/platform/legal); every line of the summary
// below restates something those pages say, so keep them in step.
//
// Styled with the CadetCadre brand kit (command-navy ground, command-blue
// action, brass accents, Rajdhani display + Inter body), like the sidebar.

import React, { useState } from 'react';
import { Loader2, Check, ExternalLink, ArrowRight } from 'lucide-react';
import { BRAND } from '../platform/brand';
import { platformUrl } from '../lib/site';
import '../platform/platform.css';

const DISPLAY_FONT = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };
const BODY_FONT = { fontFamily: "'Inter Variable', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif" };

// Each line restates a section of the Terms (T) or Privacy Policy (P).
const SUMMARY = [
  // T §2, §3, §7
  'Your school decides who can sign in and what each role can see. Its records belong to the school, not to us.',
  // T §4
  'Keep your password private and don’t let anyone else use your account. Tell your advisor and us if you think someone got in.',
  // T §6
  'Don’t post other people’s private information, change records you aren’t allowed to, or submit false hours or attendance.',
  // P §1, §6
  'We keep security logs, like sign-in times and device type, to protect accounts.',
  // P §2, T §7
  'We never sell student data, use it for ads, or build profiles of students.',
];

const DocLink = ({ path, children }) => (
  <a
    href={platformUrl(path)}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 font-semibold text-[#4A90D9] hover:text-[#6AA5E3] underline decoration-[#4A90D9]/40 underline-offset-[3px] hover:decoration-[#6AA5E3] transition-colors"
  >
    {children}<ExternalLink size={12} className="shrink-0" aria-hidden="true" />
    <span className="sr-only"> (opens in a new tab)</span>
  </a>
);

const TermsAcceptance = ({ onAgree, saving = false, error = '', buttonLabel = 'I agree' }) => {
  const [checked, setChecked] = useState(false);

  return (
    <div className="space-y-5 text-[14px] leading-6 text-[#D5DDE7]" style={BODY_FONT}>
      <p>
        {BRAND.name} is a {BRAND.company} product. Please read our{' '}
        <DocLink path="/terms">Terms of Service</DocLink> and{' '}
        <DocLink path="/privacy">Privacy Policy</DocLink>. The main points:
      </p>

      <ul className="space-y-2.5">
        {SUMMARY.map((item) => (
          <li key={item} className="flex items-start gap-3">
            <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[#C9A84C]" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <p className="text-[13px] leading-5 text-[#8296AD]">
        Under 18? Read the terms with a parent or guardian.
      </p>

      <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-[#1F3247] bg-[#0A1622] px-4 py-3 hover:border-[#2C4560] transition-colors">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="sr-only peer"
        />
        <span
          aria-hidden="true"
          className={`mt-0.5 h-[18px] w-[18px] shrink-0 rounded-[5px] border-2 flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#4A90D9] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#0D1B2A] ${
            checked ? 'bg-[#1B6CA8] border-[#1B6CA8]' : 'border-[#4D6580]'
          }`}
        >
          {checked && <Check size={12} strokeWidth={3} className="text-white" />}
        </span>
        <span className="text-[14px] leading-6 text-white">
          I have read and agree to the {BRAND.company} Terms of Service and Privacy Policy.
        </span>
      </label>

      {error && <p role="alert" className="text-[13px] font-semibold text-[#F08A8A]">{error}</p>}

      <button
        type="button"
        onClick={onAgree}
        disabled={!checked || saving}
        style={DISPLAY_FONT}
        className="w-full h-12 rounded-xl bg-[#1B6CA8] hover:bg-[#165A8D] text-white text-[16px] font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-2 transition-colors disabled:bg-[#1F3247] disabled:text-[#6B8099] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A90D9] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1B2A]"
      >
        {saving
          ? <><Loader2 size={16} className="animate-spin" /> Saving…</>
          : <>{buttonLabel} <ArrowRight size={16} /></>}
      </button>
    </div>
  );
};

export default TermsAcceptance;
