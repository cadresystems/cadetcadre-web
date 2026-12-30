import React from 'react';
import { Link } from 'react-router-dom';
import PageHero from './PageHero';
import { Frame, Ticks } from '../Editorial';
import { useRise } from '../motion';

export default function ForDistricts() {
  useRise();
  return (
    <>
      <PageHero eyebrow="For districts" title="Every unit in your district, in one view" mockup="district" tone="t-steel"
        ctas={<>
          <Link to="/contact" className="cc-btn cc-btn--primary">Contact us</Link>
          <Link to="/features/district-view" className="cc-btn cc-btn--ghost">How it works</Link>
        </>}>
        District staff see enrollment, staffing and activity across all their JROTC units, without asking each school for a report.
      </PageHero>

      <section className="sec">
        <div className="wrap pilot">
          <div>
            <h2 className="h2">Read-only, across every school</h2>
            <p className="sub">Each school runs its own unit. District accounts can look across all of them but can’t change a school’s records.</p>
          </div>
          <Ticks items={[
            'Cadet enrollment by school and LET level',
            'Unit leadership and staffing',
            'Events, service hours and team activity',
            'One login for district staff',
            'Schools keep control of their own data',
          ]} />
        </div>
      </section>

      <section className="sec band">
        <div className="wrap pilot">
          <Frame mockup="calendar" tone="t-brass" />
          <div>
            <h2 className="h2">Bring your district on board</h2>
            <p className="sub">Tell us about your district and its units, and we’ll set up your district view.</p>
            <div className="ctas">
              <Link to="/contact" className="cc-btn cc-btn--primary">Contact us</Link>
              <Link to="/request" className="cc-btn cc-btn--ghost">Request a single school</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
