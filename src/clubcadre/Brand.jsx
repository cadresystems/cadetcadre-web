// The ClubCadre mark and lockup: the Cadre Systems two-chevron mark with the
// lower chevron in Club Green (CadetCadre's is brass). Colours from the brand
// kit, as in sites/lib/brand.js.

import React from 'react';
import { CLUB_BRAND } from './product';

export function ClubMark({ size = 32, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true} aria-label={title}>
      <polyline points="10,36 32,14 54,36" stroke="#1B6CA8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="10,50 32,28 54,50" stroke={CLUB_BRAND.green} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClubWordmark({ className = '', style }) {
  return (
    <span className={`cc-wordmark cc-wordmark--club ${className}`} style={style}>
      {CLUB_BRAND.wordmark[0]}<span>{CLUB_BRAND.wordmark[1]}</span>
    </span>
  );
}

export function ClubLockup({ size = 30, wordSize }) {
  return (
    <span className="cc-lockup" style={wordSize ? { gap: Math.round(wordSize / 2) } : undefined}>
      <ClubMark size={size} />
      <ClubWordmark style={wordSize ? { fontSize: wordSize, lineHeight: `${wordSize}px` } : undefined} />
    </span>
  );
}
