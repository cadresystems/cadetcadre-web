import React from 'react';

// Navy title band used at the top of the inner platform pages.
export default function PageHero({ eyebrow, title, children }) {
  return (
    <section className="cc-band--navy">
      <div className="cc-wrap cc-pagehero">
        {eyebrow && <p className="cc-eyebrow">{eyebrow}</p>}
        <h1 className="cc-h1 cc-h1--page">{title}</h1>
        {children && <p className="cc-lead">{children}</p>}
      </div>
    </section>
  );
}
