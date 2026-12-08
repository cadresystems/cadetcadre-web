import { describe, it, expect } from 'vitest';
import { contrastRatio, AA_TEXT, AA_LARGE } from './contrast';

// Surfaces (src/index.css @theme)
const NAVY = '#0D1B2A';        // Command Navy: sidebar, mobile bar, navy panels
const DARK_PAGE = '#080F18';   // slate-950
const DARK_CARD = '#0F1C2B';   // slate-900
const DARK_RAISED = '#1A2E42'; // slate-800 (inputs, raised cards)
const WHITE = '#FFFFFF';
const LIGHT_PAGE = '#F4F6F9';  // slate-50
const LIGHT_PANEL = '#E9ECF2'; // slate-100

const MUTED_DARK = '#8296AD';  // slate-400, the dark-theme muted text
const MUTED_LIGHT = '#5A6B80'; // slate-500, the light-theme muted text

describe('color contrast (WCAG AA)', () => {
  it('rounds the known ratio for muted text on navy', () => {
    expect(contrastRatio(MUTED_DARK, NAVY)).toBeCloseTo(5.73, 1);
  });

  it.each([
    ['muted on navy', MUTED_DARK, NAVY],
    ['muted on dark page', MUTED_DARK, DARK_PAGE],
    ['muted on dark card', MUTED_DARK, DARK_CARD],
    ['muted on dark input', MUTED_DARK, DARK_RAISED],
    ['muted on white', MUTED_LIGHT, WHITE],
    ['muted on light page', MUTED_LIGHT, LIGHT_PAGE],
    ['muted on light panel', MUTED_LIGHT, LIGHT_PANEL],
    ['sidebar link #B4C0CF on navy', '#B4C0CF', NAVY],
    ['brass ink on white (light theme brass text)', '#8A6D1F', WHITE],
    ['command blue text on white', '#1B6CA8', WHITE],
    ['brass on navy', '#C9A84C', NAVY],
  ])('%s passes 4.5:1', (_, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([
    ['focus ring on white', '#4A90D9', WHITE],
    ['focus ring on light page', '#4A90D9', LIGHT_PAGE],
    ['focus ring on dark page', '#4A90D9', DARK_PAGE],
    ['navy focus ring on navy', '#6AA5E3', NAVY],
  ])('%s passes 3:1', (_, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it('documents the pairs the CSS remaps away from', () => {
    // These fail, which is why src/index.css swaps them.
    expect(contrastRatio('#5A6B80', DARK_CARD)).toBeLessThan(AA_TEXT);
    expect(contrastRatio('#46566A', DARK_CARD)).toBeLessThan(AA_TEXT);
    expect(contrastRatio(MUTED_DARK, WHITE)).toBeLessThan(AA_TEXT);
  });
});
