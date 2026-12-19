import { describe, it, expect } from './lib/expect.mjs';
import { RIM, mixParams, drawRimField, rimWindow, fbar, windowMargin, barEnds, FAR } from '../src/scripts/day-night/toggle/rimfield.js';
import { PAGE } from '../src/scripts/day-night/toggle/page.js';
import { packVec4, rimUniforms, pageUniforms, RIM_FRAG, PAGE_FRAG, Q_DEFINES, scissorOf } from '../src/scripts/day-night/toggle/glfield.js';

// Performance pass: the rim and page fields move from per-pixel JavaScript to fragment shaders. The shaders are
// proved equal to the CPU fields in the browser (study/gl_twin.py); these tests pin what is handed to them.
const box = { x: 69, y: 68.5, w: 150, h: 128, r: 36 };

describe('packVec4', () => {
  it('puts value i at slot i of a vec4 array and names it', () => {
    const names = ['a', 'b', 'c', 'd', 'e'];
    const { data, defines } = packVec4(names, { a: 1, b: 2, c: 3, d: 4, e: 5 }, 'uX', 'X_');
    expect(Array.from(data)).toEqual([1, 2, 3, 4, 5, 0, 0, 0]);
    expect(defines).toContain('#define X_a uX[0].x');
    expect(defines).toContain('#define X_d uX[0].w');
    expect(defines).toContain('#define X_e uX[1].x');
  });
});

describe('rimWindow', () => {
  // thirteenth pass: the margin is where every layer is under half a level (windowMargin), not a fixed 45 CSS px
  it('spans the knob plus windowMargin / 2 CSS px in device px, clamped to the canvas', () => {
    const q = mixParams('night', 'night', 0, 0), m = windowMargin(q) / 2;
    expect(rimWindow(box, 2, 830, 544, q)).toEqual({
      i0: Math.max(0, Math.floor((box.x - m) * 2)), i1: Math.min(830, Math.ceil((box.x + box.w + m) * 2)),
      j0: Math.max(0, Math.floor((box.y - m) * 2)), j1: Math.min(544, Math.ceil((box.y + box.h + m) * 2)),
    });
    expect(rimWindow({ ...box, x: 10 }, 3, 1245, 816, q).i0).toBe(0);
  });
  it('is where drawRimField writes (nothing outside it)', () => {
    let img = null;
    const ctx = { createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: (i) => { img = i; } };
    const W = 420, H = 290, dpr = 1;
    const b = { x: 150, y: 80, w: 135, h: 135 };
    const q = mixParams('night', 'night', 0, 0);
    drawRimField(ctx, W, H, dpr, b, 36, 100, q, 0, 0);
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

describe('scissorOf', () => {
  it('turns the window (rows from the top) into a GL scissor box (rows from the bottom)', () => {
    expect(scissorOf({ i0: 48, i1: 528, j0: 47, j1: 483 }, 544)).toEqual([48, 61, 480, 436]);
    expect(scissorOf({ i0: 0, i1: 10, j0: 0, j1: 544 }, 544)).toEqual([0, 0, 10, 544]);
  });
});

describe('rimUniforms', () => {
  const q = mixParams('day', 'night', 0.4, 0, 0.3);
  const W = 1245, H = 816, dpr = 3;
  const U = rimUniforms(q, box, 36, 123.4, 0.7, 0.55, dpr, W, H);
  it('packs every fitted parameter, colours included, at its slot', () => {
    RIM.names.forEach((n, i) => expect(U.uQ[i]).toBeCloseTo(q[n], 3));
    for (const c of ['C4', 'C3', 'Cs', 'Cg', 'C5', 'Cb', 'Ck']) expect(RIM.names).toContain(c + 'r');
  });
  it('carries the box, light, speed, flash, perimeter, outline mean, pixel ratio, height and window', () => {
    expect(Array.from(U.uBox)).toEqual([box.x, box.y, box.w, box.h]);
    expect(U.uM[0]).toBe(36); expect(U.uM[1]).toBeCloseTo(123.4, 3); expect(U.uM[2]).toBeCloseTo(0.7, 6); expect(U.uM[3]).toBeCloseTo(0.55, 6);
    const P2 = 2 * (2 * (box.w - 72) + 2 * (box.h - 72) + 2 * Math.PI * 36);
    expect(U.uN[0]).toBeCloseTo(P2, 3);
    expect(U.uN[1]).toBeCloseTo(fbar(q, P2), 6);
    expect(U.uN[2]).toBe(dpr); expect(U.uN[3]).toBe(H);
    const w = rimWindow(box, dpr, W, H, q);
    expect(Array.from(U.uWin)).toEqual([w.i0, w.i1, w.j0, w.j1]);
  });
  it('carries the bar\'s span and end points (thirteenth pass: round caps)', () => {
    const e = barEnds(q, box, 36, 123.4, 0.7);
    expect(Array.from(U.uE)).toEqual([e.A.x, e.A.y, e.B.x, e.B.y].map(Math.fround));
    expect(Array.from(U.uS.slice(0, 2))).toEqual([e.uA, e.uB].map(Math.fround));
  });
  it('carries the glow\'s end points (round two: the half-lit span)', () => {
    const e = barEnds(q, box, 36, 123.4, 0.7);
    expect(Array.from(U.uG)).toEqual([e.glow.A.x, e.glow.A.y, e.glow.B.x, e.glow.B.y].map(Math.fround));
    expect(RIM_FRAG).toContain('uniform vec4 uG;');
  });
  it('carries the part of the glow split and its window (round two)', () => {
    for (const [part, code] of [['all', 0], ['near', 1], ['far', 2]]) {
      const V = rimUniforms(q, box, 36, 123.4, 0.7, 0.2, 2, 830, 544, undefined, part);
      expect(Array.from(V.uP)).toEqual([code, FAR.dn, FAR.db, q.gH].map(Math.fround)); // gH: glow whitening
      const w = rimWindow(box, 2, 830, 544, q, part);
      expect(Array.from(V.uWin)).toEqual([w.i0, w.i1, w.j0, w.j1]);
    }
    expect(RIM_FRAG).toContain('uniform vec4 uP;');
  });
  it('the shader names only parameters that exist', () => {
    const used = new Set([...RIM_FRAG.matchAll(/\bQ_(\w+)/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(40);
    for (const n of used) expect(RIM.names).toContain(n);
    for (const n of used) expect(Q_DEFINES).toContain(`#define Q_${n} `);
  });
});

describe('pageUniforms', () => {
  const ps = { src: 'day', dst: 'night', k: 0.3, desat: 0.6, kx: 860, ky: 530, ang: 120 };
  const U = pageUniforms(ps, 4, 135);
  it('packs both themes in the same layout', () => {
    for (const [key, th] of [['uA', 'day'], ['uB', 'night']]) {
      const T = PAGE[th], v = Array.from(U[key]);
      expect(v.slice(0, 4)).toEqual([...T.c0, PAGE.restAngle[th]].map(Math.fround));
      expect(v.slice(4, 8)).toEqual([...T.gx, PAGE.knobCentre[th][0]].map(Math.fround));
      expect(v.slice(8, 12)).toEqual([...T.gy, PAGE.knobCentre[th][1]].map(Math.fround));
      for (const [g, o] of [[0, 12], [1, 20]]) {
        const G = T.glows[g];
        expect(v.slice(o, o + 8)).toEqual([G.ox, G.oy, G.sx, G.sy, G.pw, ...G.col].map(Math.fround));
      }
      expect(v.slice(28, 32)).toEqual([T.glows[0].am ?? 0, 0, 0, 0].map(Math.fround)); // round two: the glow's angular fall
    }
  });
  it('carries the knob, light angle, mix and grid', () => {
    expect(Array.from(U.uS)).toEqual([860, 530, 120, 0.3].map(Math.fround));
    expect(Array.from(U.uT)).toEqual([0.6, 4, 135, 0].map(Math.fround));
  });
  it('the page shader reads both themes', () => {
    expect(PAGE_FRAG).toContain('uA[8]');
    expect(PAGE_FRAG).toContain('uB[8]');
  });
});
