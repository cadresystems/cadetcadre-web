// Runs after `vite build`. Fails if any built CSS still points at a relative
// url(./files/...), which means a font (or other file) wasn't bundled: the
// browser would get index.html back and log "Failed to decode downloaded
// font". See src/fonts.css for why this happened once.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist/assets';
const bad = [];
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.css')) continue;
  const css = readFileSync(join(dir, name), 'utf8');
  for (const m of css.matchAll(/url\(\s*['"]?(\.\/files\/[^'")]+)/g)) bad.push(`${name}: ${m[1]}`);
}
if (bad.length) {
  console.error(`Built CSS references ${bad.length} file(s) that were not bundled:\n  ${bad.slice(0, 10).join('\n  ')}`);
  console.error('Import Fontsource CSS from src/fonts.css, not from a file that starts with @import "tailwindcss".');
  process.exit(1);
}
console.log('check-build: all CSS url() references are bundled.');
