import { describe, it, expect } from './lib/expect.mjs';
import { sunCells, moonCells } from '../src/scripts/day-night/toggle/glyphs.js';

const key = (c) => `${c.x},${c.y}`;
const bbox = (cells) => {
  const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y);
  return { w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
};

describe('sun (measured from frame 30)', () => {
  const sun = sunCells();

  it('has a 7x7 core with cut corners (45 cells) and 20 ray cells', () => {
    expect(sun.filter((c) => c.kind === 'core')).toHaveLength(45);
    expect(sun.filter((c) => c.kind === 'ray')).toHaveLength(20);
  });

  it('spans 17 x 17 cells', () => {
    expect(bbox(sun)).toEqual({ w: 17, h: 17 });
  });

  it('is centred and symmetric in both axes', () => {
    const set = new Set(sun.map(key));
    for (const c of sun) {
      expect(set.has(`${-c.x},${c.y}`)).toBe(true);
      expect(set.has(`${c.x},${-c.y}`)).toBe(true);
    }
  });

  it('has no duplicate cells', () => {
    expect(new Set(sun.map(key)).size).toBe(sun.length);
  });
});

describe('moon (measured from frame 0)', () => {
  const moon = moonCells();
  const lit = moon.filter((c) => c.kind === 'lit');
  const dither = moon.filter((c) => c.kind === 'dither');
  const star = moon.filter((c) => c.kind === 'star');

  it('has no duplicate cells', () => {
    expect(new Set(moon.map(key)).size).toBe(moon.length);
  });

  it('lit crescent is the larger part and touches the bottom and left of the disc', () => {
    expect(lit.length).toBeGreaterThan(dither.length);
    const minX = Math.min(...moon.filter((c) => c.kind !== 'star').map((c) => c.x));
    const maxY = Math.max(...moon.map((c) => c.y));
    expect(lit.some((c) => c.x === minX)).toBe(true);
    expect(lit.some((c) => c.y === maxY)).toBe(true);
  });

  it('dither is a checkerboard: no two dither cells share an edge', () => {
    const set = new Set(dither.map(key));
    for (const c of dither) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        expect(set.has(`${c.x + dx},${c.y + dy}`)).toBe(false);
      }
    }
  });

  it('dither sits up and to the right of the lit crescent', () => {
    const mean = (cs, k) => cs.reduce((s, c) => s + c[k], 0) / cs.length;
    expect(mean(dither, 'x')).toBeGreaterThan(mean(lit, 'x'));
    expect(mean(dither, 'y')).toBeLessThan(mean(lit, 'y'));
  });

  it('has a sparkle (plus of five) plus loose cells, top right', () => {
    expect(star.length).toBeGreaterThanOrEqual(5);
    const set = new Set(star.map(key));
    const centre = star.find((c) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => set.has(`${c.x + dx},${c.y + dy}`)));
    expect(centre).toBeDefined();
    expect(centre.x).toBeGreaterThan(0);
    expect(centre.y).toBeLessThan(0);
  });
});

describe('moon tint (fourth pass: three lit cells read pink in the reference, rgb about 232 217 223)', () => {
  it('marks exactly those three lit cells', () => {
    const t = moonCells().filter((c) => c.tint);
    expect(t.map((c) => `${c.x},${c.y}`).sort()).toEqual(['-2,4', '-4,4', '-5,1']);
    expect(t.every((c) => c.kind === 'lit')).toBe(true);
  });
});

// Thirteenth pass: by day the reference's rays are warm tan near the light (top row ink 140,110,69 under alpha 0.75)
// and cool slate away from it (bottom rows 65,61,58); one ink lit by the light, falling off with the distance along it.
import { cellInk } from '../src/scripts/day-night/toggle/glyphs.js';
describe('cell ink lit by the light (thirteenth pass)', () => {
  const g = { ray_r: 60, ray_g: 56, ray_b: 54, lift_r: 84, lift_g: 55, lift_b: 13, lift_l: 5.5, lift_t0: 8 };
  it('is the plain ink without lift parameters', () => {
    expect(cellInk({ ray_r: 1, ray_g: 2, ray_b: 3 }, 'ray', 0, -8, 0, 1)).toEqual([1, 2, 3]);
  });
  it('is base + lift at the glyph edge nearest the light, and fades along the light', () => {
    const top = cellInk(g, 'ray', 0, -8, 0, 1), mid = cellInk(g, 'ray', 0, 0, 0, 1), bot = cellInk(g, 'ray', 0, 8, 0, 1);
    expect(top[0]).toBeCloseTo(60 + 84, 6);
    expect(bot[0]).toBeCloseTo(60 + 84 * Math.exp(-16 / 5.5), 6);
    expect(top[0]).toBeGreaterThan(mid[0]);
    expect(mid[0]).toBeGreaterThan(bot[0]);
    expect(top[2] - bot[2]).toBeLessThan(top[0] - bot[0]); // warm near the light: red lifts most
  });
  it('follows the light round the glyph', () => {
    // light at the bottom (ly = -1): the bottom cell is the lit one
    expect(cellInk(g, 'ray', 0, 8, 0, -1)[0]).toBeCloseTo(60 + 84, 6);
    // light on the right
    expect(cellInk(g, 'ray', 8, 0, 1, 0)[0]).toBeGreaterThan(cellInk(g, 'ray', -8, 0, 1, 0)[0]);
  });
  it('never lifts past full ink inside the glyph edge', () => {
    expect(cellInk(g, 'ray', 0, -12, 0, 1)[0]).toBeCloseTo(60 + 84, 6);
  });
});

// Round two: the cells are drawn crisp now (whole device px), so their size is set by the reference's ink share, not
// by the blurred fit's s: by day dark runs of about 6 of a pitch of 8.33 video px (0.72), at night bright runs of
// about 7 (0.84). The size is one whole number of device px for every cell, and the gap takes the rounding.
import G from '../src/scripts/day-night/toggle/glyph.json' with { type: 'json' };
import { cellSize, cellDims, PITCH_VIDEO } from '../src/scripts/day-night/toggle/glyphs.js';
import { snapCell, cellPx } from '../src/scripts/day-night/toggle/pixel.js';
describe('cell size from the reference ink share (round two)', () => {
  it('is sc when given, else the fitted s', () => {
    expect(cellSize({ s: 6.5, sc: 6 })).toBe(6);
    expect(cellSize({ s: 6.5 })).toBe(6.5);
  });
  // Fifteenth pass: the day share of 6 of 8.33 was a measuring error (the reference's blurred cell edges read as gap);
  // measured by area the day ink is 7.0 wide and 6.5 tall (test/cells.test.js), the night 7 both ways.
  it('gives the measured ink shares: day 7.0 x 6.5 of 8.33, night 7 of 8.33', () => {
    expect(PITCH_VIDEO).toBeCloseTo(8.33, 9);
    expect(cellDims(G.day).w / PITCH_VIDEO).toBeCloseTo(0.84, 2);
    expect(cellDims(G.day).h / PITCH_VIDEO).toBeCloseTo(0.78, 2);
    expect(cellDims(G.night).w / PITCH_VIDEO).toBeCloseTo(0.84, 2);
  });
  it('cellPx: the nearest whole device px, but always leaving a gap of one', () => {
    expect(cellPx(3, 4.165, 2)).toBe(6);
    expect(cellPx(3.5, 4.165, 1)).toBe(3); // 4 would close the gap
    expect(cellPx(3.5, 4.165, 2)).toBe(7);
    expect(cellPx(0.1, 4.165, 1)).toBe(1);
  });
  it('has the same weight at every pixel ratio: within half a device px of the target, gaps of at least one px', () => {
    for (const th of ['day', 'night']) {
      for (const dpr of [1, 1.5, 2, 2.625, 3]) {
        const p = PITCH_VIDEO / 2, sz = cellPx(cellSize(G[th]) / 2, p, dpr) / dpr;
        const cells = [0, 1, 2, 3, 4, 5].map((k) => snapCell(10 + k * p, sz, dpr));
        const n = cells[0].w * dpr;
        expect(cells.every((c) => Math.abs(c.w * dpr - n) < 1e-9)).toBe(true); // one size
        expect(Math.abs(n - (cellSize(G[th]) / 2) * dpr)).toBeLessThanOrEqual(0.5 + 1e-9);
        for (let k = 1; k < cells.length; k++) {
          const gap = (cells[k].x0 - cells[k - 1].x0 - cells[k - 1].w) * dpr;
          expect(gap).toBeGreaterThanOrEqual(1 - 1e-9);
        }
      }
    }
  });
});
