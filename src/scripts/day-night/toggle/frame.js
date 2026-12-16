// Performance pass: the loop redraws only when something a frame is drawn from has changed. At rest, and
// while paused, the key stays the same and nothing is drawn.

const ids = new WeakMap();
let nextId = 1;
// A number per cell pairing (a new switch gets a new pairing even if every other input repeats).
export function pairsId(pairs) {
  if (!pairs) return 0;
  if (!ids.has(pairs)) ids.set(pairs, nextId++);
  return ids.get(pairs);
}

// Everything render() draws from: the view (main.js view()) plus the stage size, the pixel ratio and, while a
// drag holds the cloud, the shimmer clock. Equal keys mean an identical frame.
// Thirteenth pass: also the stage's position (x, y, CSS px in the viewport), which decides where the canvases land on
// the device pixel grid.
export function drawKey(V, { w, h, dpr, shimmer = 0, x = 0, y = 0 }) {
  const b = V.box;
  return [V.src, V.dst, V.k, V.gt, b.left, b.w, b.h, b.top, V.ang, V.omega, pairsId(V.pairs), w, h, dpr, shimmer, x, y].join('|');
}
