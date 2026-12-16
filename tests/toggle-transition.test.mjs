import { describe, it, expect } from './lib/expect.mjs';
import { sunCells, moonCells } from '../src/scripts/day-night/toggle/glyphs.js';
import { pairCells, particleAt, TIMING, orbitTo, LIGHT, phase, knobEdges, KNOB_TRAVEL, lightProgress, themeK, pressScale, releaseScale, interruptPlan, releaseView, boxFade, motionView, restNear, slideBox } from '../src/scripts/day-night/toggle/transition.js';

const sun = sunCells();
const moon = moonCells();

describe('pairCells', () => {
  const ps = pairCells(sun, moon, 7);

  it('uses every source and every target cell exactly once', () => {
    expect(ps).toHaveLength(Math.max(sun.length, moon.length));
    expect(ps.filter((p) => p.a).length).toBe(sun.length);
    expect(ps.filter((p) => p.b).length).toBe(moon.length);
    expect(new Set(ps.filter((p) => p.a).map((p) => p.a)).size).toBe(sun.length);
    expect(new Set(ps.filter((p) => p.b).map((p) => p.b)).size).toBe(moon.length);
  });

  it('is deterministic for a seed and differs across seeds', () => {
    const again = pairCells(sun, moon, 7);
    expect(again.map((p) => p.scatter)).toEqual(ps.map((p) => p.scatter));
    const other = pairCells(sun, moon, 8);
    expect(other.map((p) => p.scatter)).not.toEqual(ps.map((p) => p.scatter));
  });
});

describe('particleAt', () => {
  const lead = { x: 0, y: -1 }; // break from the top first
  const ps = pairCells(sun, moon, 3, lead);

  it('starts exactly on the source glyph', () => {
    for (const p of ps) {
      const s = particleAt(p, 0);
      if (p.a) {
        expect(s.x).toBeCloseTo(p.a.x);
        expect(s.y).toBeCloseTo(p.a.y);
        expect(s.alpha).toBe(1);
      } else {
        expect(s.alpha).toBe(0);
      }
    }
  });

  it('ends exactly on the target glyph by the total duration', () => {
    for (const p of ps) {
      const s = particleAt(p, TIMING.total);
      if (p.b) {
        expect(s.x).toBeCloseTo(p.b.x);
        expect(s.y).toBeCloseTo(p.b.y);
        expect(s.alpha).toBe(1);
      } else {
        expect(s.alpha).toBe(0);
      }
    }
  });

  it('the leading edge breaks first', () => {
    const withA = ps.filter((p) => p.a);
    const top = withA.reduce((m, p) => (p.a.y < m.a.y ? p : m));
    const bottom = withA.reduce((m, p) => (p.a.y > m.a.y ? p : m));
    expect(top.breakDelay).toBeLessThan(bottom.breakDelay);
  });

  it('cells near the glyph centre land before outer cells', () => {
    const withB = ps.filter((p) => p.b);
    const r = (p) => Math.hypot(p.b.x, p.b.y);
    const inner = withB.reduce((m, p) => (r(p) < r(m) ? p : m));
    const outer = withB.reduce((m, p) => (r(p) > r(m) ? p : m));
    expect(inner.gatherDelay).toBeLessThan(outer.gatherDelay);
  });

  it('mid-transition cells are off the grid (scattered)', () => {
    const mid = TIMING.knob.start + TIMING.knob.impact / 2;
    const paired = ps.filter((p) => p.a && p.b);
    const off = paired.filter((p) => {
      const s = particleAt(p, mid);
      return Math.hypot(s.x - p.a.x, s.y - p.a.y) > 0.5 && Math.hypot(s.x - p.b.x, s.y - p.b.y) > 0.5;
    });
    expect(off.length / paired.length).toBeGreaterThan(0.6);
  });
});

describe('timing (MEASURED.md)', () => {
  it('whole switch lasts 0.35 to 0.45 s', () => {
    expect(TIMING.total).toBeGreaterThanOrEqual(350);
    expect(TIMING.total).toBeLessThanOrEqual(450);
  });

  it('the glyph breaks no later than the knob launches (both visible at frame 37)', () => {
    expect(TIMING.break.start).toBeLessThanOrEqual(TIMING.knob.start);
  });

  it('colours cross over in about 120 ms', () => {
    expect(TIMING.theme.dur).toBeGreaterThanOrEqual(90);
    expect(TIMING.theme.dur).toBeLessThanOrEqual(160);
  });

  it('the transition lives until the light has settled', () => {
    expect(TIMING.end).toBeGreaterThan(TIMING.total + 300);
  });

  it('colours flip around 100 ms in, before the knob lands', () => {
    const mid = TIMING.theme.start + TIMING.theme.dur / 2;
    expect(mid).toBeGreaterThanOrEqual(80);
    expect(mid).toBeLessThanOrEqual(140); // grey frame is frame 40, 133 ms after the last rest frame
    expect(mid).toBeLessThan(TIMING.knob.start + TIMING.knob.impact);
  });

  it('phase clamps to 0..1', () => {
    expect(phase(-50, TIMING.theme)).toBe(0);
    expect(phase(10_000, TIMING.theme)).toBe(1);
  });
});

describe('light orbit', () => {
  it('always turns counter-clockwise and a day-night-day cycle is one full turn', () => {
    let a = LIGHT.day;
    const n = orbitTo(a, 'night');
    expect(n).toBeGreaterThan(a);
    const d = orbitTo(n, 'day');
    expect(d).toBeGreaterThan(n);
    expect(d - a).toBeCloseTo(360);
  });

  it('rests where the reference rests (light centroid of the cursor-free rest medians, fourth pass)', () => {
    expect(LIGHT.day).toBeCloseTo(85.4, 1);
    expect(LIGHT.night).toBeCloseTo(266.1, 1);
  });
});

describe('light progress (strip centroid measured per frame, both directions)', () => {
  it('hangs back while the knob launches', () => {
    expect(lightProgress(67)).toBeLessThan(0);
    expect(lightProgress(67)).toBeGreaterThan(-0.12);
  });

  it('matches the measured curve within a few degrees', () => {
    const measured = [[167, 0.12], [233, 0.3], [333, 0.53], [400, 0.67], [500, 0.81], [633, 0.91], [800, 0.965]];
    for (const [t, p] of measured) expect(Math.abs(lightProgress(t) - p)).toBeLessThan(0.06);
  });

  it('swings at a steady rate from the colour flip until just after impact, then slows', () => {
    const speed = (t) => lightProgress(t + 1) - lightProgress(t);
    const steady = [180, 230, 280, 330].map(speed);
    const max = Math.max(...steady), min = Math.min(...steady);
    expect(min / max).toBeGreaterThan(0.65); // measured 0.41-0.53 deg/ms across 167-367 ms
    expect(speed(550)).toBeLessThan(min * 0.5);
  });

  it('only moves forward once it gets going, and lands exactly at the end', () => {
    for (let t = 160; t < TIMING.end; t += 5) expect(lightProgress(t + 5)).toBeGreaterThanOrEqual(lightProgress(t));
    expect(lightProgress(TIMING.end)).toBeCloseTo(1, 6);
    expect(lightProgress(TIMING.end + 100)).toBe(1);
  });
});

describe('knob squash and stretch (edges measured on frames 36-55)', () => {
  const D = KNOB_TRAVEL;
  const at = (t) => knobEdges(t - TIMING.knob.start);

  it('rests exactly at both ends', () => {
    expect(at(TIMING.knob.start).lead).toBeCloseTo(0);
    expect(at(TIMING.knob.start).trail).toBeCloseTo(0);
    const end = at(TIMING.end);
    expect(end.lead).toBeCloseTo(D, 0);
    expect(Math.abs(end.trail - D)).toBeLessThan(0.6);
  });

  it('the back edge kicks backwards at launch (frame 37: -7 px)', () => {
    const e = knobEdges(37); // frame 37 is 37 ms after the anchored start (fourth-pass anchoring)
    expect(e.trail).toBeLessThan(-3);
    expect(e.lead).toBeGreaterThan(10);
  });

  it('stretches about 16 percent wider while travelling', () => {
    for (const t of [60, 133, 200]) {
      const w = knobEdges(t).lead - knobEdges(t).trail;
      expect(w).toBeGreaterThan(18);
      expect(w).toBeLessThan(27);
    }
  });

  it('the front edge overshoots into the inset by under 9 px, then returns', () => {
    const peak = Math.max(...Array.from({ length: 400 }, (_, t) => knobEdges(t).lead));
    expect(peak - D).toBeGreaterThan(3);
    expect(peak - D).toBeLessThan(9);
    expect(knobEdges(340).lead).toBeCloseTo(D, 0);
  });

  it('squashes to about 90 percent width after impact (min near 330-370 ms)', () => {
    const ws = Array.from({ length: 800 }, (_, t) => knobEdges(t).lead - knobEdges(t).trail);
    const min = Math.min(...ws);
    const tMin = ws.indexOf(min);
    expect(min).toBeLessThan(-10);
    expect(min).toBeGreaterThan(-18);
    expect(tMin).toBeGreaterThan(300);
    expect(tMin).toBeLessThan(400);
  });

  it('relaxes slowly, no bounce: width is monotonic back towards rest after the squash', () => {
    const ws = Array.from({ length: 400 }, (_, i) => { const e = knobEdges(390 + i); return e.lead - e.trail; }); // squash minimum at 386 ms since the fourth pass
    for (let i = 1; i < ws.length; i++) expect(ws[i]).toBeGreaterThanOrEqual(ws[i - 1] - 1e-9);
    expect(Math.abs(ws[ws.length - 1])).toBeLessThan(1);
  });
});

describe('knob landing (fourth pass: glyph position after impact, 112 points, both directions)', () => {
  // Centre offset past the rest position, video px, from the reference (study/fit_knob.py).
  const measured = [[306, 7.8], [339, 12.8], [372, 14.7], [405, 14.1], [438, 12.4], [471, 10.0], [504, 7.5], [537, 4.7], [570, 2.8]];
  const centre = (t) => { const e = knobEdges(t); return 2 * ((e.lead + e.trail) / 2 - KNOB_TRAVEL); };
  it('the centre overshoots about 7 px and holds before it returns', () => {
    for (const [t, v] of measured) expect(Math.abs(centre(t) - v)).toBeLessThan(1.5);
  });
  it('is back at rest within about 0.65 s', () => {
    expect(Math.abs(centre(650))).toBeLessThan(0.3);
  });
});

describe('cloud keeps its size (measured: spread 18.5-19.3 px on frames 41-51, never collapsing)', () => {
  const spread = (pts) => {
    const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    return Math.sqrt(pts.reduce((s, p) => s + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / pts.length);
  };
  for (const [name, from, to] of [['sun to moon', sunCells(), moonCells()], ['moon to sun', moonCells(), sunCells()]]) {
    it(`${name}: never shrinks below 85 % of the smaller glyph`, () => {
      const ps = pairCells(from, to, 11, { x: 0, y: -1 });
      const floor = 0.85 * Math.min(spread(from), spread(to));
      for (let t = 0; t <= TIMING.total; t += 10) {
        const vis = ps.map((p) => particleAt(p, t)).filter((s) => s.alpha > 0.5);
        expect(spread(vis)).toBeGreaterThan(floor);
      }
    });
  }

  it('cells swing: paths curve rather than run straight', () => {
    const ps = pairCells(sunCells(), moonCells(), 5, { x: 0, y: -1 }).filter((p) => p.a && p.b);
    let curved = 0;
    for (const p of ps) {
      // halfway along the landing (tenth pass: with the damped landing that is early in the landing time)
      let th = TIMING.gather.start + p.gatherDelay;
      while (particleAt(p, th).land < 0.5) th += 0.5;
      const m = particleAt(p, th);
      // distance of the halfway point from the straight line a -> b
      const dx = p.b.x - p.a.x, dy = p.b.y - p.a.y, L = Math.hypot(dx, dy) || 1;
      const off = Math.abs((m.x - p.a.x) * dy - (m.y - p.a.y) * dx) / L;
      if (off > 0.8) curved++;
    }
    expect(curved / ps.length).toBeGreaterThan(0.5);
  });
});

describe('break onset (fourth pass: at 45 ms every reference cell has shifted a little, the shape holds until about 110 ms)', () => {
  const ps = pairCells(moonCells(), sunCells(), 11, { x: 1, y: 0 });
  const disp = (t) => ps.filter((p) => p.a).map((p) => {
    const s = particleAt(p, t);
    return Math.hypot(s.x - p.a.x, s.y - p.a.y);
  });
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  it('nearly every cell has moved 0.15-0.6 cells by 45 ms', () => {
    const d = disp(45);
    expect(d.filter((v) => v > 0.15).length / d.length).toBeGreaterThan(0.8);
    expect(mean(d)).toBeLessThan(0.6);
  });
  it('the shape still holds at 80 ms (mean shift under one cell)', () => {
    expect(mean(disp(80))).toBeLessThan(1);
  });
});

describe('colour flip curve (fourth pass: page level of every clean switch, both directions)', () => {
  it('follows the measured page level within 0.08', () => {
    const measured = [[88.6, 0.05], [98.7, 0.11], [109.8, 0.15], [121.9, 0.36], [132, 0.49], [138.9, 0.58],
      [143.1, 0.58], [155.3, 0.78], [165.3, 0.87], [172.2, 0.93], [188.6, 1]];
    for (const [t, y] of measured) expect(Math.abs(themeK(t) - y)).toBeLessThan(0.08);
  });
  it('is 0 before and 1 after', () => {
    expect(themeK(0)).toBe(0);
    expect(themeK(400)).toBe(1);
  });
});

describe('landing (tenth pass: glyph shape against the landed glyph, study/glyph_corr.py, review r2 item 2)', () => {
  // Reference: correlation 0.5 at 121.7-124.7 ms after the colour flip day to night, 139.1-140.9 night to day;
  // 0.3 to 0.75 takes 61-77 / 57-58 ms. The ninth pass reached 0.5 at 149.6 / 147.7 and rose in 27 / 28 ms.
  it('day to night gathers about 16 ms later than night to day (keyed by the theme it leaves)', () => {
    const mean = (ps) => ps.reduce((s, p) => s + p.gatherDelay, 0) / ps.length;
    const d = pairCells(sunCells(), moonCells(), 3, { x: 1, y: 0 }, 'day');
    const n = pairCells(sunCells(), moonCells(), 3, { x: 1, y: 0 }, 'night');
    expect(mean(d) - mean(n)).toBeCloseTo(16, 6);
    expect(Math.min(...n.map((p) => p.gatherDelay))).toBeGreaterThanOrEqual(0);
  });
  it('the gather runs 106 + lag .. 106 + lag + 320 ms, all inside TIMING.total', () => {
    expect(TIMING.gather.start).toBe(106);
    for (const from of ['day', 'night']) {
      const ps = pairCells(sunCells(), moonCells(), 4, { x: 1, y: 0 }, from);
      for (const p of ps) expect(TIMING.gather.start + p.gatherDelay + TIMING.gather.dur).toBeLessThanOrEqual(TIMING.total);
    }
    expect(TIMING.total).toBeLessThanOrEqual(450);
  });
  it('a cell gets near its spot early and creeps in: 60 % there a quarter into its landing, on it at the end', () => {
    const p = pairCells(sunCells(), moonCells(), 6, { x: 1, y: 0 }, 'night').find((q) => q.a && q.b);
    const g0 = TIMING.gather.start + p.gatherDelay;
    expect(particleAt(p, g0).land).toBe(0);
    expect(particleAt(p, g0 + TIMING.gather.dur / 4).land).toBeGreaterThan(0.6);
    expect(particleAt(p, g0 + TIMING.gather.dur * 0.75).land).toBeLessThan(1);
    const e = particleAt(p, g0 + TIMING.gather.dur);
    expect(e.land).toBeCloseTo(1, 9); expect(e.x).toBeCloseTo(p.b.x, 6); expect(e.y).toBeCloseTo(p.b.y, 6);
    for (let t = g0; t <= g0 + TIMING.gather.dur; t += 2) expect(particleAt(p, t).land).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('knob slide and stretch (sixth pass: edges tracked on all six switches, study/edges_track.py)', () => {
  const centre = (t, from = 'day') => { const e = knobEdges(t, from); return (e.lead + e.trail) / 2; };
  const width = (t, from = 'day') => { const e = knobEdges(t, from); return e.lead - e.trail; };
  it('holds still for the first frame, then the stretch arrives over about 60 ms', () => {
    expect(Math.abs(centre(12))).toBeLessThan(1.5);
    expect(width(12)).toBeLessThan(8); // reference: -1 to 5 at 4-13 ms (was 15 at 12 ms)
    expect(width(37)).toBeGreaterThan(10);
    expect(width(70)).toBeGreaterThan(19);
  });
  it('the centre follows the tracked reference within 6 CSS px up to impact, per direction', () => {
    for (const [t, c] of [[55, 14], [87, 37], [122, 64], [153, 90], [188, 112], [222, 130]]) expect(Math.abs(centre(t, 'day') - c)).toBeLessThan(6);
    // night to day has two switches that disagree by up to 8 px (178 ms: 94 and 102), so the bar is wider
    for (const [t, c] of [[79, 24], [112, 46], [145, 77], [179, 98], [212, 121]]) expect(Math.abs(centre(t, 'night') - c)).toBeLessThan(8);
  });
});

describe('pointer-down press (seventh pass: edges tracked on all six switches, k -6..0)', () => {
  it('a press shrinks the knob about 3.5 % (width 269 to 258-261 video px, height 272 to 264-266)', () => {
    expect(pressScale(0)).toBe(1);
    expect(pressScale(1000)).toBeGreaterThan(0.955);
    expect(pressScale(1000)).toBeLessThan(0.975);
  });
  it('it arrives within two frames and then holds', () => {
    expect(pressScale(30)).toBeLessThan(0.99); // one frame in: 264-267 wide already
    expect(Math.abs(pressScale(70) - pressScale(1000))).toBeLessThan(0.003);
  });
  it('on release the knob grows back to full size as it stretches, within the stretch time', () => {
    const s0 = pressScale(1000);
    expect(releaseScale(0, s0)).toBeCloseTo(s0, 5);
    expect(releaseScale(0, 1)).toBe(1); // a keyboard or plain click switch starts at full size
    expect(releaseScale(70, s0)).toBeCloseTo(1, 5);
  });
});

describe('interrupting a switch mid-flight (tenth pass, review r2 item 1)', () => {
  // The view of a day-to-night switch caught part way: themes, cell pairs, colour k, glyph time, light angle
  // and speed, knob box, and the light's angles for each theme. X: knob left at rest per theme.
  const X = { night: 9, day: 151 };
  const pairs = [{ a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }];
  const V = (k, gt, ang = 200, omega = 0.45) => ({
    src: 'day', dst: 'night', k, gt, ang, omega, pairs, srcAng: 85.4, dstAng: 266.1,
    box: { left: 60, w: 158, h: 124, top: 14 },
  });
  const caught = [[0, 20, 88], [0.39, 127, 120], [0.8, 187, 190], [1, 300, 240]];
  for (const [k, gt, ang] of caught) {
    for (const target of ['day', 'night']) {
      it(`k ${k}, glyph t ${gt} ms, towards ${target}: the new motion starts where everything is`, () => {
        const v = V(k, gt, ang);
        const p = interruptPlan(v, target, X);
        expect(p.mode).toBe('release');
        expect(p.pairs).toBe(pairs); // the cells keep their pairs (a missing pairs list redraws the whole source glyph)
        expect(p.from).toBe('day'); expect(p.to).toBe('night'); expect(p.kTo).toBe(target);
        expect(p.x0).toBe(60); expect(p.b0).toEqual(v.box);
        const r0 = releaseView(p, 0);
        expect(r0.k).toBe(k); expect(r0.gt).toBe(gt); expect(r0.ang).toBeCloseTo(ang, 9);
        expect(r0.omega).toBeCloseTo(0.45, 9); // the light leaves at its own speed (no jump in the rim's speed glow)
        // one ms later nothing has jumped: colour under 0.02, glyph time under 2 ms, light under 1 deg
        const r1 = releaseView(p, 1);
        expect(Math.abs(r1.k - k)).toBeLessThan(0.02);
        expect(Math.abs(r1.gt - gt)).toBeLessThan(2);
        expect(Math.abs(r1.ang - ang)).toBeLessThan(1);
      });
    }
  }
  it('heading back lands on the source theme: colour 0, glyph time 0, the light at its start angle', () => {
    const p = interruptPlan(V(0.39, 127, 120), 'day', X);
    const e = releaseView(p, p.end);
    expect(e.k).toBe(0); expect(e.gt).toBe(0); expect(e.ang).toBeCloseTo(85.4, 9); expect(e.omega).toBe(0);
  });
  it('heading on lands on the far theme: colour 1, the full glyph time, the light at its end angle', () => {
    const p = interruptPlan(V(0.39, 127, 120), 'night', X);
    const e = releaseView(p, p.end);
    expect(e.k).toBe(1); expect(e.gt).toBe(TIMING.total); expect(e.ang).toBeCloseTo(266.1, 9); expect(e.omega).toBe(0);
  });
  it('an interrupted interruption keeps the original themes, pairs and light angles', () => {
    const p1 = interruptPlan(V(0.39, 127, 120), 'day', X);
    const r = releaseView(p1, 50);
    const v2 = { src: p1.from, dst: p1.to, pairs: p1.pairs, k: r.k, gt: r.gt, ang: r.ang, omega: r.omega,
      srcAng: p1.srcAng, dstAng: p1.dstAng, box: { left: 70, w: 140, h: 132, top: 10 } };
    const p2 = interruptPlan(v2, 'night', X);
    expect(p2.from).toBe('day'); expect(p2.to).toBe('night'); expect(p2.pairs).toBe(pairs);
    expect(p2.angleTo).toBeCloseTo(266.1, 9);
    expect(releaseView(p2, 0).k).toBe(r.k);
  });
  it('once colour and glyph have finished, a press starts a full switch from the current knob and light', () => {
    const v = V(1, TIMING.total + 25, 262, 0.02);
    const p = interruptPlan(v, 'day', X);
    expect(p.mode).toBe('switch');
    expect(p.from).toBe('night'); expect(p.to).toBe('day');
    expect(p.x0).toBe(60); expect(p.b0).toEqual(v.box);
    expect(p.angleFrom).toBe(262);
    expect(p.angleTo).toBe(orbitTo(262, 'day'));
  });
  it('an interruption never turns the colour faster than a plain switch does', () => {
    const rate = (f) => { let m = 0; for (let t = 0; t < 1000; t += 0.5) m = Math.max(m, Math.abs(f(t + 0.5) - f(t)) / 0.5); return m; };
    const plain = rate(themeK);
    for (const [k, gt, ang] of caught) {
      for (const target of ['day', 'night']) {
        const p = interruptPlan(V(k, gt, ang), target, X);
        expect(rate((t) => releaseView(p, t).k)).toBeLessThanOrEqual(plain * 1.001);
        expect(releaseView(p, p.end).k).toBe(target === 'night' ? 1 : 0);
      }
    }
  });
  it('a drag release (no light speed given) keeps its old light ease', () => {
    const tr = { k0: 0.3, k1: 1, g0: 100, g1: TIMING.total, dur: 300, a0: 150, angleTo: 266.1 };
    for (const t of [0, 40, 200, 449]) {
      const u = t / 450;
      expect(releaseView(tr, t).ang).toBeCloseTo(150 + 116.1 * (1 - (1 - u) ** 3), 9);
    }
  });
  it('the caught knob box fades into the new motion over 90 ms', () => {
    const b = { left: 10, w: 135, h: 135, top: 8.5 }, off = { left: 0, w: 23, h: -11, top: 5.5 };
    expect(boxFade(b, off, 0)).toEqual({ left: 10, w: 158, h: 124, top: 14 });
    expect(boxFade(b, off, 90)).toEqual(b);
    expect(boxFade(b, off, 500)).toEqual(b);
    let prev = 158;
    for (let t = 1; t <= 90; t++) { const w = boxFade(b, off, t).w; expect(w).toBeLessThanOrEqual(prev); expect(prev - w).toBeLessThan(0.5); prev = w; }
  });
});

// Eleventh pass (owner: after rapid clicks the light can rest at a wrong angle; his screenshot: day, light on the
// knob's right side). A toggle once colour and glyph have finished, while the light still settles, starts a full
// switch from the light where it is; that caught angle was then also taken as the source theme's light angle, so a
// second toggle heading back landed the light there. motionView is main.js's view of a motion t ms in.
describe('the light rests at its theme angle after any run of interruptions (eleventh pass)', () => {
  const X = { night: 9, day: 151 };
  const other = (th) => (th === 'day' ? 'night' : 'day');
  const pairs = [{ a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }];
  const box = { left: 60, w: 140, h: 132, top: 10 };
  // the switch, interruption and rest logic of main.js on pure functions; events: ms after the first toggle
  const play = (theme0, events) => {
    let theme = theme0, angle = LIGHT[theme0], tr = null;
    const start = (T) => {
      const to = other(theme);
      if (!tr) tr = { from: theme, to, t0: T, angleFrom: angle, angleTo: orbitTo(angle, to), pairs };
      else { const p = interruptPlan({ ...motionView(tr, T - tr.t0), box }, to, X); tr = { ...p, t0: T, pairs: p.pairs ?? pairs }; }
      theme = to;
    };
    const settle = (T) => { if (tr && T - tr.t0 >= (tr.end ?? TIMING.end)) { angle = tr.angleTo % 360; tr = null; } };
    for (const T of events) { settle(T); start(T); }
    const last = motionView(tr, tr.end ?? TIMING.end);
    settle(tr.t0 + (tr.end ?? TIMING.end));
    return { theme, ang: last.ang, rest: angle, k: last.k, gt: last.gt, dst: last.dst, src: last.src };
  };
  const off = (a, th) => Math.abs((((a - LIGHT[th]) % 360) + 540) % 360 - 180);

  it('the reported case: a toggle while the light settles, then one straight back', () => {
    // night to day; at 500 ms colour and glyph are done, the light still short of its rest; to night; at 560 back
    const r = play('night', [0, 500, 560]);
    expect(r.theme).toBe('day');
    expect(off(r.ang, 'day')).toBeLessThan(1e-6);
    expect(off(r.rest, 'day')).toBeLessThan(1e-6);
  });
  it('a switch started while the light settles knows both themes rest angles', () => {
    let tr = { from: 'night', to: 'day', t0: 0, angleFrom: LIGHT.night, angleTo: orbitTo(LIGHT.night, 'day'), pairs };
    const V = { ...motionView(tr, 500), box };
    expect(off(V.ang, 'day')).toBeGreaterThan(1); // still settling
    const p = interruptPlan(V, 'night', X);
    expect(p.mode).toBe('switch');
    tr = { ...p, t0: 0 };
    const v0 = motionView(tr, 0);
    expect(v0.ang).toBeCloseTo(V.ang, 9); // the light starts where it is
    expect(off(v0.srcAng, 'day')).toBeLessThan(1e-9); // but the theme it leaves rests at its own angle
    expect(Math.abs(v0.srcAng - V.ang)).toBeLessThan(180); // the nearest turn of it, not a full orbit away
    expect(off(v0.dstAng, 'night')).toBeLessThan(1e-9);
  });
  it('restNear: the turn of a theme rest angle nearest a given angle', () => {
    expect(restNear(85.4, 'day')).toBeCloseTo(85.4, 9);
    expect(restNear(400, 'day')).toBeCloseTo(445.4, 9);
    expect(restNear(600, 'night')).toBeCloseTo(626.1, 9);
    expect(restNear(-20, 'night')).toBeCloseTo(-93.9, 9);
  });
  it('200 seeded random bursts of 2-8 toggles 30-400 ms apart end at the rest angle of the final theme', () => {
    let s = 12345;
    const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    for (let i = 0; i < 200; i++) {
      const theme0 = rnd() < 0.5 ? 'day' : 'night', n = 2 + Math.floor(rnd() * 7);
      const ev = []; let T = 0;
      for (let j = 0; j < n; j++) { ev.push(T); T += 30 + rnd() * 370; }
      const r = play(theme0, ev);
      const want = n % 2 ? other(theme0) : theme0;
      expect(r.theme, `burst ${i}: ${ev.map(Math.round).join(',')}`).toBe(want);
      expect(off(r.ang, want), `burst ${i} from ${theme0}: ${ev.map(Math.round).join(',')}`).toBeLessThan(1e-6);
      expect(off(r.rest, want)).toBeLessThan(1e-6);
      expect(r.k === 0 ? r.src : r.dst).toBe(want); // the colour ends on the final theme
    }
  });
});

// Eleventh pass (study/burst_check.mjs): an interruption caught while the knob lands starts its slide from the caught
// box's left edge, which can lie past the rest (a squashed knob at the day end: x0 166 against 151), so the slide
// covers up to 1.11 x the track in a plain switch's time and ran at 1.06 CSS px/ms against the plain 0.96.
describe('a slide is never faster than a plain switch (eleventh pass)', () => {
  const G = { X: { night: 9, day: 151 }, top: 8.5, size: 135 };
  const speed = (tr) => {
    let m = 0, prev = slideBox(0, tr, G);
    for (let t = 0.5; t <= 1200; t += 0.5) {
      const b = slideBox(t, tr, G);
      m = Math.max(m, Math.abs(b.left - prev.left) / 0.5, Math.abs(b.left + b.w - prev.left - prev.w) / 0.5);
      prev = b;
    }
    return m;
  };
  const plain = { from: 'day', to: 'night', x0: 151, scale: 1 };
  it('a plain switch starts at rest and lands on the far rest', () => {
    expect(slideBox(0, plain, G)).toEqual({ left: 151, w: 135, h: 135, top: 8.5 });
    const end = slideBox(1200, plain, G);
    expect(end.left).toBeCloseTo(9, 6); expect(end.w).toBeCloseTo(135, 6);
  });
  for (const x0 of [158.4, 166.2]) {
    it(`a slide from x0 ${x0} (scale ${((x0 - 9) / 142).toFixed(3)}) runs no faster than a plain one and lands on the rest`, () => {
      const tr = { from: 'day', to: 'night', kTo: 'night', x0, scale: (x0 - 9) / KNOB_TRAVEL };
      expect(speed(tr)).toBeLessThanOrEqual(speed(plain) * 1.001);
      expect(slideBox(0, tr, G).left).toBeCloseTo(x0, 9);
      const end = slideBox(1300, tr, G);
      expect(end.left).toBeCloseTo(9, 6); expect(end.w).toBeCloseTo(135, 6);
    });
  }
  it('a shorter hop keeps its timing (and so is slower than a plain switch)', () => {
    const tr = { from: 'night', to: 'day', x0: 80, scale: (151 - 80) / KNOB_TRAVEL };
    const p = { from: 'night', to: 'day', x0: 9, scale: 1 };
    for (const t of [30, 120, 250, 400]) {
      const a = slideBox(t, tr, G), b = slideBox(t, p, G);
      expect((a.left + a.w - 80 - 135) / (151 - 80)).toBeCloseTo((b.left + b.w - 9 - 135) / 142, 9); // the front edge, same share
    }
  });
});

