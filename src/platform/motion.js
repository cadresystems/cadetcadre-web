// Motion for the public pages (editorial.css): the card fan, the statement
// that fills in on scroll, and things that rise in as they arrive. The same
// behaviour as motionScript and revealScript in sites/lib/editorial.js, as
// React hooks.
import { useEffect } from 'react';

const mq = (q) => window.matchMedia?.(q) || { matches: false };

// Cards sit on an arc, drift by themselves and wrap around. They can be
// dragged, scrolled sideways, or moved through with Tab and the arrow keys.
// Without it the fan is still laid out by CSS.
export function useFan(fanRef, paused) {
  useEffect(() => {
    const fan = fanRef.current;
    if (!fan) return undefined;
    const cards = [...fan.querySelectorAll('.fan-card')];
    const still = mq('(prefers-reduced-motion: reduce)');
    const mid = (cards.length - 1) >> 1;
    const pos0 = Number(fan.dataset.pos) || 0; // where it was before a pause
    let pos = pos0, vel = 0, lean = 0, leanTo = 0, drag = null, hover = false, seen = true, raf = 0, last = 0, goal = null, skip = false;

    const step = () => cards[0].offsetWidth + (window.innerWidth <= 760 ? 6 : 4);
    const keyed = () => fan.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    const wrap = (x, all) => ((x + all / 2) % all + all) % all - all / 2;
    const draw = () => {
      const w = step(), all = cards.length * w;
      cards.forEach((c, i) => {
        const x = wrap((i - mid) * w + pos + lean, all);
        c.style.transform = `translate(${x.toFixed(2)}px,${(x * x * 0.00029).toFixed(2)}px) rotate(${(x * 0.0138).toFixed(3)}deg)`;
      });
    };
    const drifting = () => seen && !still.matches && !paused && !hover && !drag && !keyed();
    const tick = (t) => {
      const dt = Math.min(48, t - last || 16);
      last = t; raf = 0;
      if (goal !== null) {
        const g = goal - pos;
        pos += still.matches ? g : g * 0.16;
        if (Math.abs(goal - pos) < 0.5) { pos = goal; goal = null; }
      } else if (!drag && Math.abs(vel) > 0.02) { pos += vel * dt; vel *= 0.95 ** (dt / 16); }
      else if (drifting()) pos -= dt * 0.022;
      lean += (leanTo - lean) * 0.1;
      draw();
      if (drag || goal !== null || Math.abs(vel) > 0.02 || Math.abs(leanTo - lean) > 0.1 || drifting()) kick();
    };
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }

    const off = new AbortController();
    const on = (el, type, fn, opts) => el.addEventListener(type, fn, { ...opts, signal: off.signal });
    // A press that moves more than 6px is a drag; anything shorter is a click
    // and opens the card. The pointer is captured only once it is a drag, so a
    // plain click still lands on the link. A press that stops a fast spin
    // doesn't open anything.
    on(fan, 'pointerdown', (e) => {
      skip = Math.abs(vel) > 0.3;
      if (e.button) return;
      drag = { x: e.clientX, x0: e.clientX, t: e.timeStamp, on: false };
      vel = 0; goal = null; kick();
    });
    on(fan, 'pointermove', (e) => {
      if (drag) {
        if (!drag.on) {
          if (Math.abs(e.clientX - drag.x0) <= 6) return;
          drag.on = skip = true;
          try { fan.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        }
        const d = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.t);
        pos += d; vel = vel * 0.6 + (d / dt) * 0.4; drag.x = e.clientX; drag.t = e.timeStamp; kick();
      } else if (e.pointerType === 'mouse') { leanTo = -(e.clientX / window.innerWidth - 0.5) * 70; kick(); }
    });
    const end = (e) => { if (!drag) return; if (e.timeStamp - drag.t > 80) vel = 0; drag = null; kick(); };
    on(fan, 'pointerup', end);
    on(fan, 'pointercancel', end);
    // Runs before React Router's own click handler, which leaves a prevented click alone.
    on(fan, 'click', (e) => { if (skip && e.detail) e.preventDefault(); skip = false; });
    on(fan, 'dragstart', (e) => e.preventDefault());
    on(fan, 'pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
    on(fan, 'pointerleave', () => { hover = false; leanTo = 0; if (drag && !drag.on) drag = null; kick(); });
    on(fan, 'wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); goal = null; vel = 0; pos -= e.deltaX; kick();
    }, { passive: false });
    // Tab or the arrow keys move between cards, and the focused card comes to
    // the middle by the shortest way round.
    on(fan, 'keydown', (e) => {
      const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const i = cards.indexOf(document.activeElement);
      if (!k || i < 0) return;
      e.preventDefault();
      cards[(i + k + cards.length) % cards.length].focus();
    });
    on(fan, 'focusin', (e) => {
      const i = cards.indexOf(e.target);
      if (i < 0 || !keyed()) return;
      fan.scrollLeft = 0; // the browser may scroll the clipped fan to the card
      goal = pos + wrap(-(i - mid) * step() - pos, cards.length * step()); vel = 0; kick();
    });
    on(fan, 'focusout', kick);
    on(window, 'resize', draw);
    still.addEventListener?.('change', kick, { signal: off.signal });
    let io;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((es) => { seen = es[0].isIntersecting; kick(); });
      io.observe(fan);
    }
    draw(); kick();
    return () => { off.abort(); io?.disconnect(); cancelAnimationFrame(raf); fan.dataset.pos = pos; };
  }, [fanRef, paused]);
}

// The words of an element (each in its own span) fill in as it scrolls up the
// screen. They start at 0.5 so they can be read (3:1 on white) before their turn.
export function useFillIn(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const words = [...el.querySelectorAll('span')];
    let raf = 0;
    const fill = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), h = window.innerHeight;
      const p = (h * 0.88 - r.top) / (h * 0.43 + r.height);
      words.forEach((w, i) => { w.style.opacity = Math.max(0.5, Math.min(1, (p * (words.length + 5) - i) / 5)).toFixed(2); });
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(fill); };
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    fill();
    return () => { window.removeEventListener('scroll', later); window.removeEventListener('resize', later); cancelAnimationFrame(raf); };
  }, [ref]);
}

const RISE = [
  '.head-c', '.head-s', '.bento>.tile', '.work>article', '.why>.tile', '.all>.tile', '.pilot>div', '.faq>div', '.contact>div', '.programs>p',
  '.say .by', '.feat .h2', '.how>li', '.whofor>.tile', '.more>a', '.staff>div',
].map((s) => `.ed ${s}`).join(',');

// Headings, cards and grid items rise and fade in the first time they scroll
// onto the screen (transform only, so nothing else moves). Things already on
// screen are left alone, and both classes come off at the end so an element's
// own hover styles work again. Call it once in each page.
export function useRise() {
  useEffect(() => {
    if (!('IntersectionObserver' in window) || mq('(prefers-reduced-motion: reduce)').matches) return undefined;
    const waiting = new Set(), timers = new Set();
    const done = (el) => { waiting.delete(el); el.classList.remove('rise', 'in'); el.style.removeProperty('--wait'); };
    const io = new IntersectionObserver((es) => {
      es.filter((e) => e.isIntersecting || e.boundingClientRect.bottom < 0).forEach(({ target: el }, i) => {
        io.unobserve(el);
        el.style.setProperty('--wait', `${Math.min(i, 4) * 0.08}s`);
        el.classList.add('in');
        timers.add(setTimeout(() => done(el), 1200));
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll(RISE).forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.classList.add('rise'); waiting.add(el); io.observe(el);
    });
    // Tabbing into something that hasn't risen yet shows it at once. Keyboard
    // only: with a mouse, a jump between press and release would lose the click.
    const focus = (e) => { const el = e.target.matches(':focus-visible') && e.target.closest('.rise'); if (el) { io.unobserve(el); done(el); } };
    document.addEventListener('focusin', focus);
    return () => { io.disconnect(); document.removeEventListener('focusin', focus); timers.forEach(clearTimeout); [...waiting].forEach(done); };
  }, []);
}

// Left / Right / Home / End move between the tabs of a tablist (Up and Down
// too, for one laid out as a column).
export function tabKeys(e, index, count, pick) {
  const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  const i = (next + count) % count;
  pick(i);
  e.currentTarget.parentElement.children[i].focus();
}
