import React from 'react';
import StatusPage from '../platform/StatusPage';

// React error boundaries have to be class components - there's no hook
// equivalent (getDerivedStateFromError/componentDidCatch aren't available
// as hooks). Without this, any render-time error anywhere in the tree blanks
// the whole page to white with nothing but a browser console error - this
// catches that and shows a real, brand-matched recovery screen instead.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught render error:', error, errorInfo);
  }

  render() {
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
