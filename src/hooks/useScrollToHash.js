import { useEffect } from 'react';

// Opens a link like /privacy#5-service-providers-we-use at that section. Pages
// load after the URL does, so the browser's own jump finds nothing; this waits
// for the section to appear, up to 3 seconds. It stops clear of the sticky
// header (scroll-margin-top in index.css).
export function useScrollToHash({ pathname, hash }) {
  useEffect(() => {
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* not a section name */ }
    if (!id) return undefined;
    const giveUpAt = Date.now() + 3000;
    let timer;
    const tryScroll = () => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView();
      else if (Date.now() < giveUpAt) timer = setTimeout(tryScroll, 50);
    };
    timer = setTimeout(tryScroll, 0);
    return () => clearTimeout(timer);
  }, [pathname, hash]);
}
