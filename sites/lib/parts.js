// Pieces the two full sites share: the moving hero background (orbs), the top bar, the footer and the form that
// posts to /api/interest (sites/worker.js forwards it to CadetCadre's
// /api/contact, so messages land in the platform admin inbox).

import { esc, mark } from './brand.js';

export const FULL_CSS = `
body{overflow-x:hidden}
/* Moving background: soft colour orbs that float behind a hero. Each page sets
   --o1/--o2/--o3 (colours) and --oo (opacity). Only the orbs move; the rest
   of the background stays put. Off for reduced motion. */
.orbs{position:absolute;inset:0;z-index:-1;overflow:hidden;overflow:clip;pointer-events:none}
.orbs span{position:absolute;border-radius:50%;filter:blur(72px);opacity:var(--oo,.32);will-change:transform}
.orbs .o1{width:540px;height:540px;background:var(--o1);top:-180px;right:-60px;animation:orb1 21s ease-in-out infinite alternate}
.orbs .o2{width:480px;height:480px;background:var(--o2);bottom:-220px;left:-140px;animation:orb2 27s ease-in-out infinite alternate}
.orbs .o3{width:380px;height:380px;background:var(--o3);top:28%;left:38%;opacity:calc(var(--oo,.32) * .7);animation:orb3 33s ease-in-out infinite alternate}
@keyframes orb1{to{transform:translate(-240px,170px) scale(1.18)}}
@keyframes orb2{to{transform:translate(280px,-130px) scale(.9)}}
@keyframes orb3{0%{transform:translate(0,0) scale(1)}50%{transform:translate(-200px,-100px) scale(1.22)}100%{transform:translate(160px,90px) scale(.85)}}
@media (max-width:640px){.orbs span{filter:blur(56px)}.orbs .o1{width:360px;height:360px}.orbs .o2{width:320px;height:320px}.orbs .o3{width:260px;height:260px}}
@media (prefers-reduced-motion:reduce){.orbs span{animation:none}}
.topbar{position:sticky;top:0;z-index:20;background:rgba(13,27,42,.82);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid var(--line)}
.topbar .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;height:72px}
.nav{display:flex;align-items:center;gap:28px}
.nav a{font-family:Rajdhani,Inter,sans-serif;font-weight:600;font-size:15px;letter-spacing:.1em;text-transform:uppercase;color:#C7D2DE;text-decoration:none}
.nav a:hover{color:#fff}
.nav .btn{padding:9px 16px;font-size:14px;color:#fff}
.menu-btn{display:none;background:none;border:1px solid rgba(255,255,255,.25);border-radius:8px;color:#fff;padding:8px 10px;font:600 13px/1 Rajdhani,Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
@media (max-width:820px){
  .menu-btn{display:block}
  .nav{display:none;position:absolute;top:72px;left:0;right:0;flex-direction:column;align-items:stretch;gap:0;background:var(--navy);border-bottom:1px solid var(--line);padding:8px 24px 20px}
  .nav.open{display:flex}
  .nav a{padding:14px 0;border-bottom:1px solid var(--line)}
  .nav .btn{margin-top:14px;border-bottom:0;padding:13px}
}
section{padding:96px 0;scroll-margin-top:72px}
.light{background:var(--white);color:var(--ink)}
.light .eyebrow{color:var(--accent-ink)}
.light .sub{color:var(--ink-muted)}
.h2{font-size:clamp(34px,5vw,52px)}
.sub{margin-top:16px;font-size:18px;color:#C7D2DE;max-width:640px}
.section-head{margin-bottom:48px}
.section-head .eyebrow{margin-bottom:14px}
.grid{display:grid;gap:20px}
.grid-3{grid-template-columns:repeat(3,1fr)}
.grid-2{grid-template-columns:repeat(2,1fr)}
@media (max-width:900px){.grid-3{grid-template-columns:repeat(2,1fr)}}
@media (max-width:640px){.grid-3,.grid-2{grid-template-columns:1fr} section{padding:72px 0}}
.card{background:#fff;border:1px solid #DFE5EC;border-radius:var(--radius);padding:28px}
.card h3{font-size:22px;color:var(--ink);margin:14px 0 8px}
.card p{color:var(--ink-muted);font-size:15.5px}
.icon{width:44px;height:44px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 14%,#fff);color:var(--accent-ink)}
.icon svg{width:22px;height:22px}
.foot{background:#0A1622;border-top:1px solid var(--line);padding:56px 0 32px;font-size:14px;color:var(--muted)}
.foot .cols{display:grid;grid-template-columns:2fr 1fr 1fr;gap:32px}
@media (max-width:720px){.foot .cols{grid-template-columns:1fr 1fr}.foot .cols>:first-child{grid-column:1/-1}}
.foot h4{font:600 12px/1 Rajdhani,Inter,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#fff;margin:0 0 14px}
.foot ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.foot a{color:var(--muted);text-decoration:none}
.foot a:hover{color:#fff}
.foot .blurb{margin-top:16px;max-width:340px}
.foot .legal{margin-top:40px;padding-top:20px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}
.form{background:#fff;border:1px solid #DFE5EC;border-radius:var(--radius);padding:28px;color:var(--ink);box-shadow:0 30px 60px -30px rgba(13,27,42,.35)}
.form .row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media (max-width:560px){.form .row{grid-template-columns:1fr}}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
.field label{font:600 12.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#4F5F73}
.field .opt{font-family:Inter,sans-serif;text-transform:none;letter-spacing:0;font-weight:400;color:#8494A7}
.field input,.field select,.field textarea{font:inherit;font-size:16px;color:var(--ink);background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:11px 13px;width:100%}
.field textarea{min-height:110px;resize:vertical}
.field input:focus,.field select:focus,.field textarea:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px rgba(27,108,168,.18);background:#fff}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.form .optin{display:flex;gap:10px;align-items:flex-start;margin:2px 0 14px;font-size:14px;line-height:1.45;color:#4F5F73;cursor:pointer}
.form .optin input{flex:none;width:18px;height:18px;margin:1px 0 0;accent-color:var(--blue)}
.form .optin small{display:block;font-size:12.5px;color:#8494A7}
.form .btn{width:100%;margin-top:6px}
.form .note{margin-top:12px;font-size:13px;color:#6B7B8F;text-align:center}
.form .status{margin-top:12px;font-size:14.5px;border-radius:10px;padding:11px 13px;display:none}
.form .status.err{display:block;background:#FDECEC;color:#8A1F1F}
.form .done{display:none;text-align:center;padding:28px 8px}
.form .done h3{font-size:26px;margin:14px 0 6px}
.form .done p{color:#4F5F73}
.form.sent .fields{display:none}.form.sent .done{display:block}
.check{width:56px;height:56px;border-radius:50%;margin:0 auto;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 16%,#fff);color:var(--accent-ink)}
.cf-turnstile{margin:4px 0 10px;min-height:65px}
`;

export function topbar({ lower, wordmark, sub, links, cta }) {
  return `<header class="topbar"><div class="wrap">
  <a class="lockup" href="#top" aria-label="Home">${mark(lower, 38)}<span class="wordmark"><span class="wordmark__name">${wordmark}</span>${sub ? `<span class="wordmark__sub">${esc(sub)}</span>` : ''}</span></a>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
  <nav class="nav" id="nav" aria-label="Main">
    ${links.map(([href, label]) => `<a href="${href}">${esc(label)}</a>`).join('\n    ')}
    <a class="btn btn--primary" href="${cta.href}">${esc(cta.label)}</a>
  </nav>
</div></header>`;
}

export function footer({ lower, wordmark, blurb, columns }) {
  const year = new Date().getUTCFullYear();
  return `<footer class="foot"><div class="wrap">
  <div class="cols">
    <div><span class="lockup">${mark(lower, 34)}<span class="wordmark"><span class="wordmark__name" style="font-size:20px">${wordmark}</span></span></span><p class="blurb">${esc(blurb)}</p></div>
    ${columns.map(([title, items]) => `<div><h4>${esc(title)}</h4><ul>${items.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('')}</ul></div>`).join('\n    ')}
  </div>
  <div class="legal"><span>© ${year} Cadre Systems. All rights reserved.</span><span>CadetCadre and ClubCadre are products of Cadre Systems.</span></div>
</div></footer>`;
}

// The sign-up / contact form. `kind` tells the Worker which inbox topic to use.
// `updates` names the product for the optional, unticked "Keep me updated" box
// (consent is recorded with the message; nothing sends marketing email yet).
export function form({ kind, fields, button, doneTitle, doneText, note, turnstileKey, updates }) {
  return `<form class="form" id="interest" novalidate data-kind="${kind}">
  <div class="fields">
    ${fields}
    ${updates ? `<label class="optin"><input type="checkbox" name="updates" value="yes"><span>Keep me updated about ${esc(updates)}<small>News and launch updates by email, now and then. Unsubscribe any time.</small></span></label>` : ''}
    <div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>
    ${turnstileKey ? `<div class="cf-turnstile" data-sitekey="${esc(turnstileKey)}" data-theme="light" data-error-callback="cadreTurnstileError"></div>` : ''}
    <button class="btn btn--primary" type="submit">${esc(button)} <span class="arrow" aria-hidden="true">→</span></button>
    <p class="status" role="alert"></p>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
  </div>
  <div class="done" role="status" tabindex="-1">
    <div class="check"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h3>${esc(doneTitle)}</h3><p>${esc(doneText)}</p>
  </div>
</form>`;
}

// Menu toggle + form submit. Runs under the page's CSP nonce.
export function scripts({ nonce, turnstileKey }) {
  return `${turnstileKey ? `<script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ''}
<script nonce="${nonce}">
(function(){
  var btn=document.querySelector('.menu-btn'),nav=document.getElementById('nav');
  if(btn&&nav){btn.addEventListener('click',function(){var o=nav.classList.toggle('open');btn.setAttribute('aria-expanded',o)});
    nav.addEventListener('click',function(e){if(e.target.tagName==='A'){nav.classList.remove('open');btn.setAttribute('aria-expanded','false')}})}
  var f=document.getElementById('interest');if(!f)return;
  var st=f.querySelector('.status'),sb=f.querySelector('button[type=submit]'),tsCode='';
  function err(m){st.textContent=m;st.className='status err'}
  // The spam check reports why it failed (110200 = this website is not on the
  // Turnstile widget's hostname list). Show it instead of failing silently.
  window.cadreTurnstileError=function(code){tsCode=String(code||'');
    err(/^1102/.test(tsCode)?'The spam check is not set up for this website yet (error '+tsCode+'). Please try again later.':'The spam check could not load (error '+tsCode+'). Refresh the page and try again.')};
  f.addEventListener('submit',function(e){
    e.preventDefault();st.className='status';
    var d={kind:f.dataset.kind};new FormData(f).forEach(function(v,k){d[k]=String(v).trim()});
    if(d['cf-turnstile-response']){d.captchaToken=d['cf-turnstile-response'];delete d['cf-turnstile-response']}
    if(!d.name)return err('Enter your name.');
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(d.email||''))return err('Enter a valid email address.');
    if(f.querySelector('[name=message][required]')&&(d.message||'').length<5)return err('Write a short message.');
    if(f.querySelector('.cf-turnstile')&&!d.captchaToken)return err(tsCode?'The spam check did not load (error '+tsCode+'). Refresh the page and try again.':'Wait for the spam check to finish, then send again.');
    sb.disabled=true;var label=sb.innerHTML;sb.textContent='Sending…';
    fetch('/api/interest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
      .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||'Something went wrong. Try again in a minute.')})})
      .then(function(){f.classList.add('sent');f.querySelector('.done').focus()})
      .catch(function(x){err(x.message);if(window.turnstile)try{turnstile.reset()}catch(_){}})
      .finally(function(){sb.disabled=false;sb.innerHTML=label});
  });
})();
</script>`;
}

// Simple line icons (24px grid, stroke = currentColor).
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  users: I('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.9-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.4c2.2.2 3.9 1.8 4.4 4.6"/>'),
  calendar: I('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  check: I('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12.3l2.7 2.7L16.2 9"/>'),
  clock: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  message: I('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z"/>'),
  globe: I('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/>'),
  shield: I('<path d="M12 3.5l7 2.8v5.2c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.3z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  layers: I('<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/>'),
  link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  school: I('<path d="M3 9.5L12 5l9 4.5L12 14z"/><path d="M7 11.5V16c1.5 1.5 3.2 2.2 5 2.2s3.5-.7 5-2.2v-4.5"/><path d="M21 9.5V15"/>'),
};

// Floating colour orbs behind a hero (styles in FULL_CSS).
export const ORBS = '<div class="orbs" aria-hidden="true"><span class="o1"></span><span class="o2"></span><span class="o3"></span></div>';

