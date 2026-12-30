import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ORIGIN, PAGE_META } from './pageMeta';
import { pageHtml } from './pageHtml';

const index = readFileSync('index.html', 'utf8');

describe('public page search tags', () => {
  it('lists exactly the sitemap\'s pages', () => {
    const urls = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)/g)].map(m => m[1]);
    expect(urls.sort()).toEqual(Object.keys(PAGE_META).map(p => ORIGIN + p).sort());
  });
  it('gives every page its own title and description', () => {
    const all = Object.values(PAGE_META);
    expect(new Set(all.map(m => m.title)).size).toBe(all.length);
    expect(new Set(all.map(m => m.description)).size).toBe(all.length);
  });
  it('writes the page\'s own title into the HTML, and no canonical (school subdomains share these files)', () => {
    const html = pageHtml(index, '/features');
    expect(html).toContain(`<title>${PAGE_META['/features'].title}</title>`);
    expect(html).toContain(`content="${PAGE_META['/features'].description}"`);
    expect(html).not.toMatch(/<link rel="canonical"/);
  });
});
