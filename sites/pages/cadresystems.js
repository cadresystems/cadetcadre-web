// cadresystems.org full site: the company page. Shown when
// CADRESYSTEMS_SITE=full (see sites/README.md).
//
// Layout: light and editorial. A centred hero in a rounded panel with a fan of
// product cards, then white and Field White bands, and an inset Command Navy
// footer. Everything specific to this look lives in this file so clubcadre.com,
// which shares lib/parts.js, is not affected.
//
// Motion: the card fan and the program strip move by themselves, so they stop
// under prefers-reduced-motion and have a pause button. Motion the visitor
// drives (dragging or pointing at the fan, the statement that fills in as you
// scroll) stays on for everyone.

import { COLORS, baseCss, esc, mark, page } from '../lib/brand.js';
import { MOCKUPS, MOCKUP_CSS } from '../lib/mockups.js';
import { FULL_CSS, ICONS, ORBS, form, scripts, topbar } from '../lib/parts.js';

const CSS = `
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
.btn--line:hover{border-color:var(--blue)}

.topbar{background:rgba(255,255,255,.86);border-bottom-color:transparent}
.topbar .wrap{max-width:1320px}
.topbar .wordmark__name{color:var(--ink)}
.topbar .wordmark__name b,.topbar .lockup b{color:var(--blue)}
.nav a{color:#3B4B5E}
.nav a:hover{color:var(--ink)}
.nav .btn,.nav .btn:hover{color:#fff}
.nav .btn:hover{background:var(--navy)}
.menu-btn{color:var(--ink);border-color:#CBD5E1}
@media (min-width:821px){.nav{flex:1}.nav a:first-child{margin-left:auto}.nav .btn{margin-left:auto}.topbar .lockup{margin-right:-40px}}
@media (max-width:820px){.nav{background:#fff;border-color:#DFE5EC}.nav a{border-color:#E6EBF1}}

.hero{position:relative;isolation:isolate;overflow:hidden;overflow:clip;margin:0 20px;padding:72px 0 0;border-radius:28px;background:var(--white);text-align:center;--o1:#4A90D9;--o2:#1B6CA8;--o3:#8FBBE6;--oo:.2}
.proof{display:inline-flex;align-items:center;gap:14px;text-align:left;font-size:13.5px;line-height:1.35;color:var(--ink-muted)}
.proof b{display:block;color:var(--ink);font-weight:600}
.proof .stack{display:flex}
.proof .stack span{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--navy);border:2px solid var(--white)}
.proof .stack span+span{margin-left:-10px}
.hero h1{font-size:clamp(44px,7vw,92px);font-weight:600;line-height:.96;letter-spacing:-.015em;max-width:12.5em;margin:26px auto 0;text-wrap:balance}
.hero h1 .hl{color:var(--blue)}
.hero .sub{font-size:clamp(17px,1.5vw,19px);max-width:46ch;margin:24px auto 0}
.ctas{margin-top:32px;display:flex;flex-wrap:wrap;justify-content:center;gap:12px}

.fan{position:relative;height:440px;margin-top:52px;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.fan:active{cursor:grabbing}
.fan:focus-visible{outline-offset:-6px;border-radius:24px}
.fan-card{position:absolute;left:50%;top:34px;width:300px;height:470px;margin-left:-150px;border-radius:22px;padding:18px;display:flex;flex-direction:column;overflow:hidden;text-align:left;will-change:transform;transform:translateX(calc(var(--i)*304px)) translateY(calc(var(--i)*var(--i)*26px)) rotate(calc(var(--i)*4.2deg))}
.fan-card .label{align-self:flex-start;background:#fff;color:var(--ink);border-radius:999px;padding:8px 13px;font-size:12.5px;font-weight:500;line-height:1;margin-bottom:26px}
.fan-card .ui{transition:transform .25s ease-out}
.fan-card:hover .ui{transform:translateY(-8px)}
.t-navy{background:#14283D}.t-blue{background:var(--blue)}.t-steel{background:#BFD6EE}.t-mist{background:#DCE4EC}.t-brass{background:#E6D7AC}.t-green{background:#BFE3D4}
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
.strip li{display:flex;align-items:center;gap:12px;padding:0 34px;font:600 23px/1 Rajdhani,Inter,sans-serif;color:#5A6A7D;white-space:nowrap}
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
.tile h3 svg:not(.mark){width:26px;height:26px;color:var(--blue);flex:none}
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
.tile--big::before{content:"";position:absolute;inset:0 0 auto;height:420px;background:radial-gradient(420px 320px at 60% 20%,rgba(201,168,76,.3),transparent 70%)}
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
.round:hover{background:var(--blue);border-color:var(--blue);color:#fff}
.round svg{width:16px;height:16px}

.why{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
.why .tile{justify-content:flex-start;min-height:0;padding:26px}
.why .icon{border-radius:50%;background:var(--white);color:var(--blue)}
.why h3{display:block;text-wrap:balance;font-size:21px;margin-top:22px}
.why p{font-size:15px;margin-top:8px}

.pilot{display:grid;grid-template-columns:1fr 1fr;gap:72px;align-items:center}
.pilot .ctas{justify-content:flex-start}
.pilot .art{border-radius:28px;min-height:460px;display:grid;place-items:center;padding:32px;background:radial-gradient(360px 300px at 85% 12%,#8FBBE6,transparent 70%),radial-gradient(380px 320px at 8% 92%,#4A90D9,transparent 70%),var(--blue)}
.steps{width:min(100%,360px);background:#fff;border-radius:18px;padding:10px 24px;list-style:none;margin:0;box-shadow:0 30px 60px -28px rgba(13,27,42,.6)}
.steps li{display:flex;gap:16px;padding:17px 0;font-size:14.5px;line-height:1.45;color:var(--ink-muted)}
.steps li+li{border-top:1px solid #E6EBF1}
.steps b{display:block;color:var(--ink);font-weight:600}
.steps i{flex:none;font:700 22px/1 Rajdhani,Inter,sans-serif;color:var(--blue);width:20px}

.faq{display:grid;grid-template-columns:5fr 7fr;gap:72px;align-items:start}
.faq .ctas{justify-content:flex-start}
.tabs{display:none;background:#fff;border-radius:14px;padding:5px;margin-bottom:18px}
.js .tabs{display:flex}
.tabs button{flex:1;border:0;background:none;border-radius:9px;padding:12px 8px;font:500 14.5px/1.2 Inter,sans-serif;color:var(--ink-muted);cursor:pointer}
.tabs button:hover{color:var(--ink)}
.tabs [aria-selected=true]{background:var(--blue);color:#fff}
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
.foot h4{color:#fff}
.foot .fine{margin-top:72px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 32px;font-size:13.5px}
.foot .fine span:last-child{max-width:80ch}
.giant{margin:36px 0 -.17em;text-align:center;white-space:nowrap;font:700 14.3vw/.8 Rajdhani,Inter,sans-serif;letter-spacing:-.01em;text-transform:uppercase;user-select:none;-webkit-user-select:none;color:transparent;background:linear-gradient(180deg,rgba(74,144,217,.34),rgba(74,144,217,.04) 92%);-webkit-background-clip:text;background-clip:text}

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
${MOCKUP_CSS}
`;

const FAN = [
  ['uniforms', 't-steel', 'Uniform issue'],
  ['awards', 't-brass', 'Ribbons and awards'],
  ['site', 't-mist', 'A site for every school'],
  ['unit', 't-blue', 'CadetCadre for JROTC'],
  ['club', 't-green', 'ClubCadre for clubs'],
  ['calendar', 't-steel', 'Unit calendar'],
  ['district', 't-navy', 'District view'],
  ['checkin', 't-mist', 'Event check-in'],
];

const PROGRAMS = [
  ['shield', 'JROTC units'], ['school', 'Honor societies'], ['users', 'Student government'], ['globe', 'Service clubs'],
  ['layers', 'Academic teams'], ['message', 'Debate and speech'], ['calendar', 'Arts and music'],
];

const STATEMENT = 'We ran our own unit on group chats and spreadsheets. So we built the tools we kept wishing for, and now we build them for every program that students lead.';

const WORK = [
  ['approve', 't-steel', 'CadetCadre', 'Cadets sign up, instructors approve', 'https://cadetcadre.com/for-schools', 'CadetCadre for schools', true],
  ['uniforms', 't-brass', 'CadetCadre', 'Uniform requests go straight to supply', 'https://cadetcadre.com/features', 'CadetCadre features'],
  ['checkin', 't-green', 'ClubCadre · 2027', 'Members check in with a code', 'https://clubcadre.com', 'ClubCadre'],
  ['site', 't-mist', 'CadetCadre', 'A public site the unit edits itself', 'https://cadetcadre.com/features', 'CadetCadre features', true],
];

const WHY = [
  ['shield', "Student data stays the school's", 'No ads and no selling data. Schools own their records and can export them at any time.'],
  ['layers', 'Works beside what you have', 'It fits next to the systems your school already uses instead of replacing them.'],
  ['users', 'Students lead, adults approve', 'Permissions follow how a program really runs, from new members to the people in charge.'],
  ['check', 'Built by people who use it', 'Cadre Systems started inside a high school JROTC unit, with cadets building for cadets.'],
];

const FAQ = [
  ['Getting started', [
    ['How does a school start?', 'For JROTC, an instructor fills out the request form on cadetcadre.com. We confirm the request comes from your program, then open your unit. For clubs, join the early-access list on clubcadre.com.'],
    ['What does it cost?', 'Schools can start with a free one-semester pilot, with no setup cost. After that it is one price per school year. Send us a note and we will go over it with you.'],
    ['Do we have to stop using our current systems?', 'No. Our products sit beside the official systems your program reports in. They handle the day-to-day work around them.'],
    ['Do students need to install anything?', 'No. Everything runs in the browser, on a phone or a computer.'],
  ]],
  ['Student data', [
    ['Who owns the records?', 'The school does. You can export your records at any time.'],
    ['Do you sell data or show ads?', 'No, never.'],
    ['Who can see a student’s information?', 'Only people whose role calls for it. Each school is kept apart from every other school, and staff who can see other people’s records use two-step sign-in.'],
    ['Does our school have to approve first?', 'Yes. No student information goes in until your school says so, and we have privacy paperwork ready for that conversation.'],
  ]],
  ['Our products', [
    ['What is the difference between CadetCadre and ClubCadre?', 'CadetCadre is for JROTC: ranks, staff sections, uniforms, boards and ribbons. ClubCadre is for every other club, team and honor society: members, events, attendance and service hours.'],
    ['When does ClubCadre open?', 'In 2027. Schools on the early-access list hear first.'],
    ['Can a whole district use it?', 'Yes. CadetCadre has a district view with every unit’s checklist, instructor certifications and groups in one place.'],
    ['Is CadetCadre an official military site?', 'No. Cadre Systems is independent and is not affiliated with or endorsed by the U.S. military or any school district.'],
  ]],
];

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';

// The fan, the pause button, the statement and the FAQ tabs. Without
// JavaScript the fan is still laid out by CSS, the statement is plain text and
// all FAQ groups show under their own headings.
function motionScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  var root=document.documentElement;root.classList.add('js');
  var still=window.matchMedia?matchMedia('(prefers-reduced-motion:reduce)'):{matches:false};
  var paused=false,pb=document.querySelector('.pause');
  if(pb)pb.addEventListener('click',function(){paused=root.classList.toggle('paused');pb.setAttribute('aria-label',paused?'Play the moving cards':'Pause the moving cards');kick()});

  // Card fan: cards sit on an arc and wrap around. pos = how far it has moved.
  var fan=document.querySelector('.fan'),cards=[].slice.call(document.querySelectorAll('.fan-card'));
  var pos=0,vel=0,lean=0,leanTo=0,drag=null,hover=false,seen=true,raf=0,last=0,goal=null;
  function draw(){
    var step=cards[0].offsetWidth+(innerWidth<=760?6:4),n=cards.length,all=n*step;
    cards.forEach(function(c,i){
      var x=(i-(n-1>>1))*step+pos+lean;x=((x+all/2)%all+all)%all-all/2;
      c.style.transform='translate('+x.toFixed(2)+'px,'+(x*x*0.00029).toFixed(2)+'px) rotate('+(x*0.0138).toFixed(3)+'deg)';
    });
  }
  function drifting(){return seen&&!still.matches&&!paused&&!hover&&!drag&&document.activeElement!==fan}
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
    fan.addEventListener('pointerdown',function(e){if(e.button)return;drag={x:e.clientX,t:e.timeStamp};vel=0;goal=null;try{fan.setPointerCapture(e.pointerId)}catch(_){}kick()});
    fan.addEventListener('pointermove',function(e){
      if(drag){var d=e.clientX-drag.x,dt=Math.max(1,e.timeStamp-drag.t);pos+=d;vel=vel*0.6+(d/dt)*0.4;drag={x:e.clientX,t:e.timeStamp};kick()}
      else if(e.pointerType==='mouse'){leanTo=-(e.clientX/innerWidth-0.5)*70;kick()}
    });
    var end=function(e){if(!drag)return;if(e.timeStamp-drag.t>80)vel=0;drag=null;kick()};
    fan.addEventListener('pointerup',end);fan.addEventListener('pointercancel',end);
    fan.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')hover=true});
    fan.addEventListener('pointerleave',function(){hover=false;leanTo=0;kick()});
    fan.addEventListener('wheel',function(e){if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();goal=null;vel=0;pos-=e.deltaX;kick()},{passive:false});
    fan.addEventListener('keydown',function(e){
      var k=e.key==='ArrowLeft'?1:e.key==='ArrowRight'?-1:0;if(!k)return;e.preventDefault();
      goal=(goal===null?pos:goal)+k*(cards[0].offsetWidth+4);vel=0;kick();
    });
    fan.addEventListener('blur',kick);
    addEventListener('resize',draw);
    if(still.addEventListener)still.addEventListener('change',kick);
    if('IntersectionObserver' in window)new IntersectionObserver(function(es){seen=es[0].isIntersecting;kick()}).observe(fan);
    draw();kick();
  }

  // The statement fills in word by word as it scrolls up the screen.
  var say=document.querySelector('.say blockquote'),words=say?[].slice.call(say.querySelectorAll('span')):[],busy=false;
  function fill(){
    busy=false;
    var r=say.getBoundingClientRect(),h=innerHeight,p=(h*0.88-r.top)/(h*0.43+r.height);
    words.forEach(function(w,i){w.style.opacity=Math.max(0.16,Math.min(1,(p*(words.length+5)-i)/5)).toFixed(2)});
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

function siteFooter({ wordmark, link }) {
  const col = (title, items) => `<div><h4>${title}</h4><ul>${items.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></div>`;
  return `<footer class="foot"><div class="wrap">
  <div class="cols">
    <div><span class="lockup">${mark(COLORS.steel, 38)}<span class="wordmark"><span class="wordmark__name">${wordmark}</span></span></span>
      <p class="blurb">Software that runs student organizations. Home of CadetCadre, built for JROTC. ClubCadre, for every club, is coming in 2027.</p></div>
    ${col('Products', [['https://cadetcadre.com', 'CadetCadre'], ['https://clubcadre.com', 'ClubCadre']])}
    ${col('Company', [['#about', 'About'], ['#faq', 'Questions'], [link('/privacy'), 'Privacy'], [link('/terms'), 'Terms']])}
    ${col('Get in touch', [['#contact', 'Contact Cadre Systems'], ['https://cadetcadre.com/request', 'Request your JROTC unit'], ['https://clubcadre.com/#signup', 'Get early access for clubs']])}
  </div>
  <div class="fine"><span>© ${new Date().getUTCFullYear()} Cadre Systems. All rights reserved.</span><span>Independent. Not affiliated with or endorsed by the U.S. military or any school district.</span></div>
</div><div class="giant" aria-hidden="true">Cadre Systems</div></footer>`;
}

export function cadreSystemsPage({ nonce, noindex, turnstileKey, link = (p) => p }) {
  const wordmark = 'Cadre <b>Systems</b>';
  const strip = PROGRAMS.map(([ic, t]) => `<li>${ICONS[ic]}${t}</li>`).join('');
  const mid = (FAN.length - 1) >> 1;
  const body = `
<div id="top"></div>
${topbar({ lower: COLORS.steel, wordmark, links: [['#products', 'Products'], ['#work', 'In use'], ['#about', 'About'], ['#faq', 'Questions']], cta: { href: '#contact', label: 'Talk to us' } })}
<main>
<section class="hero">${ORBS}<div class="wrap">
  <div class="proof"><span class="stack" aria-hidden="true"><span>${mark(COLORS.steel, 22)}</span><span>${mark(COLORS.brass, 22)}</span><span>${mark(COLORS.green, 22)}</span></span><span><b>Built by JROTC cadets</b>CadetCadre is live, ClubCadre opens in 2027</span></div>
  <h1>Software that runs <span class="hl">student organizations</span></h1>
  <p class="sub">We build the tools schools use to run JROTC units, clubs and honor societies, so students can lead and the adults in charge know what is happening.</p>
  <div class="ctas">
    <a class="btn btn--primary" href="#contact">Talk to us</a>
    <a class="btn btn--line" href="#products">See our products</a>
  </div>
</div>
<div class="fan" tabindex="0" role="group" aria-label="Product examples: ${esc(FAN.map((f) => f[2]).join(', '))}. Use the left and right arrow keys to move through them.">
  ${FAN.map(([m, tone, label], i) => `<div class="fan-card ${tone}" style="--i:${i - mid}" aria-hidden="true"><span class="label">${label}</span>${MOCKUPS[m]}</div>`).join('\n  ')}
</div>
<button class="pause" type="button" aria-label="Pause the moving cards"><svg class="i-pause" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="3.4" height="12" rx="1"/><rect x="9.6" y="2" width="3.4" height="12" rx="1"/></svg><svg class="i-play" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11a.8.8 0 0 0 1.2.7l8.6-5.5a.8.8 0 0 0 0-1.4L5.2 1.8A.8.8 0 0 0 4 2.5z"/></svg></button>
</section>

<section class="programs">
  <p>For every program students lead</p>
  <div class="strip"><div class="strip-in"><ul>${strip}</ul><ul aria-hidden="true">${strip}</ul></div></div>
</section>

<section class="say" id="about"><div class="wrap">
  <blockquote>${STATEMENT.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</blockquote>
  <div class="by"><span aria-hidden="true">${mark(COLORS.steel, 32)}</span><span>Cadre Systems<small>Started inside a high school JROTC unit</small></span></div>
</div></section>

<section id="products" class="band"><div class="wrap">
  <div class="head-c"><h2 class="h2">One company, every program</h2>
  <p class="sub">Each product is built for the way its program actually runs. A school can use one, or run both together.</p></div>
  <div class="bento">
    <article class="tile tile--big">
      <div class="shot" aria-hidden="true">${MOCKUPS.unit.replace('ui ui--dark', 'ui')}</div>
      <h3>${mark(COLORS.brass, 34)}CadetCadre</h3>
      <p>The command center for a JROTC unit: cadets, staff and instructors in one place.</p>
      <div class="tags"><span>Live now</span><span>Roster</span><span>Boards</span><span>Attendance</span><span>Uniforms</span></div>
      <a class="go" href="https://cadetcadre.com">Visit cadetcadre.com</a>
    </article>
    <article class="tile"><h3>${mark(COLORS.green, 30)}ClubCadre</h3>
      <p>Members, events, attendance and service hours for every club, team and honor society.</p>
      <div class="tags"><span>Coming 2027</span></div>
      <a class="go" href="https://clubcadre.com">Visit clubcadre.com</a></article>
    <article class="tile"><h3>${ICONS.globe}School sites</h3>
      <p>Every JROTC unit gets its own public site for leadership, events, photos and how to join.</p>
      <div class="tags"><span>yourschool.cadetcadre.com</span></div></article>
    <article class="tile"><h3>${ICONS.layers}District view</h3>
      <p>Checklists, instructor certifications and policy letters across every unit in a district.</p>
      <div class="tags"><span>Compliance</span><span>Certifications</span><span>Policy letters</span></div></article>
    <article class="tile"><h3>${ICONS.users}Roles and approvals</h3>
      <p>Students run their part of the program. The adults in charge approve what matters.</p>
      <div class="tags"><span>Sign-ups</span><span>Service hours</span><span>Awards</span></div></article>
  </div>
</div></section>

<section id="work"><div class="wrap">
  <div class="head-s"><h2 class="h2">What it looks like in use</h2><p class="sub">Four everyday jobs, shown with made-up names and schools.</p></div>
  <div class="work">
    ${WORK.map(([m, tone, meta, title, href, name, wide]) => `<article>
      <div class="frame ${tone}${wide ? ' frame--wide' : ''}" aria-hidden="true">${MOCKUPS[m]}</div>
      <div class="cap"><div><p class="meta">${meta}</p><h3>${title}</h3></div><a class="round" href="${href}" aria-label="${name}: ${title}">${ARROW}</a></div>
    </article>`).join('\n    ')}
  </div>
</div></section>

<section class="band"><div class="wrap">
  <div class="head-c"><h2 class="h2">Why schools can trust it</h2>
  <p class="sub">Student programs run on trust, so these rules shape everything we build.</p></div>
  <div class="why">
    ${WHY.map(([ic, t, d]) => `<div class="tile"><span class="icon">${ICONS[ic]}</span><h3>${t}</h3><p>${d}</p></div>`).join('\n    ')}
  </div>
</div></section>

<section><div class="wrap pilot">
  <div>
    <h2 class="h2">Try it with your unit first</h2>
    <p class="sub">JROTC programs can run CadetCadre for one semester, free, with no setup cost. Keep it only if it makes the work easier.</p>
    <div class="ctas"><a class="btn btn--primary" href="https://cadetcadre.com/request">Request your school</a><a class="btn btn--line" href="https://cadetcadre.com/features">See the features</a></div>
  </div>
  <div class="art"><ol class="steps">
    <li><i>1</i><span><b>Request your school</b>An instructor fills out a short form.</span></li>
    <li><i>2</i><span><b>Your school approves</b>No student information goes in before that.</span></li>
    <li><i>3</i><span><b>Bring in your unit</b>Share a sign-up code and approve cadets as they join.</span></li>
  </ol></div>
</div></section>

<section id="faq" class="band"><div class="wrap faq">
  <div><h2 class="h2">Frequently asked questions</h2>
    <p class="sub">What schools ask us most. If yours isn’t here, write to us.</p>
    <div class="ctas"><a class="btn btn--primary" href="#contact">Ask a question</a></div></div>
  <div>
    <div class="tabs" role="tablist" aria-label="Question topics">${FAQ.map(([t], i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="panel-${i}" aria-selected="${i === 0}">${t}</button>`).join('')}</div>
    ${FAQ.map(([t, qs], i) => `<div class="panel" id="panel-${i}" role="tabpanel" aria-labelledby="tab-${i}"><h3>${t}</h3>${qs.map(([q, a]) => `<details name="faq-${i}"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`).join('\n    ')}
  </div>
</div></section>

<section id="contact"><div class="wrap contact">
  <div class="art">${mark(COLORS.steel, 400)}
    <a href="https://cadetcadre.com/contact"><span class="icon">${ICONS.school}</span><span><b>A JROTC program?</b><small>Talk to the CadetCadre team at cadetcadre.com</small></span></a>
    <a href="https://clubcadre.com"><span class="icon">${ICONS.users}</span><span><b>Interested in clubs?</b><small>Get ClubCadre updates at clubcadre.com</small></span></a>
  </div>
  <div>
    <h2 class="h2">Tell us about your program</h2>
    <p class="sub">Questions, a partnership or a press request: send a note and we will reply by email.</p>
    ${form({
    kind: 'company',
    turnstileKey,
    fields: `<div class="row"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required maxlength="120"></div>
    <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required maxlength="254"></div></div>
    <div class="field"><label for="f-org">Organization <span class="opt">(optional)</span></label><input id="f-org" name="school" autocomplete="organization" maxlength="160"></div>
    <div class="field"><label for="f-msg">Message</label><textarea id="f-msg" name="message" required maxlength="5000"></textarea></div>`,
    updates: 'Cadre Systems',
    button: 'Send message',
    doneTitle: 'Message sent',
    doneText: 'Thanks for reaching out. We will reply by email.',
  })}
  </div>
</div></section>
</main>
${siteFooter({ wordmark, link })}
${scripts({ nonce, turnstileKey })}
${motionScript(nonce)}`;
  return page({
    title: 'Cadre Systems · Software that runs student organizations',
    description: 'Cadre Systems builds software for school programs that students lead: CadetCadre for JROTC, and ClubCadre for every club, coming 2027.',
    canonical: 'https://cadresystems.org/',
    themeColor: '#FFFFFF',
    nonce, noindex,
    css: baseCss(COLORS.steel, COLORS.blue) + FULL_CSS + CSS,
    body,
  });
}
