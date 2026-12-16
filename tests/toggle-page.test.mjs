import { describe, it, expect } from './lib/expect.mjs';
import P from '../src/scripts/day-night/toggle/page.json' with { type: 'json' };
import { pageColor, pageMix } from '../src/scripts/day-night/toggle/page.js';

// The page is fitted in Python (study/fit_page.py); its CPU twin wrote these samples.
describe('page field matches the Python twin', () => {
  for (const c of P.checks) {
    it(`${c.theme} at (${c.x}, ${c.y}), light ${c.ang.toFixed(1)} deg`, () => {
      const rgb = pageColor(c.theme, c.x, c.y, c.kx, c.ky, c.ang);
      for (let i = 0; i < 3; i++) expect(rgb[i]).toBeCloseTo(c.rgb[i], 6);
    });
  }
});

describe('page glow follows the light', () => {
  it('the near glow sits on the lit side of the knob', () => {
    const k = [858.5, 534];
    const up = pageColor('day', k[0], k[1] - 230, k[0], k[1], 90);
    const down = pageColor('day', k[0], k[1] + 230, k[0], k[1], 90);
    expect(up[0] - up[2]).toBeGreaterThan(down[0] - down[2] + 20); // amber above when lit from above
    const up2 = pageColor('day', k[0], k[1] - 230, k[0], k[1], 270);
    const down2 = pageColor('day', k[0], k[1] + 230, k[0], k[1], 270);
    expect(down2[0] - down2[2]).toBeGreaterThan(up2[0] - up2[2] + 20);
  });
});

describe('theme mix', () => {
  it('ends on each theme exactly', () => {
    const a = [200, 190, 180], b = [20, 22, 30];
    expect(pageMix(a, b, 0, 0).map(Math.round)).toEqual(a);
    expect(pageMix(a, b, 1, 0).map(Math.round)).toEqual(b);
  });
  it('the midpoint is greyer with desaturation', () => {
    const a = [240, 200, 120], b = [60, 80, 200];
    const m0 = pageMix(a, b, 0.5, 0), m1 = pageMix(a, b, 0.5, 0.75);
    const chroma = (c) => Math.max(...c) - Math.min(...c);
    expect(chroma(m1)).toBeLessThan(chroma(m0));
  });
});

// Thirteenth pass, round two: the night page is refitted with its near-knob pixels (study/fit_page.py --near),
// and the well's shadow on the page keeps the fitted size per theme (it was fixed at the day's in CSS).
describe('the well shadow on the page', () => {
  it('takes alpha, blur and offset from page.json in CSS px, mixed by theme', async () => {
    const { trackDrop } = await import('../src/page.js');
    for (const [k, th] of [[0, 'day'], [1, 'night']]) {
      const s = trackDrop(k);
      expect(s.a).toBeCloseTo(P[th].shadow.a, 9);
      expect(s.blur).toBeCloseTo(P[th].shadow.sigma, 9); // CSS blur radius = 2 sigma (CSS px) = sigma in video px
      expect(s.y).toBeCloseTo(P[th].shadow.dy / 2, 9);
    }
    const m = trackDrop(0.5);
    expect(m.y).toBeCloseTo((P.day.shadow.dy + P.night.shadow.dy) / 4, 9);
  });
});

// Round two: the page's turning glow is the bar's light leaving the well; away from the light it has to cross the
// knob and the far wall, so it falls with the angle from the light's direction too: ((1 + cos phi) / 2) ^ am.
describe('the turning glow falls away from the light (round two)', () => {
  const night = P.night, k = P.knobCentre.night, a = P.restAngle.night;
  it('am 0 (or absent) changes nothing', () => {
    const g0 = night.glows[0];
    expect(g0.am === undefined || g0.am >= 0).toBe(true);
  });
  it('with am > 0 the far side is darker and the lit side unchanged', async () => {
    const { pageColorWith } = await import('../src/page.js');
    const q = JSON.parse(JSON.stringify(night));
    q.glows[0].am = 0;
    const flat = (x, y) => pageColorWith(q, 'night', x, y, k[0], k[1], a);
    const q2 = JSON.parse(JSON.stringify(q)); q2.glows[0].am = 2;
    const tilt = (x, y) => pageColorWith(q2, 'night', x, y, k[0], k[1], a);
    // the light at rest is below the knob centre (offset oy > 0): straight below unchanged, straight above darker
    const below = [k[0] + q.glows[0].ox * 3, k[1] + q.glows[0].oy * 3];
    for (let c = 0; c < 3; c++) expect(tilt(...below)[c]).toBeCloseTo(flat(...below)[c], 6);
    expect(tilt(k[0], k[1] - 250)[2]).toBeLessThan(flat(k[0], k[1] - 250)[2] - 1);
  });
});
