// Cloudflare Turnstile bot check (replaces reCAPTCHA).
//
//   const captchaRef = useRef(null);
//   <Turnstile ref={captchaRef} />
//   const captchaToken = await captchaRef.current?.getToken();  // undefined when off
//   supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
//   captchaRef.current?.reset();  // tokens are single-use
//
// Renders nothing unless VITE_TURNSTILE_SITE_KEY is set. Supabase Auth checks
// the token once Turnstile is turned on in the Supabase dashboard (Auth →
// Attack Protection → Enable CAPTCHA protection, provider Turnstile).
// Usually invisible; it only shows a box when Cloudflare wants an interaction.

import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const turnstileEnabled = !!SITE_KEY;

let scriptPromise = null;
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_URL;
      s.async = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = () => { scriptPromise = null; reject(new Error('Could not load the bot check.')); };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

const Turnstile = forwardRef(function Turnstile({ theme = 'dark', className = '' }, ref) {
  const box = useRef(null);
  const widgetId = useRef(null);
  const token = useRef(null);
  const waiters = useRef([]);

  useEffect(() => {
    if (!SITE_KEY) return undefined;
    let cancelled = false;
    loadScript().then((ts) => {
      if (cancelled || !box.current) return;
      widgetId.current = ts.render(box.current, {
        sitekey: SITE_KEY,
        theme,
        appearance: 'interaction-only',
        callback: (t) => {
          token.current = t;
          waiters.current.splice(0).forEach((w) => w(t));
        },
        'expired-callback': () => { token.current = null; },
        'error-callback': () => { token.current = null; },
      });
    }).catch((err) => console.warn(err.message));
    return () => {
      cancelled = true;
      if (widgetId.current != null && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [theme]);

  useImperativeHandle(ref, () => ({
    // Resolves to a token (waits up to 15 s for the check to finish), or
    // undefined when Turnstile is off.
    getToken() {
      if (!SITE_KEY) return Promise.resolve(undefined);
      if (token.current) return Promise.resolve(token.current);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The bot check did not finish. Please try again.')), 15000);
        waiters.current.push((t) => { clearTimeout(timer); resolve(t); });
      });
    },
    reset() {
      token.current = null;
      if (widgetId.current != null && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }), []);

  if (!SITE_KEY) return null;
  return <div ref={box} className={className} />;
});

export default Turnstile;
