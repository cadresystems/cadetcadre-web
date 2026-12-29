import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Clock, XCircle, PauseCircle, Wrench } from 'lucide-react';
import { fetchSetupStatus, SETUP_OPEN_PATHS } from '../lib/setup';
import { getCurrentSchool } from '../lib/db';
import { getVisit } from '../lib/visit';
import { supabase } from '../lib/supabase';
import { Lockup } from './Brand';
import AuthFooter from './AuthFooter';
import './platform.css';

// Full-page notice in the CadetCadre style, shown instead of the portal.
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
// for CadetCadre approval, or a declined or suspended one). The database
// enforces the same rule: app.my_level() is 0 outside active schools.
export default function SchoolStatusGate({ children }) {
  const [school, setSchool] = useState(undefined);
  useEffect(() => {
    let live = true;
    getCurrentSchool().then(s => { if (live) setSchool(s); });
    return () => { live = false; };
  }, []);

  if (school === undefined) return null;
  if (!school) return children;
  if (school.status === 'active') {
    // Setting the school up is for its own people, not a visitor from the district.
    if (getVisit()) return children;
    if (!school.setup_completed_at) return <SetupGate school={school}>{children}</SetupGate>;
    return school.setup_reviewed_at ? children : <ReviewGate>{children}</ReviewGate>;
  }

  if (school.status === 'pending') {
    return (
      <PortalNotice title="Your unit is under review">
        <p>
          Thanks for requesting <b>{school.name}</b>. CadetCadre is reviewing it now. Once it's approved,{' '}
          <b>{school.slug}.cadetcadre.com</b> goes live and you can set up your unit here.
        </p>
      </PortalNotice>
    );
  }
  if (school.status === 'declined') {
    return (
      <PortalNotice icon={XCircle} title="Request not approved">
        <p>The request for <b>{school.name}</b> wasn't approved. If you think this is a mistake, contact CadetCadre.</p>
      </PortalNotice>
    );
  }
  return (
    <PortalNotice icon={PauseCircle} title="Unit paused">
      <p><b>{school.name}</b> is paused on CadetCadre. Contact your instructors or CadetCadre for details.</p>
    </PortalNotice>
  );
}

// CadetCadre set the school up for it: the instructors (and school admins)
// land on the setup page once to look it over; everyone else goes on.
function ReviewGate({ children }) {
  const location = useLocation();
  const [status, setStatus] = useState(undefined);
  useEffect(() => {
    let live = true;
    fetchSetupStatus().then(s => { if (live) setStatus(s); }).catch(() => { if (live) setStatus(null); });
    return () => { live = false; };
  }, []);
  if (SETUP_OPEN_PATHS.includes(location.pathname)) return children;
  if (status === undefined) return null;
  if (status?.can_setup && status.by_cadetcadre) return <Navigate to="/admin/setup" replace />;
  return children;
}

// A new school's portal stays closed until its setup wizard is finished. The
// people who run setup (instructors, school admins) go to /admin/setup; anyone
// else who already has an account sees a notice.
function SetupGate({ school, children }) {
  const location = useLocation();
  const [status, setStatus] = useState(undefined);
  useEffect(() => {
    let live = true;
    fetchSetupStatus().then(s => { if (live) setStatus(s); }).catch(() => { if (live) setStatus(null); });
    return () => { live = false; };
  }, []);

  if (SETUP_OPEN_PATHS.includes(location.pathname)) return children;
  if (status === undefined) return null;
  if (!status || status.complete) return children;
  if (status.can_setup) return <Navigate to="/admin/setup" replace />;
  return (
    <PortalNotice icon={Wrench} title="Your school is getting set up">
      <p>
        <b>{school.name}</b>'s instructors are still setting up CadetCadre. The portal opens as soon as they finish.
      </p>
    </PortalNotice>
  );
}
