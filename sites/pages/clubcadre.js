// clubcadre.com full site: the ClubCadre product page with an interest
// sign-up. Shown when CLUBCADRE_SITE=full (see sites/README.md). Layout:
// lib/editorial.js. ClubCadre copy uses no military words (brand rule), brass
// stays off this page (it belongs to CadetCadre), and prices never go on a
// website, so the pricing section is a teaser.

import { searchTags } from '../lib/search.js';
import { COLORS, baseCss, mark, page } from '../lib/brand.js';
import { EDITORIAL_CSS, faqSection, hero, insetFooter, motionScript, programStrip, revealScript, statement } from '../lib/editorial.js';
import { FEATURE_CSS, featureMain, featurePath } from '../lib/feature.js';
import { MOCKUPS } from '../lib/mockups.js';
import { FULL_CSS, ICONS, form, scripts, topbar } from '../lib/parts.js';
import { FEATURES } from '../features/clubcadre.js';

const CSS = `
:root{--pop:#1E7A57;--o1:#3FB68B;--o2:#1B6CA8;--o3:#8FD3BA;--oo:.2;--art-1:#7FD0B1;--art-2:#3FB68B;--giant-1:rgba(63,182,139,.34);--giant-2:rgba(63,182,139,.04);--giant-size:20.6vw}
.btn--primary{background:var(--green);color:var(--navy)}
.btn--primary:hover{background:#5BCBA1;color:var(--navy)}
.nav .btn{color:var(--navy)}
.nav .btn:hover{color:#fff}
:focus-visible{outline-color:#1E7A57}
.topbar .wordmark__sub{color:var(--ink-muted)}
@media (min-width:821px) and (max-width:1140px){.topbar .wordmark__sub{display:none}.topbar .lockup{margin-right:0}.nav{gap:18px}.nav a{font-size:14px;letter-spacing:.06em;white-space:nowrap}}
.hero h1{font-size:clamp(58px,9vw,124px)}
.foot .wordmark__name b{color:var(--green)}
.form .optin input{accent-color:#1E7A57}
.field input:focus,.field select:focus,.field textarea:focus{border-color:#1E7A57;box-shadow:0 0 0 3px rgba(63,182,139,.25)}
.contact .field select{background:var(--white);border-color:#CBD5E1}
.proof .stack span{color:#fff;font:700 13px/1 Rajdhani,Inter,sans-serif}
@property --glow{syntax:'<color>';inherits:true;initial-value:#1B6CA8}
/* Large tile: the example club with its "Switch club" menu */
.demo{--glow:#1B6CA8;transition:--glow 1s ease}
.demo.tile--big::before{background:radial-gradient(460px 340px at 55% 35%,color-mix(in srgb,var(--glow) 60%,transparent),transparent 70%)}
.demo.tile--big .shot{grid-template-columns:minmax(0,1fr);justify-items:center;padding:36px 0 34px}
.demo .shot .app{width:min(100%,470px)}
/* Product preview */
.app{--rx:2deg;--ry:-6deg;--gx:50%;--gy:0%;--glare:0;position:relative;border-radius:18px;background:#fff;color:var(--ink);box-shadow:0 40px 80px -30px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08);text-align:left;transform:perspective(1400px) rotateX(var(--rx)) rotateY(var(--ry));will-change:transform}
/* Mouse-following 3D tilt (script below sets --rx/--ry/--gx/--gy/--glare) */
.app::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:radial-gradient(circle at var(--gx) var(--gy),rgba(255,255,255,.55),rgba(255,255,255,0) 55%);mix-blend-mode:soft-light;opacity:var(--glare);transition:opacity .3s ease}
@media (max-width:960px){.app{transform:none}}
@media (max-width:480px){.app-body{padding:12px}.app-row{gap:8px}.kpi{padding:10px}.kpi small{letter-spacing:.04em}.kpi .up{display:block;line-height:1.3;margin-top:3px}.event{flex-wrap:wrap}.event>div:nth-child(2){flex:1;min-width:0}.code{margin-left:66px;text-align:left}.demo.tile--big{padding:0 16px 24px}}
.app-bar{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #E6EBF1;background:#F8FAFC;border-radius:18px 18px 0 0}
.app-bar .mark{width:24px;height:24px}
.app-bar b{font:700 15px/1 Rajdhani,Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.app-bar .dot{width:10px;height:10px;border-radius:3px;background:var(--glow);flex:none}
.sw-wrap{margin-left:auto;position:relative}
.app-bar .club-name{min-width:0}
.app-bar .sw{white-space:nowrap;font:inherit;font-size:12.5px;color:#4F5F73;border:1px solid #DCE3EA;border-radius:8px;padding:5px 10px;background:#fff;cursor:pointer;transition:border-color .15s,color .15s}
.app-bar .sw:hover,.app-bar .sw[aria-expanded=true]{border-color:#3FB68B;color:#1E7A57}
.app-bar .sw:focus-visible,.sw-menu button:focus-visible{outline:2px solid #3FB68B;outline-offset:2px}
.sw-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:5;list-style:none;margin:0;padding:6px;min-width:240px;background:#fff;border:1px solid #DCE3EA;border-radius:12px;box-shadow:0 20px 40px -16px rgba(13,27,42,.35)}
.sw-menu[hidden]{display:none}
.sw-menu button{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:none;font:500 14px/1.2 Inter,sans-serif;color:#0D1B2A;text-align:left;cursor:pointer}
.sw-menu button:hover{background:#F1F4F8}
.sw-menu button[aria-checked=true]{background:#EAF7F1}
.sw-menu button[aria-checked=true]::after{content:"✓";margin-left:auto;color:#1E7A57;font-weight:700}
.sw-menu .sq{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;color:#fff;font:700 11px/1 Rajdhani,Inter,sans-serif;flex:none}
.app-body{transition:opacity .2s ease,transform .2s ease}
.app-body.swap{opacity:0;transform:translateY(6px)}
.app-body{padding:18px;display:grid;gap:14px}
.app-row{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.kpi{border:1px solid #E6EBF1;border-radius:12px;padding:12px}
.kpi small{display:block;font:600 10.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-muted)}
.kpi b{display:block;margin-top:6px;font:700 24px/1 Rajdhani,Inter,sans-serif}
.kpi .up{color:var(--green-ink,#1E7A57);font-size:12px;font-weight:600}
.event{border:1px solid #E6EBF1;border-radius:12px;padding:14px;display:flex;gap:14px;align-items:center}
.date{flex:none;width:52px;text-align:center;border-radius:10px;background:#EAF7F1;color:#1E7A57;padding:6px 0}
.date small{display:block;font:700 10.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em}
.date b{display:block;font:700 22px/1.1 Rajdhani,Inter,sans-serif}
.event .t{font-weight:600;font-size:15px}
.event .m{font-size:13px;color:var(--ink-muted)}
.code{margin-left:auto;text-align:right}
.code small{display:block;font-size:11px;color:var(--ink-muted)}
.code b{font:700 18px/1 Rajdhani,Inter,sans-serif;letter-spacing:.2em;color:#0D1B2A}
.members{border:1px solid #E6EBF1;border-radius:12px;overflow:hidden}
.member{display:flex;align-items:center;gap:12px;padding:10px 14px;font-size:14px}
.member+.member{border-top:1px solid #EEF2F6}
.member .av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:700 12px/1 Inter,sans-serif;color:#fff}
.role{margin-left:auto;font-size:12px;color:#4F5F73;background:#F1F4F8;border-radius:999px;padding:3px 10px}
.ok{color:#1E7A57;font-weight:600;font-size:12.5px}
/* Pricing teaser */
.price{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.price .tile{justify-content:flex-start;min-height:0;background:var(--white)}
.price .tile.feat{background:var(--navy);color:#fff}
.price .feat p{color:#C7D2DE}
.price .soon{margin-top:auto;padding-top:28px;font:600 13px/1.3 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--pop)}
.price .feat .soon{color:var(--green)}
@media (max-width:900px){.price{grid-template-columns:1fr}}
`;

const KINDS = [
  ['school', 'Honor societies'], ['users', 'Student government'], ['globe', 'Service clubs'], ['layers', 'Academic teams'],
  ['calendar', 'Arts and music'], ['message', 'Debate and speech'], ['link', 'Cultural clubs'],
];

const STATEMENT = 'Most clubs run on a group chat, a sign-in sheet and one very tired officer. ClubCadre puts it all in one place, so students can lead and advisors always know what is going on.';

const TILES = [
  ['users', 'Members and roles', 'Every member in one roster. Give each officer the access their job needs.', ['President', 'Treasurer', 'Secretary']],
  ['check', 'Attendance in seconds', 'Members check in with a short code at the door. Advisors see who came.', ['Check-in codes', 'Attendance rate']],
  ['clock', 'Service hours', 'Members log hours, advisors approve them, and totals stay ready for graduation.', ['Log', 'Approve', 'Totals']],
  ['message', 'Announcements', 'Reach the whole club without starting another group chat.', ['Pinned posts', 'Club calendar']],
];

const WORK = [
  ['clubOffice', 't-forest', 'Activities office', 'See every club at your school in one view', true],
  ['clubHours', 't-steel', 'Advisors', 'Approve service hours as they come in'],
  ['checkin', 't-green', 'Members', 'Check in with a code at the door'],
  ['clubPage', 't-mist', 'New students', 'Find a club and ask to join', true],
];

const WHY = [
  ['shield', 'Student data is never sold', 'No ads and no selling data. Schools stay in charge of their records.'],
  ['layers', "Each club's data stays put", "Clubs can't see each other's members or records."],
  ['users', 'Students lead, advisors approve', 'Officers run the day to day. New members and hours wait for an advisor.'],
  ['link', 'Works with the accounts you have', 'Students sign in with their school Google or Microsoft account.'],
];

const FAQ = [
  ['Getting started', [
    ['When does ClubCadre open?', 'In 2027. Schools on the early-access list hear first.'],
    ['What is a founding school?', 'One of the first schools to run its clubs on ClubCadre. Founding schools get a free pilot semester and a say in what we build first.'],
    ['What will it cost?', 'One yearly price, billed once a year. Pricing will be announced in 2027.'],
    ['Do students need to install anything?', 'No. ClubCadre runs in the browser, on a phone or a computer.'],
  ]],
  ['Clubs and members', [
    ['Which clubs is it for?', 'Any group students run: honor societies, student government, service clubs, academic teams, arts and cultural clubs.'],
    ['How do students join a club?', 'They sign up with the club’s code, or ask to join, and are in once the club approves them.'],
    ['Can a student be in more than one club?', 'Yes. One account covers every club they belong to.'],
    ['What about our JROTC program?', 'JROTC has its own product, <a href="https://cadetcadre.com">CadetCadre</a>, also made by Cadre Systems. It is live now.'],
  ]],
  ['Student data', [
    ['Who can see a member’s information?', 'What people see depends on the role their school and club give them. Each club’s records are kept to that club.'],
    ['Do you sell data or show ads?', 'No, never.'],
    ['Who decides which clubs use it?', 'The school does. It controls which clubs run on ClubCadre and who can join each one.'],
    ['Is ClubCadre part of a national club organization?', 'No. ClubCadre is independent and is not affiliated with or endorsed by any national organization.'],
  ]],
];

// Example clubs for the preview card. "Switch club" swaps between them and the
// glow behind the card takes the club's colour. White initials need a darker
// shade (4.5:1): `badge`, where the colour itself is too light. Names are made up.
const CLUBS = [
  { name: 'National Honor Society', short: 'NHS', color: '#1B6CA8',
    kpis: [['Members', '84', '+12 this year'], ['Attendance', '91%', 'last 30 days'], ['Service hrs', '1,240', '38 pending']],
    event: ['MAR', '14', 'Spring food drive', 'Library · 3:15 PM · 61 checked in', 'K7Q2'],
    people: [['AR', 'Ava Reyes', '#1B6CA8', 'President'], ['MJ', 'Marcus Johnson', '#1E7A57', 'Treasurer'], ['LP', 'Lena Park', '#7C5CC4', '✓ 4 hrs approved']] },
  { name: 'Key Club', short: 'KC', color: '#3FB68B', badge: '#1E7A57',
    kpis: [['Members', '52', '+9 this year'], ['Attendance', '88%', 'last 30 days'], ['Service hrs', '2,015', '21 pending']],
    event: ['APR', '02', 'Beach cleanup', 'Pier park · 8:00 AM · 37 signed up', 'B3X9'],
    people: [['SG', 'Sofia Garcia', '#1E7A57', 'President'], ['DK', 'Daniel Kim', '#1B6CA8', 'Secretary'], ['TW', 'Tyler Wright', '#C4523B', '✓ 6 hrs approved']] },
  { name: 'Student Government', short: 'SG', color: '#E0A93B', badge: '#8A6412',
    kpis: [['Members', '31', '4 grade reps'], ['Attendance', '96%', 'last 30 days'], ['Votes', '12', 'this semester']],
    event: ['FEB', '20', 'Prom planning', 'Room 204 · 2:45 PM · 29 checked in', 'H8M4'],
    people: [['JL', 'Jordan Lee', '#8A6412', 'President'], ['NP', 'Nia Patel', '#7C5CC4', 'Vice president'], ['OB', 'Omar Brooks', '#1B6CA8', 'Senior rep']] },
  { name: 'Robotics', short: 'RB', color: '#7C5CC4',
    kpis: [['Members', '27', '3 build teams'], ['Attendance', '94%', 'last 30 days'], ['Build hrs', '612', 'this season']],
    event: ['JAN', '28', 'Regional qualifier', 'Gym · 9:00 AM · 24 going', 'R2D5'],
    people: [['EC', 'Ethan Chen', '#7C5CC4', 'Team lead'], ['MR', 'Maya Rossi', '#1E7A57', 'Build lead'], ['IH', 'Isaac Hall', '#1B6CA8', '✓ 8 hrs logged']] },
  { name: 'Drama Club', short: 'DR', color: '#D8664F', badge: '#C4523B',
    kpis: [['Members', '45', '+15 this year'], ['Attendance', '89%', 'last 30 days'], ['Rehearsals', '18', 'before opening']],
    event: ['MAY', '09', 'Spring musical opening', 'Auditorium · 7:00 PM · 40 cast and crew', 'D6S1'],
    people: [['CW', 'Chloe Webb', '#C4523B', 'President'], ['LM', 'Liam Moore', '#8A6412', 'Stage manager'], ['AN', 'Aria Nguyen', '#7C5CC4', '✓ Lines checked']] },
];

// One template for the preview body, used on the server and (as source) in
// the page script, so both draw it the same way.
function appBody(c) {
  return '<div class="app-row">' + c.kpis.map(function (k) { return '<div class="kpi"><small>' + k[0] + '</small><b>' + k[1] + '</b><span class="up">' + k[2] + '</span></div>'; }).join('') + '</div>' +
    '<div class="event"><div class="date"><small>' + c.event[0] + '</small><b>' + c.event[1] + '</b></div><div><div class="t">' + c.event[2] + '</div><div class="m">' + c.event[3] + '</div></div><div class="code"><small>Check-in code</small><b>' + c.event[4] + '</b></div></div>' +
    '<div class="members">' + c.people.map(function (p) { var ok = p[3].charAt(0) === '✓'; return '<div class="member"><span class="av" style="background:' + p[2] + '">' + p[0] + '</span>' + p[1] + '<span class="' + (ok ? 'ok' : 'role') + '">' + p[3] + '</span></div>'; }).join('') + '</div>';
}

function switcherScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  var CLUBS=${JSON.stringify(CLUBS).replace(/</g, '\\u003c')};
  ${appBody.toString()}
  var tile=document.querySelector('.demo'),btn=document.querySelector('.app .sw'),menu=document.getElementById('club-menu');
  var body=document.querySelector('.app-body'),name=document.querySelector('.app .club-name');
  if(!tile||!btn||!menu||!body)return;
  var items=[].slice.call(menu.querySelectorAll('button')),cur=0;
  function open(o){menu.hidden=!o;btn.setAttribute('aria-expanded',o);if(o)items[cur].focus()}
  function pick(i){
    open(false);btn.focus();if(i===cur)return;cur=i;var c=CLUBS[i];
    items.forEach(function(b,j){b.setAttribute('aria-checked',j===i)});
    tile.style.setProperty('--glow',c.color);
    body.classList.add('swap');
    setTimeout(function(){body.innerHTML=appBody(c);name.textContent=c.name;body.classList.remove('swap')},180);
  }
  btn.addEventListener('click',function(e){e.stopPropagation();open(menu.hidden)});
  items.forEach(function(b,i){b.addEventListener('click',function(e){e.stopPropagation();pick(i)})});
  menu.addEventListener('keydown',function(e){
    var i=items.indexOf(document.activeElement);
    if(e.key==='Escape'){open(false);btn.focus()}
    else if(e.key==='ArrowDown'){e.preventDefault();items[(i+1)%items.length].focus()}
    else if(e.key==='ArrowUp'){e.preventDefault();items[(i-1+items.length)%items.length].focus()}
  });
  document.addEventListener('click',function(e){if(!menu.hidden&&!menu.contains(e.target))open(false)});
})();
</script>`;
}

// Preview card: tilts in 3D toward the cursor while it moves over its tile.
// Desktop pointers only (the card is flat under 960px). The tilt follows the
// user's own hand, so it stays on with Reduce Motion, just gentler and without
// the glare; only the ambient, self-playing animations stop for that setting.
function tiltScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  var card=document.querySelector('.demo .app'),tile=document.querySelector('.demo');
  if(!card||!tile||!window.matchMedia)return;
  var fine=matchMedia('(hover:hover) and (pointer:fine) and (min-width:961px)'),still=matchMedia('(prefers-reduced-motion:reduce)');
  var REST={x:2,y:-6},cur={x:REST.x,y:REST.y,g:0,gx:50,gy:0},tgt={x:REST.x,y:REST.y,g:0,gx:50,gy:0},raf=0;
  function on(){return fine.matches}
  function step(){
    var k=0.12,done=true;
    ['x','y','g','gx','gy'].forEach(function(p){var d=tgt[p]-cur[p];if(Math.abs(d)>0.01){done=false;cur[p]+=d*k}else cur[p]=tgt[p]});
    var s=card.style;s.setProperty('--rx',cur.x.toFixed(2)+'deg');s.setProperty('--ry',cur.y.toFixed(2)+'deg');
    s.setProperty('--glare',cur.g.toFixed(3));s.setProperty('--gx',cur.gx.toFixed(1)+'%');s.setProperty('--gy',cur.gy.toFixed(1)+'%');
    raf=done?0:requestAnimationFrame(step);
  }
  function kick(){if(!raf)raf=requestAnimationFrame(step)}
  function clamp(v){return Math.max(-1,Math.min(1,v))}
  tile.addEventListener('pointermove',function(e){
    if(!on()||e.pointerType==='touch')return;
    var r=card.getBoundingClientRect();
    var nx=clamp((e.clientX-(r.left+r.width/2))/(r.width/2)),ny=clamp((e.clientY-(r.top+r.height/2))/(r.height/2));
    var max=still.matches?6:15;
    tgt.y=nx*max;tgt.x=-ny*max;tgt.g=still.matches?0:1;tgt.gx=50+nx*50;tgt.gy=50+ny*50;kick();
  });
  tile.addEventListener('pointerleave',function(){tgt.x=REST.x;tgt.y=REST.y;tgt.g=0;kick()});
})();
</script>`;
}

const WORDMARK = 'Club<b>Cadre</b>';

// Top bar and footer. `at` turns a home page section ('#faq') into an href:
// itself on the home page, '/#faq' on the others.
const header = (at, home) => topbar({ lower: COLORS.green, wordmark: WORDMARK, home, sub: 'A Cadre Systems product', links: [[at('#features'), 'Features'], [at('#how'), 'How it works'], [at('#pricing'), 'Pricing'], [at('#faq'), 'Questions'], ['https://app.clubcadre.com/club/login', 'Sign in']], cta: { href: at('#signup'), label: 'Get early access' } });

const footer = (at, link) => insetFooter({
    lower: COLORS.green, wordmark: WORDMARK,
    blurb: 'ClubCadre is a Cadre Systems product for every club, team and honor society at your school. Coming 2027.',
    columns: [
      ['Product', [[at('#features'), 'Features'], [at('#how'), 'How it works'], [at('#pricing'), 'Pricing'], [at('#faq'), 'Questions']]],
      ['Company', [['https://cadresystems.org', 'Cadre Systems'], ['https://cadetcadre.com', 'CadetCadre for JROTC'], [link('/privacy'), 'Privacy'], [link('/terms'), 'Terms']]],
      ['Get started', [[at('#signup'), 'Get early access'], ['https://app.clubcadre.com/club/login', 'Sign in']]],
    ],
    fine: 'Independent. Not affiliated with or endorsed by any national club organization.',
    giant: 'ClubCadre',
  });

export function clubCadrePage({ nonce, noindex, turnstileKey, link = (p) => p }) {
  const tags = (list) => `<div class="tags">${list.map((t) => `<span>${t}</span>`).join('')}</div>`;
  const body = `
<div id="top"></div>
${header((h) => h)}
<main>
${hero({
    proof: '<span class="stack" aria-hidden="true"><span style="background:#1B6CA8">HS</span><span style="background:#7C5CC4">RB</span><span style="background:#C4523B">DR</span></span><span><b>Coming 2027</b>Early access is open to founding schools</span>',
    title: 'Run your <span class="hl">club</span>',
    sub: 'ClubCadre brings members, events, attendance and service hours for every club, team and honor society at your school into one place.',
    ctas: '<a class="btn btn--primary" href="#signup">Get early access</a><a class="btn btn--line" href="#features">See features</a>',
    cards: FEATURES.map((f) => [f.mockup, f.tone, f.label, link(featurePath(f))]),
  })}

${programStrip('For every club at your school', KINDS)}

${statement({ id: 'about', text: STATEMENT, lower: COLORS.green, name: 'ClubCadre', note: 'Made by Cadre Systems, a company started by students' })}

<section id="features" class="band"><div class="wrap">
  <div class="head-c"><h2 class="h2">Everything a club runs on</h2>
  <p class="sub">Built for student leaders and the advisors who support them, from the first meeting of the year to the last.</p></div>
  <div class="bento">
    <article class="tile tile--big demo">
      <div class="shot"><div class="app" role="group" aria-label="Example club dashboard">
        <div class="app-bar">${mark(COLORS.green, 24)}<b class="club-name">${CLUBS[0].name}</b>
          <div class="sw-wrap"><button type="button" class="sw" aria-haspopup="true" aria-expanded="false" aria-controls="club-menu">Switch club ▾</button>
            <ul class="sw-menu" id="club-menu" role="menu" aria-label="Clubs" hidden>
              ${CLUBS.map((c, i) => `<li role="none"><button type="button" role="menuitemradio" aria-checked="${i === 0}" data-club="${i}"><span class="sq" style="background:${c.badge || c.color}" aria-hidden="true">${c.short}</span>${c.name}</button></li>`).join('\n              ')}
            </ul></div></div>
        <div class="app-body" aria-live="polite">${appBody(CLUBS[0])}</div>
      </div></div>
      <h3>One home for each club</h3>
      <p>Try it: switch between five example clubs and see how each one looks.</p>
    </article>
    ${TILES.map(([ic, t, d, list]) => `<article class="tile"><h3>${ICONS[ic]}${t}</h3><p>${d}</p>${tags(list)}</article>`).join('\n    ')}
  </div>
</div></section>

<section id="work"><div class="wrap">
  <div class="head-s"><h2 class="h2">What each person gets</h2><p class="sub">Shown with made-up names, clubs and schools.</p></div>
  <div class="work">
    ${WORK.map(([m, tone, who, title, wide]) => `<article>
      <div class="frame ${tone}${wide ? ' frame--wide' : ''}" aria-hidden="true">${MOCKUPS[m]}</div>
      <div class="cap"><div><p class="meta">${who}</p><h3>${title}</h3></div></div>
    </article>`).join('\n    ')}
  </div>
</div></section>

<section class="band"><div class="wrap">
  <div class="head-c"><h2 class="h2">Why schools can trust it</h2>
  <p class="sub">Clubs belong to students, and their information does too.</p></div>
  <div class="why">
    ${WHY.map(([ic, t, d]) => `<div class="tile"><span class="icon">${ICONS[ic]}</span><h3>${t}</h3><p>${d}</p></div>`).join('\n    ')}
  </div>
</div></section>

<section id="how"><div class="wrap pilot">
  <div>
    <h2 class="h2">Up and running in an afternoon</h2>
    <p class="sub">The school sets up ClubCadre once. After that, each advisor looks after their own club.</p>
    <div class="ctas"><a class="btn btn--primary" href="#signup">Get early access</a></div>
  </div>
  <div class="art"><ol class="steps">
    <li><i>1</i><span><b>Your school signs up</b>The activities office sets up ClubCadre for the whole school.</span></li>
    <li><i>2</i><span><b>Advisors add their clubs</b>Each club gets its officer roles and a join code.</span></li>
    <li><i>3</i><span><b>Students join with a code</b>They are in once an advisor approves.</span></li>
  </ol></div>
</div></section>

<section id="pricing" style="padding-top:0"><div class="wrap">
  <div class="head-s"><h2 class="h2">Simple pricing, per school year</h2><p class="sub">One yearly price, billed once a year. Founding schools get a free pilot semester.</p></div>
  <div class="price">
    <div class="tile"><h3>One club</h3><p>Everything a single club needs, for its advisor and members.</p><p class="soon">Price coming 2027</p></div>
    <div class="tile feat"><h3>Every club at your school</h3><p>All your clubs plus the activities office view. Add CadetCadre for JROTC on the same plan.</p><p class="soon">Price coming 2027</p></div>
    <div class="tile"><h3>Every school</h3><p>For districts that want ClubCadre at more than one school.</p><p class="soon">Contact us</p></div>
  </div>
</div></section>

${faqSection({
    sub: 'What schools ask before they start. If yours isn’t here, write to us.',
    cta: '<a class="btn btn--primary" href="#signup">Ask a question</a>',
    groups: FAQ,
  })}

<section id="signup"><div class="wrap contact">
  <div class="art">${mark(COLORS.green, 400)}
    <a href="https://app.clubcadre.com/club/login"><span class="icon">${ICONS.users}</span><span><b>Already have an account?</b><small>Sign in at app.clubcadre.com</small></span></a>
    <a href="https://cadetcadre.com"><span class="icon">${ICONS.school}</span><span><b>Running a JROTC program?</b><small>CadetCadre is live now at cadetcadre.com</small></span></a>
  </div>
  <div>
    <h2 class="h2">Be one of the first schools</h2>
    <p class="sub">Tell us about your school and we will let you know when ClubCadre opens, including founding-school pilot spots.</p>
    ${form({
    kind: 'clubcadre',
    turnstileKey,
    fields: `<div class="row"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required maxlength="120"></div>
    <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required maxlength="254"></div></div>
    <div class="row"><div class="field"><label for="f-school">School</label><input id="f-school" name="school" autocomplete="organization" maxlength="160"></div>
    <div class="field"><label for="f-role">I am a</label><select id="f-role" name="role"><option value="Club advisor">Club advisor</option><option value="Activities director">Activities director</option><option value="School administrator">School administrator</option><option value="District staff">District staff</option><option value="Student leader">Student leader</option><option value="Other">Other</option></select></div></div>
    <div class="field"><label for="f-msg">Which clubs? <span class="opt">(optional)</span></label><textarea id="f-msg" name="message" maxlength="2000" placeholder="NHS, Key Club, Robotics…" style="min-height:80px"></textarea></div>`,
    updates: 'ClubCadre',
    button: 'Get early access',
    doneTitle: "You're on the list",
    doneText: 'We will email you when ClubCadre opens for founding schools.',
    note: 'We use your email to reply about early access, and for updates only if you tick the box.',
  })}
  </div>
</div></section>
</main>
${footer((h) => h, link)}
${scripts({ nonce, turnstileKey })}
${motionScript(nonce)}
${revealScript(nonce)}
${tiltScript(nonce)}
${switcherScript(nonce)}`;
  return page({
    title: 'ClubCadre · Run your club',
    description: 'ClubCadre brings members, events, attendance and service hours for every club, team and honor society at your school into one place. Coming 2027.',
    canonical: 'https://clubcadre.com/',
    ...searchTags('clubcadre'),
    themeColor: '#FFFFFF',
    nonce, noindex,
    css: baseCss(COLORS.green, COLORS.greenInk) + FULL_CSS + EDITORIAL_CSS + CSS,
    body,
  });
}

// /features/<slug>: the page behind a card in the fan. Null when there is none.
export function clubCadreFeature(slug, { nonce, noindex, link = (p) => p }) {
  const feature = FEATURES.find((f) => f.slug === slug);
  if (!feature) return null;
  const at = (hash) => `${link('/')}${hash}`;
  return page({
    title: `${feature.label} · ClubCadre`,
    description: feature.lead,
    canonical: `https://clubcadre.com${featurePath(feature)}`,
    themeColor: '#FFFFFF',
    nonce, noindex,
    css: baseCss(COLORS.green, COLORS.greenInk) + FULL_CSS + EDITORIAL_CSS + CSS + FEATURE_CSS,
    body: `${header(at, link('/'))}
${featureMain({
    feature, all: FEATURES, link, status: 'Coming 2027',
    ctas: `<a class="btn btn--primary" href="${at('#signup')}">Get early access</a><a class="btn btn--line" href="${at('#features')}">See all features</a>`,
  })}
${footer(at, link)}
${scripts({ nonce })}
${revealScript(nonce)}`,
  });
}
