import { describe, it, expect } from './lib/expect.mjs';
import { sunCells, moonCells } from '../src/scripts/day-night/toggle/glyphs.js';
import { dragView, releaseWillComplete, pairCells, particleAt, TIMING, LIGHT, orbitTo, motionView, themeK, PRESS, KNOB_TRAVEL,
  grabPlan, grabView, dragQ, dragShape, knobSpeed, DRAG, GRAB_FADE } from '../src/scripts/day-night/toggle/transition.js';
import REF from './fixtures/toggle/drag.json' with { type: 'json' };

// Frames 98-112, 144-195 and 262-304 of the reference: a held knob scrubs the whole switch.
describe('dragging scrubs the switch by knob position', () => {
  it('rests exactly at both ends', () => {
    expect(dragView(0)).toMatchObject({ glyphT: 0, k: 0, light: 0 });
    const end = dragView(1);
    expect(end.glyphT).toBe(TIMING.total);
    expect(end.k).toBe(1);
    expect(end.light).toBe(1);
  });

  it('the middle is the grey moment with a full cloud', () => {
    const v = dragView(0.5);
    expect(v.k).toBeCloseTo(0.5, 2);
    const ps = pairCells(sunCells(), moonCells(), 3).filter((p) => p.a && p.b);
    const off = ps.filter((p) => {
      const s = particleAt(p, v.glyphT);
      return Math.hypot(s.x - p.a.x, s.y - p.a.y) > 0.5 && Math.hypot(s.x - p.b.x, s.y - p.b.y) > 0.5;
    });
    expect(off.length / ps.length).toBeGreaterThan(0.7);
  });

  it('everything moves monotonically with the knob (scrubbing back undoes it)', () => {
    let prev = dragView(0);
    for (let q = 0.01; q <= 1.0001; q += 0.01) {
      const v = dragView(Math.min(1, q));
      expect(v.glyphT).toBeGreaterThanOrEqual(prev.glyphT);
      expect(v.k).toBeGreaterThanOrEqual(prev.k - 1e-12);
      expect(v.light).toBeGreaterThanOrEqual(prev.light);
      prev = v;
    }
  });

  it('clamps outside the track', () => {
    expect(dragView(-0.3)).toEqual(dragView(0));
    expect(dragView(1.4)).toEqual(dragView(1));
  });

  it('release past halfway completes, before halfway falls back', () => {
    expect(releaseWillComplete(0.49)).toBe(false);
    expect(releaseWillComplete(0.5)).toBe(true);
    expect(releaseWillComplete(0.9)).toBe(true);
  });
});

// ---- eleventh pass ----
// Geometry of main.js: knob left at rest per theme, knob top, knob size (CSS px).
const G = { X: { night: 9, day: 151 }, top: 8.5, size: 135 };
const centreOf = (b) => b.left + b.w / 2;
const restBox = (th, s = 1) => ({ left: G.X[th] + (135 - 135 * s) / 2, w: 135 * s, h: 135 * s, top: G.top + (135 - 135 * s) / 2 });
const pressed = dragShape(0, PRESS.scale);

// Owner: "a slight delay when click-dragging the button, it freezes shortly and only after half a second or so starts
// moving along". Cause (study/drag_check.mjs): pointer moves were ignored while a switch was alive, which includes
// the light's settle up to 1000 ms although the knob looks still from about 620 ms; and a 4 px dead zone.
describe('a drag follows the pointer from its first move (eleventh pass)', () => {
  it('no dead zone: one CSS px of pointer is one px of knob, from the first move', () => {
    const g = grabPlan({ src: 'night', dst: 'night', k: 0, gt: 0, ang: LIGHT.night, omega: 0, pairs: null, srcAng: LIGHT.night, dstAng: LIGHT.night, box: restBox('night', PRESS.scale) }, G, pressed);
    for (const [dx, zoom] of [[1, 1], [2.5, 1], [3, 2], [40, 1], [-3, 1]]) {
      const q = dragQ(g, dx, zoom);
      const c = centreOf(grabView(g, q, 0, pressed, G).box);
      const want = Math.min(G.X.day, Math.max(G.X.night, G.X.night + dx / zoom)) + 67.5;
      expect(c).toBeCloseTo(want, 9);
    }
    expect(dragQ(g, 1, 1)).toBeCloseTo(1 / KNOB_TRAVEL, 12);
  });
  it('dragging the day knob left moves it left', () => {
    const g = grabPlan({ src: 'day', dst: 'day', k: 0, gt: 0, ang: LIGHT.day, omega: 0, pairs: null, srcAng: LIGHT.day, dstAng: LIGHT.day, box: restBox('day') }, G, pressed);
    expect(g.from).toBe('day'); expect(g.to).toBe('night');
    expect(centreOf(grabView(g, dragQ(g, -10, 1), 0, pressed, G).box)).toBeCloseTo(151 + 67.5 - 10, 9);
  });
  it('grabbed at rest it is the old drag: no offsets, the rest light angles, new pairs', () => {
    const V = { src: 'day', dst: 'day', k: 0, gt: 0, ang: LIGHT.day, omega: 0, pairs: null, srcAng: LIGHT.day, dstAng: LIGHT.day, box: restBox('day', PRESS.scale) };
    const g = grabPlan(V, G, pressed);
    expect(g.q0).toBeCloseTo(0, 12); expect(g.pairs).toBe(null);
    expect(g.angleFrom).toBeCloseTo(LIGHT.day, 9); expect(g.angleTo).toBeCloseTo(orbitTo(LIGHT.day, 'night'), 9);
    for (const q of [0, 0.3, 0.5, 0.8, 1]) {
      const v = grabView(g, q, 0, pressed, G), d = dragView(q);
      expect(v.k).toBeCloseTo(d.k, 12); expect(v.gt).toBeCloseTo(d.glyphT, 9);
      expect(v.ang).toBeCloseTo(g.angleFrom + (g.angleTo - g.angleFrom) * d.light, 9);
    }
  });
  // the owner's case: a click switched night to day; 700 ms in, the knob looks still but the light is still settling
  const tr = { from: 'night', to: 'day', angleFrom: LIGHT.night, angleTo: orbitTo(LIGHT.night, 'day'), pairs: [] };
  const caught = { ...motionView(tr, 700), box: { left: 151.6, w: 134.2, h: 135.4, top: 8.3 } };
  it('grabbed while the light settles: from the theme shown, the knob where it is drawn, nothing jumps', () => {
    expect(caught.k).toBe(1); expect(caught.gt).toBeGreaterThanOrEqual(TIMING.total);
    expect(Math.abs(caught.ang - orbitTo(LIGHT.night, 'day'))).toBeGreaterThan(0.5); // the light is still moving
    const g = grabPlan(caught, G, pressed);
    expect(g.from).toBe('day'); expect(g.to).toBe('night'); expect(g.pairs).toBe(null);
    expect(Math.abs(((g.angleFrom - LIGHT.day) % 360 + 360) % 360)).toBeLessThan(1e-9); // a turn of the day rest angle
    expect(Math.abs(g.angleFrom - caught.ang)).toBeLessThan(180);
    const v = grabView(g, g.q0, 0, pressed, G);
    // the same picture: caught shows day (k 1 of night to day, glyph landed); the drag runs from day, where that is
    // k 0 and glyph time 0. Twelfth pass: this asked for k 1 and glyph time 700 (caught's numbers in the drag's frame,
    // which there mean night: the colour snapped to night on the grab, and a wobbled re-click lapped the light).
    expect(v.k).toBeCloseTo(0, 12); expect(v.gt).toBeCloseTo(0, 9); expect(v.ang).toBeCloseTo(caught.ang, 9);
    for (const key of ['left', 'w', 'h', 'top']) expect(v.box[key]).toBeCloseTo(caught.box[key], 9);
    // and from the first move on, the knob centre moves with the pointer exactly
    for (const dx of [-1, -5, -30]) expect(centreOf(grabView(g, dragQ(g, dx, 1), 16, pressed, G).box) - centreOf(caught.box)).toBeCloseTo(dx, 9);
  });
  it('the grab offsets fade out over GRAB_FADE, never turning the colour faster than a plain switch', () => {
    const plainRate = Math.PI / 2 / TIMING.theme.dur; // the sine's steepest slope, per ms
    for (const t of [60, 150, 230]) {
      const sw = { ...motionView({ ...tr, pairs: [{}] }, t), box: { left: 9 + KNOB_TRAVEL * (t / 300), w: 150, h: 128, top: 12 } };
      const g = grabPlan(sw, G, pressed);
      expect(g.from).toBe('night'); expect(g.to).toBe('day'); expect(g.pairs).toBe(sw.pairs); // mid-switch: same themes and cells
      expect(g.angleFrom).toBe(sw.srcAng); expect(g.angleTo).toBe(sw.dstAng);
      let prev = grabView(g, g.q0, 0, pressed, G);
      expect(prev.k).toBeCloseTo(sw.k, 12); expect(prev.gt).toBeCloseTo(sw.gt, 9); expect(prev.ang).toBeCloseTo(sw.ang, 9);
      for (let u = 0.5; u <= GRAB_FADE + 1; u += 0.5) {
        const v = grabView(g, g.q0, u, pressed, G);
        expect(Math.abs(v.k - prev.k) / 0.5).toBeLessThanOrEqual(plainRate * 1.001);
        expect(Math.abs(v.box.w - prev.box.w)).toBeLessThan(0.5);
        prev = v;
      }
      const d = dragView(g.q0), end = grabView(g, g.q0, GRAB_FADE, pressed, G);
      expect(end.k).toBeCloseTo(d.k, 12); expect(end.gt).toBeCloseTo(d.glyphT, 9);
      expect(end.box.w).toBeCloseTo(pressed.w, 9); expect(end.box.h).toBeCloseTo(pressed.h, 9);
    }
    expect(GRAB_FADE).toBeLessThanOrEqual(200);
  });
  it('grabbed at rest, a fast drag stretches from its first frames (the grab fade holds back only what differed)', () => {
    const V = { src: 'night', dst: 'night', k: 0, gt: 0, ang: LIGHT.night, omega: 0, pairs: null, srcAng: LIGHT.night, dstAng: LIGHT.night, box: restBox('night', PRESS.scale) };
    const g = grabPlan(V, G, pressed), fast = dragShape(0.5, PRESS.scale);
    for (const t of [0, 17, 33, 100]) {
      const v = grabView(g, 0.2, t, fast, G);
      expect(v.box.w).toBeCloseTo(fast.w, 9); expect(v.box.h).toBeCloseTo(fast.h, 9);
    }
  });
  it('after the fade the light sits at the rest angle of either theme at the track ends', () => {
    const g = grabPlan(caught, G, pressed);
    expect(grabView(g, 0, GRAB_FADE, pressed, G).ang).toBeCloseTo(g.angleFrom, 9);
    expect(grabView(g, 1, GRAB_FADE, pressed, G).ang).toBeCloseTo(g.angleTo, 9);
    expect(Math.abs(((g.angleTo - LIGHT.night) % 360 + 360) % 360)).toBeLessThan(1e-9);
  });
});

// Reference (study/drag_track.py, study/fit_drag.py, ref/drag.json): the held knob is pressed (3.5 % smaller) and
// stretches along the drag with its speed, getting shorter: at the fastest drags 291 x 244 video px against 258 x 263
// held still (rest 268 x 272). Speed = the knob centre's move over the last 33 ms; the shape follows within a frame.
describe('the dragged knob deforms with its speed (eleventh pass, ref/drag.json)', () => {
  it('held still it is the pressed knob', () => {
    expect(dragShape(0, PRESS.scale).w).toBeCloseTo(135 * PRESS.scale, 9);
    expect(dragShape(0, PRESS.scale).h).toBeCloseTo(135 * PRESS.scale, 9);
    expect(dragShape(0, 1).w).toBe(135); // before the press has shrunk it
  });
  it('matches the reference frame by frame: mean error under 1.8 CSS px wide, 0.9 high', () => {
    let ew = 0, eh = 0;
    for (const p of REF.points) {
      const s = dragShape(p.v, PRESS.scale);
      ew += Math.abs(s.w - 135 * p.w); eh += Math.abs(s.h - 135 * p.h);
    }
    expect(REF.points.length).toBeGreaterThan(100);
    expect(ew / REF.points.length).toBeLessThan(1.8);
    expect(eh / REF.points.length).toBeLessThan(0.9);
  });
  it('matches the reference speed bins within 3 CSS px', () => {
    for (const b of REF.bins) {
      const s = dragShape(b.vmed, PRESS.scale);
      expect(Math.abs(s.w - 135 * b.w), `w at ${b.vmed}`).toBeLessThan(3);
      expect(Math.abs(s.h - 135 * b.h), `h at ${b.vmed}`).toBeLessThan(3);
    }
  });
  it('wider and shorter with speed, either direction, and it saturates near the reference fastest (291 x 244 video px)', () => {
    let prev = dragShape(0);
    for (let v = 0.01; v <= 2; v += 0.01) {
      const s = dragShape(v);
      expect(s.w).toBeGreaterThan(prev.w); expect(s.h).toBeLessThan(prev.h);
      expect(dragShape(-v)).toEqual(s);
      prev = s;
    }
    const fast = dragShape(2);
    expect(fast.w / 135).toBeCloseTo(291 / 268.1, 1);
    expect(fast.h / 135).toBeCloseTo(244 / 272.2, 1);
  });
  it('knob speed: the centre move over the last 33 ms, back to 0 once the pointer stops', () => {
    expect(knobSpeed([], 100)).toBe(0);
    expect(knobSpeed([{ t: 0, c: 50 }], 100)).toBe(0);
    const steady = Array.from({ length: 20 }, (_, i) => ({ t: i * 8, c: 50 + i * 2 })); // 0.25 px/ms
    expect(knobSpeed(steady, 152)).toBeCloseTo(0.25, 9);
    expect(knobSpeed(steady, 140)).toBeCloseTo(0.25, 9);
    expect(knobSpeed(steady, 152 + 10)).toBeCloseTo((88 - (50 + 2 * ((162 - DRAG.win) / 8))) / DRAG.win, 9); // partly stopped
    expect(knobSpeed(steady, 152 + DRAG.win)).toBe(0);
    expect(knobSpeed(steady.map((p) => ({ ...p, c: -p.c })), 152)).toBeCloseTo(-0.25, 9);
    expect(DRAG.win).toBeCloseTo(1000 / 30, 0);
  });
});
