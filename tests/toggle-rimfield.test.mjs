import { describe, it, expect } from './lib/expect.mjs';
import { RIM, arcAndDist, rayS, blendU, layerAlphas, mixParams, lightK, LAYERS, barSpan } from '../src/scripts/day-night/toggle/rimfield.js';
import { roundedRect } from '../src/scripts/day-night/toggle/rim.js';

describe('outline geometry', () => {
  const [x, y, w, h, r] = [10, 20, 135, 135, 36];
  const rr = roundedRect(x, y, w, h, r);
  it('recovers arc length and distance for points along the normal', () => {
    for (let s = 0; s < rr.P; s += rr.P / 97) {
      const p = rr.at(s), p2 = rr.at(s + 0.01);
      const tx = p2.x - p.x, ty = p2.y - p.y, n = Math.hypot(tx, ty);
      for (const off of [-4, 3]) {
        const g = arcAndDist(p.x + (ty / n) * off, p.y + (-tx / n) * off, x, y, w, h, r);
        expect(g.d).toBeCloseTo(off, 5);
        const ds = Math.abs(((g.s - s + rr.P / 2) % rr.P + rr.P) % rr.P - rr.P / 2);
        expect(ds).toBeLessThan(0.01); // the normal comes from a finite difference
      }
    }
  });
});

// study/fit_objects.py wrote these from its CPU twin (thirteenth pass; was study/fit_rim.py).
describe('layers match the Python twin', () => {
  it('has checks for both themes', () => {
    expect(RIM.checks.filter((c) => c.theme === 'night').length).toBeGreaterThan(4);
    expect(RIM.checks.filter((c) => c.theme === 'day').length).toBeGreaterThan(4);
  });
  for (const c of RIM.checks) {
    it(`${c.theme} d=${c.d} u=${c.u} sd=${c.sd} aa=${c.aa}`, () => {
      const al = layerAlphas(RIM[c.theme], c.d, c.u, { sd: c.sd, aa: c.aa, dT: c.dT, ts: c.ts, sg: c.sg, th: c.th });
      al.forEach((a, i) => expect(a).toBeCloseTo(c.alpha[i], 6));
    });
  }
});

describe('motion and theme mixing', () => {
  // thirteenth pass: the bar replaces the strip and bloom; the lean and tail stretch now act on its span
  it('a moving light leans to its head (u < 0) and stretches its tail', () => {
    const q = RIM.night, [a0, b0] = barSpan(q, 0), [a1, b1] = barSpan(q, 1);
    const H = (b0 - a0) / 2;
    expect(a1).toBeCloseTo(a0 - 0.25 * H, 9); // the head reaches further ahead
    expect(b1 - a1).toBeGreaterThan(b0 - a0); // longer while it moves
    expect(b1).toBeGreaterThan(b0);
  });
  it('mixing ends on each theme', () => {
    const a = mixParams('day', 'night', 0, 0), b = mixParams('day', 'night', 1, 0);
    expect(a.bo).toBeCloseTo(RIM.day.bo, 9);
    expect(b.bA).toBeCloseTo(RIM.night.bA, 9);
  });
});

describe('ray arc length inside the glass (fourth pass: no creases on the diagonals)', () => {
  const B = { x: 0, y: 0, w: 270, h: 270, r: 72 };
  const P = 2 * (2 * (B.w - 2 * B.r)) + 2 * Math.PI * B.r;
  it('equals the nearest-point arc length on the outline', () => {
    for (const [X, Y] of [[135, 0.01], [269.99, 135], [135, 269.99], [0.01, 135], [B.r * (1 - Math.SQRT1_2), B.r * (1 - Math.SQRT1_2)]]) {
      expect(rayS(X, Y, B.x, B.y, B.w, B.h, B.r)).toBeCloseTo(arcAndDist(X, Y, B.x, B.y, B.w, B.h, B.r).s, 0);
    }
  });
  it('changes smoothly across the diagonal, where the nearest point jumps', () => {
    const a = rayS(100, 101, B.x, B.y, B.w, B.h, B.r), b = rayS(101, 100, B.x, B.y, B.w, B.h, B.r);
    expect(Math.abs(a - b)).toBeLessThan(8); // a 1.4 px step at radius 49 sweeps about 4.7 px of outline
    const na = arcAndDist(100, 101, B.x, B.y, B.w, B.h, B.r).s, nb = arcAndDist(101, 100, B.x, B.y, B.w, B.h, B.r).s;
    expect(Math.abs(na - nb)).toBeGreaterThan(30);
  });
  it('blendU keeps the nearest u at the outline and the ray u deep inside, across the wrap', () => {
    expect(blendU(0, 10, 50, P)).toBeCloseTo(10);
    expect(blendU(-40, 10, 50, P)).toBeCloseTo(50);
    const mid = blendU(-15, P / 2 - 5, -P / 2 + 5, P); // both near the far side: no swing through 0
    expect(Math.abs(mid)).toBeGreaterThan(P / 2 - 10);
  });
});

describe('pool towards the centre (fourth pass: no pinch at the middle of the glass)', () => {
  const pool = LAYERS.indexOf('pool');
  it('at the centre the pool does not depend on the light direction', () => {
    const q = RIM.night;
    const a = layerAlphas(q, -135, 0, { rho: 0 })[pool], b = layerAlphas(q, -135, 400, { rho: 0 })[pool];
    expect(a).toBeCloseTo(b, 9);
    expect(a).toBeGreaterThan(0);
  });
  it('rho = 1 is the fitted field unchanged', () => {
    const q = RIM.night;
    expect(layerAlphas(q, -20, 50, { rho: 1 })[pool]).toBeCloseTo(layerAlphas(q, -20, 50)[pool], 12);
  });
});

describe('the grey frame (fourth pass: the reference has no white haze at k4, only a hot edge)', () => {
  // thirteenth pass: the glow (from the bar) took the bloom's place, the bar the strip's
  it('the glow and pool do not widen with the flash; the bar does', () => {
    const q = RIM.night, gi = LAYERS.indexOf('glow'), pi = LAYERS.indexOf('pool'), bi = LAYERS.indexOf('bar');
    expect(layerAlphas(q, 40, 0, { sd: 30, flash: 1 })[gi]).toBeCloseTo(layerAlphas(q, 40, 0, { sd: 30, flash: 0 })[gi], 12);
    expect(layerAlphas(q, -30, 0, { flash: 1 })[pi]).toBeCloseTo(layerAlphas(q, -30, 0, { flash: 0 })[pi], 12);
    const sd = q.bw + q.bs; // just outside the bar at rest
    expect(layerAlphas(q, 15, 0, { sd, flash: 1 })[bi]).toBeGreaterThan(layerAlphas(q, 15, 0, { sd, flash: 0 })[bi]);
  });
  it('only the bar, its core, the slab edge and the pool turn white', () => {
    const a = mixParams('night', 'day', 0.5, 0.4, 0), b = mixParams('night', 'day', 0.5, 0.4, 0.6);
    expect(b.Cgg).toBeCloseTo(a.Cgg, 9); // glow
    expect(b.Cbb).toBeGreaterThan(a.Cbb - 1e-9); // bar whitens
    expect(b.Cbr + b.Cbg + b.Cbb).toBeGreaterThan(a.Cbr + a.Cbg + a.Cbb);
  });
});

describe('light colour through the change (fourth pass: reference lower face still blue at 113 ms, k3, 153,157,224; white-hot peach at 146 ms, k4, 250,228,209)', () => {
  it('the light holds its colour while the page is under a fifth of the way, then turns faster', () => {
    expect(lightK(0.2)).toBeLessThan(0.02);
    expect(lightK(0.64)).toBeGreaterThan(0.6);
    expect(lightK(0.93)).toBeGreaterThan(0.97);
    expect(lightK(0)).toBe(0);
    expect(lightK(1)).toBe(1);
  });
  it('at the grey frame the pool goes white-hot too, the glow does not', () => {
    const a = mixParams('night', 'day', 0.6, 0, 0), b = mixParams('night', 'day', 0.6, 0, 0.6);
    expect(b.C4r + b.C4g + b.C4b).toBeGreaterThan(a.C4r + a.C4g + a.C4b + 30);
    expect(b.Cgg).toBeCloseTo(a.Cgg, 9);
  });
});

// Round two: mid-switch the reference's light next to the bar goes pale (n2d k4: 206-207 luma at 4-8 px off the bar,
// saturation 0.12-0.2; ours was 163 and 0.37, saturated amber). The old strip did this (17 px wide, white-hot). The
// glow keeps its colour far out (no haze), but within about GLOW_HOT px of the bar it whitens with the grey frame.
describe('the glow whitens next to the bar at the grey frame (round two)', () => {
  it('mixParams carries the whitening share; at rest it is none', async () => {
    const { glowColour, GLOW_HOT } = await import('../src/rimfield.js');
    expect(mixParams('night', 'night', 0, 0).gH).toBe(0);
    const q = mixParams('night', 'day', 0.5, 0, 0.8);
    expect(q.gH).toBeCloseTo(0.8, 9);
    const Cg = [q.Cgr, q.Cgg, q.Cgb];
    const at0 = glowColour(q, 0), far = glowColour(q, 400);
    for (let c = 0; c < 3; c++) {
      expect(at0[c]).toBeCloseTo(Cg[c] + (255 - Cg[c]) * 0.8, 6);
      expect(far[c]).toBeCloseTo(Cg[c], 3);
    }
    const mid = glowColour(q, GLOW_HOT);
    for (let c = 0; c < 3; c++) expect(mid[c]).toBeCloseTo(Cg[c] + (255 - Cg[c]) * 0.8 * Math.exp(-1), 6);
    expect(GLOW_HOT).toBeGreaterThan(6); expect(GLOW_HOT).toBeLessThan(30);
    const r = mixParams('night', 'night', 0, 0);
    expect(glowColour(r, 0)).toEqual([r.Cgr, r.Cgg, r.Cgb]);
  });
  it('and brightens there: the glow\'s alpha rises towards 1 by the same share, never inside the glass', async () => {
    const { GLOW_HOT } = await import('../src/rimfield.js');
    const gi = LAYERS.indexOf('glow');
    const q0 = mixParams('night', 'day', 0.5, 0, 0), q1 = mixParams('night', 'day', 0.5, 0, 0.8);
    const a0 = layerAlphas(q0, 16, 0, { sd: 8, sg: 8, aa: 1 })[gi], a1 = layerAlphas(q1, 16, 0, { sd: 8, sg: 8, aa: 1 })[gi];
    expect(a1).toBeCloseTo(a0 + (1 - a0) * 0.8 * Math.exp(-8 / GLOW_HOT), 9);
    expect(layerAlphas(q1, -3, 0, { sd: 8, sg: 8, aa: 1 })[gi]).toBe(0);
    // at rest (no grey frame) nothing changes
    expect(layerAlphas(q0, 16, 0, { sd: 8, sg: 8, aa: 1 })[gi]).toBeCloseTo(layerAlphas({ ...q0, gH: undefined }, 16, 0, { sd: 8, sg: 8, aa: 1 })[gi], 12);
  });
});

// Ninth pass: the reference has 133 luma at d 3 between the night glass edge and the bar; a separate dark layer could
// not make it (the soft glint covered it). Thirteenth pass: nothing inside the glass reaches past the outline (the
// slab's edge is one-sided) and the bar's sides are crisp, so the gap stays the floor's own (lit only by the glow).
describe('dark gap between the glass edge and the bar', () => {
  for (const th of ['night', 'day']) {
    it(`${th}: no light from the glass beyond one device px, and none from the bar inside its edge`, () => {
      const q = RIM[th];
      for (const name of ['pool', 'edge', 'slab']) {
        expect(layerAlphas(q, 0.51, 0, { sd: q.bo, aa: 1 })[LAYERS.indexOf(name)]).toBe(0);
      }
      const sd = Math.max(q.bw + Math.max(q.bs, 1) / 2, q.kw + Math.max(q.ks, 1) / 2) + 0.01;
      expect(layerAlphas(q, q.bo - sd, 0, { sd, aa: 1 })[LAYERS.indexOf('bar')]).toBe(0);
      expect(layerAlphas(q, q.bo - sd, 0, { sd, aa: 1 })[LAYERS.indexOf('core')]).toBe(0);
    });
  }
});

describe('grey-frame broadening only above the knob (ninth pass: haze.py, below +17 against +2, above +35 against +39)', () => {
  const box = { x: 0, y: 0, w: 135, h: 135 };
  it('is full over the top half, gone over the bottom, blended across the middle', async () => {
    const { flashAt } = await import('../src/rimfield.js');
    expect(flashAt(1, -10, box)).toBe(1);
    expect(flashAt(1, 30, box)).toBe(1);
    expect(flashAt(1, 140, box)).toBe(0);
    expect(flashAt(1, 100, box)).toBe(0);
    const mid = flashAt(1, 67.5, box);
    expect(mid).toBeGreaterThan(0.2); expect(mid).toBeLessThan(0.8);
  });
});

describe('the grey-frame flash (tenth pass, review r2 item 3: brightest 2 % of the crop at the colour flip)', () => {
  // Reference p98 at the frame nearest the page's half crossing: 246.5-252.4 day to night, 239.3-243.9 night to
  // day, already 246-248 11 ms before the crossing (switches 220, 324). Ninth pass 204-214: the flash followed the
  // light's delayed colour (0.24 at 120 ms) and whitened the hot layers only 60 %.
  it('follows the page colour: near full 11 ms before the crossing, full at it, gone at both ends', async () => {
    const { greyFlash } = await import('../src/rimfield.js');
    const { themeK } = await import('../src/transition.js');
    expect(greyFlash(0)).toBe(0);
    expect(greyFlash(1)).toBeCloseTo(0, 9);
    expect(greyFlash(0.5)).toBe(1);
    expect(greyFlash(themeK(120))).toBeGreaterThan(0.8);
  });
  it('turns the hot layers fully white at the grey frame', async () => {
    const { greyFlash, FLASH_WHITE } = await import('../src/rimfield.js');
    for (const [s, d] of [['day', 'night'], ['night', 'day']]) {
      const q = mixParams(s, d, lightK(0.5), 0, greyFlash(0.5) * FLASH_WHITE);
      for (const key of ['Cb', 'Ck', 'Cs']) for (const ch of ['r', 'g', 'b']) expect(q[key + ch]).toBeCloseTo(255, 6);
    }
  });
});
