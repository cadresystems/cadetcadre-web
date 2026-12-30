import React from 'react';

// Moving background for the hero panels, the same as cadresystems.org and
// clubcadre.com: soft colour blobs that float on their own behind the content.
// Styles: .orbs in editorial.css (still under reduced motion).
export default function HeroGlow() {
  return (
    <div className="orbs" aria-hidden="true">
      <span className="o1" /><span className="o2" /><span className="o3" />
    </div>
  );
}
