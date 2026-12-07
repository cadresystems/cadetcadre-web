// cadresystems.org full site: the company page. Hidden behind
// CADRESYSTEMS_SITE=full (see sites/README.md).

import { baseCss, mark, page } from '../lib/brand.js';
import { FULL_CSS, ICONS, ORBS, footer, form, parallaxScript, scripts, topbar } from '../lib/parts.js';

const CSS = `
.hero{position:relative;padding:120px 0 110px;overflow:hidden;--o1:#1B6CA8;--o2:#4A90D9;--o3:#2E7CC4;--oo:.3}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:
  radial-gradient(900px 520px at 90% -20%,rgba(27,108,168,.38),transparent 60%),
  radial-gradient(700px 420px at -10% 120%,rgba(74,144,217,.16),transparent 60%)}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:56px 56px;animation:grid-pan 24s linear infinite;mask-image:linear-gradient(180deg,#000,transparent 85%);-webkit-mask-image:linear-gradient(180deg,#000,transparent 85%);opacity:.5}
@keyframes grid-pan{to{background-position:56px 56px}}
@media (prefers-reduced-motion:reduce){.hero::after{animation:none}}
.hero .eyebrow{margin-bottom:20px}
.hero h1{font-size:clamp(46px,7.4vw,86px);max-width:880px}
.hero h1 .hl{color:var(--steel)}
.hero .sub{font-size:clamp(17px,2vw,20px);max-width:620px;margin-top:24px}
.ctas{margin-top:36px;display:flex;flex-wrap:wrap;gap:12px}
.stats{margin-top:72px;display:flex;flex-wrap:wrap;gap:12px 44px;color:var(--muted);font-size:14px}
.stats b{display:block;font:700 28px/1.1 Rajdhani,Inter,sans-serif;color:#fff;letter-spacing:.02em}
.product{position:relative;border-radius:18px;padding:34px;overflow:hidden;color:#fff;background:var(--navy);border:1px solid rgba(13,27,42,.1);display:flex;flex-direction:column;min-height:420px}
.product::before{content:"";position:absolute;right:-80px;top:-80px;width:280px;height:280px;border-radius:50%;background:radial-gradient(circle,var(--p) 0%,transparent 70%);opacity:.28}
.product .top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.product .wordmark__name{font-size:26px}
.product .wordmark__name b{color:var(--p)}
.tag{font:700 11.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.18em;text-transform:uppercase;padding:7px 10px;border-radius:999px;border:1px solid currentColor;color:var(--p);white-space:nowrap}
.product h3{font-size:30px;margin:28px 0 10px}
.product p{color:#C7D2DE}
.product ul{list-style:none;padding:0;margin:20px 0 28px;display:grid;gap:9px;color:#DCE4EC;font-size:15px}
.product li{display:flex;gap:10px;align-items:flex-start}
.product li::before{content:"";flex:none;width:7px;height:7px;margin-top:9px;border-radius:2px;background:var(--p);transform:rotate(45deg)}
.product .btn{margin-top:auto;align-self:flex-start}
.p-cadet{--p:#C9A84C}
.p-club{--p:#3FB68B}
.about{display:grid;grid-template-columns:1.1fr 1fr;gap:64px;align-items:start}
@media (max-width:900px){.about{grid-template-columns:1fr;gap:40px}}
.about .lead{font-size:20px;line-height:1.55;color:#DCE4EC}
.about .lead+.lead{margin-top:18px;font-size:17px;color:#AFBCCB}
.values{display:grid;gap:14px}
.value{display:flex;gap:16px;padding:20px;border:1px solid var(--line);border-radius:var(--radius);background:rgba(255,255,255,.03)}
.value .icon{background:rgba(74,144,217,.14);color:var(--steel);flex:none}
.value h3{font-size:20px;margin:2px 0 4px}
.value p{color:#AFBCCB;font-size:15px}
.contact{display:grid;grid-template-columns:1fr 1.1fr;gap:56px;align-items:start}
@media (max-width:900px){.contact{grid-template-columns:1fr;gap:32px}}
.contact .ways{margin-top:28px;display:grid;gap:12px}
.contact .ways a{display:flex;gap:14px;align-items:center;padding:16px 18px;border:1px solid #DFE5EC;background:#fff;border-radius:12px;text-decoration:none;color:var(--ink)}
.contact .ways a:hover{border-color:var(--blue)}
.contact .ways small{display:block;color:var(--ink-muted);font-size:13.5px}
`;

export function cadreSystemsPage({ nonce, noindex, turnstileKey }) {
  const wordmark = 'Cadre <b>Systems</b>';
  const body = `
<div id="top"></div>
${topbar({ lower: '#4A90D9', wordmark, links: [['#products', 'Products'], ['#about', 'About'], ['#contact', 'Contact']], cta: { href: 'https://cadetcadre.com', label: 'CadetCadre' } })}
<main>
<section class="hero">${ORBS}<div class="wrap">
  <p class="eyebrow">Cadre Systems</p>
  <h1>Software that runs <span class="hl">student organizations</span>.</h1>
  <p class="sub">We build the tools schools use to run JROTC units, clubs and honor societies, so students can lead and the adults in charge always know what is happening.</p>
  <div class="ctas">
    <a class="btn btn--primary" href="#products">Our products <span class="arrow" aria-hidden="true">→</span></a>
    <a class="btn btn--ghost" href="#contact">Talk to us</a>
  </div>
  <div class="stats">
    <span><b>2</b>products</span>
    <span><b>JROTC</b>first, live now</span>
    <span><b>2027</b>every club at your school</span>
  </div>
</div></section>

<section id="products" class="light"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Products</p><h2 class="h2">One company, one platform, every program.</h2>
  <p class="sub">Each product is built for the way its program actually runs. A school can use one, or run both together.</p></div>
  <div class="grid grid-2">
    <article class="product p-cadet">
      <div class="top"><span class="lockup">${mark('#C9A84C', 40)}<span class="wordmark"><span class="wordmark__name">Cadet<b>Cadre</b></span></span></span><span class="tag">Live now</span></div>
      <h3>For JROTC programs</h3>
      <p>The command center for a JROTC unit: cadets, staff and instructors in one place, with a public site for the unit.</p>
      <ul><li>Roster, chain of command and staff sections</li><li>Events, attendance and service hours</li><li>Uniform, inspections and awards tracking</li><li>A public page for every school, like yourschool.cadetcadre.com</li></ul>
      <a class="btn btn--primary" href="https://cadetcadre.com">Visit cadetcadre.com <span class="arrow" aria-hidden="true">→</span></a>
    </article>
    <article class="product p-club">
      <div class="top"><span class="lockup">${mark('#3FB68B', 40)}<span class="wordmark"><span class="wordmark__name">Club<b>Cadre</b></span></span></span><span class="tag">Coming 2027</span></div>
      <h3>For every club at your school</h3>
      <p>Members, events, attendance and service hours for every club, team and honor society, with one view for the activities office.</p>
      <ul><li>Member rosters with officer roles</li><li>Event check-in and attendance</li><li>Service hours with advisor approval</li><li>Each club's data kept to that club</li></ul>
      <a class="btn btn--ghost" href="https://clubcadre.com">Visit clubcadre.com <span class="arrow" aria-hidden="true">→</span></a>
    </article>
  </div>
</div></section>

<section id="about"><div class="wrap about">
  <div>
    <p class="eyebrow">About us</p>
    <h2 class="h2" style="margin:14px 0 24px">Built by the people who use it.</h2>
    <p class="lead">Cadre Systems started inside a high school JROTC unit, built by cadets who ran their program on group chats and spreadsheets and knew there had to be a better way.</p>
    <p class="lead">Today we build software for any school program that students lead: first JROTC with CadetCadre, then every club and honor society with ClubCadre.</p>
  </div>
  <div class="values">
    <div class="value"><span class="icon">${ICONS.shield}</span><div><h3>Student data stays the school's</h3><p>No ads, no selling data. Schools own their records and can export them at any time.</p></div></div>
    <div class="value"><span class="icon">${ICONS.layers}</span><div><h3>Works beside what you have</h3><p>We fit next to the systems schools already use instead of replacing them.</p></div></div>
    <div class="value"><span class="icon">${ICONS.users}</span><div><h3>Students lead, adults approve</h3><p>Roles and permissions follow how a program really runs, from new members to the people in charge.</p></div></div>
  </div>
</div></section>

<section id="contact" class="light"><div class="wrap contact">
  <div>
    <p class="eyebrow">Contact</p>
    <h2 class="h2" style="margin:14px 0 0">Talk to Cadre Systems.</h2>
    <p class="sub">Questions about our products, a partnership or a press request? Send us a note and we will get back to you.</p>
    <div class="ways">
      <a href="https://cadetcadre.com/contact"><span class="icon">${ICONS.school}</span><span><b>A JROTC program?</b><small>Talk to the CadetCadre team at cadetcadre.com</small></span></a>
      <a href="https://clubcadre.com"><span class="icon">${ICONS.users}</span><span><b>Interested in clubs?</b><small>Get ClubCadre updates at clubcadre.com</small></span></a>
    </div>
  </div>
  ${form({
    kind: 'company',
    turnstileKey,
    fields: `<div class="row"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required maxlength="120"></div>
    <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required maxlength="254"></div></div>
    <div class="field"><label for="f-org">Organization <span class="opt">(optional)</span></label><input id="f-org" name="school" autocomplete="organization" maxlength="160"></div>
    <div class="field"><label for="f-msg">Message</label><textarea id="f-msg" name="message" required maxlength="5000"></textarea></div>`,
    button: 'Send message',
    doneTitle: 'Message sent',
    doneText: 'Thanks for reaching out. We will reply by email.',
  })}
</div></section>
</main>
${footer({
    lower: '#4A90D9', wordmark,
    blurb: 'Software that runs student organizations. Home of CadetCadre, built for JROTC. ClubCadre, for every club, is coming in 2027.',
    columns: [
      ['Products', [['https://cadetcadre.com', 'CadetCadre'], ['https://clubcadre.com', 'ClubCadre']]],
      ['Company', [['#about', 'About'], ['#contact', 'Contact'], ['https://cadetcadre.com/privacy', 'Privacy'], ['https://cadetcadre.com/terms', 'Terms']]],
    ],
  })}
${scripts({ nonce, turnstileKey })}
${parallaxScript(nonce)}`;
  return page({
    title: 'Cadre Systems · Software that runs student organizations',
    description: 'Cadre Systems builds software for school programs that students lead: CadetCadre for JROTC, and ClubCadre for every club, coming 2027.',
    canonical: 'https://cadresystems.org/',
    nonce, noindex,
    css: baseCss('#4A90D9', '#1B6CA8') + FULL_CSS + CSS,
    body,
  });
}

