// Runs after `vite build`. Fails if any built CSS still points at a relative
// url(./files/...), which means a font (or other file) wasn't bundled: the
// browser would get index.html back and log "Failed to decode downloaded
// font". See src/fonts.css for why this happened once.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSecrets } from './find-secrets.mjs';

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

// Everything in dist/ is public. Fail if a private key made it in, whatever
// the variable was called (every VITE_ variable is copied into the build).
const leaks = [];
const walk = (d) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const path = join(d, e.name);
    if (e.isDirectory()) walk(path);
    else if (/\.(js|css|html|json|map|txt|webmanifest)$/.test(e.name)) {
      for (const what of findSecrets(readFileSync(path, 'utf8'))) leaks.push(`${path}: ${what}`);
    }
  }
};
walk('dist');
if (leaks.length) {
  console.error(`The build contains private keys that anyone could read:\n  ${leaks.join('\n  ')}`);
  console.error('Remove the value from the VITE_ variable, then replace the key at its provider. See docs/SECURITY.md.');
  process.exit(1);
}
console.log('check-build: no private keys in the build.');
