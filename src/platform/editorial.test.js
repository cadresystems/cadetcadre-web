import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOCKUPS } from '../../sites/lib/mockups.js';
import { FEATURES } from './features';

// The mockups' HTML is shared with sites/, but their styles are copied into
// editorial.css: a class added there and not here would show unstyled.
describe('public page mockups', () => {
  const css = readFileSync('src/platform/editorial.css', 'utf8');
  it('have a style in editorial.css for every class they use', () => {
    const used = new Set(Object.values(MOCKUPS).flatMap(h => [...h.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(' '))));
    used.delete('end'); used.delete('mark');
    expect([...used].filter(c => !new RegExp(`\\.${c}(?![\\w-])`).test(css))).toEqual([]);
  });
  it('exist for every feature', () => {
    expect(FEATURES.filter(f => !MOCKUPS[f.mockup])).toEqual([]);
  });
});
