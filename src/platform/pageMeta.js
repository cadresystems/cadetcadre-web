// Search title and description of every public cadetcadre.com page. Used by
// PlatformLayout (as you click around) and by scripts/platform-html.mjs, which
// writes the same words into each page's HTML at build time, so search engines
// see them without running JavaScript.
//
// A new public page: add it here, in App.jsx, and in public/sitemap.xml
// (pageMeta.test.js checks the sitemap). A feature page needs only features.js
// and the sitemap.

import { FEATURES, featurePath } from './features.js';

export const ORIGIN = 'https://cadetcadre.com';

export const PAGE_META = {
  '/': {
    title: 'CadetCadre | The command portal for JROTC programs',
    description: 'CadetCadre is the command portal for JROTC programs: roster, boards, calendar, logistics and teams in one place, from a single unit to a whole district.',
  },
  '/features': {
    title: 'JROTC roster, boards, uniforms and calendar | CadetCadre',
    description: 'What CadetCadre does for a JROTC unit: battalion roster, promotion boards, ribbons and awards, calendar, uniforms and supply, teams, and a public site for your unit.',
  },
  ...Object.fromEntries(FEATURES.map(f => [featurePath(f), { title: `${f.label} for JROTC units | CadetCadre`, description: f.lead }])),
  '/for-schools': {
    title: 'JROTC software for schools and instructors | CadetCadre',
    description: 'Run your JROTC unit from one portal instead of shared drives, group chats and spreadsheets. Tools for instructors, battalion staff, company command and cadets.',
  },
  '/for-districts': {
    title: 'JROTC software for school districts | CadetCadre',
    description: 'See enrollment, staffing and activity across every JROTC unit in your district in one view, without asking each school for a report.',
  },
  '/find': {
    title: 'Find a JROTC unit | CadetCadre',
    description: 'Find your school\'s JROTC unit on CadetCadre and open its public site.',
  },
  '/request': {
    title: 'Request your school | CadetCadre',
    description: 'JROTC instructors: request CadetCadre for your school. We confirm the request comes from your program, then open your unit.',
  },
  '/contact': {
    title: 'Contact | CadetCadre',
    description: 'Ask CadetCadre about bringing your JROTC unit on, district plans or pricing. We reply by email.',
  },
  '/privacy': {
    title: 'Privacy Policy | CadetCadre',
    description: 'How CadetCadre handles cadet, staff and school information.',
  },
  '/terms': {
    title: 'Terms of Service | CadetCadre',
    description: 'The terms for using CadetCadre.',
  },
};

// Tells search engines the site's name (and the two-word spelling people
// type), and who makes it.
export const SITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${ORIGIN}/#website`,
      name: 'CadetCadre',
      alternateName: ['Cadet Cadre', 'cadetcadre.com'],
      url: `${ORIGIN}/`,
      publisher: { '@id': 'https://cadresystems.org/#organization' },
    },
    {
      '@type': 'Organization',
      '@id': 'https://cadresystems.org/#organization',
      name: 'Cadre Systems',
      url: 'https://cadresystems.org/',
      brand: [
        { '@type': 'Brand', name: 'CadetCadre', url: `${ORIGIN}/` },
        { '@type': 'Brand', name: 'ClubCadre', url: 'https://clubcadre.com/' },
      ],
    },
  ],
};
