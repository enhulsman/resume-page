import { describe, it, expect } from './lib/expect.mjs';
import { drawKey, pairsId } from '../src/scripts/day-night/toggle/frame.js';

// Performance pass: the loop draws only when something a frame is drawn from has changed.
const rest = () => ({
  src: 'night', dst: 'night', k: 0, pairs: null, gt: 0,
  box: { left: 9, w: 135, h: 135, top: 8.5 }, ang: 266.1, omega: 0, srcAng: 266.1, dstAng: 266.1,
});
const env = { w: 718, h: 539, dpr: 2 };

describe('drawKey: one key per distinct frame', () => {
  it('is the same for the same view (at rest nothing is redrawn)', () => {
    expect(drawKey(rest(), env)).toBe(drawKey(rest(), env));
  });
  it('changes with every input that is drawn', () => {
    const k0 = drawKey(rest(), env);
    const edits = [
      (v) => { v.src = 'day'; }, (v) => { v.dst = 'day'; }, (v) => { v.k = 0.001; }, (v) => { v.gt = 0.5; },
      (v) => { v.box.left += 0.01; }, (v) => { v.box.w += 0.01; }, (v) => { v.box.h -= 0.01; }, (v) => { v.box.top += 0.01; },
      (v) => { v.ang += 0.001; }, (v) => { v.omega = 0.01; },
    ];
    for (const e of edits) { const v = rest(); e(v); expect(drawKey(v, env)).not.toBe(k0); }
  });
  it('changes with the stage size and the pixel ratio (the page and canvases are sized from them)', () => {
    const k0 = drawKey(rest(), env);
    expect(drawKey(rest(), { ...env, w: 380 })).not.toBe(k0);
    expect(drawKey(rest(), { ...env, h: 500 })).not.toBe(k0);
    expect(drawKey(rest(), { ...env, dpr: 3 })).not.toBe(k0);
  });
  it('changes with the stage position on the device grid (thirteenth pass: canvases are placed on whole device px)', () => {
    const k0 = drawKey(rest(), { ...env, x: 808, y: 69.1875 });
    expect(drawKey(rest(), { ...env, x: 808, y: 69.1875 })).toBe(k0);
    expect(drawKey(rest(), { ...env, x: 808.5, y: 69.1875 })).not.toBe(k0);
    expect(drawKey(rest(), { ...env, x: 808, y: 70 })).not.toBe(k0);
  });
  it('changes with the cell pairing, not only with time (a new switch at the same moment)', () => {
    const a = rest(), b = rest();
    a.pairs = [{ a: 1 }]; b.pairs = [{ a: 1 }];
    expect(drawKey(a, env)).not.toBe(drawKey(b, env));
    expect(drawKey(a, env)).toBe(drawKey(a, env));
  });
  it('changes with the shimmer clock while a drag holds the cloud mid-track', () => {
    expect(drawKey(rest(), { ...env, shimmer: 100 })).not.toBe(drawKey(rest(), { ...env, shimmer: 116 }));
  });
});

describe('pairsId', () => {
  it('is stable per array and distinct between arrays, 0 for none', () => {
    const p = [], q = [];
    expect(pairsId(p)).toBe(pairsId(p));
    expect(pairsId(p)).not.toBe(pairsId(q));
    expect(pairsId(null)).toBe(0);
  });
});
