import React from 'react';
import StatusPage from '../platform/StatusPage';
import PageLoader from '../platform/Loading';
import { Sentry, sentryEnabled } from '../lib/monitoring';

// A tab left open across a deploy still runs the old bundle, whose lazy
// chunks no longer exist on the server. That isn't a bug in the page, so
// load the new version once instead of showing the crash screen.
const STALE_CHUNK = /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically|ChunkLoadError|Unable to preload CSS/i;
const RELOAD_KEY = 'cc_stale_reload';

function reloadOnceForNewDeploy() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* storage blocked: still try once */ }
  const url = new URL(window.location.href);
  url.searchParams.set('_r', Date.now());
  window.location.replace(url.toString());
  return true;
}

// React error boundaries have to be class components - there's no hook
// equivalent (getDerivedStateFromError/componentDidCatch aren't available
// as hooks). Without this, any render-time error anywhere in the tree blanks
// the whole page to white with nothing but a browser console error - this
// catches that and shows a real, brand-matched recovery screen instead.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, reloading: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, reloading: STALE_CHUNK.test(String(error?.message || error)) };
  }

  componentDidCatch(error, errorInfo) {
    if (this.state.reloading && reloadOnceForNewDeploy()) return;
    if (this.state.reloading) this.setState({ reloading: false });
    console.error('Uncaught render error:', error, errorInfo);
    if (sentryEnabled) {
      Sentry.withScope((scope) => {
        scope.setTag('boundary', this.props.name || 'app');
        scope.setContext('react', { componentStack: errorInfo?.componentStack });
        Sentry.captureException(error);
      });
    }
  }

  componentDidUpdate(prevProps) {
    // A section boundary (resetKey = the page path) clears its error when the
    // person navigates to another page from the sidebar.
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, reloading: false });
    }
  }

  render() {
    if (this.state.hasError && this.state.reloading) return <PageLoader />;
    if (this.state.hasError && this.props.inline) {
      // Inside the portal: keep the sidebar so the person can go elsewhere.
      return (
        <div className="cc" role="alert" style={{ padding: '3rem 1.5rem', maxWidth: 560, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>This page hit a problem</h2>
          <p style={{ opacity: 0.8, marginBottom: '1.25rem' }}>We've been told about it. Reload to try again, or pick another page from the menu.</p>
          <button type="button" className="cc-btn cc-btn--primary" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      );
    }
    if (this.state.hasError) {
      return (
        <StatusPage
          title="Something went wrong"
          actions={(
            <>
              <button type="button" className="cc-btn cc-btn--primary" onClick={() => window.location.reload()}>Reload page</button>
              <a href="/" className="cc-btn cc-btn--ghost">Go to home</a>
            </>
          )}
        >
          <p>An unexpected error stopped this page. Reloading usually fixes it. If it keeps happening, tell your unit's S6 what you were doing when it broke.</p>
        </StatusPage>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
