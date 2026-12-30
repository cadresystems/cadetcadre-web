import { useEffect } from 'react';

// The public sites (cadetcadre.com and every school's) are light; the portal's
// dark setting doesn't apply there.
export function useLightTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    const strip = () => { if (root.classList.contains('dark')) root.classList.remove('dark'); };
    strip();
    const obs = new MutationObserver(strip);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => { obs.disconnect(); if (hadDark) root.classList.add('dark'); };
  }, []);
}
