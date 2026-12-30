// The light, editorial layout shared by cadresystems.org and clubcadre.com: a
// centred hero in a rounded panel with a fan of product cards, white and Field
// White bands, and an inset Command Navy footer. Each page brings its own copy,
// mockups and colours (the custom properties listed in THEME below).
//
// Motion: the card fan, the program strip and the hero orbs move by themselves,
// so they stop under prefers-reduced-motion and the first two have a pause
// button. Motion the visitor drives (dragging or pointing at the fan, the
// statement that fills in as you scroll) stays on for everyone. Cards and
// headings that rise in on scroll (revealScript) just show under it.

import { esc, mark } from './brand.js';
import { MOCKUPS, MOCKUP_CSS } from './mockups.js';
import { ICONS, ORBS } from './parts.js';

// THEME, set by each page on :root:
//   --pop                  accent for text, icons and selected states on white
//   --o1 --o2 --o3 --oo    hero orb colours and opacity
//   --glow                 light behind the large tile's picture
//   --art-1 --art-2        gradient lights in the steps panel
//   --giant-1 --giant-2    footer wordmark gradient, --giant-size its size
export const EDITORIAL_CSS = `
body{background:#fff;color:var(--ink)}
.wrap{max-width:1160px}
section{padding:128px 0}
.band{background:var(--white)}
.eyebrow{color:var(--accent-ink)}
.h2{font-size:clamp(36px,4.6vw,58px);font-weight:600;line-height:1.02;letter-spacing:-.01em;text-wrap:balance}
.sub{color:var(--ink-muted);max-width:52ch;text-wrap:pretty}
.head-c{text-align:center;margin-bottom:64px}
.head-c .sub{margin-inline:auto}
.head-c .eyebrow{margin-bottom:14px}
.btn--line{background:#fff;color:var(--ink);border-color:#CBD5E1}
.btn--line:hover{border-color:var(--pop)}

.topbar{background:rgba(255,255,255,.86);border-bottom-color:transparent}
.topbar .wrap{max-width:1320px}
.topbar .wordmark__name{color:var(--ink)}
.topbar .wordmark__name b,.topbar .lockup b{color:var(--pop)}
.nav a{color:#3B4B5E}
.nav a:hover{color:var(--ink)}
.nav .btn,.nav .btn:hover{color:#fff}
.nav .btn:hover{background:var(--navy)}
.menu-btn{color:var(--ink);border-color:#CBD5E1}
@media (min-width:821px){.nav{flex:1}.nav a:first-child{margin-left:auto}.nav .btn{margin-left:auto}.topbar .lockup{margin-right:-40px}}
@media (max-width:820px){.nav{background:#fff;border-color:#DFE5EC}.nav a{border-color:#E6EBF1}}

.hero{position:relative;isolation:isolate;overflow:hidden;overflow:clip;margin:0 20px;padding:72px 0 0;border-radius:28px;background:var(--white);text-align:center}
.proof{display:inline-flex;align-items:center;gap:14px;text-align:left;font-size:13.5px;line-height:1.35;color:var(--ink-muted)}
.proof b{display:block;color:var(--ink);font-weight:600}
.proof .stack{display:flex}
.proof .stack span{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--navy);border:2px solid var(--white)}
.proof .stack span+span{margin-left:-10px}
.hero h1{font-size:clamp(44px,7vw,92px);font-weight:600;line-height:.96;letter-spacing:-.015em;max-width:12.5em;margin:26px auto 0;text-wrap:balance}
.hero h1 .hl{color:var(--pop)}
.hero .sub{font-size:clamp(17px,1.5vw,19px);max-width:46ch;margin:24px auto 0}
.ctas{margin-top:32px;display:flex;flex-wrap:wrap;justify-content:center;gap:12px}

.fan{position:relative;height:440px;margin-top:52px;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.fan:active{cursor:grabbing}
.fan-card:focus-visible{border-radius:22px;outline:3px solid var(--ink);outline-offset:3px}
.fan-card{color:var(--ink);text-decoration:none;-webkit-user-drag:none;-webkit-touch-callout:none;position:absolute;left:50%;top:34px;width:300px;height:470px;margin-left:-150px;border-radius:22px;padding:18px;display:flex;flex-direction:column;overflow:hidden;text-align:left;will-change:transform;transform:translateX(calc(var(--i)*304px)) translateY(calc(var(--i)*var(--i)*26px)) rotate(calc(var(--i)*4.2deg))}
.fan-card .label{display:inline-flex;align-items:center;gap:7px;align-self:flex-start;background:#fff;color:var(--ink);border-radius:999px;padding:8px 13px;font-size:12.5px;font-weight:500;line-height:1;margin-bottom:26px}
.fan-card .label svg{width:12px;height:12px;color:var(--pop)}
.fan-card:hover .label{background:var(--ink);color:#fff}
.fan-card:hover .label svg{color:#fff}
.fan-card .ui{transition:transform .25s ease-out}
.fan-card:hover .ui{transform:translateY(-8px)}
.t-navy{background:#14283D}.t-blue{background:#1B6CA8}.t-steel{background:#BFD6EE}.t-mist{background:#DCE4EC}.t-brass{background:#E6D7AC}.t-green{background:#BFE3D4}.t-forest{background:#1E7A57}
.t-navy .ui--dark,.t-blue .ui--dark{box-shadow:0 0 0 1px rgba(255,255,255,.08),0 18px 40px -18px rgba(0,0,0,.6)}
.pause{position:absolute;right:18px;bottom:18px;z-index:2;width:40px;height:40px;border-radius:50%;border:1px solid #CBD5E1;background:#fff;color:var(--ink);display:none;place-items:center;cursor:pointer}
.js .pause{display:grid}
.pause svg{width:16px;height:16px}
.pause .i-play,.paused .pause .i-pause{display:none}
.paused .pause .i-play{display:block}

.programs{padding:52px 0 0;text-align:center}
.programs p{font:600 13px/1 Rajdhani,Inter,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--ink-muted)}
.strip{margin-top:28px;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.strip-in{display:flex;width:max-content;animation:strip 46s linear infinite}
.strip:hover .strip-in,.paused .strip-in{animation-play-state:paused}
@keyframes strip{to{transform:translateX(-50%)}}
.strip ul{list-style:none;margin:0;padding:0;display:flex}
.strip li{display:flex;align-items:center;gap:12px;padding:0 34px;font:600 23px/1 Rajdhani,Inter,sans-serif;color:#3B4B5E;white-space:nowrap}
.strip li svg{width:24px;height:24px}
@media (prefers-reduced-motion:reduce){.js .pause{display:none}.strip{-webkit-mask-image:none;mask-image:none}.strip-in{width:auto;justify-content:center}.strip ul{flex-wrap:wrap;justify-content:center;gap:18px 0;padding:0 24px}.strip ul[aria-hidden]{display:none}}

.say{padding:176px 0;text-align:center}
.say blockquote{margin:0 auto;max-width:21em;font:600 clamp(30px,3.9vw,50px)/1.14 Rajdhani,Inter,sans-serif;letter-spacing:-.005em;text-wrap:balance}
.say .by{margin-top:44px;display:flex;flex-direction:column;align-items:center;gap:12px;font-size:15px;font-weight:600}
.say .by>span:first-child{width:60px;height:60px;border-radius:50%;background:var(--navy);display:grid;place-items:center}
.say .by small{display:block;margin-top:4px;font-weight:400;font-size:14px;color:var(--ink-muted)}

.bento{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
.tile{position:relative;background:#fff;border-radius:22px;padding:32px;display:flex;flex-direction:column;justify-content:center;min-height:236px;overflow:hidden}
.tile h3{font-size:28px;font-weight:600;display:flex;align-items:center;gap:12px}
.tile h3 svg:not(.mark){width:26px;height:26px;color:var(--pop);flex:none}
.tile p{margin-top:10px;color:var(--ink-muted);max-width:44ch}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.tags span{border:1px solid #DFE5EC;border-radius:999px;padding:6px 12px;font-size:13px;line-height:1.2;color:var(--ink-muted)}
.tile .go{margin-top:18px;align-self:flex-start;font-weight:600;font-size:15px;color:var(--ink);text-underline-offset:4px;text-decoration-color:#9FB0C3}
.tile .go:hover{text-decoration-color:currentColor}
.tile--big{grid-row:span 2;background:var(--navy);color:#fff;justify-content:flex-end;min-height:560px;padding-top:0}
.tile--big .shot{flex:1;display:grid;place-items:center;padding:36px 0 30px}
.tile--big .shot .ui{width:min(100%,370px);transform:rotate(-3deg);background:#fff;color:var(--ink)}
.tile--big h3{font-size:36px}
.tile--big p{color:#C7D2DE}
.tile--big .tags span{border-color:rgba(255,255,255,.2);color:#DCE4EC}
.tile--big .go{color:#fff}
.tile--big::before{content:"";position:absolute;inset:0 0 auto;height:420px;background:radial-gradient(420px 320px at 60% 20%,var(--glow),transparent 70%)}
.tile--big>*{position:relative}

.head-s{display:flex;justify-content:space-between;align-items:flex-end;gap:40px;margin-bottom:52px}
.head-s .sub{max-width:34ch;margin:0;font-size:16px}
.work{display:grid;grid-template-columns:repeat(12,1fr);gap:56px 18px}
.work article{grid-column:span 7}
.work article:nth-child(4n+2),.work article:nth-child(4n+3){grid-column:span 5}
.frame{height:420px;border-radius:22px;display:grid;place-items:center;padding:28px;overflow:hidden}
.frame .ui{width:min(100%,380px)}
.frame--wide .ui{width:min(100%,460px)}
.cap{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-top:20px}
.cap .meta{font:600 12.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-muted)}
.cap h3{font-size:25px;font-weight:600;line-height:1.1;margin-top:9px;max-width:20em;text-wrap:balance}
.round{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid #CBD5E1;display:grid;place-items:center;color:var(--ink);text-decoration:none;transition:background .15s,color .15s}
.round:hover{background:var(--pop);border-color:var(--pop);color:#fff}
.round svg{width:16px;height:16px}

.why{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
.why .tile{justify-content:flex-start;min-height:0;padding:26px}
.why .icon{border-radius:50%;background:var(--white);color:var(--pop)}
.why h3{display:block;text-wrap:balance;font-size:21px;margin-top:22px}
.why p{font-size:15px;margin-top:8px}

.pilot{display:grid;grid-template-columns:1fr 1fr;gap:72px;align-items:center}
.pilot .ctas{justify-content:flex-start}
.pilot .art{border-radius:28px;min-height:460px;display:grid;place-items:center;padding:32px;background:radial-gradient(360px 300px at 85% 12%,var(--art-1),transparent 70%),radial-gradient(380px 320px at 8% 92%,var(--art-2),transparent 70%),var(--pop)}
.steps{width:min(100%,360px);background:#fff;border-radius:18px;padding:10px 24px;list-style:none;margin:0;box-shadow:0 30px 60px -28px rgba(13,27,42,.6)}
.steps li{display:flex;gap:16px;padding:17px 0;font-size:14.5px;line-height:1.45;color:var(--ink-muted)}
.steps li+li{border-top:1px solid #E6EBF1}
.steps b{display:block;color:var(--ink);font-weight:600}
.steps i{flex:none;font:700 22px/1 Rajdhani,Inter,sans-serif;color:var(--pop);width:20px}

.faq{display:grid;grid-template-columns:5fr 7fr;gap:72px;align-items:start}
.faq .ctas{justify-content:flex-start}
.tabs{display:none;background:#fff;border-radius:14px;padding:5px;margin-bottom:18px}
.js .tabs{display:flex}
.tabs button{flex:1;border:0;background:none;border-radius:9px;padding:12px 8px;font:500 14.5px/1.2 Inter,sans-serif;color:var(--ink-muted);cursor:pointer}
.tabs button:hover{color:var(--ink)}
.tabs [aria-selected=true]{background:var(--pop);color:#fff}
.tabs [aria-selected=true]:hover{color:#fff}
.faq details{background:#fff;border-radius:14px}
.faq details+details{margin-top:8px}
.faq summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:20px;padding:19px 22px;font-weight:500}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"";flex:none;width:13px;height:13px;background:linear-gradient(var(--ink-muted),var(--ink-muted)) center/13px 1.5px no-repeat,linear-gradient(var(--ink-muted),var(--ink-muted)) center/1.5px 13px no-repeat}
.faq details[open] summary::after{background-size:13px 1.5px,0 0}
.faq details p{padding:0 56px 22px 22px;color:var(--ink-muted);max-width:62ch}
.panel+.panel{margin-top:32px}
.js .panel+.panel{margin-top:0}
.panel>h3{font-size:22px;margin-bottom:12px}
.js .panel>h3{display:none}

.contact{display:grid;grid-template-columns:5fr 6fr;gap:72px;align-items:stretch}
.contact .art{position:relative;overflow:hidden;border-radius:28px;background:var(--navy);color:#fff;padding:32px;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;min-height:520px}
.contact .art>.mark{position:absolute;left:50%;top:-20px;width:118%;height:auto;transform:translateX(-50%)}
.contact .art a{position:relative;display:flex;gap:14px;align-items:center;padding:16px 18px;border-radius:14px;background:#fff;color:var(--ink);text-decoration:none}
.contact .art a:hover b{text-decoration:underline;text-underline-offset:3px}
.contact .art .icon{flex:none}
.contact .art small{display:block;color:var(--ink-muted);font-size:13.5px}
.contact .form{box-shadow:none;border:0;padding:0;margin-top:32px}
.contact .field input,.contact .field textarea{background:var(--white);border-color:#CBD5E1}

.foot{position:relative;isolation:isolate;overflow:hidden;overflow:clip;background:var(--navy);border:0;border-radius:28px 28px 0 0;margin:0 20px;padding:72px 0 0;color:#AFBCCB}
.foot .wrap{max-width:1240px}
.foot .cols{grid-template-columns:2fr 1fr 1fr 1.3fr;gap:40px}
.foot a{color:#AFBCCB}
.foot h2{color:#fff}
.foot .fine{margin-top:72px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 32px;font-size:13.5px}
.foot .fine span:last-child{max-width:80ch}
.giant{margin:36px 0 -.17em;text-align:center;white-space:nowrap;font:700 var(--giant-size)/.8 Rajdhani,Inter,sans-serif;letter-spacing:-.01em;text-transform:uppercase;user-select:none;-webkit-user-select:none;color:transparent;background:linear-gradient(180deg,var(--giant-1),var(--giant-2) 92%);-webkit-background-clip:text;background-clip:text}

@media (max-width:980px){
  .why{grid-template-columns:repeat(2,1fr)}
  .pilot,.faq,.contact{grid-template-columns:1fr;gap:48px}
  .contact .art{min-height:400px}
  .contact .art>.mark{width:80%}
  .foot .cols{grid-template-columns:1fr 1fr 1fr}
}
@media (max-width:760px){
  section{padding:88px 0}
  .say{padding:112px 0}
  .hero,.foot{margin-inline:10px;border-radius:22px}
  .foot{border-radius:22px 22px 0 0}
  .hero{padding-top:48px}
  .fan{height:390px;margin-top:36px}
  .fan-card{width:270px;margin-left:-135px;height:430px;padding:14px;transform:translateX(calc(var(--i)*276px)) translateY(calc(var(--i)*var(--i)*26px)) rotate(calc(var(--i)*4.2deg))}
  .bento{grid-template-columns:1fr}
  .tile{padding:26px;min-height:0}
  .tile--big{min-height:0;padding-top:0}
  .head-c{margin-bottom:44px}
  .head-s{display:block;margin-bottom:36px}
  .head-s .sub{margin-top:14px}
  .work{gap:44px 0}
  .work article:nth-child(n){grid-column:1/-1}
  .frame{height:auto;min-height:340px;padding:28px 20px}
  .foot .cols{grid-template-columns:1fr 1fr}
  .foot .cols>:last-child{grid-column:1/-1}
}
@media (max-width:480px){.why{grid-template-columns:1fr}.tabs button{font-size:13.5px;padding:11px 4px}.faq details p{padding-right:22px}}
/* Rise in on scroll: revealScript adds .rise to things still below the screen
   and .in when they arrive, so nothing is hidden without JavaScript. */
.rise{opacity:0;transform:translateY(32px)}
.rise.in{opacity:1;transform:translateY(0);transition:opacity .6s ease-out,transform .7s cubic-bezier(.2,.7,.2,1);transition-delay:var(--wait,0s)}
@media (prefers-reduced-motion:reduce){.rise{opacity:1;transform:none}}
@media print{.rise{opacity:1;transform:none}}
${MOCKUP_CSS}
`;

export const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';

// Hero: proof row, headline, buttons and the fan. Each card is a link to the
// page that explains it. cards = [mockup, tone, label, href].
export function hero({ proof, title, sub, ctas, cards }) {
  const mid = (cards.length - 1) >> 1;
  return `<section class="hero">${ORBS}<div class="wrap">
  <div class="proof">${proof}</div>
  <h1>${title}</h1>
  <p class="sub">${sub}</p>
  <div class="ctas">
    ${ctas}
  </div>
</div>
<div class="fan" role="group" aria-label="Features. Open one to see how it works.">
  ${cards.map(([m, tone, label, href], i) => `<a class="fan-card ${tone}" href="${esc(href)}" draggable="false" style="--i:${i - mid}"><span class="label">${label}${ARROW}</span><div aria-hidden="true">${MOCKUPS[m]}</div></a>`).join('\n  ')}
</div>
<button class="pause" type="button" aria-label="Pause the moving cards"><svg class="i-pause" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="3.4" height="12" rx="1"/><rect x="9.6" y="2" width="3.4" height="12" rx="1"/></svg><svg class="i-play" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11a.8.8 0 0 0 1.2.7l8.6-5.5a.8.8 0 0 0 0-1.4L5.2 1.8A.8.8 0 0 0 4 2.5z"/></svg></button>
</section>`;
}

// The slow strip of program names under the hero. items = [icon, name].
export function programStrip(title, items) {
  const list = items.map(([ic, t]) => `<li>${ICONS[ic]}${t}</li>`).join('');
  return `<section class="programs">
  <p>${title}</p>
  <div class="strip"><div class="strip-in"><ul>${list}</ul><ul aria-hidden="true">${list}</ul></div></div>
</section>`;
}

// The statement that fills in word by word on scroll.
export function statement({ id, text, lower, name, note }) {
  return `<section class="say" id="${id}"><div class="wrap">
  <blockquote>${text.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</blockquote>
  <div class="by"><span aria-hidden="true">${mark(lower, 32)}</span><span>${name}<small>${note}</small></span></div>
</div></section>`;
}

// FAQ: heading on the left, tabs and questions on the right.
// groups = [topic, [[question, answer], ...]].
export function faqSection({ sub, cta, groups }) {
  return `<section id="faq" class="band"><div class="wrap faq">
  <div><h2 class="h2">Frequently asked questions</h2>
    <p class="sub">${sub}</p>
    <div class="ctas">${cta}</div></div>
  <div>
    <div class="tabs" role="tablist" aria-label="Question topics">${groups.map(([t], i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="panel-${i}" aria-selected="${i === 0}">${t}</button>`).join('')}</div>
    ${groups.map(([t, qs], i) => `<div class="panel" id="panel-${i}" role="tabpanel" aria-labelledby="tab-${i}"><h3>${t}</h3>${qs.map(([q, a]) => `<details name="faq-${i}"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`).join('\n    ')}
  </div>
</div></section>`;
}

// Inset navy footer. columns = [title, [[href, label], ...]].
export function insetFooter({ lower, wordmark, blurb, columns, fine, giant }) {
  const col = ([title, items]) => `<div><h2>${title}</h2><ul>${items.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></div>`;
  return `<footer class="foot"><div class="wrap">
  <div class="cols">
    <div><span class="lockup">${mark(lower, 38)}<span class="wordmark"><span class="wordmark__name">${wordmark}</span></span></span>
      <p class="blurb">${blurb}</p></div>
    ${columns.map(col).join('\n    ')}
  </div>
  <div class="fine"><span>© ${new Date().getUTCFullYear()} Cadre Systems. All rights reserved.</span><span>${fine}</span></div>
</div><div class="giant" aria-hidden="true">${giant}</div></footer>`;
}

// The fan, the pause button, the statement and the FAQ tabs. Without
// JavaScript the fan is still laid out by CSS, the statement is plain text and
// all FAQ groups show under their own headings.
export function motionScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  var root=document.documentElement;root.classList.add('js');
  var still=window.matchMedia?matchMedia('(prefers-reduced-motion:reduce)'):{matches:false};
  var paused=false,pb=document.querySelector('.pause');
  if(pb)pb.addEventListener('click',function(){paused=root.classList.toggle('paused');pb.setAttribute('aria-label',paused?'Play the moving cards':'Pause the moving cards');kick()});

  // Card fan: cards sit on an arc and wrap around. pos = how far it has moved.
  var fan=document.querySelector('.fan'),cards=[].slice.call(document.querySelectorAll('.fan-card'));
  var pos=0,vel=0,lean=0,leanTo=0,drag=null,hover=false,seen=true,raf=0,last=0,goal=null,skip=false;
  function step(){return cards[0].offsetWidth+(innerWidth<=760?6:4)}
  function keyed(){var a=document.activeElement;return fan.contains(a)&&a.matches(':focus-visible')}
  function draw(){
    var w=step(),n=cards.length,all=n*w;
    cards.forEach(function(c,i){
      var x=(i-(n-1>>1))*w+pos+lean;x=((x+all/2)%all+all)%all-all/2;
      c.style.transform='translate('+x.toFixed(2)+'px,'+(x*x*0.00029).toFixed(2)+'px) rotate('+(x*0.0138).toFixed(3)+'deg)';
    });
  }
  function drifting(){return seen&&!still.matches&&!paused&&!hover&&!drag&&!keyed()}
  function tick(t){
    var dt=Math.min(48,t-last||16);last=t;raf=0;
    if(goal!==null){var g=goal-pos;pos+=still.matches?g:g*0.16;if(Math.abs(goal-pos)<0.5){pos=goal;goal=null}}
    else if(!drag&&Math.abs(vel)>0.02){pos+=vel*dt;vel*=Math.pow(0.95,dt/16)}
    else if(drifting())pos-=dt*0.022;
    lean+=(leanTo-lean)*0.1;
    draw();
    if(drag||goal!==null||Math.abs(vel)>0.02||Math.abs(leanTo-lean)>0.1||drifting())kick();
  }
  function kick(){if(!raf&&cards.length)raf=requestAnimationFrame(tick)}
  if(fan&&cards.length){
    // A press that moves more than 6px is a drag; anything shorter is a click
    // and opens the card. The pointer is captured only once it is a drag, so a
    // plain click still lands on the link. A press that stops a fast spin
    // doesn't open anything.
    fan.addEventListener('pointerdown',function(e){skip=Math.abs(vel)>0.3;if(e.button)return;drag={x:e.clientX,x0:e.clientX,t:e.timeStamp,on:false};vel=0;goal=null;kick()});
    fan.addEventListener('pointermove',function(e){
      if(drag){
        if(!drag.on){if(Math.abs(e.clientX-drag.x0)<=6)return;drag.on=skip=true;try{fan.setPointerCapture(e.pointerId)}catch(_){}}
        var d=e.clientX-drag.x,dt=Math.max(1,e.timeStamp-drag.t);pos+=d;vel=vel*0.6+(d/dt)*0.4;drag.x=e.clientX;drag.t=e.timeStamp;kick();
      }
      else if(e.pointerType==='mouse'){leanTo=-(e.clientX/innerWidth-0.5)*70;kick()}
    });
    var end=function(e){if(!drag)return;if(e.timeStamp-drag.t>80)vel=0;drag=null;kick()};
    fan.addEventListener('pointerup',end);fan.addEventListener('pointercancel',end);
    fan.addEventListener('click',function(e){if(skip&&e.detail)e.preventDefault();skip=false});
    fan.addEventListener('dragstart',function(e){e.preventDefault()});
    fan.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')hover=true});
    fan.addEventListener('pointerleave',function(){hover=false;leanTo=0;if(drag&&!drag.on)drag=null;kick()});
    fan.addEventListener('wheel',function(e){if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();goal=null;vel=0;pos-=e.deltaX;kick()},{passive:false});
    // Keyboard: Tab or the arrow keys move between cards, and the focused card
    // comes to the middle by the shortest way round.
    fan.addEventListener('keydown',function(e){
      var k=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,i=cards.indexOf(document.activeElement);if(!k||i<0)return;e.preventDefault();
      cards[(i+k+cards.length)%cards.length].focus();
    });
    fan.addEventListener('focusin',function(e){
      var i=cards.indexOf(e.target);if(i<0||!keyed())return;
      var all=cards.length*step(),d=-(i-(cards.length-1>>1))*step()-pos;
      goal=pos+((d+all/2)%all+all)%all-all/2;vel=0;kick();
    });
    fan.addEventListener('focusout',kick);
    addEventListener('resize',draw);
    if(still.addEventListener)still.addEventListener('change',kick);
    if('IntersectionObserver' in window)new IntersectionObserver(function(es){seen=es[0].isIntersecting;kick()}).observe(fan);
    draw();kick();
  }

  // The statement fills in word by word as it scrolls up the screen. Words
  // start at 0.5 so they can be read (3:1 on white) before their turn.
  var say=document.querySelector('.say blockquote'),words=say?[].slice.call(say.querySelectorAll('span')):[],busy=false;
  function fill(){
    busy=false;
    var r=say.getBoundingClientRect(),h=innerHeight,p=(h*0.88-r.top)/(h*0.43+r.height);
    words.forEach(function(w,i){w.style.opacity=Math.max(0.5,Math.min(1,(p*(words.length+5)-i)/5)).toFixed(2)});
  }
  if(words.length){var on=function(){if(!busy){busy=true;requestAnimationFrame(fill)}};addEventListener('scroll',on,{passive:true});addEventListener('resize',on);fill()}

  // FAQ tabs.
  var tabs=[].slice.call(document.querySelectorAll('.tabs button'));
  function pick(i,focus){tabs.forEach(function(t,j){var s=i===j;t.setAttribute('aria-selected',s);t.tabIndex=s?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!s});if(focus)tabs[i].focus()}
  tabs.forEach(function(t,i){
    t.addEventListener('click',function(){pick(i)});
    t.addEventListener('keydown',function(e){var n=tabs.length,k={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];if(k===undefined)return;e.preventDefault();pick(k,true)});
  });
  if(tabs.length)pick(0);
})();
</script>`;
}

// Headings, cards and grid items rise and fade in the first time they scroll
// onto the screen. Things already on screen at load are left alone. Items that
// arrive together follow each other by a beat. Both classes come off at the
// end so an element's own hover styles work again.
const RISE = '.head-c,.head-s,.bento>.tile,.work>article,.why>.tile,.pilot>div,.price>.tile,.faq>div,.contact>div,.programs>p,.say .by,.foot .cols>div,.feat .h2,.how>li,.whofor>.tile,.more>a';
export function revealScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  if(!('IntersectionObserver' in window)||!window.matchMedia||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  function done(el){el.classList.remove('rise','in');el.style.removeProperty('--wait')}
  function show(el,i){
    io.unobserve(el);el.style.setProperty('--wait',Math.min(i,4)*0.08+'s');el.classList.add('in');
    setTimeout(function(){done(el)},1200);
  }
  var io=new IntersectionObserver(function(es){
    es.filter(function(e){return e.isIntersecting||e.boundingClientRect.bottom<0}).forEach(function(e,i){show(e.target,i)});
  },{rootMargin:'0px 0px -8% 0px'});
  [].forEach.call(document.querySelectorAll('${RISE}'),function(el){
    if(el.getBoundingClientRect().top<innerHeight)return;
    el.classList.add('rise');io.observe(el);
  });
  // Tabbing into something that hasn't risen yet shows it at once.
  document.addEventListener('focusin',function(e){var el=e.target.closest('.rise');if(el){io.unobserve(el);done(el)}});
})();
</script>`;
}
