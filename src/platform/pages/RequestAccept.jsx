import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import PageHero from './PageHero';

// /request/accept?id=...&t=... : the "Set up your account" link in the email
// a school's instructor gets once CadetCadre approves their request. The
// Worker (/api/school-request, action 'accept') checks the link and hands back
// a one-time sign-in link, which lands on /admin/set-password to choose a
// password, then on to two-step setup and the school setup wizard.
export default function RequestAccept() {
  const [params] = useSearchParams();
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch('/api/school-request', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'accept', id: params.get('id'), token: params.get('t') }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.link) throw new Error(data.error || 'This link could not be opened. Try again.');
        if (live) window.location.replace(data.link);
      } catch (err) {
        if (live) setError(err.message);
      }
    })();
    return () => { live = false; };
  }, [params]);

  return (
    <>
      <PageHero eyebrow="Your school is approved" title={error ? 'This link didn\'t work' : 'Setting up your account'} />
      <section className="cc-band">
        <div className="cc-wrap cc-narrow">
          <div className="cc-card cc-reqform">
            {error ? (
              <>
                <p className="cc-body">{error}</p>
                <p style={{ marginTop: 20 }}><Link to="/contact" className="cc-link">Contact CadetCadre</Link></p>
              </>
            ) : (
              <p className="cc-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Loader2 className="animate-spin" size={18} /> One moment while we open your account…
              </p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
