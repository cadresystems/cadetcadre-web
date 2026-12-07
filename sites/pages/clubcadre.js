// clubcadre.com full site: the ClubCadre product page with an interest
// sign-up. Hidden behind CLUBCADRE_SITE=full (see sites/README.md).
// ClubCadre copy uses no military words (brand rule); prices never go on a
// website, so the pricing section is a teaser.

import { baseCss, mark, page } from '../lib/brand.js';
import { FULL_CSS, ICONS, footer, form, scripts, topbar } from '../lib/parts.js';

const CSS = `
.hero{position:relative;padding:96px 0 104px;overflow:hidden}
.hero::before{content:"";position:absolute;inset:-80px;z-index:-1;background:
  radial-gradient(820px 520px at calc(95% - 80px) 80px,rgba(63,182,139,.22),transparent 60%),
  radial-gradient(760px 460px at -10% 110%,rgba(27,108,168,.3),transparent 60%);
  translate:var(--bx,0px) var(--by,0px);will-change:transform,translate;animation:hero-drift 18s ease-in-out infinite alternate}
@keyframes hero-drift{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(-28px,18px,0) scale(1.05)}100%{transform:translate3d(22px,-14px,0) scale(1.02)}}
@media (prefers-reduced-motion:reduce){.hero::before{animation:none}}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background-image:radial-gradient(rgba(255,255,255,.08) 1px,transparent 1.2px);background-size:22px 22px;mask-image:linear-gradient(180deg,#000,transparent 85%);-webkit-mask-image:linear-gradient(180deg,#000,transparent 85%)}
.hero .wrap{display:grid;grid-template-columns:1.05fr 1fr;gap:56px;align-items:center}
@media (max-width:960px){.hero .wrap{grid-template-columns:1fr}}
.pill{display:inline-flex;align-items:center;gap:10px;padding:7px 14px 7px 10px;border-radius:999px;background:rgba(63,182,139,.12);border:1px solid rgba(63,182,139,.35);font:600 13px/1 Rajdhani,Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--green)}
.pill .dot{width:8px;height:8px;border-radius:50%;background:var(--green)}
.hero h1{margin-top:22px;font-size:clamp(52px,8vw,92px)}
.hero h1 .hl{color:var(--green)}
.hero .sub{font-size:clamp(17px,2vw,20px);margin-top:22px;max-width:560px}
.ctas{margin-top:34px;display:flex;flex-wrap:wrap;gap:12px}
.btn--green{background:var(--green);color:var(--navy)}
.btn--green:hover{background:#5BCBA1;color:var(--navy)}
.kinds{margin-top:40px;display:flex;flex-wrap:wrap;gap:8px}
.kinds span{font-size:13.5px;color:#C7D2DE;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:rgba(255,255,255,.03)}
/* Product preview */
.app{--rx:2deg;--ry:-6deg;--gx:50%;--gy:0%;--glare:0;position:relative;border-radius:18px;background:#fff;color:var(--ink);box-shadow:0 40px 80px -30px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08);overflow:hidden;transform:perspective(1400px) rotateX(var(--rx)) rotateY(var(--ry));will-change:transform}
/* Mouse-following 3D tilt (script below sets --rx/--ry/--gx/--gy/--glare) */
.app::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:radial-gradient(circle at var(--gx) var(--gy),rgba(255,255,255,.55),rgba(255,255,255,0) 55%);mix-blend-mode:soft-light;opacity:var(--glare);transition:opacity .3s ease}
@media (max-width:960px){.app{transform:none}}
.app-bar{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #E6EBF1;background:#F8FAFC}
.app-bar .mark{width:24px;height:24px}
.app-bar b{font:700 15px/1 Rajdhani,Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.app-bar .sw{margin-left:auto;font-size:12.5px;color:#4F5F73;border:1px solid #DCE3EA;border-radius:8px;padding:5px 10px;background:#fff}
.app-body{padding:18px;display:grid;gap:14px}
.app-row{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.kpi{border:1px solid #E6EBF1;border-radius:12px;padding:12px}
.kpi small{display:block;font:600 10.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#6B7B8F}
.kpi b{display:block;margin-top:6px;font:700 24px/1 Rajdhani,Inter,sans-serif}
.kpi .up{color:var(--green-ink,#1E7A57);font-size:12px;font-weight:600}
.event{border:1px solid #E6EBF1;border-radius:12px;padding:14px;display:flex;gap:14px;align-items:center}
.date{flex:none;width:52px;text-align:center;border-radius:10px;background:#EAF7F1;color:#1E7A57;padding:6px 0}
.date small{display:block;font:700 10.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em}
.date b{display:block;font:700 22px/1.1 Rajdhani,Inter,sans-serif}
.event .t{font-weight:600;font-size:15px}
.event .m{font-size:13px;color:#6B7B8F}
.code{margin-left:auto;text-align:right}
.code small{display:block;font-size:11px;color:#6B7B8F}
.code b{font:700 18px/1 Rajdhani,Inter,sans-serif;letter-spacing:.2em;color:#0D1B2A}
.members{border:1px solid #E6EBF1;border-radius:12px;overflow:hidden}
.member{display:flex;align-items:center;gap:12px;padding:10px 14px;font-size:14px}
.member+.member{border-top:1px solid #EEF2F6}
.av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:700 12px/1 Inter,sans-serif;color:#fff}
.role{margin-left:auto;font-size:12px;color:#4F5F73;background:#F1F4F8;border-radius:999px;padding:3px 10px}
.ok{color:#1E7A57;font-weight:600;font-size:12.5px}
/* Sections */
.steps{counter-reset:s;display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
@media (max-width:820px){.steps{grid-template-columns:1fr}}
.step{position:relative;padding:28px;border:1px solid var(--line);border-radius:var(--radius);background:rgba(255,255,255,.03)}
.step::before{counter-increment:s;content:"0" counter(s);font:700 44px/1 Rajdhani,Inter,sans-serif;color:var(--green);opacity:.9}
.step h3{font-size:22px;margin:16px 0 8px}
.step p{color:#AFBCCB;font-size:15.5px}
.split{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center}
@media (max-width:900px){.split{grid-template-columns:1fr;gap:32px}}
.checks{list-style:none;padding:0;margin:28px 0 0;display:grid;gap:14px}
.checks li{display:flex;gap:12px;align-items:flex-start;font-size:16px}
.checks li .icon{width:32px;height:32px;border-radius:8px;flex:none}
.checks li .icon svg{width:18px;height:18px}
.checks b{display:block}
.checks span.t{color:var(--ink-muted);font-size:15px}
.clubs{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
.club{display:flex;align-items:center;gap:12px;padding:16px;border-radius:12px;background:#fff;border:1px solid #DFE5EC}
.club .sq{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#fff;font:700 15px/1 Rajdhani,Inter,sans-serif;flex:none}
.club b{display:block;font-size:15px}
.club small{color:#6B7B8F;font-size:13px}
.price{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
@media (max-width:820px){.price{grid-template-columns:1fr}}
.tier{border:1px solid #DFE5EC;border-radius:var(--radius);padding:28px;background:#fff;display:flex;flex-direction:column}
.tier.feat{border-color:var(--green);box-shadow:0 0 0 3px rgba(63,182,139,.18)}
.tier .eyebrow{color:#1E7A57}
.tier h3{font-size:26px;margin:10px 0 8px;color:var(--ink)}
.tier p{color:var(--ink-muted);font-size:15px}
.tier .soon{margin-top:20px;padding-top:16px;border-top:1px dashed #DFE5EC;font:600 13px/1.3 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#4F5F73}
.signup{display:grid;grid-template-columns:1fr 1.1fr;gap:56px;align-items:start}
@media (max-width:900px){.signup{grid-template-columns:1fr;gap:32px}}
.signup .perks{margin-top:28px;display:grid;gap:12px;color:#DCE4EC}
.signup .perks div{display:flex;gap:12px;align-items:center}
.signup .perks .icon{background:rgba(63,182,139,.14);color:var(--green);width:36px;height:36px}
.signup .perks .icon svg{width:18px;height:18px}
.jrotc{margin-top:28px;padding:16px 18px;border-radius:12px;border:1px solid var(--line);font-size:14.5px;color:#AFBCCB}
.jrotc a{color:#fff}
`;

const FEATURES = [
  ['users', 'Members and roles', 'Every member in one roster. Give officers like president, treasurer and secretary the access their job needs.'],
  ['calendar', 'Events and calendar', 'Plan meetings and events, and let members add them to their own phone calendar.'],
  ['check', 'Attendance in seconds', 'Members check in with a short code at the door. Advisors see who came, every time.'],
  ['clock', 'Service hours', 'Members log hours, advisors approve them, and totals stay ready for graduation and honor cords.'],
  ['message', 'Announcements', 'Reach the whole club or just the officers, without another group chat.'],
  ['globe', 'A page for every club', 'A clean public page so new students can find your club and how to join.'],
];

// Hero preview card: tilts in 3D toward the cursor while it moves over the hero,
// and the background glow drifts the opposite way for a parallax feel.
// Desktop pointers only (the card is flat under 960px) and off for reduced motion.
function tiltScript(nonce) {
  return `<script nonce="${nonce}">
(function(){
  var card=document.querySelector('.hero .app'),hero=document.querySelector('.hero');
  if(!card||!hero||!window.matchMedia)return;
  var fine=matchMedia('(hover:hover) and (pointer:fine) and (min-width:961px)'),still=matchMedia('(prefers-reduced-motion:reduce)');
  var MAX=15,BG=40,REST={x:2,y:-6},cur={x:REST.x,y:REST.y,g:0,gx:50,gy:0,bx:0,by:0},tgt={x:REST.x,y:REST.y,g:0,gx:50,gy:0,bx:0,by:0},raf=0;
  function on(){return fine.matches&&!still.matches}
  function step(){
    var k=0.12,done=true;
    ['x','y','g','gx','gy','bx','by'].forEach(function(p){var d=tgt[p]-cur[p];if(Math.abs(d)>0.01){done=false;cur[p]+=d*k}else cur[p]=tgt[p]});
    var s=card.style;s.setProperty('--rx',cur.x.toFixed(2)+'deg');s.setProperty('--ry',cur.y.toFixed(2)+'deg');
    s.setProperty('--glare',cur.g.toFixed(3));s.setProperty('--gx',cur.gx.toFixed(1)+'%');s.setProperty('--gy',cur.gy.toFixed(1)+'%');
    hero.style.setProperty('--bx',cur.bx.toFixed(1)+'px');hero.style.setProperty('--by',cur.by.toFixed(1)+'px');
    raf=done?0:requestAnimationFrame(step);
  }
  function kick(){if(!raf)raf=requestAnimationFrame(step)}
  function clamp(v){return Math.max(-1,Math.min(1,v))}
  hero.addEventListener('pointermove',function(e){
    if(!on()||e.pointerType==='touch')return;
    var r=card.getBoundingClientRect();
    var nx=clamp((e.clientX-(r.left+r.width/2))/(r.width/2)),ny=clamp((e.clientY-(r.top+r.height/2))/(r.height/2));
    var h=hero.getBoundingClientRect();
    tgt.bx=-clamp((e.clientX-(h.left+h.width/2))/(h.width/2))*BG;tgt.by=-clamp((e.clientY-(h.top+h.height/2))/(h.height/2))*BG;
    tgt.y=nx*MAX;tgt.x=-ny*MAX;tgt.g=1;tgt.gx=50+nx*50;tgt.gy=50+ny*50;kick();
  });
  hero.addEventListener('pointerleave',function(){tgt.x=REST.x;tgt.y=REST.y;tgt.g=0;tgt.bx=0;tgt.by=0;kick()});
})();
</script>`;
}

export function clubCadrePage({ nonce, noindex, turnstileKey }) {
  const wordmark = 'Club<b>Cadre</b>';
  const body = `
<div id="top"></div>
${topbar({ lower: '#3FB68B', wordmark, sub: 'A Cadre Systems product', links: [['#features', 'Features'], ['#how', 'How it works'], ['#pricing', 'Pricing']], cta: { href: '#signup', label: 'Get early access' } })}
<main>
<section class="hero"><div class="wrap">
  <div>
    <span class="pill"><span class="dot" aria-hidden="true"></span>Coming 2027</span>
    <h1>Run your <span class="hl">club</span>.</h1>
    <p class="sub">ClubCadre brings members, events, attendance and service hours for every club, team and honor society at your school into one place.</p>
    <div class="ctas">
      <a class="btn btn--green" href="#signup">Get early access <span class="arrow" aria-hidden="true">→</span></a>
      <a class="btn btn--ghost" href="#features">See features</a>
    </div>
    <div class="kinds" aria-label="Built for">
      <span>Honor societies</span><span>Student government</span><span>Service clubs</span><span>Academic teams</span><span>Arts and music</span><span>Cultural clubs</span>
    </div>
  </div>
  <div class="app" aria-hidden="true">
    <div class="app-bar">${mark('#3FB68B', 24)}<b>National Honor Society</b><span class="sw">Switch club ▾</span></div>
    <div class="app-body">
      <div class="app-row">
        <div class="kpi"><small>Members</small><b>84</b><span class="up">+12 this year</span></div>
        <div class="kpi"><small>Attendance</small><b>91%</b><span class="up">last 30 days</span></div>
        <div class="kpi"><small>Service hrs</small><b>1,240</b><span class="up">38 pending</span></div>
      </div>
      <div class="event"><div class="date"><small>MAR</small><b>14</b></div><div><div class="t">Spring food drive</div><div class="m">Library · 3:15 PM · 61 checked in</div></div><div class="code"><small>Check-in code</small><b>K7Q2</b></div></div>
      <div class="members">
        <div class="member"><span class="av" style="background:#1B6CA8">AR</span>Ava Reyes<span class="role">President</span></div>
        <div class="member"><span class="av" style="background:#3FB68B">MJ</span>Marcus Johnson<span class="role">Treasurer</span></div>
        <div class="member"><span class="av" style="background:#7C5CC4">LP</span>Lena Park<span class="ok">✓ 4 hrs approved</span></div>
      </div>
    </div>
  </div>
</div></section>

<section id="features" class="light"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Features</p><h2 class="h2">Everything a club runs on.</h2>
  <p class="sub">Built for student leaders and the advisors who support them, from the first meeting of the year to the last.</p></div>
  <div class="grid grid-3">
    ${FEATURES.map(([ic, t, d]) => `<div class="card"><span class="icon">${ICONS[ic]}</span><h3>${t}</h3><p>${d}</p></div>`).join('\n    ')}
  </div>
</div></section>

<section id="how"><div class="wrap">
  <div class="section-head"><p class="eyebrow">How it works</p><h2 class="h2">Up and running in an afternoon.</h2></div>
  <div class="steps">
    <div class="step"><h3>Your school signs up</h3><p>The activities office sets up ClubCadre once for the whole school.</p></div>
    <div class="step"><h3>Advisors add their clubs</h3><p>Each advisor sets up their club, its officer roles and a join code.</p></div>
    <div class="step"><h3>Students join with a code</h3><p>Members sign up with the club's code and are in after the advisor approves.</p></div>
  </div>
</div></section>

<section class="light"><div class="wrap split">
  <div>
    <p class="eyebrow">For the activities office</p>
    <h2 class="h2" style="margin-top:14px">Every club at your school, in one view.</h2>
    <ul class="checks">
      <li><span class="icon">${ICONS.layers}</span><span><b>One dashboard for all clubs</b><span class="t">See membership, attendance and service hours across every club.</span></span></li>
      <li><span class="icon">${ICONS.shield}</span><span><b>Each club's data stays with that club</b><span class="t">Clubs can't see each other's members or records. Student data is never sold.</span></span></li>
      <li><span class="icon">${ICONS.link}</span><span><b>Works with the accounts you have</b><span class="t">Students sign in with their school Google or Microsoft account.</span></span></li>
    </ul>
  </div>
  <div class="clubs" aria-hidden="true">
    <div class="club"><span class="sq" style="background:#1B6CA8">NHS</span><span><b>National Honor Society</b><small>84 members</small></span></div>
    <div class="club"><span class="sq" style="background:#3FB68B">KC</span><span><b>Key Club</b><small>52 members</small></span></div>
    <div class="club"><span class="sq" style="background:#C9A84C">SG</span><span><b>Student Government</b><small>31 members</small></span></div>
    <div class="club"><span class="sq" style="background:#7C5CC4">RB</span><span><b>Robotics</b><small>27 members</small></span></div>
    <div class="club"><span class="sq" style="background:#D8664F">DR</span><span><b>Drama Club</b><small>45 members</small></span></div>
    <div class="club"><span class="sq" style="background:#0D1B2A">+</span><span><b>Every other club</b><small>No limit</small></span></div>
  </div>
</div></section>

<section id="pricing" class="light" style="padding-top:0"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Pricing</p><h2 class="h2">Simple pricing, per school year.</h2>
  <p class="sub">One yearly price, billed once a year. Pricing will be announced in 2027. Founding schools get a free pilot semester.</p></div>
  <div class="price">
    <div class="tier"><p class="eyebrow">Club</p><h3>One club</h3><p>Everything a single club needs, for its advisor and members.</p><p class="soon">Price coming 2027</p></div>
    <div class="tier feat"><p class="eyebrow">Campus</p><h3>Every club at your school</h3><p>All your clubs plus the activities office view. Add CadetCadre for JROTC on the same plan.</p><p class="soon">Price coming 2027</p></div>
    <div class="tier"><p class="eyebrow">District</p><h3>Every school</h3><p>For districts that want ClubCadre at more than one school.</p><p class="soon">Contact us</p></div>
  </div>
</div></section>

<section id="signup"><div class="wrap signup">
  <div>
    <p class="eyebrow">Early access</p>
    <h2 class="h2" style="margin-top:14px">Be one of the first schools.</h2>
    <p class="sub">Tell us about your school and we will let you know when ClubCadre opens, including founding-school pilot spots.</p>
    <div class="perks">
      <div><span class="icon">${ICONS.check}</span>Free pilot semester for founding schools</div>
      <div><span class="icon">${ICONS.message}</span>A say in what we build first</div>
      <div><span class="icon">${ICONS.shield}</span>No spam. Only ClubCadre news.</div>
    </div>
    <p class="jrotc">Running a JROTC program? <a href="https://cadetcadre.com">CadetCadre</a> is live now.</p>
  </div>
  ${form({
    kind: 'clubcadre',
    turnstileKey,
    fields: `<div class="row"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required maxlength="120"></div>
    <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required maxlength="254"></div></div>
    <div class="row"><div class="field"><label for="f-school">School</label><input id="f-school" name="school" autocomplete="organization" maxlength="160"></div>
    <div class="field"><label for="f-role">I am a</label><select id="f-role" name="role"><option value="Club advisor">Club advisor</option><option value="Activities director">Activities director</option><option value="School administrator">School administrator</option><option value="District staff">District staff</option><option value="Student leader">Student leader</option><option value="Other">Other</option></select></div></div>
    <div class="field"><label for="f-msg">Which clubs? <span class="opt">(optional)</span></label><textarea id="f-msg" name="message" maxlength="2000" placeholder="NHS, Key Club, Robotics…" style="min-height:80px"></textarea></div>`,
    button: 'Get early access',
    doneTitle: "You're on the list",
    doneText: 'We will email you when ClubCadre opens for founding schools.',
    note: 'We only use your email for ClubCadre updates.',
  })}
</div></section>
</main>
${footer({
    lower: '#3FB68B', wordmark,
    blurb: 'ClubCadre is a Cadre Systems product for every club, team and honor society at your school. Coming 2027.',
    columns: [
      ['Product', [['#features', 'Features'], ['#how', 'How it works'], ['#pricing', 'Pricing'], ['#signup', 'Early access']]],
      ['Company', [['https://cadresystems.org', 'Cadre Systems'], ['https://cadetcadre.com', 'CadetCadre for JROTC'], ['https://cadetcadre.com/privacy', 'Privacy'], ['https://cadetcadre.com/terms', 'Terms']]],
    ],
  })}
${scripts({ nonce, turnstileKey })}
${tiltScript(nonce)}`;
  return page({
    title: 'ClubCadre · Run your club',
    description: 'ClubCadre brings members, events, attendance and service hours for every club, team and honor society at your school into one place. Coming 2027.',
    canonical: 'https://clubcadre.com/',
    nonce, noindex,
    css: baseCss('#3FB68B', '#1E7A57') + FULL_CSS + CSS,
    body,
  });
}
