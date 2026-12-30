import { useEffect } from 'react';
import { inClubCadre } from '../clubcadre/product';
import { getSite } from '../lib/site';

const SITE_NAME = 'CadetCadre';
const BASE_URL = 'https://cadetcadre.com';

const setMetaTag = (selector, attr, value) => {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    // selector is either name="x" or property="x" - pull the attr/value back out
    const [, key, val] = selector.match(/\[(\w+)="([^"]+)"\]/);
    el.setAttribute(key, val);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
};

/**
 * Sets document.title, meta description, canonical link, and OG/Twitter tags
 * for the current route. These only apply after JS runs, so crawlers that read
 * just the raw HTML won't see them. The public cadetcadre.com pages also get
 * theirs at build time (src/platform/pageMeta.js).
 *
 * @param {string} title - Page-specific title, shown as "{title} | CadetCadre"
 * @param {string} description - Page-specific meta description
 * @param {string} path - Route path (e.g. "/about") for the canonical URL
 * @param {boolean} fullTitle - Use `title` as is, without the site name
 */
export function usePageMeta({ title, description, path, fullTitle: asIs = false }) {
  useEffect(() => {
    // The ClubCadre portal (/club, app.clubcadre.com) shares these pages.
    const siteName = inClubCadre() ? 'ClubCadre' : SITE_NAME;
    const fullTitle = asIs && title ? title : title ? `${title} | ${siteName}` : siteName;
    document.title = fullTitle;

    if (description) {
      setMetaTag('meta[name="description"]', 'content', description);
      setMetaTag('meta[property="og:description"]', 'content', description);
      setMetaTag('meta[name="twitter:description"]', 'content', description);
    }

    setMetaTag('meta[property="og:title"]', 'content', fullTitle);
    setMetaTag('meta[name="twitter:title"]', 'content', fullTitle);

    if (path) {
      // A school's page belongs to the school's own address.
      const { mode, realDomain } = getSite();
      const url = `${mode === 'school' && realDomain ? window.location.origin : BASE_URL}${path}`;
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', url);
      setMetaTag('meta[property="og:url"]', 'content', url);
      setMetaTag('meta[name="twitter:url"]', 'content', url);
    }
  }, [title, description, path, asIs]);
}
