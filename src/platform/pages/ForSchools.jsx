import React from 'react';
import { Link } from 'react-router-dom';
import { Shield, Layers, Users, UserCircle } from 'lucide-react';
import PageHero from './PageHero';
import { Frame, Ticks } from '../Editorial';
import { useRise } from '../motion';

const WHO = [
  [Shield, 'Instructors', 'See the whole unit at a glance, approve accounts and assign positions.'],
  [Layers, 'Battalion staff', 'Each S-section gets its own tools: S1 personnel, S3 operations, S4 logistics, S5 public affairs, S6 technology.'],
  [Users, 'Company command', 'Run your company: roster, announcements, attendance and supply.'],
  [UserCircle, 'Cadets', 'Sign in from any phone to see duties, announcements, documents and study guides.'],
];

const STEPS = [
  ['Request your school', 'An instructor answers a few short questions about the program.'],
  ['We verify and approve', 'We confirm the request comes from your program, then open your unit.'],
  ['Bring in your battalion', 'Set your sign-up code, share it with cadets and approve them as they join.'],
];

export default function ForSchools() {
  useRise();
  return (
    <>
      <PageHero eyebrow="For schools" title="Run your unit from one portal" mockup="unit" tone="t-blue"
        ctas={<>
          <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
          <Link to="/features" className="cc-btn cc-btn--ghost">See features</Link>
        </>}>
        CadetCadre replaces the shared drives, group chats and spreadsheets your staff juggles today.
      </PageHero>

      <section className="sec">
        <div className="wrap pilot">
          <div>
            <h2 className="h2">Your unit, set up your way</h2>
            <Ticks items={[
              'Your own public site at yourschool.cadetcadre.com',
              'Your companies, positions and staff sections',
              'A sign-up code so only your cadets can join',
              'Your unit name and colors on the public site',
            ]} />
            <div className="ctas"><Link to="/features/public-site" className="cc-btn cc-btn--ghost">See the unit website</Link></div>
          </div>
          <Frame mockup="site" tone="t-mist" />
        </div>
      </section>

      <section className="sec band">
        <div className="wrap">
          <div className="head-c"><h2 className="h2">Everyone gets the tools for their job</h2></div>
          <div className="why">
            {WHO.map(([Icon, t, d]) => (
              <div className="tile" key={t}><span className="icon"><Icon aria-hidden strokeWidth={1.8} /></span><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec feat">
        <div className="wrap">
          <h2 className="h2">Three steps to stand up your unit</h2>
          <ol className="how">
            {STEPS.map(([t, d], i) => <li key={t}><i aria-hidden="true">{i + 1}</i><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
          <div className="ctas ctas--left"><Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link></div>
        </div>
      </section>
    </>
  );
}
