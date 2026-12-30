// Runs after `vite build`. Writes dist/features.html, dist/for-schools.html...
// for every public cadetcadre.com page: the same app as index.html, but with
// that page's own title and description. Cloudflare serves
// features.html at /features.
//
// The home page keeps the plain index.html, because that file also answers
// for the portal and every school's subdomain; its tags are set in the
// browser (src/platform/PlatformLayout.jsx).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PAGE_META } from '../src/platform/pageMeta.js';
import { pageHtml } from '../src/platform/pageHtml.js';

const index = readFileSync('dist/index.html', 'utf8');
const paths = Object.keys(PAGE_META).filter(p => p !== '/');
for (const path of paths) {
  mkdirSync(dirname(`dist${path}`), { recursive: true });
  writeFileSync(`dist${path}.html`, pageHtml(index, path));
}
console.log(`platform-html: ${paths.length} pages with their own search tags.`);
