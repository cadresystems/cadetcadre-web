import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Check } from 'lucide-react';
import NotFound from '../../pages/NotFound';
import PageHero from './PageHero';
import { Frame } from '../Editorial';
import { FEATURES, featureBySlug, featurePath } from '../features';
import { useRise } from '../motion';

// /features/<slug>: the page a card in the home page's fan opens. What the
// feature is, how it works, who does what, and three more to look at.
export default function FeaturePage() {
  const { slug } = useParams();
  const feature = featureBySlug(slug);
  return feature ? <Feature key={slug} feature={feature} /> : <NotFound />;
}

function Feature({ feature: f }) {
  useRise();
  const at = FEATURES.indexOf(f);
  const others = [1, 2, 3].map(n => FEATURES[(at + n) % FEATURES.length]);
  return (
    <>
      <PageHero back={{ to: '/features', label: 'All features' }} eyebrow={f.label} title={f.title} mockup={f.mockup} tone={f.tone}
        ctas={<>
          <Link to="/request" className="cc-btn cc-btn--primary">Request your school</Link>
          <Link to="/contact" className="cc-btn cc-btn--ghost">Ask a question</Link>
        </>}>
        {f.lead}
      </PageHero>

      <section className="sec feat">
        <div className="wrap">
          <h2 className="h2">How it works</h2>
          <ol className="how">
            {f.steps.map(([t, d], i) => <li key={t}><i aria-hidden="true">{i + 1}</i><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="sec band">
        <div className="wrap whofor">
          <div className="tile">
            <h2>What each person gets</h2>
            <dl>{f.who.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
          </div>
          <div className="tile dark-tile">
            <h2>Good to know</h2>
            <ul>{f.facts.map(t => <li key={t}><Check aria-hidden /><span>{t}</span></li>)}</ul>
          </div>
        </div>
      </section>

      <section className="sec feat">
        <div className="wrap">
          <h2 className="h2">See more features</h2>
          <div className="more">
            {others.map(o => (
              <Link key={o.slug} to={featurePath(o)}><Frame mockup={o.mockup} tone={o.tone} /><b>{o.label}<ArrowUpRight aria-hidden /></b></Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
