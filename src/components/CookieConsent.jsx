import React, { useEffect, useRef, useState } from 'react';
import { platformUrl } from '../lib/site';
import '../platform/platform.css';
import { COOKIE_SETTINGS_EVENT, readConsent, enableAnalytics, disableAnalytics } from '../lib/analytics';

// The cookie notice. Shown on a visitor's first visit (and again when the
// "Cookie settings" link in a footer is used). Nothing beyond what the site
// needs to work (sign-in, display settings, this choice, bot checks) runs
// until the visitor picks "Allow analytics"; closing the tab without choosing
// means analytics never loads. Both choices are one click and look alike, so
// saying no is as easy as saying yes. See lib/analytics.js.
const CookieConsent = () => {
  // Lazy init reads localStorage synchronously on first render, same
  // reasoning as OnboardingChecklist.jsx - no effect, no pop-in flash.
  const [open, setOpen] = useState(() => readConsent() === null);
  const [current, setCurrent] = useState(() => readConsent());
  const firstButton = useRef(null);
  const reopened = useRef(false);

  useEffect(() => {
    const show = () => { reopened.current = true; setCurrent(readConsent()); setOpen(true); };
    window.addEventListener(COOKIE_SETTINGS_EVENT, show);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, show);
  }, []);

  // Opened from a footer link: move focus into the notice.
  useEffect(() => {
    if (open && reopened.current) firstButton.current?.focus();
  }, [open]);

  if (!open) return null;

  const allow = () => {
    enableAnalytics();
    setOpen(false);
  };
  const essentialOnly = async () => {
    setOpen(false);
    const mustReload = await disableAnalytics();
    if (mustReload) window.location.reload(); // unload an analytics script that already ran
  };

  // CadetCadre style (src/platform/platform.css). The privacy link always
  // goes to the platform's policy, also from a school subdomain.
  return (
    <div className="cc cc-cookie" role="region" aria-labelledby="cc-cookie-title">
      <div className="cc-cookie__bar">
        <div className="cc-cookie__text">
          <p className="cc-cookie__eyebrow" id="cc-cookie-title">Your privacy</p>
          <p>
            We use only what this site needs to work: keeping you signed in, remembering your settings and stopping bots.
            With your OK we also use analytics and screen recordings to see how the site is used and fix problems.
            What you type is never recorded. No ads, no tracking across sites, and we never sell your data.{' '}
            <a href={platformUrl('/privacy')} className="cc-link">Privacy Policy</a>
          </p>
          {current && (
            <p className="cc-cookie__now">
              Right now: {current.analytics ? 'analytics allowed' : 'essential only'}.
            </p>
          )}
        </div>
        <div className="cc-cookie__actions">
          <button ref={firstButton} type="button" onClick={essentialOnly} className="cc-btn cc-btn--ghost cc-btn--sm">Essential only</button>
          <button type="button" onClick={allow} className="cc-btn cc-btn--primary cc-btn--sm">Allow analytics</button>
        </div>
      </div>
    </div>
  );
};

export default CookieConsent;
