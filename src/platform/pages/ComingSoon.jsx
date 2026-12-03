import React from 'react';
import { Link } from 'react-router-dom';

// Placeholder for platform pages that are still being written.
export default function ComingSoon({ title }) {
  return (
    <section className="cc-band">
      <div className="cc-wrap">
        <p className="cc-eyebrow">Coming soon</p>
        <h1 className="cc-h2">{title}</h1>
        <p className="cc-lead">This page is on the way.</p>
        <p style={{ marginTop: 24 }}><Link to="/" className="cc-link">Back to home</Link></p>
      </div>
    </section>
  );
}
