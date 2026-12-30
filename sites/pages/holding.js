// The holding page each domain shows until its full site is switched on
// (see sites/README.md). One screen: the lockup, a short line, a link to
// CadetCadre, which is live now.

import { searchTags } from '../lib/search.js';
import { baseCss, esc, mark, page } from '../lib/brand.js';

const SITES = {
  cadresystems: {
    title: 'Cadre Systems',
    description: 'Cadre Systems is the company behind CadetCadre, software that runs JROTC programs. ClubCadre, for every club at your school, is coming in 2027.',
    canonical: 'https://cadresystems.org/',
    accent: '#4A90D9', accentInk: '#1B6CA8',
    lower: '#4A90D9',
    wordmark: 'Cadre <b>Systems</b>',
    sub: null,
    eyebrow: 'Software for student organizations',
    headline: 'The company behind <span class="hl">CadetCadre</span>.',
    line: 'We build the software schools use to run their student programs, starting with JROTC. ClubCadre, for every club and honor society at your school, follows in 2027.',
    primary: { href: 'https://cadetcadre.com', label: 'Visit CadetCadre' },
    secondary: null,
    footer: 'Cadre Systems',
  },
  clubcadre: {
    title: 'ClubCadre · Coming 2027',
    description: 'ClubCadre brings members, events, attendance and service hours for every club at your school into one place. Coming 2027 from Cadre Systems.',
    canonical: 'https://clubcadre.com/',
    accent: '#3FB68B', accentInk: '#1E7A57',
    lower: '#3FB68B',
    wordmark: 'Club<b>Cadre</b>',
    sub: 'A Cadre Systems product',
    eyebrow: 'Coming 2027',
    headline: 'Run your <span class="hl">club</span>.',
    line: 'Members, events, attendance and service hours for every club, team and honor society at your school, in one place. We are building it now.',
    primary: { href: 'https://cadetcadre.com', label: 'See CadetCadre for JROTC' },
    secondary: null,
    footer: 'Cadre Systems',
  },
};

const CSS = `
body{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;overflow-x:hidden}
.bg{position:fixed;inset:0;z-index:-1;background:
  radial-gradient(900px 520px at 85% -10%,rgba(27,108,168,.32),transparent 60%),
  radial-gradient(700px 480px at -10% 110%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 60%),
  var(--navy)}
.bg::after{content:"";position:absolute;inset:0;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:56px 56px;mask-image:radial-gradient(ellipse at center,#000 20%,transparent 75%);-webkit-mask-image:radial-gradient(ellipse at center,#000 20%,transparent 75%);opacity:.55}
.ghost{position:fixed;right:-120px;bottom:-140px;z-index:-1;opacity:.06;width:560px;height:560px}
header{padding:28px 0}
main{flex:1;display:flex;align-items:center;padding:24px 0 64px}
.hero{max-width:720px}
.hero .eyebrow{display:inline-flex;align-items:center;gap:10px;margin-bottom:22px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 0 var(--accent);animation:pulse 2.4s infinite}
@keyframes pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 60%,transparent)}70%{box-shadow:0 0 0 12px transparent}100%{box-shadow:0 0 0 0 transparent}}
h1{font-size:clamp(44px,8vw,84px);text-transform:none;letter-spacing:0}
h1 .hl{color:var(--accent)}
.line{margin-top:22px;font-size:clamp(17px,2.2vw,20px);color:#C7D2DE;max-width:600px}
.ctas{margin-top:36px;display:flex;flex-wrap:wrap;gap:12px}
footer{border-top:1px solid var(--line);padding:22px 0;font-size:13px;color:var(--muted)}
footer .wrap{display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between}
footer a{color:var(--muted);text-decoration:none}
footer a:hover{color:#fff}
/* The hidden start state lives only in the keyframes, so with animations off
   (reduced motion) the text simply shows. */
.rise{animation:rise .7s cubic-bezier(.2,.7,.2,1) both}
.rise:nth-child(2){animation-delay:.08s}.rise:nth-child(3){animation-delay:.16s}.rise:nth-child(4){animation-delay:.24s}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
`;

export function holdingPage(site, { nonce, noindex, link = (p) => p }) {
  const s = SITES[site];
  const year = new Date().getUTCFullYear();
  const body = `
<div class="bg" aria-hidden="true"></div>
${mark(s.lower, 560).replace('class="mark"', 'class="ghost"')}
<header><div class="wrap">
  <span class="lockup">${mark(s.lower, 44)}<span class="wordmark"><span class="wordmark__name">${s.wordmark}</span>${s.sub ? `<span class="wordmark__sub">${esc(s.sub)}</span>` : ''}</span></span>
</div></header>
<main><div class="wrap"><div class="hero">
  <p class="eyebrow rise"><span class="dot" aria-hidden="true"></span>${esc(s.eyebrow)}</p>
  <h1 class="rise">${s.headline}</h1>
  <p class="line rise">${esc(s.line)}</p>
  <div class="ctas rise">
    <a class="btn btn--primary" href="${s.primary.href}">${esc(s.primary.label)} <span class="arrow" aria-hidden="true">→</span></a>
  </div>
</div></div></main>
<footer><div class="wrap">
  <span>© ${year} ${esc(s.footer)}</span>
  <span><a href="${link('/privacy')}">Privacy</a> · <a href="${link('/terms')}">Terms</a></span>
</div></footer>`;
  return page({
    title: s.title, description: s.description, canonical: s.canonical, ...searchTags(site), nonce, noindex,
    css: baseCss(s.accent, s.accentInk) + CSS, body,
  });
}
