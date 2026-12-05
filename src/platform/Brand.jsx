import React from 'react';
import { BRAND } from './brand';

// The CadetCadre mark: two stacked chevrons, command-blue over brass.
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

// The logo wordmark, one word: CADETCADRE with CADRE in brass (from brand.js).
export function Wordmark({ className = '', style }) {
  return (
    <span className={`cc-wordmark ${className}`} style={style}>{BRAND.wordmark[0]}<span>{BRAND.wordmark[1]}</span></span>
  );
}

// Horizontal lockup for navy grounds: mark + live wordmark.
export function Lockup({ size = 30, wordSize }) {
  return (
    <span className="cc-lockup" style={wordSize ? { gap: Math.round(wordSize / 2) } : undefined}>
      <Mark size={size} />
      <Wordmark style={wordSize ? { fontSize: wordSize, lineHeight: `${wordSize}px` } : undefined} />
    </span>
  );
}
