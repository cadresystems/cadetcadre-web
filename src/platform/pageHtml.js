// Puts one public page's search tags into the built index.html
// (scripts/platform-html.mjs).
//
// Never a canonical link: a school subdomain serves these files too (its own
// /contact page gets contact.html), and would be telling Google to list
// cadetcadre.com's page instead. The browser adds it (hooks/usePageMeta.js).
import { PAGE_META } from './pageMeta.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function pageHtml(html, path) {
  const { title, description } = PAGE_META[path];
  // Every tag must be found: a changed index.html fails the build, not search.
  const swap = (re, to) => {
    if (!re.test(html)) throw new Error(`platform-html: index.html has no match for ${re}`);
    html = html.replace(re, () => to);
  };
  swap(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  swap(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}" />`);
  for (const [attr, key] of [['property', 'og'], ['name', 'twitter']]) {
    swap(new RegExp(`<meta ${attr}="${key}:title"[^>]*>`), `<meta ${attr}="${key}:title" content="${esc(title)}" />`);
    swap(new RegExp(`<meta ${attr}="${key}:description"[^>]*>`), `<meta ${attr}="${key}:description" content="${esc(description)}" />`);
  }
  return html;
}
