// Fifteenth pass: the light after a drag is released carries the drag's lag on (study/fit_release_light.py,
// review/r6/release_light_fit.txt). The reference's light after drag 2's release (frames 194-219) keeps trailing:
// 9 deg short 450 ms after the release, within about 1 deg only past 700 ms. It aims where the release takes the
// colour (the release's own 160 ms ease of k), through the drag's two lags with the slower one shortened from 190 to
// 140 ms: mean error 1.2 deg on those frames, against 2.5 for the fourteenth pass Hermite (450 ms, lands at 450) and
// 3.8 for the drag's lag unchanged. The plain click's light curve is not touched (the owner's decision).
import { describe, it, expect } from './lib/expect.mjs';
import { LIGHT, LAG, RELEASE_LAG, lagStart, lagStep, lagSpeed, releaseLight, releaseLightAt, releaseView, releasePlan,
  motionView, lightProgress, orbitTo, grabPlan, grabView, dragAim, dragQ, dragShape, PRESS, KNOB_TRAVEL } from '../src/scripts/day-night/toggle/transition.js';
import REF from './fixtures/toggle/drag_light.json' with { type: 'json' };

const X = { night: 9, day: 151 };
const G = { X, top: 8.5, size: 135 };
const pressed = dragShape(0, PRESS.scale);
const smooth = (e0, e1, x) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };

describe('the release lag', () => {
  it('keeps the drag lag\'s fast stage and shortens the slow one (fitted on the reference release: 52 and 140 ms)', () => {
    expect(RELEASE_LAG.a).toBe(LAG.a);
    expect(RELEASE_LAG.b).toBeGreaterThan(125); expect(RELEASE_LAG.b).toBeLessThan(155);
  });
  it('lagStart, lagStep and lagSpeed take the constants to use (the drag\'s by default)', () => {
    const s = lagStart(10, 0.2, 0, 10, RELEASE_LAG);
    expect(lagSpeed(s, RELEASE_LAG)).toBeCloseTo(0.2, 12);
    expect(lagSpeed(lagStart(10, 0.2, 0, 10))).toBeCloseTo(0.2, 12);
    const a = lagStep(s, 50, 100, RELEASE_LAG), b = lagStep(lagStart(10, 0.2, 0, 10), 50, 100);
    expect(a.y).not.toBeCloseTo(b.y, 3); // the shorter slow stage gets there sooner
    expect(a.y).toBeGreaterThan(b.y);
  });
});

describe('the reference release, frame by frame (ref/drag_light.json, drag 2, frames 194-219)', () => {
  const frames = REF.frames.filter((f) => f.chunk === 3);
  const FROM = LIGHT.night + 360, TO = LIGHT.day + 360;
  const aimQ = (t) => {
    const i = frames.findIndex((f) => f.t >= t);
    const f0 = frames[Math.max(0, i - 1)], f1 = frames[i];
    const q = f1.t === f0.t ? f1.q : f0.q + ((f1.q - f0.q) * (t - f0.t)) / (f1.t - f0.t);
    return FROM + (TO - FROM) * smooth(0.2, 0.8, q);
  };
  // the drag replayed through the drag lag up to the release, just after frame 192 (frame 193 is a duplicate)
  const tR = frames.find((f) => f.f === 192).t;
  let s = lagStart(frames[0].measured, 0, frames[0].t, frames[0].measured);
  for (let t = frames[0].t + 1; t <= tR; t += 1) s = lagStep(s, aimQ(t), t);
  const k0 = (aimQ(tR) - FROM) / (TO - FROM);
  const V = { k: k0, ang: s.y, omega: lagSpeed(s) };
  const after = frames.filter((f) => f.f >= 194 && f.f <= 219);
  it('the carried lag follows the measured light: mean error under 1.5 deg, none over 4.5', () => {
    const L = releaseLight(V, 1, FROM, TO, TO);
    const e = after.map((f) => Math.abs(releaseLightAt(L, f.t - tR).ang - f.measured));
    expect(e.reduce((a, v) => a + v, 0) / e.length).toBeLessThan(1.5);
    expect(Math.max(...e)).toBeLessThan(4.5);
  });
  it('the fourteenth pass Hermite was further off on the same frames (over 2 deg)', () => {
    const tr = { k0: k0, k1: 1, g0: 0, g1: 442, dur: 300, a0: V.ang, w0: Math.max(-0.617, Math.min(0.617, V.omega)), angleTo: TO };
    const e = after.map((f) => Math.abs(releaseView(tr, f.t - tR).ang - f.measured));
    expect(e.reduce((a, v) => a + v, 0) / e.length).toBeGreaterThan(2);
  });
});

// main.js's drag on the pure functions (as test/draglag.test.js drive), then released
function dragThenRelease(dxEnd, v = 0.6, back = null) {
  const V0 = { src: 'night', dst: 'night', k: 0, gt: 0, pairs: null, ang: LIGHT.night, omega: 0, srcAng: LIGHT.night, dstAng: LIGHT.night,
    box: { left: X.night + (135 - 135 * PRESS.scale) / 2, w: 135 * PRESS.scale, h: 135 * PRESS.scale, top: 8.5 + (135 - 135 * PRESS.scale) / 2 } };
  const g = grabPlan(V0, G, pressed);
  let lag = lagStart(V0.ang, V0.omega, 0, dragAim(g, g.q0));
  const path = back ?? ((t) => Math.sign(dxEnd) * Math.min(v * t, Math.abs(dxEnd)));
  const dur = back ? 420 : Math.abs(dxEnd) / v + 1000 / 60;
  let q = g.q0, t = 0;
  for (let i = 1; i * (1000 / 60) <= dur + 1e-9; i++) { t = i * (1000 / 60); q = dragQ(g, path(t), 1); lag = lagStep(lag, dragAim(g, q), t); }
  const V = { src: g.from, dst: g.to, pairs: [], ...grabView(g, q, t, pressed, G, lag), omega: lagSpeed(lag), srcAng: g.angleFrom, dstAng: g.angleTo };
  return { g, V, q, tr: releasePlan(V, { ...g, q, pairs: [] }, G) };
}

describe('a drag release on the page', () => {
  const cases = [0.3, 0.55, 0.8, 1].map((f) => [`${f * 100} %`, () => dragThenRelease(f * KNOB_TRAVEL)]);
  cases.push(['mid-scrub, light running back', () => dragThenRelease(0, 0, (t) => (t < 300 ? 0.5 * t : 150 - 0.6 * (t - 300)))]);
  for (const [name, make] of cases) {
    it(`${name}: starts where the light is at the speed it had, stays between the two rests, lands exactly`, () => {
      const { g, V, q, tr } = make();
      const r0 = releaseView(tr, 0);
      expect(r0.ang).toBeCloseTo(V.ang, 9);
      expect(r0.omega).toBeCloseTo(V.omega, 9); // the lag's own speed, not held to a peak
      const lo = Math.min(g.angleFrom, g.angleTo) - 1e-9, hi = Math.max(g.angleFrom, g.angleTo) + 1e-9;
      let prev = r0.ang;
      for (let t = 1; t <= tr.end; t++) {
        const a = releaseView(tr, t).ang;
        expect(a).toBeGreaterThanOrEqual(lo); expect(a).toBeLessThanOrEqual(hi);
        expect(Math.abs(a - prev)).toBeLessThan(1.2); // per ms
        prev = a;
      }
      expect(prev).toBe(q >= 0.5 ? g.angleTo : g.angleFrom);
      expect(releaseView(tr, tr.end).omega).toBe(0);
      expect(tr.end).toBeGreaterThanOrEqual(950); expect(tr.end).toBeLessThanOrEqual(1400);
    });
  }
  it('the landing is not a step: the last 300 ms move under 0.01 deg per ms', () => {
    for (const f of [0.55, 1]) {
      const { tr } = dragThenRelease(f * KNOB_TRAVEL);
      for (let t = tr.end - 300; t < tr.end + 5; t++) {
        expect(Math.abs(releaseView(tr, t + 1).ang - releaseView(tr, t).ang)).toBeLessThan(0.01);
      }
    }
  });
  it('settles like the reference: still short 450 ms after a mid-track release, within a degree by 900 ms', () => {
    const { g, tr } = dragThenRelease(0.55 * KNOB_TRAVEL, 1.2);
    const gap = (t) => Math.abs(releaseView(tr, t).ang - g.angleTo);
    expect(gap(450)).toBeGreaterThan(2); // the Hermite had landed at 450
    expect(gap(900)).toBeLessThan(1);
  });
  it('the angle is a function of time alone (any frame rate draws the same light)', () => {
    const { tr } = dragThenRelease(0.8 * KNOB_TRAVEL);
    for (const t of [0, 7.3, 16.7, 100, 333.3, 640.1]) expect(releaseView(tr, t).ang).toBe(releaseView(tr, t).ang);
    const a = releaseView(tr, 250).ang, b = releaseView(tr, 250.0001).ang;
    expect(Math.abs(a - b)).toBeLessThan(0.001);
  });
});

describe('the plain click is not moved onto the lag', () => {
  it('a switch draws the fourteenth pass curve (angleFrom + d lightProgress(t))', () => {
    const tr = { from: 'night', to: 'day', angleFrom: LIGHT.night, angleTo: orbitTo(LIGHT.night, 'day'), pairs: [] };
    for (const t of [0, 50, 120, 300, 600, 999]) {
      expect(motionView(tr, t).ang).toBe(LIGHT.night + (tr.angleTo - LIGHT.night) * lightProgress(t));
    }
  });
});
