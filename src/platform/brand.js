// Every user-facing brand word on the public site comes from here, so a
// rename is a change to this one file (plus index.html, the web manifest and
// the logo files, which the browser reads before any of this runs).
//
// Cadre Systems is the company. CadetCadre is the JROTC product on this site;
// ClubCadre, for every other club at a school, follows in 2027.

export const BRAND = {
  // Shown in page titles and running copy.
  name: 'CadetCadre',
  // The logo wordmark: [first word, second word (brass)].
  wordmark: ['Cadet', 'Cadre'],
  company: 'Cadre Systems',
  companyUrl: 'https://cadresystems.org',
  domain: 'cadetcadre.com',
};

// The sister product, mentioned on this site until it has its own.
export const SISTER = {
  name: 'ClubCadre',
  pitch: 'for every club and honor society at your school',
  when: '2027',
  domain: 'clubcadre.com',
};

export const siteAddress = (slug = 'yourschool') => `${slug}.${BRAND.domain}`;
