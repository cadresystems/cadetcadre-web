import React, { useEffect, useRef, useState } from 'react';

// A working preview of the portal, with sample data (home page). Cycles through a few screens
// on its own; clicking a sidebar item jumps there and stops the cycle.
// Reduced-motion visitors get no auto-cycle.
const SCREENS = [
  {
    key: 'roster', label: 'Roster', path: 'roster', title: 'Battalion Roster',
    stats: [['142', 'Cadets'], ['4', 'Companies'], ['12', 'On staff']],
    cols: ['Cadet', 'Rank', 'Position'],
    rows: [
      ['Rivera, M.', 'C/CPT', 'Alpha Co · Commander'],
      ['Okafor, J.', 'C/1SG', 'Alpha Co · First Sergeant'],
      ['Nguyen, L.', 'C/SFC', '1st Platoon · Sergeant'],
      ['Patel, A.', 'C/SSG', '1st Squad · Leader'],
      ['Brooks, T.', 'C/CPL', '2nd Squad · Team Leader'],
    ],
  },
  {
    key: 'boards', label: 'Boards', path: 'boards', title: 'Promotion Board',
    stats: [['9', 'Scheduled'], ['6', 'Passed'], ['Jan 21', 'Next board']],
    cols: ['Cadet', 'For', 'Result'],
    rows: [
      ['Brooks, T.', 'C/SGT', 'Passed · 92'],
      ['Kim, S.', 'C/CPL', 'Passed · 88'],
      ['Diaz, R.', 'C/SSG', 'Scheduled'],
      ['Wright, E.', 'C/SGT', 'Scheduled'],
      ['Hassan, O.', 'C/CPL', 'Retest'],
    ],
  },
  {
    key: 'calendar', label: 'Calendar', path: 'calendar', title: 'Training Calendar',
    stats: [['7', 'This week'], ['3', 'Competitions'], ['0600', 'Next PT']],
    cols: ['Event', 'When', 'Who'],
    rows: [
      ['PT test', 'Tue 0600', 'All companies'],
      ['Drill practice', 'Wed 1430', 'Drill team'],
      ['Uniform inspection', 'Thu 0800', 'Alpha, Bravo'],
      ['Raider meet', 'Sat 0700', 'Raiders'],
      ['Staff meeting', 'Mon 1500', 'Battalion staff'],
    ],
  },
  {
    key: 'logistics', label: 'Logistics', path: 'supply', title: 'Uniform Issue',
    stats: [['118', 'Issued'], ['14', 'Requests'], ['5', 'Low stock']],
    cols: ['Item', 'Size', 'Status'],
    rows: [
      ['ASU coat', '40R', 'Issued'],
      ['Trousers', '32 x 30', 'Requested'],
      ['Beret', '7 1/4', 'Issued'],
      ['Low quarters', '9.5', 'Back-ordered'],
      ['Belt and buckle', 'One size', 'Issued'],
    ],
  },
  {
    key: 'teams', label: 'Teams', path: 'teams', title: 'Teams',
    stats: [['6', 'Teams'], ['58', 'Members'], ['2nd', 'Last meet']],
    cols: ['Team', 'Captain', 'Members'],
    rows: [
      ['Armed drill', 'Rivera, M.', '12'],
      ['Unarmed drill', 'Kim, S.', '14'],
      ['Raiders', 'Okafor, J.', '10'],
      ['Color guard', 'Patel, A.', '6'],
      ['Academic team', 'Nguyen, L.', '8'],
    ],
  },
];
const CYCLE_MS = 4000;

// Tilts the preview card in 3D toward the cursor while it moves over its tile,
// with a soft glare. Desktop pointers only (the card is flat under 980px). The
// tilt follows the user's own hand, so it stays on with Reduce Motion, just
// gentler and without the glare. Only the card moves; the background stays put.
function useTilt(cardRef, areaRef) {
  useEffect(() => {
    const card = cardRef.current, area = areaRef?.current;
    if (!card || !area || !window.matchMedia) return undefined;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 980px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const REST = { x: 2, y: -6 };
    const cur = { x: REST.x, y: REST.y, g: 0, gx: 50, gy: 0 }, tgt = { ...cur };
    let raf = 0;
    const clamp = v => Math.max(-1, Math.min(1, v));
    const step = () => {
      let done = true;
      for (const k of Object.keys(cur)) {
        const d = tgt[k] - cur[k];
        if (Math.abs(d) > 0.01) { done = false; cur[k] += d * 0.12; } else cur[k] = tgt[k];
      }
      const s = card.style;
      s.setProperty('--rx', `${cur.x.toFixed(2)}deg`); s.setProperty('--ry', `${cur.y.toFixed(2)}deg`);
      s.setProperty('--glare', cur.g.toFixed(3)); s.setProperty('--gx', `${cur.gx.toFixed(1)}%`); s.setProperty('--gy', `${cur.gy.toFixed(1)}%`);
      raf = done ? 0 : requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    const move = (e) => {
      if (!fine.matches || e.pointerType === 'touch') return;
      const MAX = still.matches ? 6 : 12;
      const r = card.getBoundingClientRect();
      const nx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
      const ny = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
      Object.assign(tgt, { x: -ny * MAX, y: nx * MAX, g: still.matches ? 0 : 1, gx: 50 + nx * 50, gy: 50 + ny * 50 });
      kick();
    };
    const leave = () => { Object.assign(tgt, { x: REST.x, y: REST.y, g: 0 }); kick(); };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerleave', leave);
    return () => { area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, [cardRef, areaRef]);
}

export default function PortalPreview({ areaRef }) {
  const cardRef = useRef(null);
  useTilt(cardRef, areaRef);
  const [i, setI] = useState(0);
  const [pinned, setPinned] = useState(false);
  const [hovering, setHovering] = useState(false);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (pinned || hovering || reduceMotion) return undefined;
    const t = setTimeout(() => setI(n => (n + 1) % SCREENS.length), CYCLE_MS);
    return () => clearTimeout(t);
  }, [i, pinned, hovering, reduceMotion]);

  const sc = SCREENS[i];
  const pick = (n) => { setI(n); setPinned(true); };

  return (
    <div className="cc-mock" ref={cardRef} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
      <div className="cc-mock__bar">
        <div className="cc-mock__dots"><i /><i /><i /></div>
        <div className="cc-mock__url">cadetcadre.com/admin/{sc.path}</div>
      </div>
      <div className="cc-mock__body">
        <div className="cc-mock__side" role="tablist" aria-label="Portal preview screens">
          {SCREENS.map((x, n) => (
            <button key={x.key} type="button" role="tab" aria-selected={n === i} aria-controls="cc-mock-screen"
              className={n === i ? 'on' : ''} onClick={() => pick(n)}>
              {x.label}
              {n === i && !pinned && !reduceMotion && <i className="cc-mock__timer" style={{ animationPlayState: hovering ? 'paused' : 'running' }} key={`${x.key}-${hovering}`} />}
            </button>
          ))}
        </div>
        <div className="cc-mock__main" id="cc-mock-screen" role="tabpanel" aria-label={`${sc.title}, sample data`} key={sc.key}>
          <div className="cc-mock__head">
            <div className="cc-mock__title">{sc.title}</div>
            <div className="cc-mock__chip">Sample unit</div>
          </div>
          <div className="cc-mock__stats">
            {sc.stats.map(([v, l]) => <div className="cc-mock__stat" key={l}><b>{v}</b><small>{l}</small></div>)}
          </div>
          <div className="cc-mock__table">
            <div className="cc-mock__row">{sc.cols.map(c => <span key={c}>{c}</span>)}</div>
            {sc.rows.map(r => (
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
