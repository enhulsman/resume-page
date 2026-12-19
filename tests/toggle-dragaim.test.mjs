// Sixteenth pass: the light arrives with the knob (the owner's deliberate departure from the reference, 16 Dec 2026).
// The owner: "when dragging, the light bar reaches the top already before reaching the side, which feels off". Asked
// whether to keep the original or let it arrive together with the knob in a slow drag: "Have it arrive together with
// the knob." The fourteenth pass aimed the drag's light at the colour share smooth(0.2, 0.8, q), as the reference does
// (3.3 deg mean on its drags), so in a slow drag the light reached its end with 20 % of the track to go, and on the
// way back it was home with 20 % to go. Now the aim reaches an end angle exactly when the knob reaches that end, and
// keeps at least half the knob's pace over the last stretch (study/fit_drag_aim.py, review/r7/drag_aim_fit.txt).
import { describe, it, expect } from './lib/expect.mjs';
import { LIGHT, LAG, grabPlan, grabView, dragQ, dragShape, dragView, releaseView, releasePlan, motionView, orbitTo, slideBox,
  PRESS, KNOB_TRAVEL, LIGHT_PEAK, dragAim, aimShare, lagStart, lagStep, lagSpeed } from '../src/scripts/day-night/toggle/transition.js';
import REF from './fixtures/toggle/drag_light.json' with { type: 'json' };

const X = { night: 9, day: 151 };
const G = { X, top: 8.5, size: 135 };
const pressed = dragShape(0, PRESS.scale);
const restV = (th) => ({ src: th, dst: th, k: 0, gt: 0, pairs: null, ang: LIGHT[th], omega: 0, srcAng: LIGHT[th], dstAng: LIGHT[th],
  box: { left: X[th] + (135 - 135 * PRESS.scale) / 2, w: 135 * PRESS.scale, h: 135 * PRESS.scale, top: 8.5 + (135 - 135 * PRESS.scale) / 2 } });
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// a deterministic 1-3 px wobble either way, as a hand on a mouse
const wobbler = (seed = 7) => { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; const r = s / 2147483648; s = (s * 1103515245 + 12345) % 2147483648; return (r < 0.5 ? -1 : 1) * (1 + Math.floor((s / 2147483648) * 3)); }; };

// main.js's drag on the pure functions (as test/draglag.test.js): grabbed from V at 0, pointer dx(t) CSS px from the press
function drive(V, dx, dur, step = 1000 / 60) {
  const g = grabPlan(V, G, pressed);
  let lag = lagStart(V.ang, V.omega, 0, dragAim(g, g.q0));
  const out = [{ t: 0, q: g.q0, aim: dragAim(g, g.q0), ang: lag.y, omega: lagSpeed(lag) }];
  for (let i = 1; i * step <= dur + 1e-9; i++) {
    const t = i * step, q = dragQ(g, dx(t), 1);
    lag = lagStep(lag, dragAim(g, q), t);
    const v = grabView(g, q, t, pressed, G, lag);
    out.push({ t, q, aim: dragAim(g, q), ang: v.ang, omega: lagSpeed(lag) });
  }
  return { g, frames: out, lag };
}

describe('the aim: on an end angle exactly when the knob is at that end of the track', () => {
  const g = { angleFrom: 100, angleTo: 280, lo: 0, hi: 1 };
  it('q 0, 0.2, 0.5, 0.8, 1: from-angle, 18 deg on, half way, 18 deg short, to-angle', () => {
    expect(dragAim(g, 0)).toBe(100);
    expect(dragAim(g, 0.2)).toBeCloseTo(118, 9);
    expect(dragAim(g, 0.5)).toBeCloseTo(190, 9);
    expect(dragAim(g, 0.8)).toBeCloseTo(262, 9);
    expect(dragAim(g, 1)).toBe(280);
  });
  it('beyond the ends it is clamped, as before', () => {
    for (const q of [-0.3, -0.01]) expect(dragAim(g, q)).toBe(100);
    for (const q of [1.01, 1.4]) expect(dragAim(g, q)).toBe(280);
    expect(dragAim({ ...g, lo: -0.2, hi: 1.1 }, 1.1)).toBe(280); // a grab past the rest: still the end angle
  });
  it('the share is the mean of the knob\'s share and the colour\'s (aimShare)', () => {
    for (let q = 0; q <= 1.0001; q += 0.05) expect(aimShare(q)).toBeCloseTo(0.5 * q + 0.5 * dragView(q).k, 12);
  });
  it('on the from-angle only at q 0 and the to-angle only at q 1; strictly monotone between', () => {
    let prev = dragAim(g, 0);
    for (let i = 1; i <= 10000; i++) {
      const a = dragAim(g, i / 10000);
      expect(a).toBeGreaterThan(prev);
      if (i < 10000) { expect(a).toBeGreaterThan(100); expect(a).toBeLessThan(280); }
      prev = a;
    }
  });
  it('near either end it keeps at least half the knob\'s pace (the light is still visibly on its way)', () => {
    for (const h of [0.001, 0.01, 0.05, 0.1]) {
      expect((280 - dragAim(g, 1 - h)) / (180 * h)).toBeGreaterThanOrEqual(0.5 - 1e-9);
      expect((dragAim(g, h) - 100) / (180 * h)).toBeGreaterThanOrEqual(0.5 - 1e-9);
    }
  });
  it('the page colour and glyph keep their own mapping (the colour still completes at 80 %)', () => {
    expect(dragView(0.8).k).toBe(1); expect(dragView(0.2).k).toBe(0);
    const gg = grabPlan(restV('night'), G, pressed);
    expect(grabView(gg, 0.85, 1000, pressed, G).k).toBe(1);
  });
});

describe('a very slow drag to the far side and back (6 s each way, 1-3 px wobble)', () => {
  const T = 6000, v = KNOB_TRAVEL / T, hold = 2000, wob = wobbler(11);
  const W = Array.from({ length: Math.ceil((2 * T + hold + 1500) / (1000 / 60)) + 2 }, () => wob());
  const dx = (t) => {
    // at either side the hand pushes a little past it (4 px), so the wobble does not pull the knob off the side
    const i = Math.round(t / (1000 / 60)), base = t < T ? Math.min(v * t, KNOB_TRAVEL) : t < T + hold ? KNOB_TRAVEL + 4 : Math.max(-4, KNOB_TRAVEL - v * (t - T - hold));
    return base + W[i];
  };
  const { g, frames } = drive(restV('night'), dx, 2 * T + hold + 1500);
  const out = frames.filter((f) => f.t <= T + hold), back = frames.filter((f) => f.t > T + hold);
  const firstAt = (fs, pred) => fs.find(pred);
  it('out: short of the end angle at q 0.8 and 0.95, on it only after the knob is at the side', () => {
    const at80 = firstAt(out, (f) => f.q >= 0.8), at95 = firstAt(out, (f) => f.q >= 0.95);
    expect(g.angleTo - at80.ang).toBeGreaterThan(15); // the colour aim: within 2 deg of its end from q 0.76 on
    expect(g.angleTo - at95.ang).toBeGreaterThan(3);
    const kIn = firstAt(out, (f) => f.q >= 1).t, lIn = firstAt(out, (f) => g.angleTo - f.ang < 1).t;
    expect(lIn).toBeGreaterThan(kIn);
    expect(Math.abs(out.at(-1).ang - g.angleTo)).toBeLessThan(0.01); // settled in the hold
  });
  it('back: short of the home angle at q 0.2 and 0.05, home only after the knob is back at its side', () => {
    const at20 = firstAt(back, (f) => f.q <= 0.2), at05 = firstAt(back, (f) => f.q <= 0.05);
    expect(at20.ang - g.angleFrom).toBeGreaterThan(15);
    expect(at05.ang - g.angleFrom).toBeGreaterThan(3);
    const kIn = firstAt(back, (f) => f.q <= 0).t, lIn = firstAt(back, (f) => f.ang - g.angleFrom < 1).t;
    expect(lIn).toBeGreaterThan(kIn);
  });
});

describe('a scrub with the new aim: monotone on a one-way drag, no lap, bounded step', () => {
  it('a one-way drag with no wobble: the light never turns back', () => {
    const { frames } = drive(restV('day'), (t) => -Math.min(0.2 * t, KNOB_TRAVEL), 2500);
    for (let i = 1; i < frames.length; i++) expect(frames[i].ang).toBeGreaterThanOrEqual(frames[i - 1].ang - 1e-9);
  });
  it('back and forth at 1.1 CSS px/ms, three times: within the two rests, no faster than its aim', () => {
    const vv = 1.1, P = (2 * KNOB_TRAVEL) / vv, wob = wobbler(3);
    const tri = (t) => { const u = (t % P) / P; return KNOB_TRAVEL * (u < 0.5 ? 2 * u : 2 - 2 * u); };
    const { g, frames } = drive(restV('night'), (t) => (t < 3 * P ? tri(t) + wob() : 0), 3 * P + 1500);
    let maxStep = 0, maxAimStep = 0;
    for (let i = 1; i < frames.length; i++) {
      maxStep = Math.max(maxStep, Math.abs(frames[i].ang - frames[i - 1].ang));
      maxAimStep = Math.max(maxAimStep, Math.abs(frames[i].aim - frames[i - 1].aim));
    }
    for (const f of frames) { expect(f.ang).toBeGreaterThanOrEqual(g.angleFrom - 1e-9); expect(f.ang).toBeLessThanOrEqual(g.angleTo + 1e-9); }
    expect(maxStep).toBeLessThanOrEqual(maxAimStep + 1e-9);
    expect(maxStep / (1000 / 60)).toBeLessThan(LIGHT_PEAK * 1.6);
  });
});

describe('the grab with the new aim: no jump', () => {
  it('from rest: the light stays on the rest angle on the grab frame and the next', () => {
    for (const th of ['night', 'day']) {
      const { frames } = drive(restV(th), (t) => (th === 'night' ? 1 : -1) * 0.5 * t, 50);
      expect(frames[0].ang).toBe(LIGHT[th]); expect(frames[0].omega).toBe(0);
      expect(Math.abs(frames[1].ang - LIGHT[th])).toBeLessThan(0.05);
    }
  });
  it('mid-flight after a click: from where it is drawn, at the speed it had', () => {
    const tr = { from: 'night', to: 'day', angleFrom: LIGHT.night, angleTo: orbitTo(LIGHT.night, 'day'), x0: X.night, scale: 1, pairs: [] };
    for (const t of [120, 250, 400, 700]) {
      const V = { ...motionView(tr, t), box: slideBox(t, tr, G) };
      const { frames } = drive(V, (tt) => -2 * Math.min(1, tt / 50), 100);
      expect(frames[0].ang).toBe(V.ang);
      expect(frames[0].omega).toBeCloseTo(V.omega, 9);
      const dt = frames[1].t;
      expect(Math.abs(frames[1].ang - (V.ang + V.omega * dt))).toBeLessThan(Math.max(1.5, Math.abs(V.omega) * dt * 0.5));
    }
  });
});

describe('the release under the new aim: no jump, no kink, the aim carries on from where the drag left it', () => {
  const release = (frac, v = 0.3) => {
    const dxEnd = frac * KNOB_TRAVEL, dur = dxEnd / v + 1000 / 60;
    const { g, frames, lag } = drive(restV('night'), (t) => Math.min(v * t, dxEnd), dur);
    const last = frames.at(-1), q = last.q;
    const V = { src: g.from, dst: g.to, pairs: [], ...grabView(g, q, last.t, pressed, G, lag), omega: lagSpeed(lag), srcAng: g.angleFrom, dstAng: g.angleTo };
    return { g, q, V, lag, tr: releasePlan(V, { ...g, q, pairs: [] }, G) };
  };
  for (const [frac, lands] of [[0.9, 'to'], [0.3, 'from']]) {
    it(`released at ${frac * 100} %: continuous in angle and speed, the aim without a step, lands on the ${lands}-angle`, () => {
      const { g, q, V, tr } = release(frac);
      expect(tr.light.aimAt(0)).toBeCloseTo(dragAim(g, q), 9); // the release's aim starts on the drag's
      const r0 = releaseView(tr, 0);
      expect(r0.ang).toBeCloseTo(V.ang, 9);
      expect(r0.omega).toBeCloseTo(V.omega, 9);
      // no kink: the speed changes smoothly through the release, under 0.002 deg/ms in its first ms
      expect(Math.abs(releaseView(tr, 1).omega - r0.omega)).toBeLessThan(0.002);
      expect(Math.abs(releaseView(tr, 1).ang - (V.ang + V.omega))).toBeLessThan(0.01);
      const lo = g.angleFrom - 1e-9, hi = g.angleTo + 1e-9;
      let prev = r0.ang, travel = 0;
      for (let t = 1; t <= tr.end; t++) {
        const a = releaseView(tr, t).ang;
        expect(a).toBeGreaterThanOrEqual(lo); expect(a).toBeLessThanOrEqual(hi);
        travel += Math.abs(a - prev); prev = a;
      }
      expect(travel).toBeLessThanOrEqual(180);
      expect(prev).toBe(lands === 'to' ? g.angleTo : g.angleFrom);
    });
  }
});

describe('what the departure costs against the reference (ref/drag_light.json, the three drags)', () => {
  it('the new aim through the same lag: mean error 4 to 5 deg (the colour aim: 3.3; study/fit_drag_aim.py 4.67)', () => {
    const chunks = new Map();
    for (const f of REF.frames) if (f.kind === 'drag') { if (!chunks.has(f.chunk)) chunks.set(f.chunk, []); chunks.get(f.chunk).push(f); }
    const err = [];
    for (const fs of chunks.values()) {
      const way = fs[0].way;
      const g = way === 'night' ? { angleFrom: LIGHT.night, angleTo: LIGHT.day + 360, lo: 0, hi: 1 } : { angleFrom: LIGHT.day + 360, angleTo: LIGHT.night + 360, lo: 0, hi: 1 };
      const qq = (f) => (way === 'night' ? f.q : 1 - f.q); // the drag's own share: 0 at the side it came from
      let s = lagStart(fs[0].measured, 0, fs[0].t, dragAim(g, qq(fs[0])), LAG);
      for (const f of fs) { s = lagStep(s, dragAim(g, qq(f)), f.t); err.push(Math.abs(s.y - f.measured)); }
    }
    expect(err.length).toBe(240);
    expect(mean(err)).toBeLessThan(5);
    expect(mean(err)).toBeGreaterThan(4);
  });
});
