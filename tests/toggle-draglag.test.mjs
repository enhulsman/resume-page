import { describe, it, expect } from './lib/expect.mjs';
import { TIMING, LIGHT, orbitTo, motionView, dragView, grabPlan, grabView, dragQ, dragShape, releaseView, releasePlan,
  LIGHT_PEAK, PRESS, KNOB_TRAVEL, LAG, dragAim, lagStart, lagStep, lagSpeed, slideBox } from '../src/scripts/day-night/toggle/transition.js';
import REF from './fixtures/toggle/drag_light.json' with { type: 'json' };

// Fourteenth pass. Owner: "when dragging, in the original the light bar has a small delay following. This is the case
// when clicking, but not while dragging for us right now." Measured (study/drag_light.py, study/fit_drag_light.py,
// ref/drag_light.json): through the reference's three drags and six clicks the light goes with the colour share of the
// knob position (smooth(0.2, 0.8, q), the drag's own k), not with the knob itself, and trails it through two
// first-order lags in series, LAG.a and LAG.b ms: mean error 3.3 deg on 240 drag frames and 2.1 on 206 click frames;
// the light on the knob position without lag (the build before this pass) is 28 deg off on the drags. NOTES.md.

const X = { night: 9, day: 151 };
const G = { X, top: 8.5, size: 135 };
const pressed = dragShape(0, PRESS.scale);
const restV = (th) => ({ src: th, dst: th, k: 0, gt: 0, pairs: null, ang: LIGHT[th], omega: 0, srcAng: LIGHT[th], dstAng: LIGHT[th],
  box: { left: X[th] + (135 - 135 * PRESS.scale) / 2, w: 135 * PRESS.scale, h: 135 * PRESS.scale, top: 8.5 + (135 - 135 * PRESS.scale) / 2 } });
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// main.js's drag on the pure functions: grabbed from V at time 0, the pointer at dx(t) CSS px from the press, one move
// per frame of `step` ms; the lag stepped to each frame's clock with the aim of that frame's knob position (advance()).
// Returns per frame { t, q, aim, ang, omega }, the grab plan and the last lag state.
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

describe('the lag itself (two first-order lags in series, exact between frames)', () => {
  it('fitted on the reference: about 52 and 190 ms, two different time constants', () => {
    expect(LAG.a).toBeGreaterThan(40); expect(LAG.a).toBeLessThan(65);
    expect(LAG.b).toBeGreaterThan(170); expect(LAG.b).toBeLessThan(210);
    expect(Math.abs(LAG.b - LAG.a)).toBeGreaterThan(50); // the closed form divides by their difference
  });
  it('one step equals a fine simulation of the same input (an aim moving linearly between the frames)', () => {
    let s = lagStart(10, 0.2, 0, 10);
    let u = s.u, y = s.y; const h = 0.001;
    for (const [t1, aim1] of [[16.7, 30], [50, 30], [83, -20], [400, 100]]) {
      const t0 = s.t, x0 = s.x;
      for (let t = t0; t < t1 - 1e-9; t += h) {
        const x = x0 + ((aim1 - x0) * (t + h / 2 - t0)) / (t1 - t0);
        u += ((x - u) * h) / LAG.a; y += ((u - y) * h) / LAG.b;
      }
      s = lagStep(s, aim1, t1);
      expect(s.y).toBeCloseTo(y, 2); expect(s.u).toBeCloseTo(u, 2); // the fine simulation's own error is about 0.001
    }
  });
  it('a steady aim leaves the light behind by its speed times (LAG.a + LAG.b), the fitted trail', () => {
    const r = 0.3; // deg per ms
    let s = lagStart(0, 0, 0, 0);
    for (let t = 16; t <= 3000; t += 16) s = lagStep(s, r * t, t);
    expect(r * s.t - s.y).toBeCloseTo(r * (LAG.a + LAG.b), 3);
    expect(lagSpeed(s)).toBeCloseTo(r, 5);
  });
  it('a settled light lands exactly on its aim and stops changing (a held knob is not redrawn for nothing)', () => {
    let s = lagStart(0, 0, 0, 90);
    for (let t = 16; t <= 4000; t += 16) s = lagStep(s, 90, t);
    expect(s.y).toBe(90); expect(lagSpeed(s)).toBe(0);
    const s2 = lagStep(s, 90, 4100);
    expect(s2.y).toBe(90);
  });
  it('several moves in one instant are one step of the aim (no time passes, nothing moves)', () => {
    const s = lagStep(lagStart(5, 0, 100, 5), 40, 100);
    expect(s.y).toBe(5); expect(s.x).toBe(40);
  });
});

describe('the reference drags and clicks, frame by frame (ref/drag_light.json)', () => {
  // each chunk starts from the light as measured and runs on the knob position measured on every frame
  const run = (lagged) => {
    const err = { drag: [], click: [] };
    const chunks = new Map();
    for (const f of REF.frames) { if (!chunks.has(f.chunk)) chunks.set(f.chunk, []); chunks.get(f.chunk).push(f); }
    for (const fs of chunks.values()) {
      const way = fs[0].way, from = way === 'night' ? LIGHT.night : LIGHT.day + 360;
      const to = way === 'night' ? LIGHT.day + 360 : LIGHT.night + 360; // day: on counter-clockwise to night
      const aim = (q) => (way === 'night' ? from + (to - from) * dragView(q).k : to + (from - to) * dragView(q).k);
      const aimQ = (q) => (way === 'night' ? from + (to - from) * q : to + (from - to) * q); // the build before: on the knob
      let s = lagStart(fs[0].measured, 0, fs[0].t, aim(fs[0].q));
      for (const f of fs) {
        s = lagStep(s, aim(f.q), f.t);
        err[f.kind].push(Math.abs((lagged ? s.y : aimQ(f.q)) - f.measured));
      }
    }
    return { drag: mean(err.drag), click: mean(err.click), n: err.drag.length + err.click.length };
  };
  it('the lagged light is within 3.5 deg of the reference on the drags, 2.5 on the clicks (mean)', () => {
    const e = run(true);
    expect(e.n).toBeGreaterThan(400);
    expect(e.drag).toBeLessThan(3.5);
    expect(e.click).toBeLessThan(2.5);
  });
  it('the build before this pass (light on the knob, no lag) was over 25 deg off on the drags', () => {
    expect(run(false).drag).toBeGreaterThan(25);
  });
  // sixteenth pass (the owner's departure, test/dragaim.test.js): the reference fits the colour share; the build aims at
  // the mean of the knob's share and the colour's, so the light arrives with the knob. Was: 100 + 180 * dragView(q).k
  it('the drag light aims at the mean of the knob position and its colour share (the owner\'s departure)', () => {
    const g = { angleFrom: 100, angleTo: 280, lo: 0, hi: 1 };
    for (let q = 0; q <= 1.0001; q += 0.05) expect(dragAim(g, q)).toBeCloseTo(100 + 180 * (0.5 * Math.min(1, q) + 0.5 * dragView(q).k), 12);
  });
});

describe('a steady drag: the light trails the knob (fourteenth pass)', () => {
  // from night rest, the pointer moving right at 0.15 CSS px/ms (the reference drags cross the middle at 0.1-0.2)
  const { g, frames } = drive(restV('night'), (t) => 0.15 * t, 1500);
  it('the light starts late and runs behind its aim the whole way', () => {
    const at = (t) => frames.find((f) => f.t >= t - 1e-6);
    // 30 CSS px in the light has barely started: under a third of the way to its aim (sixteenth pass; with the colour
    // aim it had not moved at all, under 1 deg, as the colour had not)
    expect(at(200).ang - LIGHT.night).toBeLessThan((at(200).aim - LIGHT.night) / 3);
    for (const f of frames.slice(1)) expect(f.ang).toBeLessThanOrEqual(f.aim + 1e-9);
    const mid = at(473); // the knob in the middle of the track (q 0.5): the aim is half way round
    expect(mid.aim - mid.ang).toBeGreaterThan(30); // the reference: 30-55 deg behind at the middle (frames 109, 274, 300)
    expect(mid.aim - mid.ang).toBeLessThan(80);
  });
  it('it arrives after the knob and settles on the rest angle of the far theme', () => {
    const { frames: f2 } = drive(restV('night'), (t) => Math.min(0.3 * t, 142), 2000);
    const knobIn = f2.find((f) => f.q >= 1).t;
    const lightIn = f2.find((f) => f.ang >= g.angleTo - 1).t;
    expect(lightIn - knobIn).toBeGreaterThan(200);
    expect(Math.abs(f2.at(-1).ang - g.angleTo)).toBeLessThan(0.05);
  });
});

describe('a drag that stops and holds: the light catches up and settles, no overshoot', () => {
  it('held at 60 % of the track: approaches the mapped angle from behind, never past it, within 0.1 deg by 1.5 s', () => {
    const hold = 0.6 * KNOB_TRAVEL;
    const { frames } = drive(restV('day'), (t) => -Math.min(0.5 * t, hold), 2500);
    const aim = frames.at(-1).aim, t0 = frames.find((f) => Math.abs(f.aim - aim) < 1e-9).t;
    let prev = -Infinity;
    for (const f of frames.filter((f) => f.t >= t0)) {
      expect(f.ang).toBeLessThanOrEqual(aim + 1e-9); // day -> night runs forwards (counter-clockwise)
      expect(f.ang).toBeGreaterThanOrEqual(prev - 1e-9); // still moving towards it, never back
      prev = f.ang;
    }
    expect(aim - frames.find((f) => f.t >= t0 + 1500).ang).toBeLessThan(0.1);
  });
  it('the catch-up matches the reference hold (frames 153-161: about 0.86 of the gap left after each 33 ms frame)', () => {
    let s = lagStart(0, 0, 0, 100);
    for (let t = 0; t <= 600; t += 1000 / 30) s = lagStep(s, 100, t); // well into the hold
    const g0 = 100 - s.y; s = lagStep(s, 100, s.t + 1000 / 30);
    expect((100 - s.y) / g0).toBeGreaterThan(0.82); expect((100 - s.y) / g0).toBeLessThan(0.9);
  });
});

describe('a back-and-forth scrub: never laps, never jumps', () => {
  for (const [v, label] of [[0.3, 'medium'], [1.1, 'the reference fastest']]) {
    it(`scrub at ${v} CSS px/ms (${label}) across the whole track three times`, () => {
      const T = (2 * KNOB_TRAVEL) / v; // one back-and-forth
      const tri = (t) => { const u = (t % T) / T; return KNOB_TRAVEL * (u < 0.5 ? 2 * u : 2 - 2 * u); };
      const { g, frames } = drive(restV('night'), (t) => (t < 3 * T ? tri(t) : 0), 3 * T + 1500);
      let maxStep = 0, maxAimStep = 0, travel = 0;
      for (let i = 1; i < frames.length; i++) {
        const d = Math.abs(frames[i].ang - frames[i - 1].ang);
        maxStep = Math.max(maxStep, d); travel += d;
        maxAimStep = Math.max(maxAimStep, Math.abs(frames[i].aim - frames[i - 1].aim));
      }
      for (const f of frames) { // never outside the arc between the two rest angles: no lap
        expect(f.ang).toBeGreaterThanOrEqual(g.angleFrom - 1e-9); expect(f.ang).toBeLessThanOrEqual(g.angleTo + 1e-9);
      }
      expect(maxStep).toBeLessThanOrEqual(maxAimStep + 1e-9); // never faster than its aim
      expect(maxStep / (1000 / 60)).toBeLessThan(LIGHT_PEAK * 1.6); // per ms: near a plain switch's fastest at most
      let aimTravel = 0;
      for (let i = 1; i < frames.length; i++) aimTravel += Math.abs(frames[i].aim - frames[i - 1].aim);
      expect(travel).toBeLessThanOrEqual(aimTravel + 1e-6); // never more than its aim: it only smooths it
      expect(travel).toBeLessThanOrEqual(6 * (g.angleTo - g.angleFrom) + 1e-6); // three times there and back at most
    });
  }
});

describe('the grab: no jump in the light, from rest or mid-flight', () => {
  it('grabbed at rest: the light stays at the rest angle on the grab and the first frames', () => {
    for (const th of ['night', 'day']) {
      const { frames } = drive(restV(th), (t) => (th === 'night' ? 1 : -1) * 0.5 * t, 50);
      expect(frames[0].ang).toBe(LIGHT[th]);
      expect(Math.abs(frames[1].ang - LIGHT[th])).toBeLessThan(0.05); // sixteenth pass: was 0.01, the colour aim's still first fifth
    }
  });
  it('grabbed mid-flight after a click: the light goes on from where it is, at the speed it had', () => {
    const tr = { from: 'night', to: 'day', angleFrom: LIGHT.night, angleTo: orbitTo(LIGHT.night, 'day'), x0: X.night, scale: 1, pairs: [] };
    for (const t of [120, 200, 300, 450, 600, 800]) {
      const V = { ...motionView(tr, t), box: slideBox(t, tr, G) };
      const { frames } = drive(V, () => -1, 100); // a 1 px wobble back, then held
      expect(frames[0].ang).toBe(V.ang);
      expect(frames[0].omega).toBeCloseTo(V.omega, 9);
      const dt = frames[1].t;
      expect(Math.abs(frames[1].ang - (V.ang + V.omega * dt))).toBeLessThan(Math.max(1.5, Math.abs(V.omega) * dt * 0.5));
    }
  });
});

describe('release from a lagging light', () => {
  const release = (dxEnd, v = 0.6) => {
    const dur = Math.abs(dxEnd) / v + 1000 / 60; // one frame more: the pointer has arrived
    const { g, frames, lag } = drive(restV('night'), (t) => Math.sign(dxEnd) * Math.min(v * t, Math.abs(dxEnd)), dur);
    const last = frames.at(-1), q = last.q;
    const shape = dragShape(0, PRESS.scale);
    const V = { src: g.from, dst: g.to, pairs: [], ...grabView(g, q, last.t, shape, G, lag), omega: lagSpeed(lag), srcAng: g.angleFrom, dstAng: g.angleTo };
    return { g, V, tr: releasePlan(V, { ...g, q, pairs: [] }, G) };
  };
  for (const frac of [0.3, 0.55, 0.8, 1]) {
    it(`released at ${frac * 100} % of the track while the light trails: no jump, its own speed, half a turn at most`, () => {
      const { g, V, tr } = release(frac * KNOB_TRAVEL);
      const r0 = releaseView(tr, 0);
      expect(r0.ang).toBeCloseTo(V.ang, 9);
      expect(r0.omega).toBeCloseTo(Math.max(-LIGHT_PEAK, Math.min(LIGHT_PEAK, V.omega)), 9);
      let prev = r0.ang, travel = 0, step = 0;
      for (let t = 1; t <= tr.end; t++) {
        const a = releaseView(tr, t).ang;
        travel += Math.abs(a - prev); step = Math.max(step, Math.abs(a - prev)); prev = a;
      }
      expect(travel).toBeLessThanOrEqual(180);
      expect(step).toBeLessThanOrEqual(LIGHT_PEAK * 1.25);
      expect(prev).toBeCloseTo(frac >= 0.5 ? g.angleTo : g.angleFrom, 9);
    });
  }
  it('released mid-scrub with the light running the other way: still half a turn at most, lands on the rest', () => {
    const { g, frames, lag } = drive(restV('night'), (t) => (t < 300 ? 0.5 * t : 150 - 0.6 * (t - 300)), 420); // out, then back to 78 px
    const last = frames.at(-1);
    expect(lagSpeed(lag)).not.toBe(0);
    const V = { src: g.from, dst: g.to, pairs: [], ...grabView(g, last.q, last.t, pressed, G, lag), omega: lagSpeed(lag), srcAng: g.angleFrom, dstAng: g.angleTo };
    const tr = releasePlan(V, { ...g, q: last.q, pairs: [] }, G);
    let prev = releaseView(tr, 0).ang, travel = 0;
    for (let t = 1; t <= tr.end; t++) { const a = releaseView(tr, t).ang; travel += Math.abs(a - prev); prev = a; }
    expect(travel).toBeLessThanOrEqual(180);
    expect(prev).toBeCloseTo(last.q >= 0.5 ? g.angleTo : g.angleFrom, 9);
  });
});

describe('frame-rate independent: the same drag at 60, 30 and 20 fps', () => {
  // a smooth pointer path: out, a hold, back part way; compared at the times all three frame rates draw (every 100 ms)
  const path = (t) => (t < 400 ? 142 * (0.5 - 0.5 * Math.cos((Math.PI * t) / 400)) : t < 700 ? 142 : 142 - 80 * Math.sin((Math.PI * (t - 700)) / 1200));
  it('the light at common frame times agrees within 1 deg', () => {
    const runs = [60, 30, 20].map((fps) => drive(restV('night'), path, 1500, 1000 / fps).frames);
    for (let T = 100; T <= 1500; T += 100) {
      const a = runs.map((fr) => fr.find((f) => Math.abs(f.t - T) < 1e-6).ang);
      expect(Math.max(...a) - Math.min(...a), `t ${T}: ${a.map((v) => v.toFixed(2)).join(' ')}`).toBeLessThan(1);
    }
  });
});
