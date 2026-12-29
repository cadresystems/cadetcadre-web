// "Resend confirmation email" for accounts that signed up but never got (or
// lost) the link. Used on the sign-up "Check your email" screen and on the log
// in page after an email_not_confirmed error. Supabase sends nothing for an
// address with no pending sign-up, and we show the same message either way.

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import Turnstile from '../components/Turnstile';
import { authRedirectUrl } from '../lib/site';

const COOLDOWN_SECONDS = 60;

export default function ResendConfirmation({ email, style }) {
  const captchaRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | sending | sent | error message
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    const address = (email || '').trim();
    if (!address) return;
    setState('sending');
    try {
      const captchaToken = await captchaRef.current?.getToken();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: address,
        options: { emailRedirectTo: authRedirectUrl('/admin'), captchaToken },
      });
      if (error && (error.code === 'over_email_send_rate_limit' || error.status === 429)) {
        setState('Too many emails were sent. Wait a few minutes and try again.');
      } else {
        setState('sent');
        setWait(COOLDOWN_SECONDS);
      }
    } catch {
      setState('Could not send the email. Try again in a minute.');
    } finally {
      captchaRef.current?.reset();
    }
  };

  const busy = state === 'sending' || wait > 0;

  return (
    <div style={style}>
      <p className="cc-body" style={{ marginBottom: 8 }}>Didn't get it? Check your spam folder, or send it again.</p>
      <Turnstile ref={captchaRef} className="flex justify-center" />
      <button type="button" onClick={resend} disabled={busy} className="cc-btn cc-btn--ghost cc-btn--block">
        {state === 'sending'
          ? <Loader2 className="animate-spin" size={16} />
          : <><RefreshCw size={16} aria-hidden /> {wait > 0 ? <span className="tabular-nums">Resend email ({wait}s)</span> : 'Resend email'}</>}
      </button>
      {state === 'sent' && (
        <p className="cc-body" role="status" style={{ marginTop: 8 }}>
          If that address has an unconfirmed account, a new link is on its way to <b>{email.trim()}</b>.
        </p>
      )}
      {state !== 'idle' && state !== 'sending' && state !== 'sent' && (
        <div className="cc-alert" role="alert" style={{ marginTop: 8 }}>{state}</div>
      )}
    </div>
  );
}
