import React from 'react';
import HeroGlow from '../HeroGlow';

// Navy title band (with the moving glow) used at the top of the inner platform pages.
export default function PageHero({ eyebrow, title, children }) {
  return (
    <section className="cc-band--navy cc-hero-band">
      <HeroGlow />
      <div className="cc-wrap cc-pagehero">
        {eyebrow && <p className="cc-eyebrow">{eyebrow}</p>}
        <h1 className="cc-h1 cc-h1--page">{title}</h1>
        {children && <p className="cc-lead">{children}</p>}
      </div>
    </section>
  );
}
