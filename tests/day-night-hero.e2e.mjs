// The name by night in a real browser (openspec day-night, task 7.1): stone-homepage "Stone-grey,
// not white", "Lit from below, more than by day", "Still, with reduced motion", "Lamps off", "The
// stone under the cards", "Never white" (the requirement "By night the name is stone-grey and lit
// by the lamps"). The night pass of "The name reads at 4.5:1 at every moment" and the day's reduced
// motion are in tests/glass-hero.e2e.mjs; the model's night gain in tests/glass-hero.test.mjs.
// Needs a running site:
//   BASE=http://127.0.0.1:4322 node --test tests/day-night-hero.e2e.mjs
//
// One context per situation on `/`, reused across widths and looks: loaded by day, measured,
// switched to night in the same page (tests/lib/look.mjs `turn`); a test that needs night from the
// first paint stores it first (`withLook`). The light is held with `?t=` (no arrival, the rest at
// that moment) or `?at=` (the arrival held at that share of its 5 s); every wait is on state
// (__glassReady, __hero, frames), never a fixed sleep.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { noGL, frames, cardLayers, near } from './lib/glass-page.mjs';
import { withLook, turn } from './lib/look.mjs';
import { parseColor, contrast } from './lib/contrast.mjs';
import { glassCards } from '../src/config/glass.ts';
import { PERIOD } from '../src/scripts/glass/model.js';
import { T, amountAt, loopAmounts, spillA, spillK, spillPlace } from '../src/scripts/glass/arrival-model.js';

const BASE = process.env.BASE || 'http://localhost:4321';
const HERO = '[data-glass-moment="hero"]';
const GREY = [201, 194, 182]; // --name-ink by night
const NIGHT = parseColor('#1D1B19').slice(0, 3);
const DESK = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };
const STILL_T = 2.4;

const pw = useBrowser({ args: SWIFTSHADER });

// ---- shared pages: one context per situation, closed after the file ----

const shared = new Map();
const opened = [];
/** `/${q}` in its own context, made once per key and then reused. */
async function pageFor(key, q, { reducedMotion = 'no-preference', look, init = [], javaScriptEnabled = true, colorScheme } = {}) {
  if (shared.has(key)) return shared.get(key);
  const context = await pw.browser.newContext({ viewport: DESK, reducedMotion, javaScriptEnabled, ...(colorScheme ? { colorScheme } : {}) });
  if (look) await withLook(context, look);
  for (const s of init) await context.addInitScript(s);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const r = { context, page, errors, js: javaScriptEnabled, go: (to) => load(r, to) };
  await load(r, q);
  shared.set(key, r);
  opened.push(r);
  return r;
}
async function load({ page, js }, q) {
  await page.goto(`${BASE}/${q}`, { waitUntil: 'load' });
  await addStyle(page, 'astro-dev-toolbar{display:none!important}');
  if (js) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__glassReady === true && window.__hero?.ready === true);
    await frames(page, 3);
  }
}
/**
 * Add a stylesheet to the page and return a function that takes it out again. Through evaluate, not
 * addStyleTag: that waits for the style's load event, which never fires without JavaScript.
 */
async function addStyle(page, css) {
  const id = await page.evaluate((css) => {
    const el = document.createElement('style');
    el.id = `t-${Math.random().toString(36).slice(2)}`;
    el.textContent = css;
    document.head.append(el);
    return el.id;
  }, css);
  return () => page.evaluate((id) => document.getElementById(id)?.remove(), id);
}
after(async () => {
  for (const { context } of opened) await context.close().catch(() => {});
  const errors = opened.flatMap((o) => o.errors);
  assert.deepEqual(errors, [], 'no error on any page');
});

/** Set the viewport and let the name's light follow the new layout. */
async function size(page, viewport) {
  const now = page.viewportSize();
  if (now.width === viewport.width && now.height === viewport.height) return;
  await page.setViewportSize(viewport);
  await frames(page, 4);
}

/** The name's box and the hero cards' boxes, in viewport px. */
const boxes = (page) => page.evaluate((hero) => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height, right: b.right, bottom: b.bottom }; };
  return {
    name: r(document.querySelector('#hero-name')),
    row: r(document.querySelector(`${hero} .cards`)),
    cards: [...document.querySelectorAll(`${hero} .glass-card`)].map(r),
  };
}, HERO);

/** The name's box as an RGB pixel array (device px = CSS px here). */
async function nameShot(page, inset = 0) {
  const b = await page.locator('#hero-name').boundingBox();
  const clip = { x: b.x + inset, y: Math.max(0, b.y + inset), width: b.width - 2 * inset, height: Math.min(b.height - 2 * inset, page.viewportSize().height - b.y) };
  const png = await page.screenshot({ clip });
  const { w, h, px } = await page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height); const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    return { w: img.width, h: img.height, px: [...x.getImageData(0, 0, img.width, img.height).data] };
  }, png.toString('base64'));
  return { w, h, px, png, clip };
}

const BLOCKS = '#hero-name { background: var(--name-ink) !important; color: var(--name-ink) !important; } #hero-name::after { -webkit-background-clip: border-box !important; background-clip: border-box !important; }';
/** Every distinct colour of the name's box with its ink and its light painted as solid blocks. */
async function blockColours(page, js = true) {
  const drop = await addStyle(page, BLOCKS);
  // without JavaScript no frame callback runs; the screenshot waits for a fresh frame itself
  if (js) await frames(page, 2);
  const { px } = await nameShot(page, 2);
  await drop();
  const out = new Map();
  for (let i = 0; i < px.length; i += 4) out.set((px[i] << 16) | (px[i + 1] << 8) | px[i + 2], [px[i], px[i + 1], px[i + 2]]);
  return [...out.values()];
}
const white = (p) => p.every((v) => v >= 238);
const lowest = (cols) => Math.min(...cols.map((p) => contrast(p, NIGHT)));

// ---------- "Stone-grey, not white" ----------

test('Stone-grey, not white: by night the name is rgb(201, 194, 182), the page ink rgb(238, 234, 227), at 1440 and 390', { timeout: 180000 }, async () => {
  const { page } = await pageFor('held', '?t=2.4');
  const read = () => page.evaluate(() => ({ name: getComputedStyle(document.querySelector('#hero-name')).color, ink: getComputedStyle(document.querySelector('.hero')).color }));
  await turn(page, 'day');
  for (const vp of [DESK, PHONE]) {
    await size(page, vp);
    await turn(page, 'day');
    assert.deepEqual(await read(), { name: 'rgb(17, 17, 16)', ink: 'rgb(17, 17, 16)' }, `${vp.width} by day: the name in the ink, as before`);
    await turn(page, 'night');
    assert.deepEqual(await read(), { name: 'rgb(201, 194, 182)', ink: 'rgb(238, 234, 227)' }, `${vp.width} by night`);
  }
});

// ---------- "Lit from below, more than by day" ----------

test('Lit from below, more than by day: one layer per card, each at least 1.25 times its day strength; warm low above ANNA, plain grey at the top', { timeout: 180000 }, async (t) => {
  const { page } = await pageFor('held', '?t=2.4');
  await size(page, DESK);
  await turn(page, 'day');
  await frames(page, 2);
  const day = cardLayers(await page.evaluate(() => ({ layers: window.__hero.layers })));
  await turn(page, 'night');
  await frames(page, 2);
  const night = cardLayers(await page.evaluate(() => ({ layers: window.__hero.layers })));
  const b = await boxes(page);
  for (const [look, layers] of [['day', day], ['night', night]]) {
    assert.deepEqual(layers.map((l) => l.i), [0, 1, 2, 3], `${look}: one layer per card`);
    layers.forEach((l) => {
      const c = b.cards[l.i];
      assert.ok(near(l.x, c.left + c.width / 2 - b.name.left, 1), `${look}: card ${l.i}'s layer at its centre`);
      assert.ok(l.y > b.name.height / 2, `${look}: card ${l.i}'s layer below the middle of the name`);
    });
  }
  night.forEach((l, i) => assert.ok(l.a >= 1.25 * day[i].a, `card ${i}: night ${l.a.toFixed(3)} vs day ${day[i].a.toFixed(3)}`));
  t.diagnostic(`strengths day ${day.map((l) => l.a.toFixed(3)).join(' ')}, night ${night.map((l) => l.a.toFixed(3)).join(' ')}`);

  // the name's own pixels: where the text covers them fully (equal to the flat grey with the light
  // taken off), warmer low above ANNA, unchanged at the top
  const lit = await nameShot(page);
  const drop = await addStyle(page, '#hero-name::after { display: none !important; }');
  await frames(page, 2);
  const flat = await nameShot(page);
  await drop();
  await frames(page, 2);
  const anna = b.cards[0];
  const x0 = Math.max(0, Math.ceil(anna.left - lit.clip.x)), x1 = Math.min(lit.w, Math.floor(anna.right - lit.clip.x));
  let low = 0, nLow = 0, topWorst = 0, nTop = 0, flatRB = 0, nFlat = 0;
  for (let y = 0; y < lit.h; y++) for (let x = 0; x < lit.w; x++) {
    const i = (y * lit.w + x) * 4;
    const covered = [0, 1, 2].every((j) => Math.abs(flat.px[i + j] - GREY[j]) <= 1);
    if (!covered) continue;
    if (y < lit.h / 10) { nTop++; topWorst = Math.max(topWorst, ...[0, 1, 2].map((j) => Math.abs(lit.px[i + j] - GREY[j]))); }
    if (y >= (lit.h * 2) / 3 && x >= x0 && x < x1) { nLow++; low += lit.px[i] - lit.px[i + 2]; flatRB += flat.px[i] - flat.px[i + 2]; nFlat++; }
  }
  assert.ok(nLow > 500 && nTop > 500, `enough of the name measured (${nLow} low, ${nTop} top)`);
  const warm = low / nLow;
  t.diagnostic(`lower third above ANNA: mean red minus blue ${warm.toFixed(1)} (flat ${(flatRB / nFlat).toFixed(1)}); top tenth off the grey by at most ${topWorst}`);
  assert.ok(warm >= 19 + 10, `the name low above ANNA is warmer than the grey: ${warm.toFixed(1)}`);
  assert.ok(topWorst <= 6, `the top tenth stays the grey (${topWorst} levels off)`);
});

// ---------- "Still, with reduced motion" ----------

/** Read the first frame with all four cards and independently count writes to the heading style. */
function observeStillHero() {
  const parsed = new MutationObserver(() => {
    const name = document.querySelector('#hero-name');
    if (name && window.__spillWrites === undefined) {
      window.__spillWrites = 0;
      // The heading's style attribute is used only for --spill.
      new MutationObserver((records) => { window.__spillWrites += records.length; })
        .observe(name, { attributes: true, attributeFilter: ['style'] });
    }
    const cards = [...document.querySelectorAll('[data-glass-moment="hero"] .glass-card')];
    if (cards.length !== 4) return;
    parsed.disconnect();
    requestAnimationFrame(() => {
      const shown = (el) => { for (let e = el; e; e = e.parentElement) if (+getComputedStyle(e).opacity < 1) return false; return true; };
      window.__firstCards = cards.map(shown);
    });
  });
  parsed.observe(document, { childList: true, subtree: true });
}

const stillAmounts = glassCards.map((c) => amountAt(loopAmounts(c, 'night').map((v) => +v.toFixed(2)), STILL_T));

async function assertStillLight(page) {
  const width = page.viewportSize().width;
  const r = await page.$eval('#hero-name', (name) => {
    const after = getComputedStyle(name, '::after');
    const { layers, lt } = window.__hero;
    return { display: after.display, bg: after.backgroundImage, layers, lt };
  });
  assert.notEqual(r.display, 'none', `${width}: the name's ::after is displayed`);
  assert.match(r.bg, /radial-gradient/, `${width}: and paints the light`);
  assert.equal(r.lt, STILL_T, `${width}: the light uses the still moment`);
  const b = await boxes(page);
  const expected = b.cards.map((c, i) => {
    const p = spillPlace(c, b.row, b.name, width, width <= 760);
    return { i, x: p.x, a: spillA(spillK(T, stillAmounts[i]), p.seen, p.gain, 'night') };
  }).filter((l) => l.a >= 0.002);
  assert.deepEqual(r.layers.map((l) => [l.kind, l.i]), expected.map((l) => ['card', l.i]), `${width}: the layers are the cards lighting the name`);
  r.layers.forEach((l, i) => {
    assert.ok(near(l.a, expected[i].a, 1e-6), `${width}: card ${l.i} has its still strength (${l.a} vs ${expected[i].a})`);
    assert.ok(near(l.x, expected[i].x, 1), `${width}: card ${l.i}'s layer is at its live centre`);
  });
  return r.layers;
}

test('Still, with reduced motion: by night the name keeps a still light, one layer per card in view, painted once; the mouse adds none', { timeout: 180000 }, async () => {
  const { page, go } = await pageFor('still-night', '', { reducedMotion: 'reduce', look: 'night', init: [observeStillHero] });
  const writes = () => page.evaluate(() => ({ observed: window.__spillWrites, driver: window.__hero.paints }));
  for (const vp of [DESK, PHONE]) {
    if (vp === PHONE) {
      await page.setViewportSize(vp);
      await go(''); // run the first-frame probe on a fresh phone navigation in the same context
    }
    assert.deepEqual(await page.evaluate(() => window.__firstCards), [true, true, true, true], `${vp.width}: the cards are in from the first frame`);
    await assertStillLight(page);
    const b = await boxes(page);
    // a first shot settles the raster: Chromium may draw one column of the first a level off (seen at
    // 1440 under SwiftShader, the page's own light unchanged), so the two compared come after it
    const spill = () => page.evaluate(() => document.querySelector('#hero-name').style.getPropertyValue('--spill'));
    await nameShot(page);
    const a = await nameShot(page), sa = await spill(), pa = await writes();
    assert.ok(Number.isInteger(pa.observed) && pa.observed > 0, `${vp.width}: the observer saw the initial style write`);
    assert.ok(Number.isInteger(pa.driver) && pa.driver > 0, `${vp.width}: the driver's paint hook is present`);
    await frames(page, 30);
    const c = await nameShot(page), sc = await spill(), pc = await writes();
    assert.deepEqual(pc, pa, `${vp.width}: the light was not written again in 30 frames`);
    const diffs = [];
    for (let i = 0; i < a.px.length; i += 4) if (a.px[i] !== c.px[i] || a.px[i + 1] !== c.px[i + 1] || a.px[i + 2] !== c.px[i + 2]) diffs.push(`${(i / 4) % a.w},${Math.floor(i / 4 / a.w)}:${a.px.slice(i, i + 3)}>${c.px.slice(i, i + 3)}`);
    const off = `${diffs.length} px, ${diffs.slice(0, 12).join(' ')}`;
    assert.ok(a.png.equals(c.png), `${vp.width}: two captures 30 frames apart are identical (${off} channel values differ; the light ${sa === sc ? 'unchanged' : `changed:\n${sa}\n${sc}`})`);
    const nb = b.name;
    await page.mouse.move(nb.left + nb.width / 2, nb.top + nb.height * 0.7, { steps: 4 });
    await frames(page, 20);
    const layers = await page.evaluate(() => window.__hero.layers);
    assert.ok(!layers.some((l) => l.kind === 'mouse'), `${vp.width}: the mouse adds no layer`);
    await page.mouse.move(0, vp.height - 1);
  }
  // the phone's row swiped: painted again where the cards are now
  const before = (await assertStillLight(page)).find((l) => l.i === 1);
  assert.ok(before, 'Henk is partly in view before the swipe');
  const { observed } = await writes();
  const moved = await page.$eval(`${HERO} .cards`, (row) => {
    const from = row.scrollLeft;
    row.style.scrollSnapType = 'none';
    row.scrollLeft = row.children[1].offsetLeft - row.firstElementChild.offsetLeft;
    return row.scrollLeft - from;
  });
  assert.ok(moved > 0, 'the phone row moved');
  await page.waitForFunction((n) => window.__spillWrites > n, observed);
  const after = (await assertStillLight(page)).find((l) => l.i === 1);
  assert.ok(after.a > before.a, 'Henk lights more strongly when his card moves into view');
  assert.ok(near(after.x, before.x - moved, 1), 'Henk’s light moves left by the amount the row scrolled');

  // Keep the pointer over the name through motion and look changes on the open phone page.
  const { name } = await boxes(page);
  await page.mouse.move(name.left + name.width / 2, name.top + name.height * 0.7);
  const waitForMouse = () => page.waitForFunction(() => window.__hero.layers.some((l) => l.kind === 'mouse'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await waitForMouse();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction((t) => window.__hero.lt === t && window.__hero.layers.every((l) => l.kind === 'card'), STILL_T);
  await assertStillLight(page);
  await turn(page, 'day');
  await page.waitForFunction(() => {
    const name = document.querySelector('#hero-name');
    return window.__hero.layers.length === 0 && getComputedStyle(name, '::after').display === 'none'
      && !name.style.getPropertyValue('--spill');
  });
  await turn(page, 'night');
  await page.waitForFunction(() => window.__hero.layers.some((l) => l.kind === 'card'));
  await assertStillLight(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await waitForMouse();
  await page.emulateMedia({ reducedMotion: 'reduce' }); // leave the shared browser idle
  await page.waitForFunction(() => window.__hero.layers.every((l) => l.kind === 'card'));
});

// ---------- "Lamps off" ----------

test('Lamps off: without WebGL by night, and without JavaScript on a dark device, the name is one flat stone-grey', { timeout: 180000 }, async () => {
  const cases = [
    await pageFor('nogl-night', '', { look: 'night', init: [noGL] }),
    await pageFor('nojs-dark', '', { javaScriptEnabled: false, colorScheme: 'dark' }),
  ];
  for (const [k, { page, js }] of cases.entries()) {
    const where = k ? 'no JavaScript' : 'no WebGL';
    const colour = await page.$eval('#hero-name', (name) => getComputedStyle(name).color);
    assert.equal(colour, 'rgb(201, 194, 182)', `${where}: the heading's computed colour before the probe`);
    const after_ = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('#hero-name'), '::after'); return { display: s.display, bg: s.backgroundImage }; });
    assert.ok(after_.display === 'none' || after_.bg === 'none', `${where}: the ::after paints nothing (${JSON.stringify(after_)})`);
    const cols = await blockColours(page, js);
    assert.deepEqual(cols, [GREY], `${where}: every pixel of the name's blocks is the grey`);
  }
});

// ---------- "The stone under the cards" ----------

const DAY_SHADOW = 'rgba(70, 50, 30, 0.06) 0px 1px 1px 0px, rgba(70, 50, 30, 0.35) 0px 14px 28px -18px';
test('The stone under the cards: by night at 1440 each card throws a shadow in its spill; at 390 none; by day today\'s shadow at both widths', { timeout: 180000 }, async () => {
  const { page } = await pageFor('held', '?t=2.4');
  const shadows = () => page.$$eval(`${HERO} .glass-card`, (cs) => cs.map((c) => getComputedStyle(c).boxShadow));
  const spill = (c) => new RegExp(`rgba\\(${c.spill.join(', ')}, 0\\.5\\) 0px 26px 46px -22px`);
  for (const vp of [DESK, PHONE]) {
    await size(page, vp);
    await turn(page, 'day');
    (await shadows()).forEach((s, i) => assert.equal(s, DAY_SHADOW, `${vp.width} by day, card ${i}`));
    await turn(page, 'night');
    const night = await shadows();
    glassCards.forEach((c, i) => {
      if (vp === DESK) assert.match(night[i], spill(c), `1440 by night, ${c.id}: ${night[i]}`);
      else assert.doesNotMatch(night[i], new RegExp(`rgba\\(${c.spill.join(', ')}`), `390 by night, ${c.id}: ${night[i]}`);
    });
  }
  await size(page, DESK);
});

// ---------- "Never white" ----------

test('Never white: by night no pixel of the name is white, at the spill\'s peak and at rest across the loop, at 1440 and 390', { timeout: 600000 }, async (t) => {
  const seen = [];
  // the peak: the arrival held at 0.6 of its 5 s (3 s, inside the hold)
  const { page, go } = await pageFor('arrival-night', '?at=0.6', { look: 'night' });
  assert.equal(await page.evaluate(() => window.__hero.t), 3);
  for (const vp of [DESK, PHONE]) {
    await size(page, vp);
    await page.waitForFunction(() => window.__hero.spill.every((k) => k === 1) && window.__hero.layers.some((l) => l.kind === 'card'));
    seen.push({ where: `peak ${vp.width}`, cols: await blockColours(page) });
  }
  // At rest: spread samples around the loop and include each card's strongest night layer.
  const rows = await page.$$eval(`${HERO} .cards > li`, (lis) => lis.map((li) => li.dataset.amountNight.split(' ').map(Number)));
  const peaks = rows.map((r) => +((PERIOD * r.indexOf(Math.max(...r))) / r.length).toFixed(2));
  const moments = [...new Set([0, PERIOD / 4, PERIOD / 2, 3 * PERIOD / 4, ...peaks])].sort((a, b) => a - b);
  for (const m of moments) {
    await size(page, DESK);
    await go(`?t=${m}`);
    for (const vp of [DESK, PHONE]) {
      await size(page, vp);
      await page.waitForFunction((t) => window.__hero.lt === t
        && window.__hero.layers.some((l) => l.kind === 'card')
        && window.__hero.layers.every((l) => l.kind !== 'mouse'), m);
      seen.push({ where: `rest t=${m} ${vp.width}`, cols: await blockColours(page) });
    }
  }
  await size(page, DESK);
  t.diagnostic(`lowest contrast on #1D1B19: ${seen.map((s) => `${s.where} ${lowest(s.cols).toFixed(2)}`).join('; ')}`);
  t.diagnostic(`brightest pixel: ${seen.map((s) => `${s.where} ${Math.max(...s.cols.map((p) => Math.min(...p)))}`).join('; ')}`);
  for (const s of seen) {
    assert.ok(s.cols.length > 20, `${s.where}: the light shows in the probe (${s.cols.length} colours)`);
    assert.ok(lowest(s.cols) >= 4.5, `${s.where}: contrast ${lowest(s.cols).toFixed(2)}:1 against #1D1B19`);
    const w = s.cols.find(white);
    assert.equal(w, undefined, `${s.where}: a white pixel rgb(${w})`);
  }
});
