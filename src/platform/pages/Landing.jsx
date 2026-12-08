import React, { useEffect, useRef, useState } from 'react';
import HeroGlow from '../HeroGlow';
import { Link } from 'react-router-dom';
import { BRAND, SISTER } from '../brand';
import {
  Users, Award, CalendarDays, Package, Trophy, UserCircle, Globe, Check, ArrowRight, Building2, Landmark,
} from 'lucide-react';

// Staff sections in the hero strip. Hover, click or tap one to open its panel.
const STAFF = [
  { key: 's1', label: 'S1 Personnel', title: 'S1 Personnel',
    body: 'Keep the people side of the battalion in order.',
    points: ['Battalion roster and cadet profiles', 'Account approvals and position assignments', 'Promotion boards and awards registry', 'Camp attendance, participation and meeting logs'] },
  { key: 's2', label: 'S2 Security', title: 'S2 Security',
    body: 'Inspect and account for sensitive equipment.',
    points: ['List of inspectable items, like drill rifles and cabinets', 'Assign inspections to S2 assistants', 'Checklists with notes and photos', 'Review, approve or send back each inspection'] },
  { key: 's3', label: 'S3 Operations', title: 'S3 Operations',
    body: 'Plan the training schedule and track how it went.',
    points: ['Unit events calendar', 'After-action reviews', 'Honor company standings', 'Leadership calendar and tasks'] },
  { key: 's4', label: 'S4 Logistics', title: 'S4 Logistics',
    body: 'Issue uniforms and handle supply without a spreadsheet.',
    points: ['Uniform sizes for every cadet', 'Uniform items and cadet uniform requests', 'Supply requests and orders', 'Inspection (AFI) prep'] },
  { key: 's5', label: 'S5 Public Affairs', title: 'S5 Public Affairs',
    body: 'Run your unit\'s public face.',
    points: ['Edit your unit\'s public site', 'Photo galleries and newsletters', 'Leadership and team pages', 'Announcements to the battalion'] },
  { key: 's6', label: 'S6 Technology', title: 'S6 Technology',
    body: 'Keep the portal running for everyone.',
    points: ['Battalion stats at a glance', 'Activity log of who changed what', 'Sign-in notices and feedback from cadets', 'Setup checklist for new units'] },
  { key: 'co', label: 'Company Command', title: 'Company Command',
    body: 'Commanders, XOs and first sergeants run their own company.',
    points: ['Company roster and chain of command', 'Company announcements', 'Attendance and service hours', 'Supply and uniform requests for their cadets'] },
];

function StaffStrip() {
  // S1 shows by default. Hovering (mouse) previews a section; click or tap
  // picks it, and the strip falls back to the picked one when the mouse leaves.
  const [picked, setPicked] = useState('s1');
  const [hovered, setHovered] = useState(null);
  const canHover = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches;
  const open = hovered || picked;
  const current = STAFF.find(s => s.key === open) || STAFF[0];
  return (
    <div className="cc-strip" onMouseLeave={() => setHovered(null)}>
      <div className="cc-wrap cc-strip__row" role="tablist" aria-label="What each staff section gets">
        {STAFF.map(s => (
          <button key={s.key} type="button" role="tab" className={open === s.key ? 'on' : ''}
            aria-selected={open === s.key} aria-controls="cc-staff-panel"
            onMouseEnter={() => canHover && setHovered(s.key)}
            onClick={() => setPicked(s.key)}>
            {s.label}
          </button>
        ))}
      </div>
      <div id="cc-staff-panel" className="cc-staff is-open" role="tabpanel" aria-live="polite" aria-label={current.title}>
        <div className="cc-wrap cc-staff__inner" key={current.key}>
          <div>
            <h3 className="cc-h3">{current.title}</h3>
            <p className="cc-body">{current.body}</p>
          </div>
          <ul>{current.points.map(p => <li key={p}><Check size={15} />{p}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: Users, title: 'Roster and personnel',
    body: 'Every cadet in one roster, organized by company, platoon and squad.',
    points: ['Rank, position and LET level', 'Cadet profiles and history', 'Role-based access for every staff section'],
  },
  {
    icon: Award, title: 'Boards and awards',
    body: 'Run promotion boards and track every ribbon a cadet earns.',
    points: ['Promotion and scholarship boards', 'Ribbon and awards registry', 'Achievement wall'],
  },
  {
    icon: CalendarDays, title: 'Calendar and comms',
    body: 'Put the training schedule and the word out in one place.',
    points: ['Events and leadership calendar', 'Announcements, polls and forms', 'Newsletters and meeting logs'],
  },
  {
    icon: Package, title: 'Logistics',
    body: 'Issue uniforms and handle supply without the spreadsheet.',
    points: ['Uniform sizes and requests', 'Supply requests and orders', 'Inspection prep'],
  },
  {
    icon: Trophy, title: 'Teams and programs',
    body: 'Track drill, raiders, color guard and everything else your unit runs.',
    points: ['Teams and rosters', 'Attendance and service hours', 'Camps, fundraisers and Cadet Challenge'],
  },
  {
    icon: UserCircle, title: 'Cadet portal',
    body: 'Each cadet signs in to see their duties, profile and documents.',
    points: ['My duties and announcements', 'Study guides and quizzes', 'Two-factor sign-in for staff'],
  },
];

// Hero preview of the portal, with sample data. Cycles through a few screens
// on its own; clicking a sidebar item jumps there and stops the cycle.
// Reduced-motion visitors get no auto-cycle.
const SCREENS = [
  {
    key: 'roster', label: 'Roster', path: 'roster', title: 'Battalion Roster',
    stats: [['142', 'Cadets'], ['4', 'Companies'], ['12', 'On staff']],
    cols: ['Cadet', 'Rank', 'Position'],
    rows: [
      ['Rivera, M.', 'C/CPT', 'Alpha Co · Commander'],
      ['Okafor, J.', 'C/1SG', 'Alpha Co · First Sergeant'],
      ['Nguyen, L.', 'C/SFC', '1st Platoon · Sergeant'],
      ['Patel, A.', 'C/SSG', '1st Squad · Leader'],
      ['Brooks, T.', 'C/CPL', '2nd Squad · Team Leader'],
    ],
  },
  {
    key: 'boards', label: 'Boards', path: 'boards', title: 'Promotion Board',
    stats: [['9', 'Scheduled'], ['6', 'Passed'], ['Dec 12', 'Next board']],
    cols: ['Cadet', 'For', 'Result'],
    rows: [
      ['Brooks, T.', 'C/SGT', 'Passed · 92'],
      ['Kim, S.', 'C/CPL', 'Passed · 88'],
      ['Diaz, R.', 'C/SSG', 'Scheduled'],
      ['Wright, E.', 'C/SGT', 'Scheduled'],
      ['Hassan, O.', 'C/CPL', 'Retest'],
    ],
  },
  {
    key: 'calendar', label: 'Calendar', path: 'calendar', title: 'Training Calendar',
    stats: [['7', 'This week'], ['3', 'Competitions'], ['0600', 'Next PT']],
    cols: ['Event', 'When', 'Who'],
    rows: [
      ['PT test', 'Tue 0600', 'All companies'],
      ['Drill practice', 'Wed 1430', 'Drill team'],
      ['Uniform inspection', 'Thu 0800', 'Alpha, Bravo'],
      ['Raider meet', 'Sat 0700', 'Raiders'],
      ['Staff meeting', 'Mon 1500', 'Battalion staff'],
    ],
  },
  {
    key: 'logistics', label: 'Logistics', path: 'supply', title: 'Uniform Issue',
    stats: [['118', 'Issued'], ['14', 'Requests'], ['5', 'Low stock']],
    cols: ['Item', 'Size', 'Status'],
    rows: [
      ['ASU coat', '40R', 'Issued'],
      ['Trousers', '32 x 30', 'Requested'],
      ['Beret', '7 1/4', 'Issued'],
      ['Low quarters', '9.5', 'Back-ordered'],
      ['Belt and buckle', 'One size', 'Issued'],
    ],
  },
  {
    key: 'teams', label: 'Teams', path: 'teams', title: 'Teams',
    stats: [['6', 'Teams'], ['58', 'Members'], ['2nd', 'Last meet']],
    cols: ['Team', 'Captain', 'Members'],
    rows: [
      ['Armed drill', 'Rivera, M.', '12'],
      ['Unarmed drill', 'Kim, S.', '14'],
      ['Raiders', 'Okafor, J.', '10'],
      ['Color guard', 'Patel, A.', '6'],
      ['Academic team', 'Nguyen, L.', '8'],
    ],
  },
];
const CYCLE_MS = 4000;

// Tilts the preview card in 3D toward the cursor while it moves over the hero,
// with a soft glare. Desktop pointers only (the card is flat under 980px). The
// tilt follows the user's own hand, so it stays on with Reduce Motion, just
// gentler and without the glare. Only the card moves; the background stays put.
function useTilt(cardRef, areaRef) {
  useEffect(() => {
    const card = cardRef.current, area = areaRef?.current;
    if (!card || !area || !window.matchMedia) return undefined;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 980px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const REST = { x: 2, y: -6 };
    const cur = { x: REST.x, y: REST.y, g: 0, gx: 50, gy: 0 }, tgt = { ...cur };
    let raf = 0;
    const clamp = v => Math.max(-1, Math.min(1, v));
    const step = () => {
      let done = true;
      for (const k of Object.keys(cur)) {
        const d = tgt[k] - cur[k];
        if (Math.abs(d) > 0.01) { done = false; cur[k] += d * 0.12; } else cur[k] = tgt[k];
      }
      const s = card.style;
      s.setProperty('--rx', `${cur.x.toFixed(2)}deg`); s.setProperty('--ry', `${cur.y.toFixed(2)}deg`);
      s.setProperty('--glare', cur.g.toFixed(3)); s.setProperty('--gx', `${cur.gx.toFixed(1)}%`); s.setProperty('--gy', `${cur.gy.toFixed(1)}%`);
      raf = done ? 0 : requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    const move = (e) => {
      if (!fine.matches || e.pointerType === 'touch') return;
      const MAX = still.matches ? 6 : 12;
      const r = card.getBoundingClientRect();
      const nx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
      const ny = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
      Object.assign(tgt, { x: -ny * MAX, y: nx * MAX, g: still.matches ? 0 : 1, gx: 50 + nx * 50, gy: 50 + ny * 50 });
      kick();
    };
    const leave = () => { Object.assign(tgt, { x: REST.x, y: REST.y, g: 0 }); kick(); };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerleave', leave);
    return () => { area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, [cardRef, areaRef]);
}

function PortalPreview({ heroRef }) {
  const cardRef = useRef(null);
  useTilt(cardRef, heroRef);
  const [i, setI] = useState(0);
  const [pinned, setPinned] = useState(false);
  const [hovering, setHovering] = useState(false);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (pinned || hovering || reduceMotion) return undefined;
    const t = setTimeout(() => setI(n => (n + 1) % SCREENS.length), CYCLE_MS);
    return () => clearTimeout(t);
  }, [i, pinned, hovering, reduceMotion]);

  const sc = SCREENS[i];
  const pick = (n) => { setI(n); setPinned(true); };

  return (
    <div className="cc-mock" ref={cardRef} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
      <div className="cc-mock__bar">
        <div className="cc-mock__dots"><i /><i /><i /></div>
        <div className="cc-mock__url">cadetcadre.com/admin/{sc.path}</div>
      </div>
      <div className="cc-mock__body">
        <div className="cc-mock__side" role="tablist" aria-label="Portal preview screens">
          {SCREENS.map((x, n) => (
            <button key={x.key} type="button" role="tab" aria-selected={n === i} aria-controls="cc-mock-screen"
              className={n === i ? 'on' : ''} onClick={() => pick(n)}>
              {x.label}
              {n === i && !pinned && !reduceMotion && <i className="cc-mock__timer" style={{ animationPlayState: hovering ? 'paused' : 'running' }} key={`${x.key}-${hovering}`} />}
            </button>
          ))}
        </div>
        <div className="cc-mock__main" id="cc-mock-screen" role="tabpanel" aria-label={`${sc.title}, sample data`} key={sc.key}>
          <div className="cc-mock__head">
            <div className="cc-mock__title">{sc.title}</div>
            <div className="cc-mock__chip">Sample unit</div>
          </div>
          <div className="cc-mock__stats">
            {sc.stats.map(([v, l]) => <div className="cc-mock__stat" key={l}><b>{v}</b><small>{l}</small></div>)}
          </div>
          <div className="cc-mock__table">
            <div className="cc-mock__row">{sc.cols.map(c => <span key={c}>{c}</span>)}</div>
            {sc.rows.map(r => (
              <div className="cc-mock__row" key={r[0]}>
                <span>{r[0]}</span><span className="rank">{r[1]}</span><span>{r[2]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const heroRef = useRef(null);
  return (
    <>
      {/* Hero */}
      <section className="cc-band--navy cc-hero-band" ref={heroRef}>
        <HeroGlow />
        <div className="cc-wrap cc-hero">
          <div className="cc-hero__grid">
            <div>
              <p className="cc-pill">The command portal for JROTC programs</p>
              <h1 className="cc-h1"><span className="cc-brass">Command</span> your program.</h1>
              <p className="cc-lead">
                CadetCadre gives your unit one place to run the roster, boards, calendar, logistics and teams.
                Built by cadets, for every program from platoon to brigade.
              </p>
              <div className="cc-hero__ctas">
                <Link to="/request" className="cc-btn cc-btn--primary">Request your school <ArrowRight size={18} /></Link>
                <Link to="/features" className="cc-btn cc-btn--ghost">See features</Link>
              </div>
              <p className="cc-hero__note">Already on CadetCadre? <Link to="/login" className="cc-link">Log in</Link></p>
            </div>
            <PortalPreview heroRef={heroRef} />
          </div>
        </div>
        <StaffStrip />
      </section>

      {/* Features */}
      <section className="cc-band">
        <div className="cc-wrap">
          <div className="cc-section-head">
            <p className="cc-eyebrow">One portal, every staff section</p>
            <h2 className="cc-h2">Everything your battalion runs on</h2>
            <p className="cc-lead">Each cadet sees what their position needs, from a squad leader to the battalion commander and the SAI.</p>
          </div>
          <div className="cc-grid cc-grid--3">
            {FEATURES.map(({ icon: Icon, title, body, points }) => (
              <article className="cc-card" key={title}>
                <span className="cc-card__icon"><Icon size={20} /></span>
                <h3 className="cc-h3">{title}</h3>
                <p className="cc-body">{body}</p>
                <ul>{points.map(p => <li key={p}><Check size={15} />{p}</li>)}</ul>
              </article>
            ))}
          </div>
          <p style={{ marginTop: 28 }}><Link to="/features" className="cc-link">All features <ArrowRight size={16} /></Link></p>
        </div>
      </section>

      {/* Unit public site */}
      <section className="cc-band cc-band--surface">
        <div className="cc-wrap cc-split">
          <div>
            <p className="cc-eyebrow">Your unit's own website</p>
            <h2 className="cc-h2">A public site for every unit</h2>
            <p className="cc-lead">
              Every school gets its own address with its name, colors and photos. Post your leadership, teams, events
              and how to join. Staff update it from the portal, no web developer needed.
            </p>
          </div>
          <div className="cc-urls" aria-label="Example unit addresses">
            {['lincoln', 'westfield', 'riverside'].map(s => (
              <div className="cc-url" key={s}>
                <Globe size={18} />
                <span className="cc-url__text"><span className="cc-url__sub">{s}</span><b>.cadetcadre.com</b></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Audiences */}
      <section className="cc-band">
        <div className="cc-wrap">
          <div className="cc-section-head">
            <p className="cc-eyebrow">Who it's for</p>
            <h2 className="cc-h2">From one unit to a whole district</h2>
          </div>
          <div className="cc-grid cc-grid--2">
            <article className="cc-card cc-aud">
              <span className="cc-card__icon"><Building2 size={20} /></span>
              <h3 className="cc-h3">For schools</h3>
              <p className="cc-body">
                Set up your unit, invite your cadre and cadets with a sign-up code, and give every staff section
                its own tools.
              </p>
              <Link to="/for-schools" className="cc-btn cc-btn--ghost">For schools <ArrowRight size={16} /></Link>
            </article>
            <article className="cc-card cc-aud">
              <span className="cc-card__icon"><Landmark size={20} /></span>
              <h3 className="cc-h3">For districts</h3>
              <p className="cc-body">
                See enrollment, staffing and activity across every unit in your district, read-only, without asking each
                school for a report.
              </p>
              <Link to="/for-districts" className="cc-btn cc-btn--ghost">For districts <ArrowRight size={16} /></Link>
            </article>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="cc-band cc-band--navy">
        <div className="cc-wrap">
          <div className="cc-section-head">
            <p className="cc-eyebrow">Getting started</p>
            <h2 className="cc-h2">Stand up your unit in three steps</h2>
          </div>
          <div className="cc-steps">
            <div className="cc-step">
              <div className="cc-step__n">Step 01</div>
              <h3 className="cc-h3">Request your school</h3>
              <p className="cc-body">An instructor fills out a short form with the school, branch and the address you want.</p>
            </div>
            <div className="cc-step">
              <div className="cc-step__n">Step 02</div>
              <h3 className="cc-h3">We verify and approve</h3>
              <p className="cc-body">CadetCadre confirms the request comes from your program, then opens your unit.</p>
            </div>
            <div className="cc-step">
              <div className="cc-step__n">Step 03</div>
              <h3 className="cc-h3">Bring in your battalion</h3>
              <p className="cc-body">Share your sign-up code, approve cadets as they join and assign their positions.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="cc-band">
        <div className="cc-wrap cc-cta">
          <p className="cc-eyebrow">Built for the battalion</p>
          <h2 className="cc-h2">The system your program deserves.</h2>
          <p className="cc-lead">Request your school today. Questions about pricing or district plans? Get in touch.</p>
          <div className="cc-hero__ctas">
            <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
            <Link to="/contact" className="cc-btn cc-btn--ghost">Contact us</Link>
          </div>
          <p className="cc-hero__note" style={{ marginTop: 28 }}>
            Clubs coming in {SISTER.when}: {SISTER.name}, {SISTER.pitch}, from {BRAND.company}.{' '}
            <Link to="/contact" className="cc-link">Tell us about your school</Link>
          </p>
        </div>
      </section>
    </>
  );
}
