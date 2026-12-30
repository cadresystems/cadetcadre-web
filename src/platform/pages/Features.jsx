import React from 'react';
import { Link } from 'react-router-dom';
import { Users, Award, CalendarDays, Package, Trophy, UserCircle, Globe, ShieldCheck, ArrowUpRight } from 'lucide-react';
import PageHero from './PageHero';
import { Frame, Ticks } from '../Editorial';
import { FEATURES, featurePath } from '../features';
import { useRise } from '../motion';

const GROUPS = [
  { icon: Users, title: 'Roster and personnel', points: [
    'Battalion roster by company, platoon and squad', 'Rank, position and LET level for every cadet',
    'Cadet profiles, portraits and history', 'Printable rosters', 'Account approval and role assignment'] },
  { icon: Award, title: 'Boards and awards', points: [
    'Promotion board scheduling and results', 'Scholarship board', 'Ribbon and awards registry',
    'Ribbon recommendations from staff', 'Achievement wall'] },
  { icon: CalendarDays, title: 'Calendar and communication', points: [
    'Unit events calendar', 'Leadership calendar and tasks', 'Announcements by battalion or company',
    'Polls and forms', 'Newsletters, meeting logs and after-action reviews'] },
  { icon: Package, title: 'Logistics', points: [
    'Uniform sizes and issue', 'Uniform requests from cadets', 'Supply requests', 'Unit store orders', 'Inspection (AFI) prep'] },
  { icon: Trophy, title: 'Teams and programs', points: [
    'Drill, raiders, color guard and any team you run', 'Attendance', 'Service hours',
    'Camps and fundraisers', 'Cadet Challenge results'] },
  { icon: UserCircle, title: 'Cadet portal', points: [
    'My duties, announcements and leadership', 'Documents and study guides', 'Knowledge and mindset quizzes',
    'Profile and portrait', 'Works on any phone'] },
  { icon: Globe, title: 'Your unit\'s public site', points: [
    'Your own address: yourschool.cadetcadre.com', 'Leadership, teams, events and photos',
    'How to join and cadet info pages', 'Edited by your S5 from the portal'] },
  { icon: ShieldCheck, title: 'Security', points: [
    'Each school\'s data is kept apart from every other school', 'Access set by role, from cadet to SAI',
    'Two-factor sign-in for staff', 'Activity log for the S6'] },
];

export default function Features() {
  useRise();
  return (
    <>
      <PageHero title="Everything your battalion runs on"
        ctas={<>
          <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
          <Link to="/for-districts" className="cc-btn cc-btn--ghost">For districts</Link>
        </>}>
        One portal for every staff section, with each cadet seeing what their position needs.
      </PageHero>

      <section className="sec">
        <div className="wrap">
          <div className="more more--two">
            {FEATURES.map(f => (
              <Link key={f.slug} to={featurePath(f)}>
                <Frame mockup={f.mockup} tone={f.tone} />
                <b>{f.label}<ArrowUpRight aria-hidden /></b>
                <p>{f.title}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="sec band">
        <div className="wrap">
          <div className="head-c">
            <h2 className="h2">The full list</h2>
            <p className="sub">Everything included, for every unit.</p>
          </div>
          <div className="all">
            {GROUPS.map(({ icon: Icon, title, points }) => (
              <article className="tile" key={title}>
                <h3><Icon aria-hidden strokeWidth={1.8} />{title}</h3>
                <Ticks items={points} />
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
