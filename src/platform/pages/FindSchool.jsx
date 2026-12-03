import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ArrowUpRight } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { schoolSiteUrl } from '../../lib/site';
import PageHero from './PageHero';

const BRANCH = { army: 'Army JROTC', air_force: 'Air Force JROTC', navy: 'Navy JROTC', marine_corps: 'Marine Corps JROTC' };

export default function FindSchool() {
  const [schools, setSchools] = useState(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    let live = true;
    // Only active schools are readable without signing in.
    supabase.from('schools').select('slug, name, short_name, branch, city, state').eq('status', 'active').order('name')
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setFailed(true);
        setSchools(data || []);
      });
    return () => { live = false; };
  }, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!schools) return [];
    if (!t) return schools;
    return schools.filter(s => [s.name, s.short_name, s.city, s.state, s.slug].some(v => v && v.toLowerCase().includes(t)));
  }, [schools, q]);

  return (
    <>
      <PageHero eyebrow="Find a school" title="Find your unit">
        Look up a school on Cadet Cadre to visit its public site.
      </PageHero>
      <section className="cc-band">
        <div className="cc-wrap cc-narrow">
          <label className="cc-field">
            <span>Search</span>
            <span className="cc-input">
              <Search size={17} aria-hidden />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="School name, city or state" />
            </span>
          </label>

          <div className="cc-list" aria-live="polite">
            {schools === null && <p className="cc-body">Loading schools…</p>}
            {failed && <p className="cc-body">Schools couldn't be loaded. Try again in a moment.</p>}
            {schools && !failed && shown.length === 0 && (
              <p className="cc-body">
                {schools.length === 0 ? 'No schools are listed yet.' : 'No school matches that search.'}{' '}
                Is your unit missing? <Link to="/request" className="cc-link">Request your school</Link>
              </p>
            )}
            {shown.map(s => (
              <a key={s.slug} href={schoolSiteUrl(s.slug)} className="cc-card cc-listitem">
                <span>
                  <b className="cc-h3">{s.name}</b>
                  <span className="cc-listitem__meta">
                    {[BRANCH[s.branch], [s.city, s.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="cc-listitem__go">{s.slug}.cadetcadre.com <ArrowUpRight size={16} /></span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
