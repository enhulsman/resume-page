// Every light has a night set (openspec day-night, task 5.1): glass-material "Every light has both
// sets" (the day values held against a table recorded from `main` before this change) and "The hue
// ink in both looks" (HSL hue); `fallbackFor(card, 'night')` builds from the night set.
//
//   node --test tests/day-night-glass.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassCards, projectLights, phoneBand, hueInk, fallbackFor, lightSet, bandTune, shiftTune } from '../src/config/glass.ts';
import { GROUND } from '../src/config/looks.ts';
import { parseColor, contrast, luminance } from './lib/contrast.mjs';

// ---- the day, as `main` had it (150d04e, recorded on 16 December 2026 from src/config/glass.ts) ----
// ANNA's flame (drawn larger), Homelab's and Claude Sandbox's tunes and phone bands: recorded again on 29 December 2026, when their
// two lights became shapes of their projects' ideas (scripts/glass/shapes.js). Grounds, washes, distances,
// hues did not change (the sandbox's room and light are deeper by day, so that both show), nor did any other project's light.

const ANNA_TUNE = [{ scale: 1.9, dy: 10, set: { color: [242, 168, 112], sigma: 1, opacity: 0.75 } }, { set: { opacity: 0 } }, { scale: 1.78, stretch: [0.76, 1.13], lean: 0.15, dy: -16, set: { color: [214, 58, 34], color2: [255, 196, 96], g0: 150, g1: 300, sigma: 0.07 } }];
const HENK = { base: [223, 220, 216], tune: [{ scale: 0.95, set: { color: [128, 170, 226], color2: [48, 92, 172], g0: 130, g1: 260, sigma: 0.1 } }], wash: { color: [120, 156, 210], opacity: 0.18 }, distance: 0.8 };
const HOMELAB = { base: [231, 216, 207], tune: [{ dist: 0.45, set: { color: [255, 180, 104], sigma: 30 } }, { dist: 0.45, set: { color: [255, 180, 104], color2: [242, 92, 80], sigma: 6 } }], wash: { color: [236, 160, 132], opacity: 0.18 }, distance: 0.5 };
const SANDBOX = { base: [224, 222, 210], tune: [{ set: { color: [196, 214, 160], color2: [164, 192, 112], g0: 40, g1: 330, sigma: 0.35, opacity: 1 } }, { set: { color: [148, 190, 82], color2: [86, 140, 50], sigma: 0.07 } }], wash: { color: [150, 188, 110], opacity: 0.18 }, distance: 0.45 };
const DAY = {
  cards: {
    anna: { base: [230, 220, 208], tune: ANNA_TUNE, wash: { color: [236, 150, 96], opacity: 0.2 }, distance: 0.35 },
    henk: HENK, homelab: HOMELAB, sandbox: SANDBOX,
  },
  projects: {
    henk: HENK, homelab: HOMELAB, sandbox: SANDBOX,
    finance: { base: [223, 222, 211], tune: [{ scale: 2.6, dy: -30, set: { color: [150, 214, 164], sigma: 1 } }, { scale: 1.25, dy: -24, lean: 0.15, set: { color: [228, 244, 232], color2: [52, 150, 78], g0: 190, g1: 260, sigma: 0.08 } }], wash: { color: [120, 186, 138], opacity: 0.2 }, distance: 0.5 },
    bible: { base: [231, 221, 206], tune: [{ scale: 1.9, dy: 10, set: { color: [246, 200, 130], sigma: 1, opacity: 0.7 } }, { set: { opacity: 0 } }, { scale: 1.3, stretch: [0.9, 1.05], dy: -16, set: { color: [196, 104, 40], color2: [255, 214, 120], g0: 150, g1: 300, sigma: 0.08 } }], wash: { color: [240, 176, 100], opacity: 0.2 }, distance: 0.45 },
    pytaiga: { base: [223, 222, 213], tune: [{ scale: 0.95, set: { color: [132, 204, 190], color2: [36, 112, 112], g0: 130, g1: 260, sigma: 0.1 } }], wash: { color: [110, 180, 170], opacity: 0.2 }, distance: 0.6 },
    chat: { base: [225, 219, 215], tune: [{ scale: 2.2, set: { color: [206, 194, 230], sigma: 1, opacity: 0.6 } }, { scale: 1.1, dy: 10, set: { color: [210, 190, 244], color2: [96, 70, 160], g0: 140, g1: 290, sigma: 0.07, opacity: 1 } }], wash: { color: [176, 156, 214], opacity: 0.2 }, distance: 0.45 },
    // Vaste Grond's wheat, recorded on 30 December 2026, when it joined
    vastegrond: { base: [228, 222, 207], tune: [{ scale: 1.5, dy: -3, dist: 0.45, set: { color: [246, 226, 150], color2: [206, 176, 76], g0: 115, g1: 255, sigma: 0.05 } }, { ground: 150, dy: -55, set: { sx: 900, color: [160, 146, 84], color2: [222, 216, 192], g0: 222, g1: 292, sigma: 0.018 } }, { set: { opacity: 0 } }], wash: { color: [206, 190, 122], opacity: 0.2 }, distance: 0.5 },
    herdr: { base: [227, 219, 215], tune: [{ scale: 0.95, set: { color: [218, 188, 224], color2: [138, 92, 148], g0: 130, g1: 260, sigma: 0.1 } }], wash: { color: [200, 170, 206], opacity: 0.2 }, distance: 0.6 },
    site: { base: [230, 220, 208], tune: [{ scale: 1.9, dy: 10, set: { color: [242, 168, 112], sigma: 1, opacity: 0.75 } }, { set: { opacity: 0 } }, { scale: 1.2, dy: -10, set: { color: [214, 90, 50], color2: [255, 196, 96], g0: 150, g1: 300, sigma: 0.09 } }], wash: { color: [236, 150, 96], opacity: 0.2 }, distance: 0.5 },
  },
  bands: {
    henk: { dx: 74, dy: 22, k: 1.05 }, homelab: { dx: 0, dy: 0, k: 1, foot: 0.56 }, sandbox: { dx: 0, dy: 0, k: 1, foot: 0.46 },
    finance: { dx: 74, dy: 22, k: 1.05, tune: [{ scale: 2.6, dy: -30, set: { color: [150, 214, 164], sigma: 1 } }, { scale: 1.25, stretch: [1, 2.4], dy: -24, lean: 0.15, set: { color: [214, 240, 220], color2: [52, 150, 78], g0: 150, g1: 230, sigma: 0.08 } }] },
    bible: { dx: 50, dy: 86, k: 1.6 }, pytaiga: { dx: 74, dy: 22, k: 1.05 }, chat: { dx: 46, dy: 16, k: 1.6 }, herdr: { dx: 74, dy: 22, k: 1.05 }, vastegrond: { dx: 74, dy: 22, k: 1.05 }, site: { dx: 50, dy: 52, k: 1.7 },
  },
  hue: { anna: 'rgb(130 100 49)', henk: 'rgb(48 92 172)', homelab: 'rgb(181 69 60)', sandbox: 'rgb(71 116 41)' },
  fallback: {
    anna: 'radial-gradient(ellipse 52% 44% at 50% 58%, rgb(214 58 34 / 0.62) 0%, rgb(214 58 34 / 0) 100%), radial-gradient(ellipse 80% 75% at 50% 52%, rgb(236 150 96 / 0.5) 0%, rgb(236 150 96 / 0) 100%)',
    henk: 'radial-gradient(ellipse 52% 44% at 50% 58%, rgb(128 170 226 / 0.62) 0%, rgb(128 170 226 / 0) 100%), radial-gradient(ellipse 80% 75% at 50% 52%, rgb(120 156 210 / 0.5) 0%, rgb(120 156 210 / 0) 100%)',
    homelab: 'radial-gradient(ellipse 52% 44% at 50% 58%, rgb(255 180 104 / 0.62) 0%, rgb(255 180 104 / 0) 100%), radial-gradient(ellipse 80% 75% at 50% 52%, rgb(236 160 132 / 0.5) 0%, rgb(236 160 132 / 0) 100%)',
    sandbox: 'radial-gradient(ellipse 52% 44% at 50% 58%, rgb(148 190 82 / 0.62) 0%, rgb(148 190 82 / 0) 100%), radial-gradient(ellipse 80% 75% at 50% 52%, rgb(150 188 110 / 0.5) 0%, rgb(150 188 110 / 0) 100%)',
  },
};

const ELEVEN = ['anna', 'henk', 'homelab', 'sandbox', 'finance', 'bible', 'pytaiga', 'chat', 'herdr', 'vastegrond', 'site'];
/** The eleven lights by id: the hero's four, and every project's own. */
const lights = () => {
  const out = new Map(glassCards.map((c) => [c.id, c]));
  for (const [id, l] of Object.entries(projectLights)) if (!out.has(id)) out.set(id, l.card);
  return out;
};
const argmax = (c) => c.indexOf(Math.max(...c));
const dayOf = (c) => ({ base: c.base, tune: c.tune ?? null, wash: c.wash, distance: c.distance });

/** A colour's HSL hue in degrees. */
const hue = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const hueGap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };
const rgbOf = (s) => parseColor(s).slice(0, 3);

// ---------- glass-material "Every light has both sets" ----------

test('Every light has both sets: each of the eleven has a dark night ground of its own leaning to its wash, and a wash', () => {
  const all = lights();
  assert.deepEqual([...all.keys()].sort(), [...ELEVEN].sort());
  for (const id of ELEVEN) {
    const c = all.get(id);
    assert.ok(c.night, `${id}: a night set`);
    const { base, wash } = c.night;
    assert.equal(base.length, 3, `${id}: a night ground`);
    assert.ok(wash && wash.color.length === 3 && wash.opacity > 0 && wash.opacity < 1, `${id}: a night wash`);
    assert.ok(luminance(base) < 0.05, `${id}: night ground ${base} is dark (${luminance(base).toFixed(4)})`);
    assert.notDeepEqual(base, [0, 0, 0], `${id}: never pure black`);
    assert.equal(argmax(base), argmax(wash.color), `${id}: ground ${base} leans to its wash ${wash.color}`);
  }
  const grounds = new Set(ELEVEN.map((id) => all.get(id).night.base.join()));
  assert.ok(grounds.size >= 8, `${grounds.size} different night grounds`);
});

test('Every light has both sets: the hero\'s four start from the approved pictures', () => {
  const by = Object.fromEntries(glassCards.map((c) => [c.id, c]));
  assert.deepEqual(by.anna.night.base, [38, 28, 23]);
  assert.deepEqual(by.henk.night.base, [26, 30, 40]);
  assert.deepEqual(by.homelab.night.base, [38, 26, 30]);
  assert.deepEqual(by.sandbox.night.base, [28, 34, 25]);
  // the mock's tunes (night.mjs): ANNA's halo deeper and fainter, the moss's halo deeper (Homelab's plum ground went with its sunset)
  assert.deepEqual(lightSet(by.anna, 'night').tune[0].set.color, [222, 104, 44]);
  assert.equal(lightSet(by.anna, 'night').tune[0].set.opacity, 0.5);
  assert.deepEqual(lightSet(by.sandbox, 'night').tune[0].set.color, [112, 150, 70]);
  assert.equal(lightSet(by.sandbox, 'night').tune[0].set.opacity, 0.45);
  assert.deepEqual(lightSet(by.henk, 'night').tune, by.henk.tune, 'Henk keeps the day\'s tune');
  const { sigma, ...lamps } = lightSet(by.homelab, 'night').tune[1].set, { sigma: daySigma, ...day } = by.homelab.tune[1].set;
  assert.deepEqual(lamps, day, 'Homelab\'s lamps keep the day\'s colours');
  assert.ok(sigma > daySigma && lightSet(by.homelab, 'night').tune[0].set.opacity > 0.6, 'softer, in a stronger glow');
});

test('Every light has both sets: the day values are main\'s, unchanged', () => {
  for (const c of glassCards) assert.deepEqual(JSON.parse(JSON.stringify(dayOf(c))), DAY.cards[c.id], `hero ${c.id}`);
  assert.deepEqual(glassCards.map((c) => c.distance), [0.35, 0.8, 0.5, 0.45]);
  assert.deepEqual(glassCards[0].base, [230, 220, 208]);
  for (const [id, l] of Object.entries(projectLights)) assert.deepEqual(JSON.parse(JSON.stringify(dayOf(l.card))), DAY.projects[id], `project ${id}`);
  for (const id of Object.keys(projectLights)) {
    const { night, ...day } = phoneBand(id);
    assert.deepEqual(JSON.parse(JSON.stringify(day)), DAY.bands[id], `band ${id}`);
  }
  // lightSet by day is the card's own values
  for (const c of lights().values()) assert.deepEqual(lightSet(c, 'day'), { base: c.base, tune: c.tune, wash: c.wash, distance: c.distance }, c.id);
});

test('Every light has both sets: every phone band with a day tune has a night tune', () => {
  let n = 0;
  for (const id of Object.keys(projectLights)) {
    const b = phoneBand(id);
    if (!b.tune) continue;
    n++;
    assert.ok(Array.isArray(b.night?.tune), `${id}: the band's night tune`);
    assert.equal(b.night.tune.length, b.tune.length, `${id}: the same layers`);
  }
  assert.ok(n >= 1, 'Finance Bot\'s band has a tune of its own');
});

test('lightSet by night: the night ground and wash, the night tune or the day\'s, the night distance or the day\'s', () => {
  for (const c of lights().values()) {
    const n = lightSet(c, 'night');
    assert.deepEqual(n.base, c.night.base, c.id);
    assert.deepEqual(n.wash, c.night.wash, c.id);
    assert.deepEqual(n.tune, c.night.tune ?? c.tune, c.id);
    assert.equal(n.distance, c.night.distance ?? c.distance, c.id);
  }
});

test('The phone band: by day the tune main drew; by night the night layers set lower, their colour gradient moved with them', () => {
  // main's ProjectGlassCard: every layer moved by the band's (dx, dy) and scaled by k, from the band's own layers or the card's
  const mainShift = (dx, dy, k, tune) => tune.map((t) => (t ? { ...t, dx: (t.dx ?? 0) + dx, dy: (t.dy ?? 0) + dy, scale: (t.scale ?? 1) * k } : t));
  // a shape's band is fitted to the band's foot instead
  const footed = (tune, foot) => (foot ? tune.map((t) => ({ ...t, foot })) : tune);
  for (const [id, l] of Object.entries(projectLights)) {
    const b = DAY.bands[id];
    assert.deepEqual(bandTune(l.card, id, 'day'), footed(mainShift(b.dx, b.dy, b.k, b.tune ?? DAY.projects[id].tune), b.foot), `${id}: the band by day`);
    assert.deepEqual(shiftTune(l.card.tune, 28), mainShift(28, 0, 1, DAY.projects[id].tune), `${id}: the light's half by day`);
    const night = bandTune(l.card, id, 'night');
    const from = phoneBand(id).night?.tune ?? lightSet(l.card, 'night').tune;
    assert.equal(night.length, from.length, `${id}: the night layers`);
    night.forEach((t, j) => {
      if (!t) return;
      const by = t.dy - (from[j].dy ?? 0) - b.dy;
      assert.ok(by >= 0, `${id} layer ${j}: never higher than by day (${by})`);
      if (from[j].set?.g0 != null) assert.equal(t.set.g0 - from[j].set.g0, by, `${id} layer ${j}: its gradient moves with it`);
    });
  }
});

// ---------- fallbackFor by look ----------

test('fallbackFor: by day (and with no look) as before; by night built from the night set', () => {
  for (const c of glassCards) {
    assert.equal(fallbackFor(c), DAY.fallback[c.id], `${c.id}: no look`);
    assert.equal(fallbackFor(c, 'day'), DAY.fallback[c.id], `${c.id}: day`);
  }
  for (const c of lights().values()) {
    const night = fallbackFor(c, 'night');
    const n = lightSet(c, 'night');
    const layer = n.tune.findLast((t) => t?.set?.color2) ?? n.tune.find((t) => t?.set?.color);
    assert.match(night, /radial-gradient/, c.id);
    assert.ok(night.includes(`rgb(${n.wash.color.join(' ')} / 0.5)`), `${c.id}: the night wash in ${night}`);
    assert.ok(night.includes(`rgb(${layer.set.color.join(' ')} / 0.62)`), `${c.id}: the night light's colour in ${night}`);
    assert.ok(!night.includes(`rgb(${c.wash.color.join(' ')} / 0.5)`), `${c.id}: not the day wash`);
    for (const g of night.match(/radial-gradient\((?:[^()]|\([^()]*\))*\)/g)) assert.match(g, /\/ 0\)\s*100%\)$/, `${c.id}: soft, ${g}`);
  }
});

// ---------- glass-material "The hue ink in both looks" ----------

test('The hue ink in both looks: by day and with no look as before, at 4.5:1 on the day ground', () => {
  for (const c of glassCards) {
    assert.equal(hueInk(c), DAY.hue[c.id], `${c.id}: no look`);
    assert.equal(hueInk(c, 'day'), DAY.hue[c.id], `${c.id}: day`);
    assert.ok(contrast(rgbOf(hueInk(c, 'day')), GROUND.day) >= 4.5, c.id);
  }
});

test('The hue ink in both looks: by night the same hue, at 4.5:1 on the night ground, no lighter than that needs', () => {
  const expected = { anna: 'rgb(255 196 96)', henk: 'rgb(98 131 192)', homelab: 'rgb(242 92 80)', sandbox: 'rgb(93 145 58)' };
  for (const c of glassCards) {
    const ink = hueInk(c, 'night');
    assert.equal(ink, expected[c.id], `${c.id}: design decision 5's value`);
    const rgb = rgbOf(ink);
    const from = c.tune.findLast((t) => t?.set?.color2).set.color2;
    assert.ok(contrast(rgb, GROUND.night) >= 4.5, `${c.id}: ${contrast(rgb, GROUND.night).toFixed(2)}:1 on the night ground`);
    assert.ok(hueGap(rgb, from) <= 3, `${c.id}: hue ${hue(rgb).toFixed(1)} against its source's ${hue(from).toFixed(1)}`);
    // no lighter than needed: one step (k - 0.01) darker falls under 4.5:1, unless the source already passes
    if (contrast(from, GROUND.night) >= 4.5) assert.deepEqual(rgb, from, `${c.id}: the source passes as it is`);
    else {
      const k = Math.round(((rgb[0] - from[0]) / (255 - from[0])) * 100) / 100;
      const darker = from.map((v) => Math.round(v + (255 - v) * (k - 0.01)));
      assert.ok(contrast(darker, GROUND.night) < 4.5, `${c.id}: one step darker (${darker}) would pass too`);
    }
  }
});
