import { describe, it, expect } from './lib/expect.mjs';
import {
  RIM, cover, barTaper, BAR_THIN, FAR, normalAngle, sheen, lipAlpha, nearWeight, glowSplit, barSpan, barOffset, barEnds, spineDist, layerAlphas, LAYERS, rimWindow, glowReach, windowMargin, drawRimField, mixParams, arcAndDist,
} from '../src/scripts/day-night/toggle/rimfield.js';
import { roundedRect } from '../src/scripts/day-night/toggle/rim.js';
import { snapCell, alignOffset, canvasSize, layoutStep, snapTo, lu } from '../src/scripts/day-night/toggle/pixel.js';

// Thirteenth pass: the light as objects. A bar (a stroke on the offset outline with round caps), a glow measured from
// the bar, a glass slab whose lit edge is one-sided, all antialiased over one device pixel at any density.
const box = { x: 60, y: 70, w: 135, h: 135 };
const R = 36;
const geo = (q, sLight, speedK = 0) => {
  const ends = barEnds(q, box, R, sLight, speedK);
  return { ends, at: (X, Y) => {
    const g = arcAndDist(X, Y, box.x, box.y, box.w, box.h, R);
    const P2 = 2 * roundedRect(box.x, box.y, box.w, box.h, R).P;
    const u = ((2 * (g.s - sLight) - q.u0 + P2 / 2) % P2 + P2) % P2 - P2 / 2;
    return { d: 2 * g.d, u, sd: spineDist(X, Y, 2 * g.d, u, q, ends, speedK) };
  } };
};

describe('cover: antialiased edge over one device pixel or the measured softness', () => {
  it('is 1 inside, 0 outside, a half at the edge', () => {
    for (const aa of [2, 1, 2 / 3]) {
      expect(cover(0, 0, aa)).toBeCloseTo(0.5, 9);
      expect(cover(aa / 2 + 1e-9, 0, aa)).toBe(1);
      expect(cover(-aa / 2 - 1e-9, 0, aa)).toBe(0);
    }
  });
  it('never ramps over less than one device pixel (2 / dpr video px), and keeps a softer measured edge', () => {
    // DPR 1: one device px is 2 video px; DPR 3: 0.667
    expect(cover(0.9, 0, 2)).toBeLessThan(1);
    expect(cover(0.4, 0, 2 / 3)).toBe(1);
    expect(cover(0.4, 1.5, 2 / 3)).toBeLessThan(1); // the measured softness wins over a finer pixel
    expect(cover(0.76, 1.5, 2 / 3)).toBe(1);
  });
});

describe('the bar: a stroke on the offset outline', () => {
  const q = { ...RIM.night };
  it('spans its measured ends; moving, the tail stretches and the head leads', () => {
    const [a, b] = barSpan(q, 0);
    expect(a).toBe(q.bA); expect(b).toBe(q.bB);
    const [a1, b1] = barSpan(q, 1);
    expect(a1).toBeLessThan(a);
    expect(b1).toBeGreaterThan(b);
  });
  it('stands bo off the outline in the middle and bends by bt at its ends', () => {
    const [a, b] = barSpan(q, 0);
    expect(barOffset(q, (a + b) / 2, a, b)).toBeCloseTo(q.bo, 9);
    expect(barOffset(q, a, a, b)).toBeCloseTo(q.bo + q.bt, 9);
    expect(barOffset(q, b, a, b)).toBeCloseTo(q.bo + q.bt, 9);
  });
  it('its end points sit on the offset outline at the ends of the span', () => {
    const sLight = 200;
    const ends = barEnds(q, box, R, sLight, 0);
    const rr = roundedRect(box.x, box.y, box.w, box.h, R);
    for (const [E, uEnd] of [[ends.A, q.bA], [ends.B, q.bB]]) {
      const g = arcAndDist(E.x, E.y, box.x, box.y, box.w, box.h, R);
      expect(2 * g.d).toBeCloseTo(q.bo + q.bt, 3);
      const ds = ((g.s - (sLight + (q.u0 + uEnd) / 2)) % rr.P + rr.P) % rr.P;
      expect(Math.min(ds, rr.P - ds)).toBeLessThan(0.01);
    }
  });
  it('is equally bright along its whole length (a stroke, not a fading strip)', () => {
    const sLight = 210;
    const G = geo(q, sLight);
    const rr = roundedRect(box.x, box.y, box.w, box.h, R);
    const alphas = [];
    const [a, b] = barSpan(q, 0);
    for (let u = a + 10; u <= b - 10; u += 20) {
      const s = sLight + (q.u0 + u) / 2, p = rr.at(s), p2 = rr.at(s + 0.01);
      const tx = p2.x - p.x, ty = p2.y - p.y, n = Math.hypot(tx, ty);
      const off = barOffset(q, u, a, b) / 2;
      const X = p.x + (ty / n) * off, Y = p.y - (tx / n) * off;
      const at = G.at(X, Y);
      expect(at.sd).toBeLessThan(0.05);
      alphas.push(layerAlphas(q, at.d, at.u, { sd: at.sd, aa: 1 })[LAYERS.indexOf('bar')]);
    }
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeLessThan(1e-6);
    expect(Math.min(...alphas)).toBeCloseTo(Math.min(1, q.ab), 6);
  });
  it('ends in round caps: beyond an end the distance is to the end point, the same in every direction', () => {
    const sLight = 210;
    const G = geo(q, sLight);
    const E = G.ends.B;
    const dists = [];
    for (let k = 0; k < 12; k++) {
      const th = (k / 12) * 2 * Math.PI, rho = 1.2; // CSS px
      const at = G.at(E.x + rho * Math.cos(th), E.y + rho * Math.sin(th));
      if (at.u > G.ends.uB) dists.push(at.sd);
    }
    expect(dists.length).toBeGreaterThan(3);
    for (const v of dists) expect(v).toBeCloseTo(2.4, 3); // video px
  });
  it('has crisp sides: from full to nothing within its softness or one device pixel', () => {
    const al = (sd, aa) => layerAlphas(q, 9, 0, { sd, aa })[LAYERS.indexOf('core')];
    const edge = q.kw;
    for (const aa of [2, 1, 2 / 3]) {
      const ramp = Math.max(q.ks, aa);
      expect(al(edge - ramp / 2 - 0.01, aa)).toBeCloseTo(Math.min(1, q.ak), 6);
      expect(al(edge + ramp / 2 + 0.01, aa)).toBe(0);
    }
  });
});

// Round two: the reference's bar does not end in round caps; it thins and fades over bT (measured along the arc: by
// day about 40 px, at night about 24). ts: how far inside the span (video px, negative beyond its ends). Its glow is
// measured from the part that is at least half lit: the span shortened by bT / 2 at each end.
describe('the bar fades and thins at its ends', () => {
  const q = { ...RIM.day, bT: 40 };
  const iBar = LAYERS.indexOf('bar'), iCore = LAYERS.indexOf('core');
  it('barTaper: nothing at the end, half at bT / 2, full from bT on, monotone', () => {
    expect(barTaper(q, 0)).toBeCloseTo(0, 9);
    expect(barTaper(q, 20)).toBeCloseTo(0.5, 9);
    expect(barTaper(q, 40)).toBeCloseTo(1, 9);
    expect(barTaper(q, 400)).toBeCloseTo(1, 9);
    expect(barTaper(q, -5)).toBe(0);
    let prev = -1;
    for (let t = -50; t <= 50; t += 2.5) { const v = barTaper(q, t); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it('without bT nothing changes (round caps, older parameter sets)', () => {
    const q0 = { ...RIM.day }; delete q0.bT;
    expect(barTaper(q0, -10)).toBe(1);
    const a = layerAlphas(q0, 9, 0, { sd: 1, aa: 1, ts: -10 }), b = layerAlphas(q0, 9, 0, { sd: 1, aa: 1 });
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12));
    const e = barEnds(q0, box, R, 210);
    expect(e.glow).toEqual({ uA: e.uA, uB: e.uB, A: e.A, B: e.B });
  });
  it('the bar and its core fade with the taper; the other layers do not see it', () => {
    const full = layerAlphas(q, 9, 0, { sd: 0, sg: 0, aa: 1, ts: 100 });
    const mid = layerAlphas(q, 9, 0, { sd: 0, sg: 0, aa: 1, ts: 20 });
    expect(mid[iBar]).toBeCloseTo(full[iBar] * 0.5, 9);
    expect(mid[iCore]).toBeCloseTo(full[iCore] * 0.5, 9);
    for (const i of [0, 1, 2, 3, 4]) expect(mid[i]).toBeCloseTo(full[i], 12);
  });
  it('thins towards its ends: at half strength its edge sits at (BAR_THIN + (1 - BAR_THIN) / 2) of its width', () => {
    const w = q.bw * (BAR_THIN + (1 - BAR_THIN) * 0.5);
    const a = layerAlphas(q, 9, 0, { sd: w, aa: 1, ts: 20 })[iBar];
    expect(a).toBeCloseTo(Math.min(1, q.ab) * 0.5 * cover(0, q.bs, 1), 9);
    expect(BAR_THIN).toBeGreaterThan(0.2);
    expect(BAR_THIN).toBeLessThan(1);
  });
  it('the glow is measured from the half-lit span (sg), not from the bar\'s faint ends', () => {
    const e = barEnds(q, box, R, 210);
    expect(e.glow.uA).toBeCloseTo(e.uA + 20, 9);
    expect(e.glow.uB).toBeCloseTo(e.uB - 20, 9);
    const iGlow = LAYERS.indexOf('glow');
    const near = layerAlphas(q, 30, 0, { sd: 5, sg: 20, aa: 1, ts: 100, dT: -40 })[iGlow];
    const ref = layerAlphas(q, 30, 0, { sd: 20, aa: 1, ts: 100, dT: -40 })[iGlow];
    expect(near).toBeCloseTo(ref, 12); // sg, when given, is what the glow sees
    // the glow ends sit on the offset outline like the bar's
    const rr = roundedRect(box.x, box.y, box.w, box.h, R);
    const g = arcAndDist(e.glow.B.x, e.glow.B.y, box.x, box.y, box.w, box.h, R);
    expect(2 * g.d).toBeCloseTo(q.bo + q.bt, 3);
    expect(rr.P).toBeGreaterThan(0);
  });
});

describe('the glow is measured from the bar, not from the knob outline', () => {
  const q = { ...RIM.night };
  const gi = LAYERS.indexOf('glow');
  it('falls with distance from the bar and is zero inside the knob', () => {
    expect(layerAlphas(q, 30, 0, { sd: 20, aa: 1 })[gi]).toBeLessThan(layerAlphas(q, 15, 0, { sd: 5, aa: 1 })[gi]);
    expect(layerAlphas(q, -3, 0, { sd: 12, aa: 1 })[gi]).toBe(0);
  });
  it('adds nothing where the bar cannot reach: the far side of the knob is dark', () => {
    // half the perimeter away from the light, just outside the outline: hundreds of px from the bar
    expect(layerAlphas(q, 4, 470, { sd: 300, aa: 1 })[gi] * 255).toBeLessThan(0.5);
  });
  it('has no visible end: the window ends where every layer is below half a level', () => {
    for (const th of ['night', 'day']) {
      const p = mixParams(th, th, 0, 0);
      const M = windowMargin(p);
      expect(M).toBeGreaterThan(glowReach(p));
      for (const u of [0, 100, 300]) {
        const a = layerAlphas(p, M, u, { sd: M - p.bo - Math.max(p.bt, 0), aa: 1 });
        for (const v of a) expect(v * 255).toBeLessThan(0.5);
      }
    }
  });
});

describe('the glass slab: lit edge one-sided, stronger near the light', () => {
  const si = LAYERS.indexOf('slab');
  for (const th of ['night', 'day']) {
    const q = { ...RIM[th] };
    it(`${th}: brightest at the edge, falling inward, cut outside within a device pixel`, () => {
      const at = (d, u = 0, aa = 1) => layerAlphas(q, d, u, { sd: 99, aa })[si];
      expect(at(-0.5)).toBeGreaterThan(at(-3));
      expect(at(-3)).toBeGreaterThan(at(-8));
      expect(at(0.5 + 1e-6)).toBe(0);
      expect(at(1.0 + 1e-6, 0, 2)).toBe(0);
      expect(at(-0.5, 0)).toBeGreaterThan(at(-0.5, 400)); // near the light against the far side
      expect(at(-0.5, 400)).toBeGreaterThan(0); // a faint edge all round
    });
  }
});

// Round two: the reference's glass edge is not lit by the bar alone. At night it is bright across the top and down the
// upper left side (d -1.5: 106-117) and dim down the right (47-56), whatever the light does: a fixed sheen on the slab
// edge, one lobe around a screen direction (sth, degrees counter-clockwise from +x, screen up) of width sw.
describe('the glass edge\'s fixed sheen (round two)', () => {
  const bx = { x: 10, y: 20, w: 135, h: 135 };
  it('normalAngle: the outline\'s outward direction, degrees counter-clockwise from +x with screen up', () => {
    const c = bx.x + bx.w / 2, m = bx.y + bx.h / 2;
    expect(normalAngle(c, bx.y + 1, bx, 40)).toBeCloseTo(90, 6);
    expect(normalAngle(bx.x + 1, m, bx, 40)).toBeCloseTo(180, 6);
    expect(normalAngle(bx.x + bx.w - 1, m, bx, 40)).toBeCloseTo(0, 6);
    expect(normalAngle(c, bx.y + bx.h - 1, bx, 40)).toBeCloseTo(270, 6);
    expect(normalAngle(bx.x + 5, bx.y + 5, bx, 40)).toBeCloseTo(135, 6);
  });
  it('sheen: 1 at sth, falling with the angle either way, the same through 360', () => {
    const q = { ss: 0.3, sth: 120, sw: 40 };
    expect(sheen(q, 120)).toBeCloseTo(1, 9);
    expect(sheen(q, 160)).toBeCloseTo(sheen(q, 80), 9);
    expect(sheen(q, 160)).toBeLessThan(sheen(q, 140));
    expect(sheen(q, 120 + 360)).toBeCloseTo(1, 9);
    expect(sheen(q, 300)).toBeLessThan(0.01);
    expect(sheen({}, 120)).toBe(0);
  });
  it('adds ss * sheen to the slab\'s edge, one-sided as before; nothing without ss or th', () => {
    const si = LAYERS.indexOf('slab');
    const q = { ...RIM.night, sa0: 0.1, ss: 0.3, sth: 120, sw: 40 };
    const lit = layerAlphas(q, -0.5, 400, { sd: 99, aa: 1, th: 120 })[si], dim = layerAlphas(q, -0.5, 400, { sd: 99, aa: 1, th: 300 })[si];
    expect(lit).toBeGreaterThan(dim + 0.2);
    expect(layerAlphas(q, 0.6, 400, { sd: 99, aa: 1, th: 120 })[si]).toBe(0);
    const q0 = { ...RIM.night }; delete q0.ss;
    expect(layerAlphas(q0, -0.5, 400, { sd: 99, aa: 1, th: 120 })).toEqual(layerAlphas(q0, -0.5, 400, { sd: 99, aa: 1 }));
  });
});

// Round two: at night the reference's track lip catches the bar's light (x 275, y 446-449: 151 148 153 155) where ours
// fell off at the wall. lipAlpha: a band around the outline (dT = le, width lw, video px), as strong as the glow
// arriving there (g, before the wall) times lc, and only near the knob (nearWeight(d)), so the full-resolution canvas
// holds it all. The glow layer is then the lip over the glow.
describe('the lip catches the bar\'s light (round two)', () => {
  const q = { lc: 0.8, le: 2, lw: 2.5 };
  it('peaks on the band, falls either side, scales with the light arriving', () => {
    expect(lipAlpha(q, 2, 10, 0.5)).toBeCloseTo(0.4, 9);
    expect(lipAlpha(q, 6, 10, 0.5)).toBeLessThan(lipAlpha(q, 3, 10, 0.5));
    expect(lipAlpha(q, -2, 10, 0.5)).toBeLessThan(lipAlpha(q, 1, 10, 0.5));
    expect(lipAlpha(q, 2, 10, 0.25)).toBeCloseTo(lipAlpha(q, 2, 10, 0.5) / 2, 9);
  });
  it('nothing from dn on, nothing without lc or the track', () => {
    expect(lipAlpha(q, 2, FAR.dn, 1)).toBe(0);
    expect(lipAlpha({}, 2, 10, 1)).toBe(0);
    expect(lipAlpha(q, undefined, 10, 1)).toBe(0);
  });
  it('lifts the glow layer on the lip and leaves it alone without lc', () => {
    const GI = LAYERS.indexOf('glow');
    const base = { ...RIM.night };
    delete base.lc;
    const o = { sd: 20, sg: 20, aa: 1, dT: 2 };
    const g0 = layerAlphas(base, 12, 0, { ...o })[GI];
    const g1 = layerAlphas({ ...base, ...q }, 12, 0, { ...o })[GI];
    expect(g1).toBeGreaterThan(g0 + 0.05);
    expect(layerAlphas(base, 12, 0, { ...o, dT: undefined })[GI]).toBeCloseTo(layerAlphas(base, 12, 0, { ...o, dT: -30 })[GI], 9);
  });
  it('only alongside the bar: beyond its ends (ts <= 0) the lip is dark, and it fades in as the bar does', () => {
    const GI = LAYERS.indexOf('glow');
    const base = { ...RIM.night, lc: 0 }, lit = { ...RIM.night, ...q, bT: 24 };
    const o = { sd: 20, sg: 20, aa: 1, dT: 2 };
    expect(layerAlphas(lit, 12, 0, { ...o, ts: -5 })[GI]).toBeCloseTo(layerAlphas(base, 12, 0, { ...o, ts: -5 })[GI], 9);
    const half = layerAlphas(lit, 12, 0, { ...o, ts: 12 })[GI], full = layerAlphas(lit, 12, 0, { ...o, ts: 60 })[GI];
    expect(half).toBeGreaterThan(layerAlphas(base, 12, 0, { ...o, ts: 12 })[GI]);
    expect(full).toBeGreaterThan(half);
  });
});

describe('the window bounds every lit pixel', () => {
  it('drawRimField writes nothing outside it, and something inside', () => {
    let img = null;
    const ctx = { createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: (i) => { img = i; } };
    const W = 420, H = 300, dpr = 1;
    const b = { x: 140, y: 80, w: 135, h: 135 };
    const q = mixParams('night', 'night', 0, 0);
    drawRimField(ctx, W, H, dpr, b, 36, 300, q, 0, 0);
    const win = rimWindow(b, dpr, W, H, q);
    let inside = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = img.data[4 * (j * W + i) + 3];
      const inWin = i >= win.i0 && i < win.i1 && j >= win.j0 && j < win.j1;
      if (!inWin) expect(a).toBe(0);
      else if (a > 0) inside++;
    }
    expect(inside).toBeGreaterThan(1000);
  });
});

// Round two (performance): the glow's wide soft field is drawn on its own canvas at FAR.step CSS px per pixel and
// upscaled; the full-resolution canvas keeps the bar, its gap, the edges and the glow near the knob. The two halves of
// the glow blend over FAR.db video px ending FAR.dn outside the outline, and composite back to the whole glow exactly.
describe('the glow split: near at full resolution, far at a fraction', () => {
  const ctxOf = () => {
    const c = { img: null, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) };
    c.putImageData = (i) => { c.img = i; };
    return c;
  };
  const W = 420, H = 300, b = { x: 140, y: 80, w: 135, h: 135 };
  const track = { x: 120, y: 60, w: 295, h: 152, r: 54 };
  it('nearWeight: 1 up to dn - db outside the outline, 0 from dn on, smooth between', () => {
    expect(nearWeight(-10)).toBe(1);
    expect(nearWeight(FAR.dn - FAR.db)).toBe(1);
    expect(nearWeight(FAR.dn - FAR.db / 2)).toBeCloseTo(0.5, 9);
    expect(nearWeight(FAR.dn)).toBe(0);
    expect(FAR.dn - FAR.db).toBeGreaterThan(16); // the bar, its glow ridge and the outline's cut stay at full resolution
  });
  it('glowSplit: near over far is the whole glow, for any alpha and weight', () => {
    for (const a of [0, 0.1, 0.5, 0.9, 1]) for (const w of [0, 0.3, 0.7, 1]) {
      const { near, far } = glowSplit(a, w);
      expect(near + far * (1 - near)).toBeCloseTo(a, 12);
      expect(far).toBeGreaterThanOrEqual(0); expect(far).toBeLessThanOrEqual(1);
    }
    expect(glowSplit(0.6, 1).far).toBe(0);
    expect(glowSplit(1, 1).far).toBe(0);
  });
  it('drawn at the same resolution, near over far equals the whole field (8-bit rounding aside)', () => {
    const q = { ...mixParams('night', 'night', 0, 0), bT: 24 };
    const all = ctxOf(), near = ctxOf(), far = ctxOf();
    drawRimField(all, W, H, 1, b, 36, 300, q, 0, 0, track);
    drawRimField(near, W, H, 1, b, 36, 300, q, 0, 0, track, 'near');
    drawRimField(far, W, H, 1, b, 36, 300, q, 0, 0, track, 'far');
    let worst = 0, farLit = 0;
    for (let k = 0; k < W * H; k++) {
      const n = near.img.data.subarray(4 * k, 4 * k + 4), f = far.img.data.subarray(4 * k, 4 * k + 4), t = all.img.data.subarray(4 * k, 4 * k + 4);
      const na = n[3] / 255, fa = f[3] / 255, A = na + fa * (1 - na);
      if (fa > 0) farLit++;
      for (let c = 0; c < 3; c++) {
        const v = A > 0 ? (n[c] * na + f[c] * fa * (1 - na)) / A : 0;
        worst = Math.max(worst, Math.abs(v * A - (t[c] * t[3]) / 255));
      }
      worst = Math.max(worst, Math.abs(A * 255 - t[3]));
    }
    expect(farLit).toBeGreaterThan(1000);
    expect(worst).toBeLessThan(2.01);
  });
  it('with the lip lit, near over far still equals the whole field (the lip is in the near canvas only)', () => {
    const q = { ...mixParams('night', 'night', 0, 0), bT: 24, lc: 0.8, le: 2, lw: 2.5 };
    const all = ctxOf(), near = ctxOf(), far = ctxOf();
    drawRimField(all, W, H, 1, b, 36, 300, q, 0, 0, track);
    drawRimField(near, W, H, 1, b, 36, 300, q, 0, 0, track, 'near');
    drawRimField(far, W, H, 1, b, 36, 300, q, 0, 0, track, 'far');
    let worst = 0;
    for (let k = 0; k < W * H; k++) {
      const n = near.img.data.subarray(4 * k, 4 * k + 4), f = far.img.data.subarray(4 * k, 4 * k + 4), t = all.img.data.subarray(4 * k, 4 * k + 4);
      const na = n[3] / 255, fa = f[3] / 255, A = na + fa * (1 - na);
      for (let c = 0; c < 3; c++) {
        const v = A > 0 ? (n[c] * na + f[c] * fa * (1 - na)) / A : 0;
        worst = Math.max(worst, Math.abs(v * A - (t[c] * t[3]) / 255));
      }
      worst = Math.max(worst, Math.abs(A * 255 - t[3]));
    }
    expect(worst).toBeLessThan(2.01);
  });
  it('the far canvas holds the glow colour only, and nothing within dn - db of the outline', () => {
    const q = mixParams('night', 'night', 0, 0);
    const far = ctxOf();
    drawRimField(far, W, H, 1, b, 36, 300, q, 0, 0, track, 'far');
    const Cg = [q.Cgr, q.Cgg, q.Cgb].map(Math.round);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = 4 * (j * W + i), a = far.img.data[k + 3];
      if (!a) continue;
      for (let c = 0; c < 3; c++) expect(Math.abs(far.img.data[k + c] - Cg[c])).toBeLessThanOrEqual(1);
      const g = arcAndDist(i + 0.5, j + 0.5, b.x, b.y, b.w, b.h, 36);
      expect(2 * g.d).toBeGreaterThan(FAR.dn - FAR.db - 1e-9);
    }
  });
  it('the near window is much smaller than the whole glow\'s', () => {
    const q = mixParams('night', 'night', 0, 0);
    const a = rimWindow(b, 2, 2 * W, 2 * H, q), n = rimWindow(b, 2, 2 * W, 2 * H, q, 'near');
    const area = (w) => (w.i1 - w.i0) * (w.j1 - w.j0);
    expect(area(n)).toBeLessThan(0.6 * area(a));
    // and it holds the bar at its widest (grey-frame flash) and the near glow
    expect((b.x - n.i0 / 2) * 2).toBeGreaterThanOrEqual(FAR.dn);
  });
  it('the near canvas writes nothing outside the near window', () => {
    const q = mixParams('night', 'night', 0, 0);
    const near = ctxOf();
    drawRimField(near, W, H, 1, b, 36, 300, q, 0, 0, track, 'near');
    const w = rimWindow(b, 1, W, H, q, 'near');
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (i >= w.i0 && i < w.i1 && j >= w.j0 && j < w.j1) continue;
      expect(near.img.data[4 * (j * W + i) + 3]).toBe(0);
    }
  });
});

describe('pixel grid (thirteenth pass: sharp cells at every density)', () => {
  // The browser lays out in 1/64 CSS px. A CSS size it cannot hold exactly (135.333 at DPR 1.5) comes out a hair off
  // the bitmap's size, and the canvas is then resampled (measured: cells mushy at 1.5 and 2.625). So the size must be a
  // whole number of device px AND a whole number of 1/64 CSS px, and at least the size asked for.
  it('canvasSize: whole device px, whole 1/64 CSS px, shown 1:1, never smaller than asked', () => {
    for (const dpr of [1, 1.5, 2, 2.625, 3]) for (const want of [135, 415, 272]) {
      const c = canvasSize(want, dpr);
      expect(Number.isInteger(c.px)).toBe(true);
      expect(c.css * dpr).toBeCloseTo(c.px, 9);
      expect(Math.abs(c.css * 64 - Math.round(c.css * 64))).toBeLessThan(1e-9);
      expect(c.css).toBeGreaterThanOrEqual(want - 1e-9);
      expect(c.css - want).toBeLessThan(8 / dpr + 1e-9); // the smallest such size: at most one step (21 device px at 2.625)
    }
    expect(canvasSize(135, 2.625)).toEqual({ px: 357, css: 136 });
    expect(canvasSize(135, 1.5)).toEqual({ px: 204, css: 136 });
    expect(canvasSize(135, 2)).toEqual({ px: 270, css: 135 });
  });
  // A canvas shows its bitmap 1:1 only at a position that is whole device px AND whole 1/64 CSS px: at DPR 1.5 that is
  // every 2 CSS px, at 2.625 every 8 (measured: a canvas at x 1169.333 CSS was resampled at DPR 1.5).
  it('layoutStep: the finest CSS step that is whole device px and whole 1/64 CSS px', () => {
    expect([1, 1.5, 2, 2.625, 3].map(layoutStep)).toEqual([1, 2, 0.5, 8, 1]);
    for (const dpr of [1, 1.5, 2, 2.625, 3, 1.75]) {
      const g = layoutStep(dpr);
      expect(Math.abs(g * dpr - Math.round(g * dpr))).toBeLessThan(1e-9);
      expect(Math.abs(g * 64 - Math.round(g * 64))).toBeLessThan(1e-9);
    }
  });
  it('snapTo and lu land on their grids, within half a step', () => {
    for (const x of [0, 0.3, 10.75, 1169.333, -59.796875]) {
      for (const g of [0.5, 2, 8]) {
        const y = snapTo(x, g);
        expect(Math.abs(y / g - Math.round(y / g))).toBeLessThan(1e-9);
        expect(Math.abs(y - x)).toBeLessThanOrEqual(g / 2 + 1e-9);
      }
      expect(Math.abs(lu(x) * 64 - Math.round(lu(x) * 64))).toBeLessThan(1e-9);
      expect(Math.abs(lu(x) - x)).toBeLessThanOrEqual(1 / 128 + 1e-9);
    }
  });
  it('alignOffset moves a position onto the device grid by at most half a device px', () => {
    for (const dpr of [1, 1.5, 2, 2.625, 3]) for (const x of [0, 0.3, 10.75, 1169.75, 268.796875]) {
      const o = alignOffset(x, dpr);
      expect(Math.abs(o)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
      expect(Math.abs((x + o) * dpr - Math.round((x + o) * dpr))).toBeLessThan(1e-6);
    }
  });
  it('snapCell: whole device px edges, the same width for every cell, at most half a device px off', () => {
    for (const dpr of [1, 1.5, 2, 2.625, 3]) {
      const sz = 3.5, pitch = 4.165;
      const rects = [];
      for (let k = -8; k <= 8; k++) {
        const cx = 67.7 + k * pitch;
        const r = snapCell(cx, sz, dpr);
        expect(r.x0 * dpr).toBeCloseTo(Math.round(r.x0 * dpr), 9);
        expect(r.w * dpr).toBeCloseTo(Math.max(1, Math.round(sz * dpr)), 9);
        expect(Math.abs(r.x0 + r.w / 2 - cx)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
        rects.push(r);
      }
      const gaps = rects.slice(1).map((r, i) => Math.round((r.x0 - rects[i].x0 - rects[i].w) * dpr));
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
    }
  });
});

// Thirteenth pass: the bar sits in the well; its glow does not run on over the well's wall onto the page (reference,
// night, below the track at x 275: 151 just under the lip, 73 thirty px further down; ours with the glow running on:
// 127, 92). Outside the track the glow falls by exp(-dT / gw) more, dT: signed distance to the track's outline, video
// px (negative inside): light that grazes over the lip.
import { trackDist } from '../src/scripts/day-night/toggle/rimfield.js';
import { rimUniforms } from '../src/scripts/day-night/toggle/glfield.js';
describe('the well wall stops the glow (thirteenth pass)', () => {
  const gi = LAYERS.indexOf('glow');
  for (const th of ['night', 'day']) {
    const q = { ...RIM[th], gw: 15, lc: 0 }; // the wall alone; the lip over it has its own tests (round two)
    it(`${th}: inside the track the glow is untouched, outside it falls by exp(-dT / gw)`, () => {
      const free = layerAlphas(q, 12, 0, { sd: 4 })[gi];
      expect(layerAlphas(q, 12, 0, { sd: 4, dT: -20 })[gi]).toBeCloseTo(free, 12);
      expect(layerAlphas(q, 12, 0, { sd: 4, dT: 0 })[gi]).toBeCloseTo(free, 12); // no step at the wall
      expect(layerAlphas(q, 12, 0, { sd: 4, dT: 30 })[gi]).toBeCloseTo(free * Math.exp(-2), 12);
    });
  }
  it('without gw the glow is not stopped (older parameter sets)', () => {
    const q = { ...RIM.night, lc: 0 }; delete q.gw;
    expect(layerAlphas(q, 12, 0, { sd: 4, dT: 20 })[gi]).toBeCloseTo(layerAlphas(q, 12, 0, { sd: 4 })[gi], 12);
  });
  it('trackDist: signed distance to a rounded rectangle', () => {
    const t = { x: 0, y: 0, w: 295, h: 152, r: 54 };
    expect(trackDist(147.5, -3, t)).toBeCloseTo(3, 9); // above the top edge
    expect(trackDist(147.5, 150, t)).toBeCloseTo(-2, 9); // inside, near the bottom
    expect(trackDist(-4, 76, t)).toBeCloseTo(4, 9);
    const c = 54 - 54 / Math.SQRT2; // the corner, on its diagonal
    expect(trackDist(c, c, t)).toBeCloseTo(0, 9);
  });
  it('the shader gets the track box', () => {
    const box = { x: 68, y: 67.5, w: 136, h: 136 };
    const U = rimUniforms(RIM.night, box, 40, 100, 0, 0, 2, 830, 544, { x: 60, y: 60, w: 295, h: 152, r: 54 });
    expect(Array.from(U.uT)).toEqual([60, 60, 295, 152]);
    expect(U.uS[2]).toBe(54);
    expect(U.uS[3]).toBe(1);
    const V = rimUniforms(RIM.night, box, 40, 100, 0, 0, 2, 830, 544);
    expect(V.uS[3]).toBe(0);
  });
});
