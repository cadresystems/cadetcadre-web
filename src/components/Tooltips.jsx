// src/components/Tooltips.jsx
//
// One tooltip for the whole app, fed by the ordinary `title` attribute, so
// pages keep writing title="Edit" and get this instead of the browser's own
// slow gray box. The first tooltip waits a moment, so passing over a button
// doesn't flash one; after one has shown, the rest of the session's appear at
// once. The labels beside the collapsed sidebar's icons (.cc-navtip in
// src/index.css) follow the same timing.
//
// While the tooltip is up the title moves to data-tip-title, or the browser
// would show its own as well. An element that has no other name gets it as an
// aria-label for that time. Touch screens never show tooltips.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const FIRST_TIP_MS = 300;
const WARM_KEY = 'cc-tips-warm';
const GAP = 8;

const isWarm = () => document.documentElement.hasAttribute('data-tips-warm');
function warm() {
  if (isWarm()) return;
  document.documentElement.setAttribute('data-tips-warm', '');
  try { sessionStorage.setItem(WARM_KEY, '1'); } catch { /* storage blocked: this page only */ }
}

const findTarget = (node) => {
  const el = node instanceof Element ? node.closest('[title], [data-tip-title]') : null;
  return el && !(el instanceof SVGElement) && el.tagName !== 'IFRAME' ? el : null;
};
const findNavTip = (node) => {
  const group = node instanceof Element ? node.closest('.group') : null;
  return group?.querySelector(':scope > .cc-navtip') ? group : null;
};

function takeTitle(el) {
  const text = el.getAttribute('title')?.trim();
  if (!text) return '';
  el.setAttribute('data-tip-title', text);
  el.removeAttribute('title');
  if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.textContent.trim()) {
    el.setAttribute('aria-label', text);
    el.setAttribute('data-tip-labelled', '');
  }
  return text;
}
function giveTitleBack(el) {
  const text = el.getAttribute('data-tip-title');
  // React may have set a new title in the meantime ("Pin" to "Unpin"): keep it.
  if (text !== null && !el.hasAttribute('title')) el.setAttribute('title', text);
  el.removeAttribute('data-tip-title');
  if (el.hasAttribute('data-tip-labelled')) {
    el.removeAttribute('aria-label');
    el.removeAttribute('data-tip-labelled');
  }
}

export default function Tooltips() {
  const [tip, setTip] = useState(null); // { el, text }
  const boxRef = useRef(null);

  useEffect(() => {
    try { if (sessionStorage.getItem(WARM_KEY)) warm(); } catch { /* ignore */ }
    let current = null;
    let timer = null;
    let navGroup = null;
    let navTimer = null;

    const close = () => {
      clearTimeout(timer);
      if (current) giveTitleBack(current);
      current = null;
      setTip(null);
    };
    const open = (el) => {
      if (el === current) return;
      close();
      const text = takeTitle(el);
      if (!text) return;
      current = el;
      const show = () => { warm(); setTip({ el, text }); };
      if (isWarm()) show(); else timer = setTimeout(show, FIRST_TIP_MS);
    };

    const onOver = (e) => {
      if (e.pointerType === 'touch') return;
      const el = findTarget(e.target);
      if (el) open(el); else if (current) close();
      const group = findNavTip(e.target);
      if (group !== navGroup) {
        clearTimeout(navTimer);
        navGroup = group;
        if (group && !isWarm()) navTimer = setTimeout(warm, FIRST_TIP_MS + 100);
      }
    };
    const onOut = (e) => { if (!e.relatedTarget) close(); }; // left the window
    // Keyboard: focusing shows it too, but not a focus that came from a click.
    const onFocus = (e) => {
      const el = findTarget(e.target);
      if (el && e.target.matches(':focus-visible') && !e.target.matches('input, textarea, select')) open(el);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };

    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    return () => {
      close();
      clearTimeout(navTimer);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
    };
  }, []);

  // Above the element, or below it when there is no room; never off screen.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!tip || !box) return;
    const at = tip.el.getBoundingClientRect();
    const { width, height } = box.getBoundingClientRect();
    const x = Math.min(Math.max(GAP, at.left + at.width / 2 - width / 2), window.innerWidth - width - GAP);
    const y = at.top - height - GAP >= 0 ? at.top - height - GAP : at.bottom + GAP;
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }, [tip]);

  // The item under the mouse can disappear (deleted, page changed).
  useEffect(() => {
    if (!tip) return undefined;
    const t = setInterval(() => { if (!tip.el.isConnected) setTip(null); }, 250);
    return () => clearInterval(t);
  }, [tip]);

  // The text is already the element's own title, so it isn't read out twice.
  return tip ? <div ref={boxRef} className="cc-tip" aria-hidden="true">{tip.text}</div> : null;
}
