import React from 'react';

// Moving background for the navy hero bands, the same look as
// cadresystems.org and clubcadre.com: soft colour blobs float on their own
// behind the content while the glow and grid underneath stay still.
// Styles: .cc-hero-band / .cc-glow in platform.css (off for reduced motion).
export default function HeroGlow() {
  return (
    <div className="cc-glow" aria-hidden="true">
      <span className="o1" /><span className="o2" /><span className="o3" />
    </div>
  );
}
