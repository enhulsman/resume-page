// Thirteenth pass: the device pixel grid. Chromium places a canvas on whole device pixels and shows it 1:1 only
// when its bitmap is exactly its CSS size times the pixel ratio; otherwise it rescales the bitmap (a blur). The cells
// and the rim field are drawn so that both hold at any density, and cell edges fall on device pixels.

// The browser lays out in 1/64 CSS px. A canvas is shown 1:1 only where its position and size are whole device px
// that it can also hold exactly: steps of m device px, m the smallest with m / dpr a whole number of 1/64 CSS px.
function deviceStep(dpr) {
  let m = 1;
  while (m < 64 && Math.abs((m / dpr) * 64 - Math.round((m / dpr) * 64)) > 1e-9) m++;
  return m;
}
// That step in CSS px (1 at DPR 1, 0.5 at 2, 2 at 1.5, 1 at 3, 8 at 2.625).
export function layoutStep(dpr) {
  return deviceStep(dpr) / dpr;
}
// x on the grid of step g (the nearest point).
export function snapTo(x, g) {
  return Math.round(x / g) * g;
}
// x in the browser's layout unit (1/64 CSS px).
export function lu(x) {
  return Math.round(x * 64) / 64;
}

// Bitmap size (device px) and the CSS size that shows it 1:1: whole device px and whole 1/64 CSS px, at least css.
export function canvasSize(css, dpr) {
  const m = deviceStep(dpr);
  const px = Math.max(m, Math.ceil((css * dpr) / m - 1e-9) * m);
  return { px, css: px / dpr };
}

// CSS offset that moves an absolute CSS position onto the device grid (at most half a device px).
export function alignOffset(x, dpr) {
  return Math.round(x * dpr) / dpr - x;
}

// A cell of CSS size sz centred at cx, with its edges on device pixels; every cell of one size gets the same width.
export function snapCell(cx, sz, dpr) {
  const n = Math.max(1, Math.round(sz * dpr));
  const x0 = Math.round(cx * dpr - n / 2);
  return { x0: x0 / dpr, w: n / dpr };
}
// Round two: a crisp cell's size in device px for a size sz and a pitch p (CSS px): the nearest whole px, but never so
// large that the gap closes (at DPR 1 a 3.5 px night cell on a 4.165 px pitch is 3, not 4).
// Fifteenth pass: a crisp cell true to the ink by area. Each edge goes to the device px nearest where the ink's edge
// falls, so the size is the target's floor or ceiling cell by cell and its mean is the target (6.5 video px tall at
// DPR 2: rows of 6 and 7, gaps of 1 and 2 px, 1.83 on average, as the reference). The size is held to [1, p - 1]
// device px, so a gap of at least one device px is always left (round(u + d) - round(u) >= 1 for d >= 1).
// c, sz, p: centre, ink size and pitch, CSS px. Returns the cell's start and size, CSS px.
export function cellSpan(c, sz, p, dpr) {
  const s = Math.min(Math.max(sz, 1 / dpr), p - 1 / dpr);
  const a = Math.round((c - s / 2) * dpr), b = Math.max(a + 1, Math.round((c + s / 2) * dpr));
  return { x0: a / dpr, w: (b - a) / dpr };
}
export function cellPx(sz, p, dpr) {
  return Math.max(1, Math.min(Math.round(sz * dpr), Math.floor(p * dpr + 1e-9) - 1));
}
