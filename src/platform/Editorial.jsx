import React, { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Pause, Play } from 'lucide-react';
import { MOCKUPS } from '../../sites/lib/mockups.js';
import HeroGlow from './HeroGlow';
import { tabKeys, useFan, useFillIn } from './motion';

// Pieces of the public pages' editorial layout. Styles: editorial.css.

// A small product picture, drawn in HTML and shared with cadresystems.org and
// clubcadre.com. Decoration: the text beside it says what it shows.
// The HTML is constant text from our own source (sites/lib/mockups.js), never
// anything a person typed, which is why the no-danger rule is off here only.
function Mockup({ name, className }) {
  // eslint-disable-next-line react/no-danger
  return <div className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: MOCKUPS[name] }} />;
}

export function Frame({ mockup, tone, className = '' }) {
  return <Mockup name={mockup} className={`frame ${tone} ${className}`} />;
}

export function Ticks({ items }) {
  return <ul className="ticks">{items.map(t => <li key={t}><Check aria-hidden />{t}</li>)}</ul>;
}

// Home page hero: headline, buttons and the moving fan of feature cards. Each
// card is a link to the page that explains it.
export function FanHero({ proof, title, sub, ctas, cards, paused, onPause }) {
  const fanRef = useRef(null);
  useFan(fanRef, paused);
  const mid = (cards.length - 1) >> 1;
  return (
    <section className="hero">
      <HeroGlow />
      <div className="wrap">
        <div className="proof">{proof}</div>
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
        <div className="ctas">{ctas}</div>
      </div>
      <div className="fan" ref={fanRef} role="group" aria-label="Features. Open one to see how it works.">
        {cards.map((c, i) => (
          <Link key={c.to} to={c.to} className={`fan-card ${c.tone}`} draggable={false} style={{ '--i': i - mid }}>
            <span className="label">{c.label}<ArrowUpRight aria-hidden /></span>
            <Mockup name={c.mockup} />
          </Link>
        ))}
      </div>
      <button className="pause" type="button" onClick={onPause} aria-label={paused ? 'Play the moving cards' : 'Pause the moving cards'}>
        {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
      </button>
    </section>
  );
}

// The slow strip of names under the hero. items = [[Icon, name], ...].
export function Strip({ title, items }) {
  const list = (copy) => (
    <ul aria-hidden={copy || undefined}>{items.map(([Icon, t]) => <li key={t}><Icon aria-hidden strokeWidth={1.8} />{t}</li>)}</ul>
  );
  return (
    <section className="programs">
      <p>{title}</p>
      <div className="strip"><div className="strip-in">{list(false)}{list(true)}</div></div>
    </section>
  );
}

// The statement that fills in word by word on scroll.
export function Statement({ text, children }) {
  const ref = useRef(null);
  useFillIn(ref);
  return (
    <section className="sec say">
      <div className="wrap">
        <blockquote ref={ref}>
          {text.split(' ').map((w, i) => <React.Fragment key={i}><span>{w}</span>{' '}</React.Fragment>)}
        </blockquote>
        <div className="by">{children}</div>
      </div>
    </section>
  );
}

// FAQ: heading on the left, tabs and questions on the right.
// groups = [[topic, [[question, answer], ...]], ...]
export function Faq({ sub, cta, groups }) {
  const id = useId();
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="sec band">
      <div className="wrap faq">
        <div>
          <h2 className="h2">Frequently asked questions</h2>
          <p className="sub">{sub}</p>
          <div className="ctas">{cta}</div>
        </div>
        <div>
          <div className="tabs" role="tablist" aria-label="Question topics">
            {groups.map(([t], i) => (
              <button key={t} type="button" role="tab" id={`${id}t${i}`} aria-controls={`${id}p${i}`} aria-selected={i === open}
                tabIndex={i === open ? 0 : -1} onClick={() => setOpen(i)} onKeyDown={(e) => tabKeys(e, i, groups.length, setOpen)}>{t}</button>
            ))}
          </div>
          {groups.map(([t, qs], i) => (
            <div key={t} className="panel" id={`${id}p${i}`} role="tabpanel" aria-labelledby={`${id}t${i}`} hidden={i !== open}>
              {qs.map(([q, a]) => <details key={q} name={`${id}q${i}`}><summary>{q}</summary><p>{a}</p></details>)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
