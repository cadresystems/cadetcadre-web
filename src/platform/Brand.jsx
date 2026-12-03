import React from 'react';
import { BRAND } from './brand';

// The Cadet Cadre mark: two stacked chevrons, command-blue over brass.
// From the brand kit (cadet-cadre-mark.svg); never redraw or recolor it.
export function Mark({ size = 32, reversed = false, title }) {
  const top = reversed ? '#FFFFFF' : '#1B6CA8';
  const bottom = reversed ? '#FFFFFF' : '#C9A84C';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true} aria-label={title}>
      <polyline points="10,36 32,14 54,36" stroke={top} strokeOpacity={reversed ? 0.95 : 1} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="10,50 32,28 54,50" stroke={bottom} strokeOpacity={reversed ? 0.65 : 1} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Horizontal lockup for navy grounds: mark + live wordmark (from brand.js).
export function Lockup({ size = 30 }) {
  return (
    <span className="cc-lockup">
      <Mark size={size} />
      <span className="cc-wordmark">{BRAND.wordmark[0]} <span>{BRAND.wordmark[1]}</span></span>
    </span>
  );
}
