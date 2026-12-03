import React from 'react';
import { Mark } from './Brand';
import './platform.css';

// Full-page loading screen: the Cadet Cadre mark, gently pulsing, on navy.
// Matches the #boot screen in index.html so there is no jump between them.
export default function PageLoader() {
  return (
    <div className="cc cc-loading" role="status" aria-label="Loading">
      <span className="cc-loading__mark"><Mark size={48} /></span>
    </div>
  );
}
