// What search engines read on cadresystems.org and clubcadre.com: the sitemap,
// and the site name with the other spellings people type.

const ORG_ID = 'https://cadresystems.org/#organization';
const ORG = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'Cadre Systems',
  url: 'https://cadresystems.org/',
  brand: [
    { '@type': 'Brand', name: 'CadetCadre', url: 'https://cadetcadre.com/' },
    { '@type': 'Brand', name: 'ClubCadre', url: 'https://clubcadre.com/' },
  ],
};
const SITES = {
  cadresystems: { name: 'Cadre Systems', alternateName: ['CadreSystems', 'cadresystems.org'], url: 'https://cadresystems.org/' },
  clubcadre: { name: 'ClubCadre', alternateName: ['Club Cadre', 'clubcadre.com'], url: 'https://clubcadre.com/' },
};

// Extra options for page() in brand.js.
export function searchTags(site) {
  const s = SITES[site];
  return {
    siteName: s.name,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'WebSite', '@id': `${s.url}#website`, ...s, publisher: { '@id': ORG_ID } }, ORG],
    },
  };
}

// `extra`: paths beyond the ones every version of the site has.
export const sitemap = (origin, extra = []) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...extra, '/privacy', '/terms'].map(p => `  <url><loc>${origin}${p}</loc></url>`).join('\n')}
</urlset>
`;
