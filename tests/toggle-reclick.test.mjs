import { describe, it, expect } from './lib/expect.mjs';
import { TIMING, LIGHT, orbitTo, motionView, interruptPlan, releaseView, slideBox, grabPlan, grabView, dragQ, dragShape,
  knobSpeed, lightSeed, wobbleClickView, LIGHT_PEAK, PRESS } from '../src/scripts/day-night/toggle/transition.js';

// Twelfth pass. Owner: "when I click the button one direction and then just before the light settles its rotation
// click it again, it does multiple spins around the button on the way back instead of just making a half
// rotation/spin as usual." Measured in the page (study/reclick_check.mjs): a re-click without any pointer movement
// turns the light 218-251 deg, as it should; a re-click whose press moves the pointer by 1 px before the release (any
// real finger or hand does) turned it 700-2270 deg. That press is a "click after a wobble" (eleventh pass): the first
// pointer move grabs the knob, the release under 4 px turns it into the interruption it would have been. Two faults on
// that path. grabPlan wrote the caught colour and glyph time into the drag's frame unchanged (k 1 of night-to-day is
// "day"; in the drag from day to night it reads "night"), so the colour snapped and interruptPlan saw the target
// theme already shown and chose a release instead of a switch; and main.js took the light's speed from the pointer
// move, counting the grab's angle offset (up to 45 deg) as motion over about 1 ms: 7 deg/ms, which the release's
// Hermite turned into laps. A third, smaller one: a move into the track scrubs the glyph time a few ms above 0, which
// also read as "part way" (a release, not the switch a still click gives). NOTES.md, twelfth pass.

const X = { night: 9, day: 151 };
const G = { X, top: 8.5, size: 135 };
const pressed = dragShape(0, PRESS.scale);
const pairs = [{ a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }];
const other = (th) => (th === 'day' ? 'night' : 'day');
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
const nightness = (V) => { const i = (th) => (th === 'night' ? 1 : 0); return i(V.src) + (i(V.dst) - i(V.src)) * V.k; };

// main.js's switch, interruption, grab and click-after-wobble logic on the pure functions, on a 1 ms clock.
// events: [{ at: ms after the first, dx: pointer move in CSS px between press and release (0: a still click) }]
function play(theme0, events, endAfter = 1300) {
  let theme = theme0, angle = LIGHT[theme0], tr = null;
  const view = (T) => {
    if (!tr) return { src: theme, dst: theme, k: 0, gt: 0, pairs: null, ang: angle, omega: 0, srcAng: angle, dstAng: angle, box: { left: X[theme], w: 135, h: 135, top: 8.5 } };
    return { ...motionView(tr, T - tr.t0), box: slideBox(T - tr.t0, tr, G) };
  };
  const startSwitch = (T, V) => {
    const to = other(theme);
    if (!tr) tr = { from: theme, to, t0: T, x0: X[theme], scale: 1, angleFrom: angle, angleTo: orbitTo(angle, to), pairs };
    else {
      const p = interruptPlan(V, to, X);
      tr = p.mode === 'switch' ? { ...p, t0: T, scale: Math.abs(X[to] - p.x0) / 142, pairs } : { ...p, t0: T };
    }
    theme = to;
  };
  const out = { frames: [], clicks: [] };
  const last = events[events.length - 1].at + endAfter;
  const evs = [...events];
  for (let T = 0; T <= last; T++) {
    if (tr && T - tr.t0 >= (tr.end ?? TIMING.end)) { angle = tr.angleTo % 360; tr = null; }
    while (evs.length && evs[0].at <= T) {
      const e = evs.shift(), before = view(T);
      let during = null;
      if (!e.dx) startSwitch(T, before);
      else {
        // the first pointer move grabs the knob as drawn; the release (same instant, under 4 px) is a click
        const g = grabPlan(before, G, pressed);
        const angs = lightSeed(before, T);
        const gv = grabView(g, dragQ(g, e.dx, 1), 0, pressed, G);
        during = { src: g.from, dst: g.to, pairs: g.pairs ?? pairs, k: gv.k, gt: gv.gt, ang: gv.ang, box: gv.box,
          omega: knobSpeed(angs, T), srcAng: g.angleFrom, dstAng: g.angleTo };
        startSwitch(T, wobbleClickView({ ...g, pairs: g.pairs ?? pairs }, during)); // main.js fills in the pairs on the grab // from rest main.js starts a plain switch, as here
      }
      out.clicks.push({ T, before, during, after: view(T), mode: tr.mode ?? 'switch', frame: out.frames.length });
    }
    out.frames.push({ T, ...view(T) });
  }
  out.theme = theme; out.rest = angle;
  return out;
}

// Light travel (summed over 1 ms steps, each step the shortest way round: the rest angle is kept mod 360, so the
// drawn angle drops by 360 when a motion finishes, which is no movement) from frame i0 on, the share of it going
// clockwise, the largest step, and the net turn.
function travel(frames, i0 = 0, i1 = frames.length) {
  let all = 0, back = 0, step = 0, net = 0;
  for (let i = i0 + 1; i < i1; i++) {
    const d = wrap(frames[i].ang - frames[i - 1].ang);
    all += Math.abs(d); net += d; if (d < 0) back -= d; step = Math.max(step, Math.abs(d));
  }
  return { all, back, step, net };
}

// A plain switch, for scale: 180.7 or 179.3 deg forwards plus the light's small hang-back at the launch
// (lightProgress: 6 % of the turn, back and forth again).
const plain = (th) => travel(play(th, [{ at: 0, dx: 0 }]).frames);

describe('a re-click while the light settles turns the light half a turn, never laps (twelfth pass)', () => {
  it('a plain switch, for scale', () => {
    for (const th of ['day', 'night']) {
      const p = plain(th);
      expect(p.net).toBeCloseTo(orbitTo(LIGHT[th], other(th)) - LIGHT[th], 6);
      expect(p.all).toBeLessThan(205);
    }
  });

  // the owner's window: second click 450-640 ms after the first, and around it; still clicks and clicks whose press
  // wobbled 1-3 px; both directions
  const times = [];
  for (let t = 300; t <= 1000; t += 5) times.push(t);
  for (const th of ['night', 'day']) {
    for (const dx of [0, 1, -1, 3]) {
      it(`${th} start, re-click 300-1000 ms (every 5 ms), pointer moved ${dx} px: under one turn, no laps, ends at rest`, () => {
        const bad = [];
        for (const t of times) {
          const r = play(th, [{ at: 0, dx: 0 }, { at: t, dx }]);
          const c = r.clicks[1], tv = travel(r.frames, c.frame);
          const left = c.before.ang; // where the light is drawn at the click
          const want = orbitTo(left, th) - left; // the usual direction: to the next turn of the new rest angle
          // after the re-click: the half turn plus what was left, plus the plain switch's hang-back (6 % of the turn,
          // back and forth again). Once colour and glyph have finished it turns forwards; before that the tenth pass's
          // interruption takes the light back the way it came, as a drag release (not changed here).
          const fwd = t < TIMING.total || tv.net > 0;
          const ok = tv.all < 360 && tv.all <= Math.abs(want) * (1 + 2 * 0.06) + 2 && fwd && r.theme === th
            && Math.abs(wrap(r.rest - LIGHT[th])) < 1e-6 && Math.abs(wrap(r.frames.at(-1).ang - LIGHT[th])) < 1e-6;
          if (!ok) bad.push(`${t}: travel ${tv.all.toFixed(1)} (want about ${want.toFixed(1)}), back ${tv.back.toFixed(1)}`);
        }
        expect(bad).toEqual([]);
      });
    }
  }

  it('the owner\'s case, re-click at 600 ms: the light travels about 200 deg on the way back, not laps', () => {
    for (const th of ['night', 'day']) {
      for (const dx of [0, 1]) {
        const r = play(th, [{ at: 0, dx: 0 }, { at: 600, dx }]);
        const tv = travel(r.frames, r.clicks[1].frame);
        expect(tv.all).toBeGreaterThan(180);
        expect(tv.all).toBeLessThan(230);
        expect(tv.net).toBeGreaterThan(180); // counter-clockwise, as every switch
      }
    }
  });

  it('nothing jumps at the click: light angle, colour, and the light\'s speed', () => {
    for (const th of ['night', 'day']) {
      for (const t of [450, 500, 550, 600, 620, 640, 800]) {
        for (const dx of [0, 1, 3]) {
          const r = play(th, [{ at: 0, dx: 0 }, { at: t, dx }]);
          const c = r.clicks[1];
          expect(Math.abs(c.after.ang - c.before.ang), `${th} ${t} ${dx}`).toBeLessThan(dx * 1.3 + 1e-9); // the wobble's own px
          expect(Math.abs(nightness(c.after) - nightness(c.before)), `${th} ${t} ${dx} colour`).toBeLessThan(1e-9);
          if (c.during) expect(Math.abs(nightness(c.during) - nightness(c.before)), `${th} ${t} ${dx} grab colour`).toBeLessThan(1e-9);
          // the first ms after the click moves the light no further than a plain switch ever does in one ms
          const f = r.frames, i = c.frame;
          expect(Math.abs(f[i + 1].ang - f[i].ang)).toBeLessThanOrEqual(LIGHT_PEAK * 1.25);
        }
      }
    }
  });

  it('a triple click (second late, third soon after): under one turn after each click, ends at the rest angle', () => {
    const bad = [];
    for (const th of ['night', 'day']) {
      for (const t2 of [450, 520, 600, 640]) {
        for (const gap of [30, 60, 120, 200, 300, 500]) {
          for (const dx of [0, 1]) {
            const r = play(th, [{ at: 0, dx: 0 }, { at: t2, dx }, { at: t2 + gap, dx }]);
            const c2 = r.clicks[1], c3 = r.clicks[2];
            // steps between the clicks; at the click instants only what the wobble itself scrubs (the drag maps 1 px of
            // knob to 1.27 deg of light and, mid-track, up to 0.018 of colour)
            const a = travel(r.frames, c2.frame, c3.frame), b = travel(r.frames, c3.frame);
            const want = other(th);
            const still = (c) => Math.abs(wrap(c.after.ang - c.before.ang)) < dx * 1.3 + 1e-9 && Math.abs(nightness(c.after) - nightness(c.before)) < dx * 0.018 + 1e-9;
            const ok = a.all < 360 && b.all < 360 && r.theme === want && Math.abs(wrap(r.frames.at(-1).ang - LIGHT[want])) < 1e-6
              && a.step <= LIGHT_PEAK * 1.3 && b.step <= LIGHT_PEAK * 1.3 && still(c2) && still(c3); // 1.3: a switch from a
              // light short of its rest covers up to 226 deg in a plain switch's time (eleventh pass), 1.25 x its speed
            if (!ok) bad.push(`${th} ${t2}+${gap} dx ${dx}: ${a.all.toFixed(1)} then ${b.all.toFixed(1)}, steps ${a.step.toFixed(2)}/${b.step.toFixed(2)}, clicks still ${still(c2)}/${still(c3)}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('a wobbled click once one theme shows is the plain switch a still click is, whichever way the pointer moved', () => {
    // a move into the track scrubs the glyph time a little above 0, which read as "part way" and made it a release
    for (const th of ['night', 'day']) {
      for (const t of [TIMING.total + 1, 450, 520, 600, 640, 800, 990]) {
        const still = play(th, [{ at: 0, dx: 0 }, { at: t, dx: 0 }]), a = travel(still.frames, still.clicks[1].frame);
        for (const dx of [1, -1, 3, -3]) {
          const wob = play(th, [{ at: 0, dx: 0 }, { at: t, dx }]), b = travel(wob.frames, wob.clicks[1].frame);
          expect(wob.clicks[1].mode, `${th} ${t} ${dx}`).toBe('switch');
          expect(Math.abs(b.all - a.all), `${th} ${t} ${dx}`).toBeLessThan(1.5 * Math.abs(dx) + 0.5);
        }
      }
    }
  });

  it('a wobbled click mid-flight (the switch still turning) is the interruption a still click would be', () => {
    for (const th of ['night', 'day']) {
      for (const t of [60, 150, 250, 350, 430]) {
        const still = play(th, [{ at: 0, dx: 0 }, { at: t, dx: 0 }]), wob = play(th, [{ at: 0, dx: 0 }, { at: t, dx: 1 }]);
        const a = travel(still.frames, still.clicks[1].frame), b = travel(wob.frames, wob.clicks[1].frame);
        expect(b.all, `${th} ${t}`).toBeLessThan(a.all + 5);
        expect(b.step).toBeLessThanOrEqual(LIGHT_PEAK * 1.25);
      }
    }
  });
});

describe('the light\'s speed carried into an interruption (twelfth pass)', () => {
  it('LIGHT_PEAK is the plain switch\'s fastest light, in deg per ms', () => {
    let m = 0;
    for (const th of ['day', 'night']) {
      const f = play(th, [{ at: 0, dx: 0 }]).frames;
      for (let i = 1; i < f.length; i++) m = Math.max(m, Math.abs(wrap(f[i].ang - f[i - 1].ang)));
    }
    expect(LIGHT_PEAK).toBeGreaterThan(m * 0.98);
    expect(LIGHT_PEAK).toBeLessThan(m * 1.05);
  });
  it('the light seed carries the caught speed until the drag moves it', () => {
    const s = lightSeed({ ang: 400, omega: 0.3 }, 1000);
    expect(knobSpeed(s, 1000)).toBeCloseTo(0.3, 9);
  });
  it('an interruption caught at any light speed never turns the light faster than a plain switch, nor laps it', () => {
    // the old pointer-move estimate reached 7.3 deg/ms in the page
    for (const w of [-10, -7.3, -2, 0.5, 2, 7.3, 10]) {
      const V = { src: 'day', dst: 'night', k: 0.5, gt: 150, ang: 200, omega: w, pairs, srcAng: 85.4, dstAng: 266.1, box: { left: 80, w: 150, h: 128, top: 12 } };
      for (const target of ['day', 'night']) {
        const p = interruptPlan(V, target, X);
        let all = 0, prev = releaseView(p, 0).ang, step = 0;
        for (let t = 1; t <= p.end; t++) { const a = releaseView(p, t).ang; all += Math.abs(a - prev); step = Math.max(step, Math.abs(a - prev)); prev = a; }
        expect(all, `${w} ${target}`).toBeLessThan(360);
        expect(step, `${w} ${target}`).toBeLessThanOrEqual(LIGHT_PEAK * 1.01);
      }
    }
  });
});
