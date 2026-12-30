// /llms.txt on cadresystems.org and clubcadre.com: a short plain-text guide to
// the site for AI assistants (format: llmstxt.org). The feature lines come from
// the same lists as the pages, so they can't drift apart. cadetcadre.com's copy
// is public/llms.txt. Say only what the pages say, and never list prices.

import { featurePath } from './feature.js';

const INTRO = {
  cadresystems: `# Cadre Systems

> Cadre Systems makes software that schools use to run the programs students lead. It has two products: CadetCadre, for JROTC units, which is live now, and ClubCadre, for every other club, team and honor society, which opens in 2027. This is the company's site.

- Cadre Systems started inside a high school JROTC unit, with cadets building for cadets.
- Its products sit beside the official systems a school already reports in. They do not replace them.
- Schools own their records and can export them. There are no ads, and student data is never sold.
- Cadre Systems is independent. It is not affiliated with or endorsed by the U.S. military or any school district.

## Products

- [CadetCadre](https://cadetcadre.com/): Roster, promotion boards, attendance, awards, uniforms, calendar and a public site for a JROTC unit, with a view for districts. Live now.
- [ClubCadre](https://clubcadre.com/): Members, events, attendance and service hours for school clubs. Coming 2027; early access is open.
`,
  clubcadre: `# ClubCadre

> ClubCadre brings members, events, attendance and service hours for every club, team and honor society at a school into one place. It opens in 2027, and schools can join the early-access list now. ClubCadre is a Cadre Systems product.

- It is for any group students run: honor societies, student government, service clubs, academic teams, arts and cultural clubs.
- Students lead and advisors approve: new members and service hours wait for an advisor.
- It runs in the browser on a phone or a computer. There is nothing to install.
- Pricing has not been announced. It will be one yearly price, and founding schools get a free pilot semester.
- There are no ads, and student data is never sold.
- ClubCadre is independent. It is not affiliated with or endorsed by any national club organization.
- JROTC programs have their own product, [CadetCadre](https://cadetcadre.com/), which is live now.
`,
};

const PAGES = {
  cadresystems: (o) => [
    `- [Home](${o}/): What Cadre Systems makes, common questions and the contact form`,
    `- [Request a JROTC unit](https://cadetcadre.com/request): How a school starts with CadetCadre`,
  ],
  clubcadre: (o) => [
    `- [Home](${o}/): What ClubCadre does, common questions and the early-access form`,
    `- [Cadre Systems](https://cadresystems.org/): The company that makes ClubCadre`,
  ],
};

// `features`: the site's list from features/*.js, empty on the holding page.
export function llmsTxt(site, origin, features = []) {
  const status = (f) => (site === 'clubcadre' ? '' : f.product === 'club' ? ' (ClubCadre, coming 2027)' : ' (CadetCadre)');
  return [
    INTRO[site],
    ...(features.length ? ['## Features', '', ...features.map((f) => `- [${f.label}](${origin}${featurePath(f)}): ${f.lead}${status(f)}`), ''] : []),
    '## Pages', '',
    ...PAGES[site](origin),
    `- [Privacy Policy](${origin}/privacy)`,
    `- [Terms](${origin}/terms)`,
    '',
  ].join('\n');
}
