// Fifteenth pass: the glyph cells against the reference measured by area (study/cells_measure.py, NOTES.md).
// The reference's day cells are about 7.0 video px wide and 6.5 tall on the 8.33 pitch (gaps by area 1.3 across,
// 1.8 down); its night cells about 7 both ways. A cell's edges are rounded where its ink's edges fall, so the cells
// stay on whole device px and crisp at every density while the ink and the gaps keep the reference's share by area.
import { describe, it, expect } from './lib/expect.mjs';
import G from '../src/scripts/day-night/toggle/glyph.json' with { type: 'json' };
import { cellSpan } from '../src/scripts/day-night/toggle/pixel.js';
import { cellDims, cellInk, PITCH_VIDEO, sunCells } from '../src/scripts/day-night/toggle/glyphs.js';

const DPRS = [1, 1.5, 2, 2.625, 3];
const P = PITCH_VIDEO / 2; // CSS px
const run = (sz, dpr, n = 60, c0 = 10.37) => Array.from({ length: n }, (_, k) => ({ c: c0 + k * P, ...cellSpan(c0 + k * P, sz, P, dpr) }));
const gapsOf = (cs, dpr) => cs.slice(1).map((s, k) => Math.round((s.x0 - cs[k].x0 - cs[k].w) * dpr));
const near = (v) => Math.abs(v - Math.round(v)) < 1e-6;

describe('cellSpan: cells on whole device px, true to the ink by area', () => {
  it('puts both edges of every cell on device px', () => {
    for (const dpr of DPRS) for (const sz of [3.5, 3.25, 3, 1.2]) for (const s of run(sz, dpr)) {
      expect(near(s.x0 * dpr)).toBe(true);
      expect(near(s.w * dpr)).toBe(true);
      expect(s.w * dpr).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });
  it('always leaves a gap of at least one device px, even where the ink would close it (DPR 1, 3.5 of 4.165)', () => {
    for (const dpr of DPRS) for (const sz of [3.5, 3.25, 4.1, 5]) {
      for (const g of gapsOf(run(sz, dpr), dpr)) expect(g).toBeGreaterThanOrEqual(1);
    }
  });
  it('keeps the ink share by area: the mean size is the target (held to the pitch less one device px)', () => {
    for (const dpr of DPRS) for (const sz of [3.5, 3.25]) {
      const cs = run(sz, dpr, 240);
      const mean = cs.reduce((a, s) => a + s.w * dpr, 0) / cs.length;
      expect(Math.abs(mean - Math.min(sz, P - 1 / dpr) * dpr)).toBeLessThan(0.12);
    }
  });
  it('rounds each edge where the ink edge falls (at most half a device px off)', () => {
    for (const dpr of DPRS) {
      const h = Math.min(3.25, P - 1 / dpr) / 2; // at DPR 1 the ink is held to the pitch less one device px
      for (const s of run(3.25, dpr)) {
        expect(Math.abs(s.x0 - (s.c - h)) * dpr).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(Math.abs(s.x0 + s.w - (s.c + h)) * dpr).toBeLessThanOrEqual(0.5 + 1e-9);
      }
    }
  });
  it('at density 2, 7 px wide cells with gaps of 1 and 2 px (pitch 8/8/9), never 3', () => {
    const cs = run(3.5, 2, 90);
    expect(cs.every((s) => Math.round(s.w * 2) === 7)).toBe(true);
    const g = gapsOf(cs, 2);
    expect(g.every((v) => v === 1 || v === 2)).toBe(true);
    expect(g.filter((v) => v === 1).length / g.length).toBeCloseTo(2 / 3, 1);
  });
  it('at density 2, 6.5 px tall cells come out 6 or 7 px with gaps of 1 or 2 px, 1.83 by area', () => {
    const cs = run(3.25, 2, 90);
    expect(cs.every((s) => [6, 7].includes(Math.round(s.w * 2)))).toBe(true);
    const g = gapsOf(cs, 2);
    expect(g.every((v) => v === 1 || v === 2)).toBe(true);
    expect(Math.abs(g.reduce((a, v) => a + v, 0) / g.length - 1.83)).toBeLessThan(0.1);
  });
});

describe('cell sizes from the reference by area (fifteenth pass)', () => {
  it('day: 7.0 wide and 6.5 tall of 8.33; night: 7 of 8.33 both ways', () => {
    expect(cellDims(G.day).w).toBeCloseTo(7.0, 1);
    expect(cellDims(G.day).h).toBeCloseTo(6.5, 1);
    expect(cellDims(G.night).w).toBeCloseTo(7.0, 1);
    expect(cellDims(G.night).h).toBeCloseTo(7.0, 1);
  });
  it('a theme without per-axis sizes keeps one size both ways', () => {
    expect(cellDims({ sc: 6 })).toEqual({ w: 6, h: 6 });
    expect(cellDims({ s: 6.5 })).toEqual({ w: 6.5, h: 6.5 });
  });
});

describe('cell ink: a per-kind lift with a smooth edge, and the core darker at its centre', () => {
  const g = { core_r: 10, core_g: 10, core_b: 10, core_lift: [40, 20, 2], core_lift_t: [6, 10], lift_t0: 8, core_q: [1, 1, 1], core_q_max: 13 };
  it('is base + the full lift up to lift_t[0] cells along the light, the base from lift_t[1], monotone between', () => {
    // light from the top (ly = 1): t = 8 + y
    expect(cellInk(g, 'core', 0, -3, 0, 1)[0]).toBeCloseTo(10 + 40 + 9, 6); // t = 5, r2 = 9
    expect(cellInk(g, 'core', 0, 2, 0, 1)[0]).toBeCloseTo(10 + 4, 6); // t = 10, r2 = 4
    let prev = Infinity;
    for (let y = -2; y <= 2; y += 0.25) {
      const v = cellInk(g, 'core', 0, y, 0, 1)[0] - y * y; // the lift alone
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      prev = v;
    }
  });
  it('lifts the core away from its centre (r2 = x2 + y2), held at q_max for cells far out (a moon cell drawn as core)', () => {
    const far = { ...g, core_lift: [0, 0, 0] };
    expect(cellInk(far, 'core', 0, 0, 0, 1)[0]).toBeCloseTo(10, 6);
    expect(cellInk(far, 'core', 3, 2, 0, 1)[0]).toBeCloseTo(23, 6);
    expect(cellInk(far, 'core', 8, 10, 0, 1)[0]).toBeCloseTo(23, 6);
  });
  it('without per-kind lift parameters, a kind keeps the shared lift (thirteenth pass)', () => {
    const h = { ray_r: 60, ray_g: 56, ray_b: 54, lift_r: 84, lift_g: 55, lift_b: 13, lift_l: 5.5, lift_t0: 8 };
    expect(cellInk(h, 'ray', 0, -8, 0, 1)[0]).toBeCloseTo(144, 6);
  });
});

describe('the fitted day ink at rest (light at 85.4 deg) follows the reference', () => {
  const rad = (85.4 * Math.PI) / 180, lx = Math.cos(rad), ly = Math.sin(rad);
  const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const ink = (kind, x, y) => Y(cellInk(G.day, kind, x, y, lx, ly));
  it('the core is lit on its top rows and dark below: top row ink at least 25 over the row below the middle', () => {
    expect(ink('core', 0, -3) - ink('core', 0, 1)).toBeGreaterThan(25);
  });
  it('the core is darker at its centre than at its sides (reference: 50 against 63 on row 1)', () => {
    expect(ink('core', 3, 1) - ink('core', 0, 1)).toBeGreaterThan(8);
  });
  it('the rays are lighter than the core beside them, warm towards the light', () => {
    expect(ink('ray', -6, 0)).toBeGreaterThan(ink('core', -3, 0) + 20);
    const top = cellInk(G.day, 'ray', 0, -8, lx, ly), bot = cellInk(G.day, 'ray', 0, 8, lx, ly);
    expect(top[0] - top[2]).toBeGreaterThan(bot[0] - bot[2] + 20);
  });
  it('every sun cell gets an ink inside 0..255', () => {
    for (const c of sunCells()) for (const v of cellInk(G.day, c.kind, c.x, c.y, lx, ly)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(255);
    }
  });
});

describe('night: the dark backing and the dim cells beside the moon (fifteenth pass)', () => {
  it('the backing under the moon is lifted so the dark between the dither cells sits near the reference 50, not 43', () => {
    const Y = 0.2126 * G.night.Chr + 0.7152 * G.night.Chg + 0.0722 * G.night.Chb;
    expect(Y).toBeGreaterThan(25);
  });
  it('the dither cells are no brighter than before (alpha at most the thirteenth pass 0.202)', () => {
    expect(G.night.dither_a).toBeLessThanOrEqual(0.202);
  });
});
