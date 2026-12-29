// Style for the filled part of a progress bar. The fill is always full width
// and slides in with transform, so growing it never makes the browser lay the
// page out again (animating width does, on every frame). The bar around it
// needs overflow-hidden.
export function barFill(pct) {
  const p = Math.min(100, Math.max(0, Number(pct) || 0));
  return { width: '100%', transform: `translateX(${p - 100}%)` };
}
