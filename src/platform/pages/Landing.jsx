import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, CalendarDays, ArrowUpRight, Award, Package, UserCircle, Flag, Medal, Mountain, GraduationCap, HeartHandshake, Tent, Target,
  ShieldCheck, Layers, UserCheck, LogIn, Search,
} from 'lucide-react';
import { BRAND, SISTER } from '../brand';
import { Mark } from '../Brand';
import { FanHero, Faq, Frame, Statement, Strip, Ticks } from '../Editorial';
import PortalPreview from '../PortalPreview';
import { FEATURES, featurePath } from '../features';
import { tabKeys, useRise } from '../motion';

const PROGRAMS = [
  [Flag, 'Color guard'], [Medal, 'Drill teams'], [Mountain, 'Raiders'], [GraduationCap, 'Academic teams'],
  [HeartHandshake, 'Service projects'], [Tent, 'Summer camps'], [Target, 'Marksmanship'],
];

const STATEMENT = 'A JROTC battalion has companies, staff sections and a chain of command. Too many still run on group chats and spreadsheets. CadetCadre gives every cadet, staff section and instructor one place to do their job.';

const TILES = [
  [Users, 'Roster and personnel', 'Every cadet in one roster, organized by company, platoon and squad.', ['Rank and position', 'LET level', 'Cadet profiles']],
  [Award, 'Boards and awards', 'Run promotion boards and track every ribbon a cadet earns.', ['Promotion boards', 'Ribbon rack', 'Scholarships']],
  [CalendarDays, 'Calendar and comms', 'Put the training schedule and the word out in one place.', ['Events', 'Announcements', 'Polls and forms']],
  [Package, 'Logistics', 'Issue uniforms and handle supply without the spreadsheet.', ['Uniform sizes', 'Requests', 'Inspection prep']],
];

// What each staff section gets. n is the short name in front of the button.
const STAFF = [
  { n: 'S1', label: 'Personnel', mockup: 'approve', tone: 't-steel', body: 'Keep the people side of the battalion in order.',
    points: ['Battalion roster and cadet profiles', 'Account approvals and position assignments', 'Promotion boards and awards registry', 'Camp attendance, participation and meeting logs'] },
  { n: 'S2', label: 'Security', mockup: 'inspection', tone: 't-mist', body: 'Inspect and account for sensitive equipment.',
    points: ['List of inspectable items, like drill rifles and cabinets', 'Assign inspections to S2 assistants', 'Checklists with notes and photos', 'Review, approve or send back each inspection'] },
  { n: 'S3', label: 'Operations', mockup: 'calendar', tone: 't-brass', body: 'Plan the training schedule and track how it went.',
    points: ['Unit events calendar', 'After-action reviews', 'Honor company standings', 'Leadership calendar and tasks'] },
  { n: 'S4', label: 'Logistics', mockup: 'uniforms', tone: 't-steel', body: 'Issue uniforms and handle supply without a spreadsheet.',
    points: ['Uniform sizes for every cadet', 'Uniform items and cadet uniform requests', 'Supply requests and orders', 'Inspection (AFI) prep'] },
  { n: 'S5', label: 'Public Affairs', mockup: 'site', tone: 't-mist', body: 'Run your unit’s public face.',
    points: ['Edit your unit’s public site', 'Photo galleries and newsletters', 'Leadership and team pages', 'Announcements to the battalion'] },
  { n: 'S6', label: 'Technology', mockup: 'activity', tone: 't-brass', body: 'Keep the portal running for everyone.',
    points: ['Battalion stats at a glance', 'Activity log of who changed what', 'Sign-in notices and feedback from cadets', 'Setup checklist for new units'] },
  { n: 'Co', label: 'Company Command', mockup: 'unit', tone: 't-blue', body: 'Commanders, XOs and first sergeants run their own company.',
    points: ['Company roster and chain of command', 'Company announcements', 'Attendance and service hours', 'Supply and uniform requests for their cadets'] },
];

const WORK = [
  { mockup: 'approve', tone: 't-navy', meta: 'For schools', title: 'Bring in your battalion with one sign-up code', to: '/for-schools', wide: true },
  { mockup: 'board', tone: 't-steel', meta: 'Promotion boards', title: 'Score a board as it happens', to: '/features/promotion-boards' },
  { mockup: 'awards', tone: 't-brass', meta: 'Ribbons and awards', title: 'Every ribbon, from recommended to issued', to: '/features/awards' },
  { mockup: 'district', tone: 't-mist', meta: 'For districts', title: 'See every unit in your district in one view', to: '/for-districts', wide: true },
];

const WHY = [
  [ShieldCheck, 'Student data stays the school’s', 'No ads and no selling data. Your school owns its records.'],
  [Layers, 'Works beside what you have', 'It handles the day-to-day around the official systems your program reports in.'],
  [UserCheck, 'Cadets lead, instructors approve', 'Access follows the chain of command, and instructors have the final say.'],
  [UserCircle, 'Built by cadets', 'CadetCadre started inside a high school JROTC battalion, made by the people using it.'],
];

const FAQ = [
  ['Getting started', [
    ['How does a school start?', <>An instructor fills out the <Link to="/request">request form</Link>. We confirm the request comes from your program, then open your unit.</>],
    ['What does it cost?', <>JROTC programs can start with a free one-semester pilot, with no setup cost. After that it is one price per school year. <Link to="/contact">Send us a note</Link> and we will go over it with you.</>],
    ['Do we have to stop using our current systems?', 'No. CadetCadre sits beside the official systems your program reports in and handles the day-to-day work around them.'],
    ['Do cadets need to install anything?', 'No. It runs in the browser, on a phone or a computer.'],
  ]],
  ['Your unit', [
    ['Which branches is it for?', 'Any JROTC program: Army, Air Force, Navy or Marine Corps.'],
    ['Can we use our own companies and positions?', 'Yes. You set up your companies, positions and staff sections, and each person gets the tools for their position.'],
    ['Who can change our public site?', 'Whoever your instructors allow, usually S5. Changes stay a draft until someone publishes them.'],
    ['Can our whole district use it?', <>Yes. District staff get <Link to="/for-districts">their own view</Link> across every unit.</>],
  ]],
  ['Student data', [
    ['Who owns the records?', 'The school does.'],
    ['Do you sell data or show ads?', 'No, never.'],
    ['Who can see a cadet’s information?', 'Only people whose position calls for it. Each school is kept apart from every other school, and people who can see others’ records use two-step sign-in.'],
    ['Is this an official military site?', 'No. CadetCadre is independent and is not affiliated with or endorsed by the U.S. military or any school district.'],
  ]],
];

function StaffSections() {
  const [i, setI] = useState(0);
  const s = STAFF[i];
  return (
    <div className="staff">
      <div className="staff-list" role="tablist" aria-label="Staff sections">
        {STAFF.map((x, n) => (
          <button key={x.n} type="button" role="tab" id={`staff-${n}`} aria-selected={n === i} aria-controls="staff-panel" tabIndex={n === i ? 0 : -1}
            onClick={() => setI(n)} onKeyDown={(e) => tabKeys(e, n, STAFF.length, setI)}>
            <b>{x.n}</b>{x.label}
          </button>
        ))}
      </div>
      <div className="staff-panel" id="staff-panel" role="tabpanel" aria-labelledby={`staff-${i}`}>
        <div>
          <h3>{s.label}</h3>
          <p>{s.body}</p>
          <Ticks items={s.points} />
        </div>
        <Frame key={s.n} mockup={s.mockup} tone={s.tone} />
      </div>
    </div>
  );
}

export default function Landing() {
  const demoRef = useRef(null);
  const [paused, setPaused] = useState(false);
  useRise();
  return (
    <div className={paused ? 'paused' : undefined}>
      <FanHero
        proof={<>
          <span className="stack" aria-hidden="true"><span><Mark size={22} /></span></span>
          <span><b>Live now for JROTC units</b>Built by cadets, inside a real battalion</span>
        </>}
        title={<>Command your <span className="hl">program</span></>}
        sub="CadetCadre gives your unit one place to run the roster, boards, calendar, logistics and teams, from one platoon to a whole district."
        ctas={<>
          <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
          <Link to="/features" className="cc-btn cc-btn--ghost">See features</Link>
        </>}
        cards={FEATURES.map(f => ({ mockup: f.mockup, tone: f.tone, label: f.label, to: featurePath(f) }))}
        paused={paused} onPause={() => setPaused(p => !p)}
      />

      <Strip title="For everything your unit runs" items={PROGRAMS} />

      <Statement text={STATEMENT}>
        <span aria-hidden="true"><Mark size={32} /></span>
        <span>{BRAND.name}<small>Made by {BRAND.company}, a company started by cadets</small></span>
      </Statement>

      <section className="sec band">
        <div className="wrap">
          <div className="head-c">
            <h2 className="h2">Everything your battalion runs on</h2>
            <p className="sub">Each cadet sees what their position needs, from a squad leader to the battalion commander and the SAI.</p>
          </div>
          <div className="bento">
            <article className="tile tile--big tile--demo" ref={demoRef}>
              <div className="shot"><PortalPreview areaRef={demoRef} /></div>
              <h3>One portal for the whole unit</h3>
              <p>Try it: pick a page to see what a sample unit looks like inside.</p>
            </article>
            {TILES.map(([Icon, t, d, tags]) => (
              <article className="tile" key={t}>
                <h3><Icon aria-hidden strokeWidth={1.8} />{t}</h3>
                <p>{d}</p>
                <div className="tags">{tags.map(x => <span key={x}>{x}</span>)}</div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="head-s">
            <h2 className="h2">Every staff section has its own tools</h2>
            <p className="sub">Pick a section to see what it gets.</p>
          </div>
          <StaffSections />
        </div>
      </section>

      <section className="sec sec--flush">
        <div className="wrap">
          <div className="head-s">
            <h2 className="h2">What it looks like in use</h2>
            <p className="sub">Shown with made-up names and schools.</p>
          </div>
          <div className="work">
            {WORK.map(w => (
              <article key={w.title}>
                <Frame mockup={w.mockup} tone={w.tone} className={w.wide ? 'frame--wide' : ''} />
                <div className="cap">
                  <div><p className="meta">{w.meta}</p><h3>{w.title}</h3></div>
                  <Link className="round" to={w.to} aria-label={`${w.meta}: ${w.title}`}><ArrowUpRight aria-hidden /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="sec band">
        <div className="wrap">
          <div className="head-c">
            <h2 className="h2">Why schools can trust it</h2>
            <p className="sub">Cadet records are student records, so these rules shape everything we build.</p>
          </div>
          <div className="why">
            {WHY.map(([Icon, t, d]) => (
              <div className="tile" key={t}><span className="icon"><Icon aria-hidden strokeWidth={1.8} /></span><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap pilot">
          <div>
            <h2 className="h2">Try it with your unit first</h2>
            <p className="sub">Run CadetCadre for one semester, free, with no setup cost. Keep it only if it makes the work easier.</p>
            <div className="ctas">
              <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
              <Link to="/for-schools" className="cc-btn cc-btn--ghost">For schools</Link>
            </div>
          </div>
          <div className="art">
            <ol className="steps">
              <li><i>1</i><span><b>Request your school</b>An instructor answers a few short questions.</span></li>
              <li><i>2</i><span><b>We verify and approve</b>We confirm the request comes from your program, then open your unit.</span></li>
              <li><i>3</i><span><b>Bring in your battalion</b>Share your sign-up code and approve cadets as they join.</span></li>
            </ol>
          </div>
        </div>
      </section>

      <Faq
        sub="What instructors ask before they start. If yours isn’t here, write to us."
        cta={<Link to="/contact" className="cc-btn cc-btn--primary">Ask a question</Link>}
        groups={FAQ}
      />

      <section className="sec">
        <div className="wrap contact contact--cta">
          <div className="art">
            <svg className="mark" viewBox="0 0 64 64" fill="none" aria-hidden="true" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="10,36 32,14 54,36" stroke="#1B6CA8" /><polyline points="10,50 32,28 54,50" stroke="#C9A84C" />
            </svg>
            <Link to="/login"><span className="icon"><LogIn aria-hidden /></span><span><b>Already on CadetCadre?</b><small>Log in to your unit’s portal</small></span></Link>
            <Link to="/find"><span className="icon"><Search aria-hidden /></span><span><b>Looking for a school?</b><small>Find a unit’s public site</small></span></Link>
          </div>
          <div>
            <h2 className="h2">The system your program deserves</h2>
            <p className="sub">Request your school today. Questions about pricing or district plans? Get in touch and we will reply by email.</p>
            <div className="ctas">
              <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
              <Link to="/contact" className="cc-btn cc-btn--ghost">Contact us</Link>
            </div>
            <p className="fineprint">
              {SISTER.name}, {SISTER.pitch}, is coming in {SISTER.when}. <a href={`https://${SISTER.domain}`}>Visit {SISTER.domain}</a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
