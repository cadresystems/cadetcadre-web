import React from 'react';
import { Link } from 'react-router-dom';
import { Check, ArrowRight } from 'lucide-react';
import PageHero from './PageHero';

const WHO = [
  { title: 'Instructors', body: 'See the whole unit at a glance, approve accounts and assign positions.' },
  { title: 'Battalion staff', body: 'Each S-section gets its own tools: S1 personnel, S3 operations, S4 logistics, S5 public affairs, S6 technology.' },
  { title: 'Company command', body: 'Run your company: roster, announcements, attendance and supply.' },
  { title: 'Cadets', body: 'Sign in from any phone to see duties, announcements, documents and study guides.' },
];

export default function ForSchools() {
  return (
    <>
      <PageHero eyebrow="For schools" title="Run your unit from one portal">
        Cadet Cadre replaces the shared drives, group chats and spreadsheets your staff juggles today.
      </PageHero>

      <section className="cc-band">
        <div className="cc-wrap">
          <div className="cc-section-head">
            <p className="cc-eyebrow">Built for every position</p>
            <h2 className="cc-h2">Everyone gets the tools for their job</h2>
          </div>
          <div className="cc-grid cc-grid--2">
            {WHO.map(w => (
              <article className="cc-card" key={w.title}>
                <h3 className="cc-h3">{w.title}</h3>
                <p className="cc-body">{w.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cc-band cc-band--surface">
        <div className="cc-wrap cc-split">
          <div>
            <p className="cc-eyebrow">What you get</p>
            <h2 className="cc-h2">Your unit, set up your way</h2>
          </div>
          <ul className="cc-checklist">
            {[
              'Your own public site at yourschool.cadetcadre.com',
              'Your companies, positions and staff sections',
              'A sign-up code so only your cadets can join',
              'Your unit name and colors on the public site',
            ].map(t => <li key={t}><Check size={18} />{t}</li>)}
          </ul>
        </div>
      </section>

      <section className="cc-band cc-band--navy">
        <div className="cc-wrap">
          <div className="cc-section-head">
            <p className="cc-eyebrow">Getting started</p>
            <h2 className="cc-h2">Three steps to stand up your unit</h2>
          </div>
          <div className="cc-steps">
            <div className="cc-step"><div className="cc-step__n">Step 01</div><h3 className="cc-h3">Request your school</h3>
              <p className="cc-body">An instructor fills out the request form and creates their account.</p></div>
            <div className="cc-step"><div className="cc-step__n">Step 02</div><h3 className="cc-h3">We verify and approve</h3>
              <p className="cc-body">We confirm the request comes from your program, then open your unit.</p></div>
            <div className="cc-step"><div className="cc-step__n">Step 03</div><h3 className="cc-h3">Bring in your battalion</h3>
              <p className="cc-body">Set your sign-up code, share it with cadets and approve them as they join.</p></div>
          </div>
          <div className="cc-hero__ctas">
            <Link to="/request" className="cc-btn cc-btn--primary">Request your school <ArrowRight size={18} /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
