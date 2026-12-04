import React from 'react';
import { Lockup } from './Brand';
import { BRAND } from './brand';
import AuthFooter from './AuthFooter';
import './platform.css';

// Full-page message in the Cadet Cadre style (404, crash screen).
export default function StatusPage({ code, title, children, actions }) {
  return (
    <div className="cc cc-auth cc-status">
      <div className="cc-auth__inner cc-status__inner">
        <a href="/" className="cc-auth__brand" aria-label={`${BRAND.name} home`}><Lockup size={34} /></a>
        {code && <p className="cc-status__code">{code}</p>}
        <h1 className="cc-h2 cc-status__title">{title}</h1>
        <div className="cc-lead cc-status__body">{children}</div>
        {actions && <div className="cc-hero__ctas cc-status__actions">{actions}</div>}
      </div>
      <AuthFooter />
    </div>
  );
}
