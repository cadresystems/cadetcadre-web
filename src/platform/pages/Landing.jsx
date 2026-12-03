import React from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Award, CalendarDays, Package, Trophy, UserCircle, Globe, Check, ArrowRight, Building2, Landmark,
} from 'lucide-react';

const STAFF = ['S1 Personnel', 'S2 Security', 'S3 Operations', 'S4 Logistics', 'S5 Public Affairs', 'S6 Technology', 'Company Command'];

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

function PortalPreview() {
  const rows = [
    ['Rivera, M.', 'C/CPT', 'Alpha Co · Commander'],
    ['Okafor, J.', 'C/1SG', 'Alpha Co · First Sergeant'],
    ['Nguyen, L.', 'C/SFC', '1st Platoon · Sergeant'],
    ['Patel, A.', 'C/SSG', '1st Squad · Leader'],
    ['Brooks, T.', 'C/CPL', '2nd Squad · Team Leader'],
  ];
  return (
    <div className="cc-mock" role="img" aria-label="Preview of the Cadet Cadre portal roster page, with sample data">
      <div className="cc-mock__bar">
        <div className="cc-mock__dots"><i /><i /><i /></div>
        <div className="cc-mock__url">cadetcadre.com/admin/roster</div>
      </div>
      <div className="cc-mock__body">
        <div className="cc-mock__side">
          <span>My Portal</span>
          <span className="on">Roster</span>
          <span>Boards</span>
          <span>Calendar</span>
          <span>Logistics</span>
          <span>Teams</span>
        </div>
        <div className="cc-mock__main">
          <div className="cc-mock__head">
            <div className="cc-mock__title">Battalion Roster</div>
            <div className="cc-mock__chip">Sample unit</div>
          </div>
          <div className="cc-mock__stats">
            <div className="cc-mock__stat"><b>142</b><small>Cadets</small></div>
            <div className="cc-mock__stat"><b>4</b><small>Companies</small></div>
            <div className="cc-mock__stat"><b>12</b><small>On staff</small></div>
          </div>
          <div className="cc-mock__table">
            <div className="cc-mock__row"><span>Cadet</span><span>Rank</span><span>Position</span></div>
            {rows.map(r => (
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
  return (
    <>
      {/* Hero */}
      <section className="cc-band--navy">
        <div className="cc-wrap cc-hero">
          <div className="cc-hero__grid">
            <div>
              <p className="cc-eyebrow">The command portal for JROTC programs</p>
              <h1 className="cc-h1"><span className="cc-brass">Command</span> your program.</h1>
              <p className="cc-lead">
                Cadet Cadre gives your unit one place to run the roster, boards, calendar, logistics and teams.
                Built by cadets, for every program from platoon to brigade.
              </p>
              <div className="cc-hero__ctas">
                <Link to="/request" className="cc-btn cc-btn--primary">Request your school <ArrowRight size={18} /></Link>
                <Link to="/features" className="cc-btn cc-btn--ghost">See features</Link>
              </div>
              <p className="cc-hero__note">Already on Cadet Cadre? <Link to="/login" className="cc-link">Log in</Link></p>
            </div>
            <PortalPreview />
          </div>
        </div>
        <div className="cc-strip">
          <div className="cc-wrap cc-strip__row">
            {STAFF.map(s => <span key={s}>{s}</span>)}
          </div>
        </div>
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
              <p className="cc-body">Cadet Cadre confirms the request comes from your program, then opens your unit.</p>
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
        </div>
      </section>
    </>
  );
}
