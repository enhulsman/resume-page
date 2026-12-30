// Two of the hero's lights as shapes of their projects' ideas (src/scripts/glass/shapes.js): Homelab's four
// unequal lamps joined by thin bridges, and Claude Sandbox's light, which presses its walls and never passes them.
//
//   node --test tests/glass-shapes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassCards, lightSet, bandTune, shiftTune } from '../src/config/glass.ts';
import { cardState, evalParam, fieldAt, pixelAt, shapeCoverage, PERIOD, REF } from '../src/scripts/glass/model.js';
import { packLayers, STRIDE, needs } from '../src/scripts/glass/shader.js';
import { LEAN } from '../src/scripts/glass/pointer.js';
import { STILL_T } from '../src/scripts/glass/shapes.js';
import { contrast } from './lib/contrast.mjs';

const by = Object.fromEntries(glassCards.filter((c) => c.light >= 5).map((c) => [c.id, c]));
const LOOKS = ['day', 'night'];
/** A card's light at t in a look, on a pane `h` study px tall. */
const at = (id, t, { look = 'day', h, tune } = {}) => {
  const s = lightSet(by[id], look);
  return cardState(by[id].light, t, s.base, tune ?? s.tune, s.distance, s.wash, h);
};
const moments = (n) => Array.from({ length: n }, (_, k) => (PERIOD * k) / n);
/** The card's own layers, without its wash. */
const own = (s) => s.layers.slice(1);
/** Card heights in study px: a very short window's, a laptop's, 1440 x 900's and a phone's. */
const HEIGHTS = [170, 215, 260, 324, 340];

// ---------- the loop ----------

test('keys: a slow curve through its moments, level between equal ones, never past them, seamless', () => {
  const p = { keys: [[1, 0], [3, 10], [5, 10], [8, -4]] };
  for (const [t, v] of p.keys) assert.ok(Math.abs(evalParam(p, t) - v) < 1e-9, `at ${t}`);
  for (let t = 3; t <= 5; t += 0.1) assert.ok(Math.abs(evalParam(p, t) - 10) < 1e-9, `level at ${t}`);
  for (const t of moments(500)) {
    const v = evalParam(p, t);
    assert.ok(v >= -4 - 1e-9 && v <= 10 + 1e-9, `within its keys at ${t}: ${v}`);
    assert.ok(Math.abs(v - evalParam(p, t + PERIOD)) < 1e-9, 'loops');
    // its speed never jumps, the seam included
    const e = 1e-4, before = (v - evalParam(p, t - e)) / e, after = (evalParam(p, t + e) - v) / e;
    assert.ok(Math.abs(before - after) < 0.02, `speed at ${t}: ${before} then ${after}`);
  }
});

test('every loop is seamless: the light and its speed are the same at its end as at its start', () => {
  const e = 1e-3;
  for (const id of Object.keys(by)) for (const look of LOOKS) {
    const f = (t) => { const s = at(id, t, { look }); return [40, 90, 148, 200, 256].flatMap((x) => [70, 120, 170, 220, 250].flatMap((y) => fieldAt(s, x, y, false))); };
    const start = f(0), end = f(PERIOD), next = f(e), last = f(PERIOD - e);
    start.forEach((v, k) => {
      assert.ok(Math.abs(v - end[k]) < 1e-6, `${id} ${look}: value ${v} and ${end[k]}`);
      const out = (next[k] - v) / e, into = (end[k] - last[k]) / e;
      assert.ok(Math.abs(out - into) < 1, `${id} ${look}: speed ${into} and ${out} levels/s`);
    });
  }
});

test('slow: no light changes faster than half its range in a tenth of a second', () => {
  for (const id of Object.keys(by)) for (const t of moments(100)) {
    const a = at(id, t), b = at(id, t + 0.1);
    for (const [x, y] of [[60, 200], [148, 160], [148, 230], [230, 200]]) {
      const d = Math.max(...fieldAt(a, x, y).map((v, j) => Math.abs(v - fieldAt(b, x, y)[j])));
      assert.ok(d < 64, `${id} at ${t.toFixed(1)} (${x}, ${y}): ${d.toFixed(0)} levels`);
    }
  }
});

// ---------- the frame shown first ----------

test('the still frame (reduced motion, and about when the cards arrive) shows each idea', () => {
  assert.equal(STILL_T, 2.4);
  assert.equal(pieces(at('homelab', STILL_T).layers[2], 0.3), 1, 'Homelab: joined');
  assert.ok(pressed(STILL_T) > 0, 'Claude Sandbox: against a wall');
});

// ---------- Homelab ----------

/** In how many pieces a light lies: its coverage over a half, on a 4 px grid wider than the card. */
function pieces(L, over = 0.5) {
  const W = 110, H = 90, on = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) on[j * W + i] = shapeCoverage(L, i * 4 - 72, j * 4) > over ? 1 : 0;
  let n = 0;
  for (let k = 0; k < on.length; k++) {
    if (on[k] !== 1) continue;
    n++;
    const todo = [k]; on[k] = 2;
    while (todo.length) {
      const q = todo.pop(), i = q % W;
      for (const m of [i > 0 ? q - 1 : -1, i < W - 1 ? q + 1 : -1, q - W, q + W]) if (on[m] === 1) { on[m] = 2; todo.push(m); }
    }
  }
  return n;
}

test('Homelab: four lights, each clearly another size', () => {
  for (const t of moments(20)) for (const L of own(at('homelab', t))) {
    const r = [L.r1, L.r2, L.r3, L.r4].sort((a, b) => b - a);
    assert.ok(r[3] > 0, 'four');
    for (let k = 1; k < 4; k++) assert.ok(r[k - 1] / r[k] >= 1.15, `t ${t}: ${r.map(Math.round)}`);
  }
});

/** The way from one light to the next: each bridge's middle, and how wide the light is across it. */
function bridges(L) {
  const at = (n) => [L.cx + L['x' + n], L.cy + L['y' + n], L['r' + n]];
  return (L.ring ? [[1, 2], [2, 3], [3, 4], [4, 1]] : [[1, 2], [2, 3], [3, 4]]).map(([m, n]) => {
    const [ax, ay, ar] = at(m), [bx, by, br] = at(n), d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
    const s = (ar + (d - br)) / 2, x = ax + ux * s, y = ay + uy * s;
    let wide = 0;
    for (let k = -40; k <= 40; k++) wide += shapeCoverage(L, x - uy * k, y + ux * k) > 0.5 ? 1 : 0;
    return { m, n, gap: d - ar - br, mid: shapeCoverage(L, x, y), wide };
  });
}
const PLACES = [['hero', {}], ['short hero', { h: 215 }], ['band', { tune: bandTune(by.homelab, 'homelab', 'day'), h: 248 }]];

test('Homelab: four lights that never touch, each joined to the next by a thin bridge, at every moment', () => {
  for (const [name, o] of PLACES) for (const t of moments(50)) {
    const L = own(at('homelab', t, o))[1], least = Math.min(L.r1, L.r2, L.r3, L.r4);
    assert.equal(pieces(L, 0.3), 1, `${name}, t ${t}: one network`);
    assert.equal(pieces({ ...L, link: 0 }, 0.3), 4, `${name}, t ${t}: four lights without the bridges`);
    for (const b of bridges(L)) {
      assert.ok(b.mid > 0.5, `${name}, t ${t}: bridge ${b.m}-${b.n} shows (${b.mid.toFixed(2)})`);
      if (name === 'hero') assert.ok(b.wide <= least, `${name}, t ${t}: bridge ${b.m}-${b.n} is thin (${b.wide} px, the smallest light ${Math.round(2 * least)})`);
    }
  }
});

test('Homelab: the bridges live: each gap opens and closes over the loop', () => {
  const all = moments(50).map((t) => bridges(own(at('homelab', t))[1]).map((b) => b.gap));
  for (let k = 0; k < 4; k++) { const g = all.map((v) => v[k]); assert.ok(Math.min(...g) >= 12 && Math.max(...g) - Math.min(...g) >= 5, `bridge ${k + 1}: ${Math.min(...g).toFixed(0)} to ${Math.max(...g).toFixed(0)} px`); }
});

test('Homelab: every light whole inside the card, between the title and the foot', () => {
  for (const t of moments(50)) {
    const L = own(at('homelab', t))[1];
    for (const n of [1, 2, 3, 4]) {
      const x = L.cx + L['x' + n], y = L.cy + L['y' + n], r = L['r' + n];
      assert.ok(x - r > 12 && x + r < REF.w - 12 && y - r > 60 && y + r < 290, `t ${t}, light ${n}: ${[x, y, r].map(Math.round)}`);
    }
  }
});

test('Homelab: on a phone the four stand round, in the free glass under the text', () => {
  // the band is 300 px tall on a card about 358 px wide, and the text leaves its last 116 px free
  const h = (300 * REF.w) / 358, free = h - (116 * REF.w) / 358;
  for (const look of LOOKS) for (const t of moments(50)) {
    const L = own(at('homelab', t, { look, h, tune: bandTune(by.homelab, 'homelab', look) }))[1];
    assert.equal(L.flat, 1, 'round'); assert.equal(pieces(L, 0.3), 1, `t ${t}`); assert.equal(L.ring, 0, 'a chain, not a ring');
    for (const n of [1, 2, 3, 4]) {
      const x = L.cx + L['x' + n], y = L.cy + L['y' + n], r = L['r' + n];
      assert.ok(y - r >= free && y + r <= h - 8 && x - r > 10 && x + r < REF.w - 10, `${look} t ${t}, light ${n}: ${[x, y, r].map(Math.round)}, free from ${Math.round(free)}`);
    }
  }
});

// ---------- Claude Sandbox ----------

/** How far the free light would reach past its nearest wall: over 0 it is pressed. */
function pressed(t) { const b = own(at('sandbox', t))[1]; return Math.max(b.wl - (b.cx - b.sx), b.cx + b.sx - b.wr); }

test('Claude Sandbox: no light beyond the walls, in any of its panes, nor with the pointer pulling', () => {
  const day = lightSet(by.sandbox, 'day').tune, night = lightSet(by.sandbox, 'night').tune;
  const push = (tune, x, y) => tune.map((T) => ({ ...T, push: [x, y] }));
  const cases = [
    ['hero', 'day', day], ['hero', 'night', night],
    ['pulled right', 'day', push(day, LEAN.x, LEAN.y)], ['pulled left', 'night', push(night, -LEAN.x, -LEAN.y)],
    ['half', 'day', shiftTune(day, 28)], ['band', 'day', bandTune(by.sandbox, 'sandbox', 'day')], ['band', 'night', bandTune(by.sandbox, 'sandbox', 'night')],
  ];
  for (const [name, look, tune] of cases) for (const t of moments(50)) {
    const s = at('sandbox', t, { look, tune });
    for (const L of own(s)) {
      assert.ok(L.wl < L.wr && L.ws > 0, `${name}: walls`);
      for (let y = 20; y < 360; y += 20) for (const x of [L.wl - 3 * L.ws, L.wl - 40, L.wr + 3 * L.ws, L.wr + 40]) {
        assert.ok(shapeCoverage(L, x, y) < 0.005, `${name} ${look} t ${t}: light at ${x}, ${y}`);
      }
    }
  }
  // the walls hold still: the pointer moves the light, not them
  assert.equal(own(at('sandbox', 1, { tune: push(day, 52, 0) }))[1].wl, own(at('sandbox', 1))[1].wl);
});

test('Claude Sandbox: the room shows in both looks: its walls stand out from the card, and its light from the room', () => {
  const far = (a, b) => Math.hypot(...a.map((v, j) => v - b[j]));
  for (const look of LOOKS) for (const t of moments(20)) {
    const s = at('sandbox', t, { look }), [room, light] = own(s);
    const y = 200, x = light.cx > 148 ? 60 : 236; // the room's empty side
    const out = fieldAt(s, x < 148 ? room.wl - 20 : room.wr + 20, y, false), inside = fieldAt(s, x, y, false), lit = fieldAt(s, light.cx, light.cy - 30, false);
    assert.ok(far(inside, out) >= 34, `${look}, t ${t}: room and card ${far(inside, out).toFixed(0)} apart`);
    assert.ok(far(lit, room.color) >= 40, `${look}, t ${t}: light and room ${far(lit, room.color).toFixed(0)} apart`);
  }
});

test('Claude Sandbox: the light gives at a wall: taller, narrower and flatter than when it is free', () => {
  const all = moments(100).map((t) => ({ t, p: pressed(t), b: own(at('sandbox', t))[1] }));
  const hard = all.reduce((a, b) => (b.p > a.p ? b : a)), free = all.reduce((a, b) => (b.p < a.p ? b : a));
  assert.ok(hard.p > 0 && free.p < -8, `pressed ${hard.p.toFixed(0)}, free ${free.p.toFixed(0)}`);
  assert.ok(hard.b.sy > 1.15 * free.b.sy, `taller: ${hard.b.sy} vs ${free.b.sy}`);
  assert.ok(hard.b.sx < 0.92 * free.b.sx, `narrower: ${hard.b.sx} vs ${free.b.sx}`);
  assert.ok(hard.b.pn > free.b.pn + 0.4, 'flatter');
  // squeezed, not cut off: the wall takes at most a sixth of its width
  assert.ok(hard.p < hard.b.sx / 3, `${hard.p.toFixed(1)} px past the wall of ${(2 * hard.b.sx).toFixed(0)}`);
});

test('Claude Sandbox: it visits both walls, one visit longer and harder than the other', () => {
  const visits = { left: [], right: [] };
  for (const t of moments(200)) {
    const b = own(at('sandbox', t))[1];
    if (b.wl - (b.cx - b.sx) > 0) visits.left.push(b); else if (b.cx + b.sx - b.wr > 0) visits.right.push(b);
  }
  const [a, b] = [visits.left.length, visits.right.length].sort((x, y) => x - y);
  assert.ok(a >= 6, 'both walls are met');
  assert.ok(b >= 1.4 * a, `the stays differ: ${a} and ${b} of 200 moments`);
  const cy = (v) => v.reduce((s, x) => s + x.cy, 0) / v.length;
  assert.ok(Math.abs(cy(visits.left) - cy(visits.right)) > 6, 'and it meets them at another height');
});

// ---------- the words over the glass ----------

const INK = { day: '#111110', night: '#EEEAE3' };
test('title, index and readout hold 4.5:1 over the light at every moment, on every height, in both looks', () => {
  for (const id of Object.keys(by)) for (const look of LOOKS) for (const h of HEIGHTS) {
    let worst = 99, where;
    for (const t of moments(20)) {
      const s = at(id, t, { look, h });
      s.quiet = { y0: h * 0.79, y1: h * 0.88, keep: 0.3 };
      const look1 = (x, y) => { const c = contrast(pixelAt(s, x, y), INK[look]); if (c < worst) { worst = c; where = `t ${t} at ${x}, ${y.toFixed(0)}`; } };
      for (let x = 21.5; x < 276; x += 5) {
        for (const y of [0.065 * h, 0.065 * h + 11, 0.065 * h + 22]) look1(x, y);
        for (const y of [h - 0.065 * h - 16, h - 0.065 * h - 8, h - 0.065 * h]) look1(x, y);
      }
    }
    assert.ok(worst >= 4.5, `${id} ${look}, ${h} tall: ${worst.toFixed(2)}:1, ${where}`);
  }
});

// ---------- the melted layer and the walls, for the shader ----------

test('pool: one light alone is a disc; two near each other are joined by a neck; far apart they are two', () => {
  const L = { kind: 'pool', cx: 100, cy: 150, flat: 1, melt: 14, sigma: 2, x1: 0, y1: 0, r1: 30 };
  assert.ok(shapeCoverage(L, 100, 150) > 0.99);
  assert.ok(Math.abs(shapeCoverage(L, 130, 150) - 0.5) < 1e-6 && Math.abs(shapeCoverage(L, 100, 120) - 0.5) < 1e-6, 'its edge at its radius');
  const near = { ...L, x2: 72, y2: 0, r2: 30 }, far = { ...L, x2: 160, y2: 0, r2: 30 };
  assert.ok(shapeCoverage(near, 136, 150) > 0.5, 'a neck across the gap');
  assert.ok(shapeCoverage(far, 180, 150) < 0.01, 'nothing between');
  // flat: 2 halves its height
  assert.ok(Math.abs(shapeCoverage({ ...L, flat: 2 }, 100, 135) - 0.5) < 1e-6);
});

test('the new layer and the walls pack where the shader reads them', () => {
  const four = (v) => [...v].map((x) => +x.toFixed(4));
  const a = packLayers([{ kind: 'pool', cx: 1, cy: 2, flat: 3, melt: 4, sigma: 5, color: [6, 7, 8], color2: [9, 10, 11], g0: 12, g1: 13, opacity: 0.5,
    x1: 21, y1: 22, r1: 23, x2: 24, y2: 25, r2: 26, x3: 27, y3: 28, r3: 29, x4: 30, y4: 31, r4: 32 }]);
  const v = (k) => four(a.slice(k * 4, k * 4 + 4));
  assert.equal(STRIDE, 8);
  assert.deepEqual([v(0), v(1), v(2), v(3)], [[3, 1, 2, 21], [22, 5, 23, 3], [24, 25, 26, 27], [28, 0.5, 12, 13]]);
  assert.deepEqual([v(4), v(5), v(6)], [[6, 7, 8, 1], [9, 10, 11, 4], [29, 30, 31, 32]]);
  const j = packLayers([{ kind: 'pool', cx: 0, cy: 0, flat: 1, melt: 9, sigma: 1, color: [0, 0, 0], x1: 0, y1: 0, r1: 5, link: 6, ring: 1 }]);
  assert.deepEqual([j[30], j[31], a[30], a[31]], [6, 1, 0, 0], 'the bridges, off unless asked for');
  // fewer than four: the rest have no radius
  const b = packLayers([{ kind: 'pool', cx: 0, cy: 0, flat: 1, melt: 9, sigma: 1, color: [0, 0, 0], x1: 0, y1: 0, r1: 5 }]);
  assert.deepEqual([b[10], b[24], b[27]], [0, 0, 0]);
  const e = packLayers([{ kind: 'ellipse', cx: 1, cy: 1, sx: 9, sy: 9, sigma: 1, color: [0, 0, 0], wl: 40, wr: 256, ws: 7 }, { kind: 'ellipse', cx: 1, cy: 1, sx: 9, sy: 9, sigma: 1, color: [0, 0, 0] }]);
  assert.deepEqual(four(e.slice(8, 11)), [40, 256, 7]);
  assert.equal(e[STRIDE * 4 + 10], 0, 'no walls: no softness, which switches them off');
});

test('a shape keeps its composition: moved, scaled and fitted to a short pane as one', () => {
  for (const id of Object.keys(by)) {
    const tune = by[id].tune, big = shiftTune(tune, 20, 10, 1.3);
    const [ax, ay] = [148, 200];
    for (const t of [0, 2.4, 6]) {
      const a = own(at(id, t)), b = own(at(id, t, { tune: big })), c = own(at(id, t, { h: 162 }));
      a.forEach((L, j) => {
        for (const [x, y] of [[90, 150], [148, 200], [200, 240]]) {
          const cov = shapeCoverage(L, x, y);
          if (L.kind !== 'pool') assert.ok(Math.abs(shapeCoverage(b[j], ax + (x - ax) * 1.3 + 20, ay + (y - ay) * 1.3 + 10) - cov) < 0.02, `${id} layer ${j} scaled`);
          assert.ok(Math.abs(shapeCoverage(c[j], x, y / 2) - cov) < 1e-6, `${id} layer ${j} fitted to half the height`);
        }
      });
    }
  }
  assert.equal(REF.w, 296);
});

// ---------- a card pays only for its own shape ----------

test('Each card is drawn by a program that holds only its own shapes: ANNA and Henk never pay for the pool or the walls', () => {
  const need = (id) => new Set(moments(20).map((t) => { const c = glassCards.find((g) => g.id === id); return needs(cardState(c.light, t, c.base, c.tune, c.distance, c.wash).layers); }));
  assert.deepEqual([...need('anna')], [4]);
  assert.deepEqual([...need('henk')], [4]);
  assert.deepEqual([...need('homelab')], [2]);
  assert.deepEqual([...need('sandbox')], [1]);
});
