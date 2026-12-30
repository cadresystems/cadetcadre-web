// The page a card in the hero fan opens (/features/<slug>): what the feature
// is, how it works, who does what, and three more features to look at. Both
// sites use it; the copy is in sites/features/*.js.

import { MOCKUPS } from './mockups.js';
import { ARROW } from './editorial.js';

// Site path of a feature's page.
export const featurePath = (f) => `/features/${f.slug}`;

export const FEATURE_CSS = `
.feat-hero{position:relative;isolation:isolate;overflow:hidden;overflow:clip;margin:0 20px;padding:56px 0 72px;border-radius:28px;background:var(--white)}
.feat-hero .wrap{display:grid;grid-template-columns:1.1fr 1fr;gap:64px;align-items:center}
.back{display:inline-flex;align-items:center;gap:8px;padding:6px 0;font-size:14.5px;font-weight:500;color:var(--ink-muted);text-decoration:none}
.back:hover{color:var(--ink);text-decoration:underline;text-underline-offset:4px}
.kicker{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:28px;font-weight:600;font-size:15px;color:var(--pop)}
.kicker span{border:1px solid #CBD5E1;border-radius:999px;padding:5px 11px;font-size:12.5px;font-weight:500;line-height:1.2;color:var(--ink-muted);background:#fff}
.feat-hero h1{font-size:clamp(40px,5vw,66px);font-weight:600;line-height:1;letter-spacing:-.012em;margin-top:14px;text-wrap:balance}
.feat-hero .sub{font-size:clamp(17px,1.4vw,19px);margin-top:20px}
.feat-hero .ctas{justify-content:flex-start}
.feat-hero .frame{height:auto;min-height:440px}
.how{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:40px}
.how li{border-top:2px solid var(--pop);padding-top:22px}
.how i{font:700 22px/1 Rajdhani,Inter,sans-serif;color:var(--pop)}
.how h3{font-size:25px;font-weight:600;margin-top:12px;text-wrap:balance}
.how p{margin-top:10px;color:var(--ink-muted)}
.feat .h2{margin-bottom:48px}
.whofor{display:grid;grid-template-columns:7fr 5fr;gap:18px;align-items:stretch}
.whofor .tile{justify-content:flex-start;min-height:0}
.whofor h2{font-size:30px;font-weight:600}
.whofor dl{margin:14px 0 0}
.whofor dl div{padding:18px 0;border-top:1px solid #E6EBF1}
.whofor dl div:first-child{border-top:0}
.whofor dt{font-weight:600}
.whofor dd{margin:4px 0 0;color:var(--ink-muted)}
.whofor .dark{background:var(--navy);color:#fff}
.whofor ul{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:18px}
.whofor li{display:flex;gap:12px;color:#DCE4EC}
.whofor li svg{flex:none;width:20px;height:20px;margin-top:3px;color:var(--accent)}
.more{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.more a{display:block;text-decoration:none;color:var(--ink)}
.more .frame{height:320px;place-items:start center;padding-top:32px;transition:transform .2s ease}
.more a:hover .frame{transform:translateY(-4px)}
.more a>b{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:16px;font:600 22px/1.15 Rajdhani,Inter,sans-serif}
.more a>b svg{flex:none;width:18px;height:18px;color:var(--ink-muted)}
.more a:hover>b{text-decoration:underline;text-underline-offset:4px}
@media (max-width:900px){
  .feat-hero .wrap{grid-template-columns:1fr;gap:44px}
  .feat-hero .frame{min-height:0;padding:32px 20px}
  .how{grid-template-columns:1fr;gap:32px}
  .whofor{grid-template-columns:1fr}
  .more{grid-template-columns:1fr;gap:32px}
}
@media (max-width:760px){.feat-hero{margin-inline:10px;border-radius:22px;padding:28px 0 40px}.feat .h2{margin-bottom:36px}.more .frame{height:260px;min-height:0}}
`;

const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// The next three features after this one, wrapping around.
const others = (all, f) => [1, 2, 3].map((n) => all[(all.indexOf(f) + n) % all.length]);

// ctas: the buttons' HTML. status: a short note such as "Coming 2027".
export function featureMain({ feature: f, all, link, ctas, status }) {
  return `<main>
<section class="feat-hero"><div class="wrap">
  <div>
    <a class="back" href="${link('/')}"><span aria-hidden="true">←</span> Home</a>
    <p class="kicker">${f.label}<span>${status}</span></p>
    <h1>${f.title}</h1>
    <p class="sub">${f.lead}</p>
    <div class="ctas">${ctas}</div>
  </div>
  <div class="frame ${f.tone}" aria-hidden="true">${MOCKUPS[f.mockup]}</div>
</div></section>

<section class="feat"><div class="wrap">
  <h2 class="h2">How it works</h2>
  <ol class="how">
    ${f.steps.map(([t, d], i) => `<li><i aria-hidden="true">${i + 1}</i><h3>${t}</h3><p>${d}</p></li>`).join('\n    ')}
  </ol>
</div></section>

<section class="band"><div class="wrap whofor">
  <div class="tile"><h2>What each person gets</h2>
    <dl>${f.who.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></div>
  <div class="tile dark"><h2>Good to know</h2>
    <ul>${f.facts.map((t) => `<li>${TICK}<span>${t}</span></li>`).join('')}</ul></div>
</div></section>

<section class="feat"><div class="wrap">
  <h2 class="h2">See more features</h2>
  <div class="more">
    ${others(all, f).map((o) => `<a href="${link(featurePath(o))}"><div class="frame ${o.tone}" aria-hidden="true">${MOCKUPS[o.mockup]}</div><b>${o.label}${ARROW}</b></a>`).join('\n    ')}
  </div>
</div></section>
</main>`;
}
