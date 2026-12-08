// src/lib/a11y.js
//
// Keyboard accessibility helpers shared by the portal and the public sites.
//
// installModalFocus()  App-wide focus management for modals. The portal has
//                      ~75 hand-built modals (a `fixed inset-0` overlay with a
//                      card inside), so rather than rewrite each one, a single
//                      watcher finds open overlays and gives every one of them
//                      the standard dialog behavior:
//                        - role="dialog" + aria-modal + a label from its heading
//                        - focus moves into it when it opens
//                        - Tab / Shift+Tab stay inside it (focus trap)
//                        - Escape presses its Close / Cancel button
//                        - focus returns to what opened it when it closes
//                      Opt out with data-no-trap on the overlay; mark the
//                      button Escape should press with data-modal-close.
//
// useMenuKeys()        Arrow-key menus and listboxes (a button that opens a
//                      list of choices): ArrowUp/Down/Home/End move, Escape
//                      closes and returns focus to the button.
//
// useComboKeys()       Typeahead comboboxes (an input with a results list):
//                      ArrowUp/Down highlight a result, Enter picks it,
//                      Escape closes the list.

import { useCallback, useEffect, useRef, useState } from 'react';

export const FOCUSABLE = [
  'a[href]', 'area[href]', 'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', 'iframe', 'summary',
  '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
].join(',');

const visible = (el) => el.getClientRects().length > 0
  && getComputedStyle(el).visibility !== 'hidden';

/** Tabbable elements inside root, in DOM order, skipping hidden and inert ones. */
export function getFocusable(root) {
  if (!root) return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter(el =>
    !el.closest('[inert], [aria-hidden="true"]') && el.tabIndex >= 0 && visible(el));
}

/** Keep Tab / Shift+Tab inside root. Returns true when it moved focus. */
export function trapTab(e, root) {
  if (e.key !== 'Tab' || !root) return false;
  const items = getFocusable(root);
  if (items.length === 0) { e.preventDefault(); root.focus?.(); return true; }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !root.contains(active))) {
    e.preventDefault(); last.focus(); return true;
  }
  if (!e.shiftKey && (active === last || !root.contains(active))) {
    e.preventDefault(); first.focus(); return true;
  }
  return false;
}

// ── Modals ───────────────────────────────────────────────────────────────────
const MODAL_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .fixed.inset-0';
const CLOSE_LABEL = /^(close|cancel|dismiss|not now|no thanks)\b/i;

const isTouch = () => typeof window !== 'undefined'
  && window.matchMedia?.('(pointer: coarse)').matches;

function isOpenModal(el) {
  if (el.closest('[data-no-trap]')) return false;
  if (!visible(el)) return false;
  // A bare backdrop (no buttons or fields) is not the dialog itself.
  return getFocusable(el).length > 0;
}

/** Open modals, outermost-first, excluding ones nested in another open modal. */
function findModals(doc) {
  const all = [...doc.querySelectorAll(MODAL_SELECTOR)].filter(isOpenModal);
  return all.filter(el => !all.some(other => other !== el && other.contains(el)));
}

/** The button Escape should press: explicit marker, then Close/Cancel by name. */
export function findCloseButton(modal) {
  const marked = modal.querySelector('[data-modal-close]');
  if (marked) return marked;
  const buttons = [...modal.querySelectorAll('button:not([disabled]), [role="button"]')].filter(visible);
  return buttons.find(b => CLOSE_LABEL.test((b.getAttribute('aria-label') || '').trim()))
    || buttons.find(b => CLOSE_LABEL.test((b.getAttribute('title') || '').trim()))
    || buttons.find(b => CLOSE_LABEL.test((b.textContent || '').trim()))
    || null;
}

let headingIds = 0;
function labelDialog(modal) {
  if (!modal.hasAttribute('role')) modal.setAttribute('role', 'dialog');
  if (!modal.hasAttribute('aria-modal')) modal.setAttribute('aria-modal', 'true');
  if (modal.hasAttribute('aria-label') || modal.hasAttribute('aria-labelledby')) return;
  const heading = modal.querySelector('h1, h2, h3, h4');
  if (!heading) return;
  if (!heading.id) heading.id = `dlg-title-${++headingIds}`;
  modal.setAttribute('aria-labelledby', heading.id);
}

function focusInto(modal) {
  if (modal.contains(document.activeElement)) return;
  const auto = modal.querySelector('[autofocus], [data-autofocus]');
  if (auto && visible(auto)) { auto.focus(); return; }
  // On a phone, focusing a text field would pop the keyboard over the dialog,
  // so the dialog itself takes focus there; on desktop the first field does.
  const field = !isTouch() && getFocusable(modal).find(el => el.matches('input, select, textarea'));
  if (field) { field.focus(); return; }
  if (!modal.hasAttribute('tabindex')) modal.setAttribute('tabindex', '-1');
  modal.style.outline = 'none';
  modal.focus({ preventScroll: true });
}

/**
 * Watch the document for modals and manage focus for them. Call once at
 * start-up; returns a function that stops watching.
 */
export function installModalFocus(doc = document) {
  if (!doc?.body || typeof MutationObserver === 'undefined') return () => {};
  // Stack of { el, restore }: the open modals and what had focus before each.
  let stack = [];
  let frame = 0;

  const restoreFocus = (target) => {
    const active = doc.activeElement;
    const lost = !active || active === doc.body || !active.isConnected;
    if (lost && target?.isConnected && visible(target)) target.focus({ preventScroll: true });
  };

  const scan = () => {
    frame = 0;
    const open = findModals(doc);
    let carried = null;
    // Closed modals: pop them and give focus back.
    const still = [];
    for (const entry of stack) {
      if (open.includes(entry.el)) still.push(entry);
      else {
        carried = entry.restore;
        restoreFocus(entry.restore);
      }
    }
    stack = still;
    // Newly opened modals.
    for (const el of open) {
      if (stack.some(entry => entry.el === el)) continue;
      const active = doc.activeElement;
      const fromPage = active && active !== doc.body && !open.some(m => m.contains(active));
      stack.push({ el, restore: fromPage ? active : carried });
      labelDialog(el);
      focusInto(el);
    }
  };

  const schedule = () => { if (!frame) frame = requestAnimationFrame(scan); };
  const observer = new MutationObserver(schedule);
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });

  const onKey = (e) => {
    const top = stack[stack.length - 1]?.el;
    if (!top || !top.isConnected) return;
    if (e.key === 'Tab') { trapTab(e, top); return; }
    if (e.key === 'Escape' && !e.defaultPrevented) {
      // Let an open menu or combobox inside the dialog close first.
      if (e.target?.closest?.('[aria-expanded="true"], [role="listbox"], [role="menu"]')) return;
      const close = findCloseButton(top);
      if (close) { e.preventDefault(); close.click(); }
    }
  };
  doc.addEventListener('keydown', onKey);
  schedule();

  return () => {
    observer.disconnect();
    doc.removeEventListener('keydown', onKey);
    if (frame) cancelAnimationFrame(frame);
  };
}

// ── Menus and listboxes ──────────────────────────────────────────────────────
const ITEM_SELECTOR = '[role="menuitem"], [role="option"], [role="menuitemradio"], a[href], button';

/**
 * Arrow-key navigation for a button-opened menu or listbox.
 *   const keys = useMenuKeys({ open, setOpen, menuRef, buttonRef });
 *   <button ref={buttonRef} {...keys.buttonProps}>  <div ref={menuRef} {...keys.menuProps}>
 */
export function useMenuKeys({ open, setOpen, menuRef, buttonRef }) {
  const items = useCallback(() =>
    [...(menuRef.current?.querySelectorAll(ITEM_SELECTOR) || [])]
      .filter(el => !el.disabled && el.getAttribute('aria-disabled') !== 'true' && visible(el)),
  [menuRef]);

  // Opened from the keyboard: focus moves to the selected item, else the
  // first one. Opened by mouse or hover, focus stays where it is.
  const viaKey = useRef(false);
  const focusFirst = useCallback(() => {
    const list = items();
    const selected = list.find(el => el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-current'));
    (selected || list[0])?.focus({ preventScroll: true });
  }, [items]);
  useEffect(() => {
    if (!open || !viaKey.current) return undefined;
    viaKey.current = false;
    const id = requestAnimationFrame(focusFirst);
    return () => cancelAnimationFrame(id);
  }, [open, focusFirst]);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }, [setOpen, buttonRef]);

  const buttonProps = {
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') { viaKey.current = true; return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (open) focusFirst();
        else { viaKey.current = true; setOpen(true); }
      }
      if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); }
    },
  };

  const menuProps = {
    onKeyDown: (e) => {
      const list = items();
      const i = list.indexOf(document.activeElement);
      const go = (n) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
      switch (e.key) {
        case 'ArrowDown': go(i + 1); break;
        case 'ArrowUp': go(i < 0 ? list.length - 1 : i - 1); break;
        case 'Home': go(0); break;
        case 'End': go(list.length - 1); break;
        case 'Escape': e.preventDefault(); e.stopPropagation(); close(true); break;
        case 'Tab': close(false); break;
        default:
      }
    },
  };

  return { buttonProps, menuProps, close };
}

/**
 * Keyboard for a typeahead input with a results list.
 *   const combo = useComboKeys({ count, open, onPick: i => pick(results[i]), onClose });
 *   <input role="combobox" aria-expanded={open} aria-activedescendant={combo.activeId(id)} onKeyDown={combo.onKeyDown} />
 *   results.map((r, i) => <li id={`${id}-${i}`} role="option" aria-selected={combo.active === i}>)
 */
export function useComboKeys({ count, open, onPick, onClose, onOpen }) {
  const [active, setActive] = useState(-1);
  const [prevKey, setPrevKey] = useState(`${open}:${count}`);
  // Reset the highlight when the list opens, closes or its results change.
  if (prevKey !== `${open}:${count}`) { setPrevKey(`${open}:${count}`); setActive(-1); }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { onOpen?.(); return; }
      if (count) setActive(a => (a + 1) % count);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (count) setActive(a => (a <= 0 ? count - 1 : a - 1));
    } else if (e.key === 'Enter' && open && active >= 0 && active < count) {
      e.preventDefault();
      onPick(active);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    }
  };

  const activeId = (base) => (open && active >= 0 ? `${base}-${active}` : undefined);
  return { active, setActive, onKeyDown, activeId };
}
