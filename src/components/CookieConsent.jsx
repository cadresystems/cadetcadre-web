import React, { useState } from 'react';
import { platformUrl } from '../lib/site';
import '../platform/platform.css';
import { CONSENT_KEY, enableAnalytics, disableAnalytics } from '../lib/analytics';

// Analytics (see lib/analytics.js) only ever loads after Accept is clicked here,
// or on a later visit once localStorage already has CONSENT_KEY='accepted'
// from a prior visit - Decline (or just closing the tab without choosing)
// means analytics never loads at all.
const CookieConsent = () => {
  // Lazy init reads localStorage synchronously on first render, same
  // reasoning as OnboardingChecklist.jsx - no effect, no pop-in flash.
  const [dismissed, setDismissed] = useState(() => {
    try {
      return !!localStorage.getItem(CONSENT_KEY);
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const decline = () => {
    disableAnalytics();
    setDismissed(true);
  };

  const accept = () => {
    enableAnalytics();
    setDismissed(true);
  };

  // CadetCadre style (src/platform/platform.css). The privacy link always
  // goes to the platform's policy, also from a school subdomain.
  return (
    <div className="cc cc-cookie" role="region" aria-label="Cookie notice">
      <div className="cc-cookie__bar">
        <p>
          CadetCadre uses cookies only for usage analytics and screen recordings that help us fix problems. What you type is never recorded, and we never sell your data or share it with advertisers.{' '}
          <a href={platformUrl('/privacy')} className="cc-link">Privacy Policy</a>
        </p>
        <div className="cc-cookie__actions">
          <button type="button" onClick={decline} className="cc-btn cc-btn--ghost cc-btn--sm">Decline</button>
          <button type="button" onClick={accept} className="cc-btn cc-btn--primary cc-btn--sm">Accept</button>
        </div>
      </div>
    </div>
  );
};

export default CookieConsent;
