import React from 'react';
import { Link } from 'react-router-dom';
import HeroGlow from '../HeroGlow';
import { Frame } from '../Editorial';

// The rounded panel at the top of every inner public page. With a mockup it
// puts the picture on the right; without one it is short and centred, for
// pages that go straight to a form or a document.
export default function PageHero({ eyebrow, title, children, mockup, tone, ctas, back }) {
  return (
    <section className={`feat-hero${mockup ? '' : ' feat-hero--plain'}`}>
      <HeroGlow />
      <div className="wrap">
        <div>
          {back && <Link className="back" to={back.to}><span aria-hidden="true">←</span> {back.label}</Link>}
          {mockup && eyebrow && <p className="kicker">{eyebrow}</p>}
          <h1>{title}</h1>
          {children && <p className="sub">{children}</p>}
          {ctas && <div className="ctas">{ctas}</div>}
        </div>
        {mockup && <Frame mockup={mockup} tone={tone} />}
      </div>
    </section>
  );
}
