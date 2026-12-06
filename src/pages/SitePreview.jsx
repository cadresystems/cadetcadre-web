// Draft preview of the school site, at /admin/site/preview/*.
// Shows the saved draft exactly as visitors would see it once published.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { loadDraftSite } from '../lib/schoolSite';
import { SiteView } from '../site/SchoolSite';
import PageLoader from '../platform/Loading';

const BASE = '/admin/site/preview';

export default function SitePreview() {
  const [state, setState] = useState({ site: null, error: null });

  useEffect(() => {
    let alive = true;
    loadDraftSite()
      .then(r => { if (alive) setState({ site: r.site, error: null }); })
      .catch(e => { if (alive) setState({ site: null, error: e.message || 'Could not load the draft.' }); });
    return () => { alive = false; };
  }, []);

  if (state.error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div>
          <p className="font-semibold mb-2">{state.error}</p>
          <Link to="/admin/site" className="text-blue-600 underline">Back to School Site</Link>
        </div>
      </div>
    );
  }
  if (!state.site) return <PageLoader />;

  return (
    <>
      <div className="ss-preview-bar" role="status">
        <Eye size={15} aria-hidden="true" />
        <span><strong>Draft preview.</strong> Visitors don’t see these changes until you publish.</span>
        <Link to="/admin/site">Back to editor</Link>
      </div>
      <SiteView site={state.site} base={BASE} />
    </>
  );
}
