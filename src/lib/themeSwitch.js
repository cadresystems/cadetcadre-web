// Changing the theme changes the color of almost everything on the page, and
// every element with a transition would fade on its own clock. This turns
// transitions off for the frame the switch happens in (html.no-transitions in
// src/index.css), so the whole page changes at once.

export function withoutTransitions(change) {
  const root = document.documentElement;
  root.classList.add('no-transitions');
  change();
  // Apply the new colors now, while transitions are still off.
  void window.getComputedStyle(root).color;
  // One frame for the new theme to paint, then transitions are back.
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-transitions')));
}
