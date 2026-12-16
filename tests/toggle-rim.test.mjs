import { describe, it, expect } from './lib/expect.mjs';
import { roundedRect, arcProfile } from '../src/scripts/day-night/toggle/rim.js';

describe('roundedRect perimeter sampler', () => {
  const rr = roundedRect(10, 20, 155, 125, 36);

  it('perimeter = straight sides + one full circle', () => {
    const expected = 2 * (155 - 72) + 2 * (125 - 72) + 2 * Math.PI * 36;
    expect(rr.P).toBeCloseTo(expected, 6);
  });

  it('starts at the top-left end of the top edge and runs clockwise on screen', () => {
    const p0 = rr.at(0), p1 = rr.at(10);
    expect(p0.y).toBeCloseTo(20);
    expect(p1.x).toBeGreaterThan(p0.x);
  });

  it('wraps around', () => {
    const a = rr.at(5), b = rr.at(5 + rr.P);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it('finds the point for a light angle (90 = top centre, 270 = bottom centre, 180 = left)', () => {
    const cx = 10 + 155 / 2, cy = 20 + 125 / 2;
    const top = rr.at(rr.sAtAngle(90));
    expect(top.x).toBeCloseTo(cx, 0);
    expect(top.y).toBeCloseTo(20, 0);
    const bottom = rr.at(rr.sAtAngle(270));
    expect(bottom.x).toBeCloseTo(cx, 0);
    expect(bottom.y).toBeCloseTo(145, 0);
    const left = rr.at(rr.sAtAngle(180));
    expect(left.x).toBeCloseTo(10, 0);
    expect(left.y).toBeCloseTo(cy, 0);
  });
});

describe('arcProfile (brightness along the strip; u = 0 is the head)', () => {
  it('is zero at both ends and symmetric at rest', () => {
    expect(arcProfile(0, 0)).toBeCloseTo(0, 1);
    expect(arcProfile(1, 0)).toBeCloseTo(0, 1);
    expect(arcProfile(0.3, 0)).toBeCloseTo(arcProfile(0.7, 0), 6);
  });

  it('moving: the peak shifts towards the head and the tail is dimmer', () => {
    const at = (b) => {
      let best = 0, bu = 0;
      for (let i = 0; i <= 100; i++) { const v = arcProfile(i / 100, b); if (v > best) { best = v; bu = i / 100; } }
      return bu;
    };
    expect(at(0)).toBeCloseTo(0.5, 1);
    expect(at(1)).toBeLessThan(0.4);
    expect(arcProfile(0.8, 1)).toBeLessThan(arcProfile(0.2, 1));
  });
});
