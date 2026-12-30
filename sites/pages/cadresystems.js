// cadresystems.org full site: the company page. Shown when
// CADRESYSTEMS_SITE=full (see sites/README.md). Layout: lib/editorial.js.

import { searchTags } from '../lib/search.js';
import { COLORS, baseCss, mark, page } from '../lib/brand.js';
import { ARROW, EDITORIAL_CSS, faqSection, hero, insetFooter, motionScript, programStrip, revealScript, statement } from '../lib/editorial.js';
import { FEATURE_CSS, featureMain, featurePath } from '../lib/feature.js';
import { MOCKUPS } from '../lib/mockups.js';
import { FULL_CSS, ICONS, form, scripts, topbar } from '../lib/parts.js';
import { FEATURES } from '../features/cadresystems.js';

const THEME = `
:root{--pop:var(--blue);--o1:#4A90D9;--o2:#1B6CA8;--o3:#8FBBE6;--oo:.2;--glow:rgba(201,168,76,.3);--art-1:#8FBBE6;--art-2:#4A90D9;--giant-1:rgba(74,144,217,.34);--giant-2:rgba(74,144,217,.04);--giant-size:14.3vw}
`;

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

const WORDMARK = 'Cadre <b>Systems</b>';

// Top bar and footer. `at` turns a home page section ('#faq') into an href:
// itself on the home page, '/#faq' on the others.
const header = (at, home) => topbar({ lower: COLORS.steel, wordmark: WORDMARK, home, links: [['#products', 'Products'], ['#work', 'In use'], ['#about', 'About'], ['#faq', 'Questions']].map(([h, t]) => [at(h), t]), cta: { href: at('#contact'), label: 'Talk to us' } });

const footer = (at, link) => insetFooter({
    lower: COLORS.steel, wordmark: WORDMARK,
    blurb: 'Software that runs student organizations. Home of CadetCadre, built for JROTC. ClubCadre, for every club, is coming in 2027.',
    columns: [
      ['Products', [['https://cadetcadre.com', 'CadetCadre'], ['https://clubcadre.com', 'ClubCadre']]],
      ['Company', [[at('#about'), 'About'], [at('#faq'), 'Questions'], [link('/privacy'), 'Privacy'], [link('/terms'), 'Terms']]],
      ['Get in touch', [[at('#contact'), 'Contact Cadre Systems'], ['https://cadetcadre.com/request', 'Request your JROTC unit'], ['https://clubcadre.com/#signup', 'Get early access for clubs']]],
    ],
    fine: 'Independent. Not affiliated with or endorsed by the U.S. military or any school district.',
    giant: 'Cadre Systems',
  });

export function cadreSystemsPage({ nonce, noindex, turnstileKey, link = (p) => p }) {
  const body = `
<div id="top"></div>
${header((h) => h)}
<main>
${hero({
    proof: `<span class="stack" aria-hidden="true"><span>${mark(COLORS.steel, 22)}</span><span>${mark(COLORS.brass, 22)}</span><span>${mark(COLORS.green, 22)}</span></span><span><b>Built by JROTC cadets</b>CadetCadre is live, ClubCadre opens in 2027</span>`,
    title: 'Software that runs <span class="hl">student organizations</span>',
    sub: 'We build the tools schools use to run JROTC units, clubs and honor societies, so students can lead and the adults in charge know what is happening.',
    ctas: '<a class="btn btn--primary" href="#contact">Talk to us</a><a class="btn btn--line" href="#products">See our products</a>',
    cards: FEATURES.map((f) => [f.mockup, f.tone, f.label, link(featurePath(f))]),
  })}

${programStrip('For every program students lead', PROGRAMS)}

${statement({ id: 'about', text: STATEMENT, lower: COLORS.steel, name: 'Cadre Systems', note: 'Started inside a high school JROTC unit' })}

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

${faqSection({
    sub: 'What schools ask us most. If yours isn’t here, write to us.',
    cta: '<a class="btn btn--primary" href="#contact">Ask a question</a>',
    groups: FAQ,
  })}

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
${footer((h) => h, link)}
${scripts({ nonce, turnstileKey })}
${motionScript(nonce)}
${revealScript(nonce)}`;
  return page({
    title: 'Cadre Systems · Software that runs student organizations',
    description: 'Cadre Systems builds software for school programs that students lead: CadetCadre for JROTC, and ClubCadre for every club, coming 2027.',
    canonical: 'https://cadresystems.org/',
    ...searchTags('cadresystems'),
    themeColor: '#FFFFFF',
    nonce, noindex,
    css: baseCss(COLORS.steel, COLORS.blue) + FULL_CSS + EDITORIAL_CSS + THEME,
    body,
  });
}

// /features/<slug>: the page behind a card in the fan. Null when there is none.
export function cadreSystemsFeature(slug, { nonce, noindex, link = (p) => p }) {
  const feature = FEATURES.find((f) => f.slug === slug);
  if (!feature) return null;
  const at = (hash) => `${link('/')}${hash}`;
  const club = feature.product === 'club';
  const ctas = club
    ? '<a class="btn btn--primary" href="https://clubcadre.com/#signup">Get early access</a><a class="btn btn--line" href="https://clubcadre.com">Visit clubcadre.com</a>'
    : '<a class="btn btn--primary" href="https://cadetcadre.com/request">Request your school</a><a class="btn btn--line" href="https://cadetcadre.com">Visit cadetcadre.com</a>';
  return page({
    title: `${feature.label} · Cadre Systems`,
    description: feature.lead,
    canonical: `https://cadresystems.org${featurePath(feature)}`,
    themeColor: '#FFFFFF',
    nonce, noindex,
    css: baseCss(COLORS.steel, COLORS.blue) + FULL_CSS + EDITORIAL_CSS + THEME + FEATURE_CSS,
    body: `${header(at, link('/'))}
${featureMain({ feature, all: FEATURES, link, ctas, status: club ? 'ClubCadre · Coming 2027' : 'CadetCadre · Live now' })}
${footer(at, link)}
${scripts({ nonce })}
${revealScript(nonce)}`,
  });
}
