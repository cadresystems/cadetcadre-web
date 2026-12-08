import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'
import './fonts.css'
import './index.css'
import { liveSiteRedirectUrl } from './lib/site'
import { installModalFocus } from './lib/a11y'
import { initMonitoring } from './lib/monitoring'
import { hasConsent } from './lib/analytics'

// Every modal gets focus trapping, Escape-to-close and focus restore.
installModalFocus()

// The workers.dev test address forwards to cadetcadre.com.
const liveUrl = liveSiteRedirectUrl()
if (liveUrl) window.location.replace(liveUrl)

// Sentry error tracking always (when VITE_SENTRY_DSN is set); PostHog only
// after the cookie notice was accepted. See docs/MONITORING.md.
if (!liveUrl) initMonitoring({ hasConsent: hasConsent() })

// After a new Vercel deploy, lazy-loaded chunk hashes change. If a visitor has
// the old SPA in their browser tab and clicks a link, React tries to import a
// chunk URL that no longer exists → 404. One reload fetches the new index.html
// and the correct chunk hashes.
// Key the flag on the chunk URL extracted from the error message (includes the
// content hash) so each unique chunk gets its own attempt counter — a new deploy
// produces new hashes and therefore new keys, allowing reloads to fire again.
// NOTE: event.payload is the Error object (not {id}), so we parse the URL from
// the message: "Failed to fetch dynamically imported module: https://...hash.js"
window.addEventListener('vite:preloadError', (event) => {
  const msg = event?.payload?.message || '';
  const urlMatch = msg.match(/https?:\/\/\S+/);
  const chunkUrl = urlMatch ? urlMatch[0] : msg;
  const key = `vpr_${chunkUrl.slice(-40)}`;
  const attempt = parseInt(sessionStorage.getItem(key) || '0', 10);
  if (attempt >= 2) return; // stop after 2 attempts per chunk
  sessionStorage.setItem(key, String(attempt + 1));
  if (attempt === 0) {
    window.location.reload();
  } else {
    // Second attempt: navigate with a cache-buster so Vercel serves fresh HTML
    const url = new URL(window.location.href);
    url.searchParams.set('_r', Date.now());
    window.location.replace(url.toString());
  }
});

if (!liveUrl) ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary name="app">
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
)