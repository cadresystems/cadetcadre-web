import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, XCircle, PauseCircle } from 'lucide-react';
import { getCurrentSchool } from '../lib/db';
import { supabase } from '../lib/supabase';
import { Lockup } from './Brand';
import AuthFooter from './AuthFooter';
import './platform.css';

// Full-page notice in the Cadet Cadre style, shown instead of the portal.
export function PortalNotice({ icon: Icon = Clock, title, children }) {
  return (
    <div className="cc cc-auth">
      <div className="cc-auth__inner">
        <div className="cc-auth__brand"><Lockup size={34} /></div>
        <div className="cc-card cc-auth__card">
          <Icon size={28} style={{ color: 'var(--action)' }} aria-hidden />
          <h1 className="cc-h2" style={{ marginTop: 12 }}>{title}</h1>
          <div className="cc-body">{children}</div>
          <button type="button" className="cc-btn cc-btn--ghost cc-btn--block" style={{ marginTop: 24 }}
            onClick={() => supabase.auth.signOut().then(() => window.location.assign('/'))}>
            Sign out
          </button>
        </div>
        <p className="cc-auth__foot"><Link to="/" className="cc-link">Back to cadetcadre.com</Link></p>
      </div>
      <AuthFooter />
    </div>
  );
}

// Blocks the portal while the user's school is not active (a new school waiting
// for Cadet Cadre approval, or a declined or suspended one). The database
// enforces the same rule: app.my_level() is 0 outside active schools.
export default function SchoolStatusGate({ children }) {
  const [school, setSchool] = useState(undefined);
  useEffect(() => {
    let live = true;
    getCurrentSchool().then(s => { if (live) setSchool(s); });
    return () => { live = false; };
  }, []);

  if (school === undefined) return null;
  if (!school || school.status === 'active') return children;

  if (school.status === 'pending') {
    return (
      <PortalNotice title="Your unit is under review">
        <p>
          Thanks for requesting <b>{school.name}</b>. Cadet Cadre is reviewing it now. Once it's approved,{' '}
          <b>{school.slug}.cadetcadre.com</b> goes live and you can set up your unit here.
        </p>
      </PortalNotice>
    );
  }
  if (school.status === 'declined') {
    return (
      <PortalNotice icon={XCircle} title="Request not approved">
        <p>The request for <b>{school.name}</b> wasn't approved. If you think this is a mistake, contact Cadet Cadre.</p>
      </PortalNotice>
    );
  }
  return (
    <PortalNotice icon={PauseCircle} title="Unit paused">
      <p><b>{school.name}</b> is paused on Cadet Cadre. Contact your instructors or Cadet Cadre for details.</p>
    </PortalNotice>
  );
}
