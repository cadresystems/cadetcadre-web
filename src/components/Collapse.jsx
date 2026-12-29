// src/components/Collapse.jsx
//
// A section that opens and closes smoothly to its natural height, whatever is
// inside. CSS does it (.cc-collapse in src/index.css, a grid row going from
// 0fr to 1fr), so nothing is measured in JavaScript and it works in every
// browser we support. For <details> elements nothing is needed: index.css
// animates those itself.
//
// Closed content is taken out of the page once the close has finished, so it
// can't be tabbed to and doesn't cost anything.

import React, { useEffect, useState } from 'react';

const CLOSE_MS = 240; // a little over the CSS duration

export default function Collapse({ open, className = '', children }) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      // Two frames: the closed state has to paint once before it can open.
      let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => setExpanded(true)); });
      return () => cancelAnimationFrame(id);
    }
    setExpanded(false);
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);

  if (!mounted) return null;
  return (
    <div className={`cc-collapse ${className}`} data-open={expanded || undefined} inert={!open || undefined}>
      <div>{children}</div>
    </div>
  );
}
