// Terms and Privacy pages for cadresystems.org and clubcadre.com. Each site
// has its own text (sites/legal/*.js); CadetCadre's are in the app.
// Renders the same small Markdown subset as src/platform/pages/LegalPage.jsx:
// "## " headings, paragraphs (single line breaks kept), "- " and "1. " lists,
// pipe tables, **bold**, *italic* and [text](url) links. All text is escaped.

import { baseCss, esc, mark, page } from './brand.js';
import * as CLUB from '../legal/clubcadre.js';
import * as COMPANY from '../legal/cadresystems.js';

// Shown until a lawyer has reviewed the text. Set to false at launch.
export const SHOW_DRAFT_NOTICE = true;

export const LEGAL_DOCS = {
  clubcadre: { terms: CLUB.TERMS, privacy: CLUB.PRIVACY },
  cadresystems: { terms: COMPANY.TERMS, privacy: COMPANY.PRIVACY },
};

const SITE = {
  clubcadre: { name: 'ClubCadre', wordmark: 'Club<b>Cadre</b>', sub: 'A Cadre Systems product', lower: '#3FB68B', accent: '#3FB68B', accentInk: '#1E7A57', origin: 'https://clubcadre.com' },
  cadresystems: { name: 'Cadre Systems', wordmark: 'Cadre <b>Systems</b>', sub: null, lower: '#4A90D9', accent: '#4A90D9', accentInk: '#1B6CA8', origin: 'https://cadresystems.org' },
};

// Same-site links ("/privacy") keep the preview's ?site= so they stay on the
// right site; outside links open in a new tab.
function inline(text, link) {
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    out += esc(text.slice(last, m.index));
    if (m[1] !== undefined) out += `<strong>${esc(m[1])}</strong>`;
    else if (m[2] !== undefined) out += `<em>${esc(m[2])}</em>`;
    else if (m[4].startsWith('/')) out += `<a href="${esc(link(m[4]))}">${esc(m[3])}</a>`;
    else out += `<a href="${esc(m[4])}" target="_blank" rel="noopener noreferrer">${esc(m[3])}</a>`;
    last = re.lastIndex;
  }
  return out + esc(text.slice(last));
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function renderMarkdown(md, link = (p) => p) {
  return md.trim().split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n');
    const first = lines[0];
    if (first.startsWith('## ')) {
      const text = first.slice(3);
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return `<h2 id="${id}">${inline(text, link)}</h2>`;
    }
    if (first.startsWith('- ')) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2), link)}</li>`).join('')}</ul>`;
    if (/^\d+\. /.test(first)) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\. /, ''), link)}</li>`).join('')}</ol>`;
    if (first.startsWith('|')) {
      const [head, , ...rows] = lines;
      return `<div class="table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c, link)}</th>`).join('')}</tr></thead><tbody>${
        rows.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c, link)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    return `<p>${lines.map((l) => inline(l, link)).join('<br>')}</p>`;
  }).join('\n');
}

const CSS = `
header{border-bottom:1px solid var(--line)}
header .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;height:76px}
header .back{font:600 14px/1 Rajdhani,Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#C7D2DE;text-decoration:none}
header .back:hover{color:#fff}
.hero{padding:64px 0 40px;background:radial-gradient(800px 360px at 90% -40%,color-mix(in srgb,var(--accent) 26%,transparent),transparent 65%)}
.hero h1{font-size:clamp(38px,6vw,60px);margin-top:12px}
.hero .dates{margin-top:12px;color:var(--muted);font-size:15px}
.doc{background:var(--white);color:var(--ink);padding:48px 0 80px}
.doc article{max-width:780px;font-size:16px;line-height:1.7}
.doc article>*+*{margin-top:16px}
.doc h2{font-size:26px;margin-top:40px;color:var(--ink);scroll-margin-top:24px}
.doc ul,.doc ol{padding-left:22px}
.doc li+li{margin-top:6px}
.doc a{color:var(--accent-ink);text-underline-offset:3px}
.doc .notice{background:#FFF7E0;border:1px solid #F0D894;color:#6B5310;border-radius:12px;padding:12px 16px;font-size:15px}
.doc .table{overflow-x:auto;border:1px solid #DFE5EC;border-radius:12px}
.doc table{border-collapse:collapse;width:100%;font-size:14.5px;line-height:1.5}
.doc th,.doc td{text-align:left;vertical-align:top;padding:10px 14px;border-bottom:1px solid #DFE5EC}
.doc th{background:#EEF2F6;font-weight:600}
.doc tr:last-child td{border-bottom:0}
footer{border-top:1px solid var(--line);padding:22px 0;font-size:13px;color:var(--muted)}
footer .wrap{display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between}
footer a{color:var(--muted);text-decoration:none}
footer a:hover,footer a[aria-current]{color:#fff}
`;

// `which` is 'terms' or 'privacy'. `link` turns a site path into an href
// (the Worker adds ?site= on preview hosts).
export function legalPage(site, which, { nonce, noindex, link = (p) => p }) {
  const s = SITE[site];
  const doc = LEGAL_DOCS[site][which];
  const year = new Date().getUTCFullYear();
  const cur = (w) => (w === which ? ' aria-current="page"' : '');
  const body = `
<header><div class="wrap">
  <a class="lockup" href="${esc(link('/'))}">${mark(s.lower, 38)}<span class="wordmark"><span class="wordmark__name">${s.wordmark}</span>${s.sub ? `<span class="wordmark__sub">${esc(s.sub)}</span>` : ''}</span><span class="sr-only"> home</span></a>
  <a class="back" href="${esc(link('/'))}">← Home</a>
</div></header>
<main>
<section class="hero"><div class="wrap">
  <p class="eyebrow">Legal · ${esc(s.name)}</p>
  <h1>${esc(doc.title)}</h1>
  <p class="dates">Effective ${esc(doc.effective)}. Last updated ${esc(doc.updated)}.</p>
</div></section>
<section class="doc"><div class="wrap"><article>
  ${SHOW_DRAFT_NOTICE ? `<p class="notice">Draft: this text is still being reviewed and may change before ${esc(s.name === 'ClubCadre' ? 'ClubCadre launches' : 'it takes effect')}.</p>` : ''}
  ${renderMarkdown(doc.body, link)}
</article></div></section>
</main>
<footer><div class="wrap">
  <span>© ${year} Cadre Systems</span>
  <span><a href="${esc(link('/privacy'))}"${cur('privacy')}>Privacy</a> · <a href="${esc(link('/terms'))}"${cur('terms')}>Terms</a></span>
</div></footer>`;
  return page({
    title: `${doc.title} · ${s.name}`,
    description: `The ${s.name} ${doc.title}.`,
    canonical: `${s.origin}/${which}`,
    nonce, noindex,
    css: baseCss(s.accent, s.accentInk) + CSS,
    body,
  });
}
