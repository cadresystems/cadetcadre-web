// src/lib/contrast.js
//
// WCAG 2.x contrast ratio between two hex colors, used by contrast.test.js to
// keep the text/background pairs in src/index.css above the AA minimums.
// AA: 4.5:1 for body text, 3:1 for large text (24px, or 18.66px bold) and
// for non-text UI such as focus rings and icon buttons.

export const AA_TEXT = 4.5;
export const AA_LARGE = 3;

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
