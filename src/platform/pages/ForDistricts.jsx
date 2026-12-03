import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import PageHero from './PageHero';

export default function ForDistricts() {
  return (
    <>
      <PageHero eyebrow="For districts" title="Every unit in your district, in one view">
        District staff see enrollment, staffing and activity across all their JROTC units, without asking each school for a report.
      </PageHero>

      <section className="cc-band">
        <div className="cc-wrap cc-split">
          <div>
            <p className="cc-eyebrow">District view</p>
            <h2 className="cc-h2">Read-only, across every school</h2>
            <p className="cc-lead">
              Each school runs its own unit. District accounts can look across all of them but can't change a school's records.
            </p>
          </div>
          <ul className="cc-checklist">
            {[
              'Cadet enrollment by school and LET level',
              'Unit leadership and staffing',
              'Events, service hours and team activity',
              'One login for district staff',
              'Schools keep control of their own data',
            ].map(t => <li key={t}><Check size={18} />{t}</li>)}
          </ul>
        </div>
      </section>

      <section className="cc-band cc-band--navy">
        <div className="cc-wrap cc-cta">
          <p className="cc-eyebrow">District plans</p>
          <h2 className="cc-h2">Bring your district on board</h2>
          <p className="cc-lead">Tell us about your district and its units, and we'll set up your district view.</p>
          <div className="cc-hero__ctas">
            <Link to="/contact" className="cc-btn cc-btn--primary">Contact us</Link>
            <Link to="/request" className="cc-btn cc-btn--ghost">Request a single school</Link>
          </div>
        </div>
      </section>
    </>
  );
}
