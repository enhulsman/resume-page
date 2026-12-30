// The lights by night in a real browser (openspec day-night, task 5.2): glass-material "Both sets in
// the page", "Lamps by night", "The hue ink in the page", "Night at load", "The look changes while
// the loop is held", "Panes off screen", "Printing", "WebGL unavailable, by night"; day-night "No
// JavaScript, dark device" (the cards and the hue ink; the body and the glows are in
// tests/day-night-tokens.e2e.mjs). "Never more than two" checks the context count on a round trip
// down both pages at both viewport sizes.
// Needs a running site:
//   BASE=http://127.0.0.1:4321 node --test tests/day-night-glass.e2e.mjs
//
// One context per route and situation, reused across widths and looks: loaded by day, measured,
// usually switched to night in the same page (tests/lib/look.mjs `turn`). "Panes off screen" clicks
// the real footer switch and waits for it to come to rest. A test that needs night from the first
// paint stores it first (`withLook`). Light-sensitive reads can hold the light with `?t=` or
// `__glass.at(t)`. Every wait is on state (__glassReady, __glass.look, toggle readiness, frames).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { atFooter, clickSwitch, load as loadFooterPage, READY_MS } from './lib/day-night-footer.mjs';
import { CARDS, noGL, frames, shots, arrived } from './lib/glass-page.mjs';
import { withLook, turn } from './lib/look.mjs';
import { countContexts } from './lib/webgl-contexts.mjs';
import { parseColor, contrast } from './lib/contrast.mjs';
import { glassCards, projectLights, hueInk, lightSet } from '../src/config/glass.ts';
import { cardState, pixelAt } from '../src/scripts/glass/model.js';

const BASE = process.env.BASE || 'http://localhost:4321';
const PANES = '[data-glass="ribbed"]';
const PC = '[data-glass-moment="project-cards"] .pc';

const pw = useBrowser({ args: SWIFTSHADER });

// ---- shared pages: one context per route and situation, closed after the file ----

const shared = new Map();
const opened = [];
/**
 * The page at `path` in its own context (made once per key, then reused): `look` stored before the
 * first paint when given, `init` scripts before any page script, `ready` waits for __glassReady.
 */
async function pageFor(key, path, { width = 1440, height = 900, reducedMotion = 'no-preference', look, init = [], ready = true, javaScriptEnabled = true, colorScheme } = {}) {
  if (shared.has(key)) return shared.get(key);
  const context = await pw.browser.newContext({ viewport: { width, height }, reducedMotion, javaScriptEnabled, ...(colorScheme ? { colorScheme } : {}) });
  if (look) await withLook(context, look);
  for (const s of init) await context.addInitScript(s);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
  if (javaScriptEnabled) {
    await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
    await page.evaluate(() => document.fonts.ready);
    if (ready) await page.waitForFunction(() => window.__glassReady === true);
  }
  const r = { context, page, errors };
  shared.set(key, r);
  opened.push(r);
  return r;
}
after(async () => {
  for (const { context } of opened) await context.close().catch(() => {});
  const errors = opened.flatMap((o) => o.errors);
  assert.deepEqual(errors, [], 'no error on any page');
});

async function size(page, w, h = w <= 400 ? 844 : 900) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page, 3);
}
/** The panes draw from the look's set: wait until panes.js reports it. */
const glassLook = (page, look) => page.waitForFunction((l) => window.__glass?.look === l, look);
const rgb = (s) => { const c = parseColor(s); return c && c.slice(0, 3).map(Math.round); };

/**
 * In the page: every ribbed pane, in page order, with whether it shows at this width, whether it
 * holds a lamp (a layer of its light drawn; the /projects text halves hold only the faint wash), its
 * night ground, and whether it is a hero card.
 */
const paneList = () => [...document.querySelectorAll('[data-glass="ribbed"]')].map((el, i) => {
  const cs = getComputedStyle(el);
  const night = JSON.parse(el.dataset.night);
  return {
    i,
    shown: cs.display !== 'none' && !!el.offsetParent && el.getBoundingClientRect().width > 0,
    lamp: (night.tune ?? []).some((t) => t?.set?.opacity !== 0),
    ground: night.base,
    hero: !!el.closest('[data-glass-moment="hero"]'),
    mini: el.classList.contains('mini'),
    where: el.closest('[data-project]')?.dataset.project ?? el.closest('[data-glass-moment]')?.dataset.glassMoment,
    cls: el.className,
  };
});

/** In the page: one pixel of each listed pane's canvas, `fx`/`fy` of the way in from its top left. */
const cornerOf = ([is, fx, fy]) => {
  const ps = [...document.querySelectorAll('[data-glass="ribbed"]')];
  return is.map((i) => {
    const cv = ps[i].querySelector('canvas');
    const d = cv.getContext('2d').getImageData(Math.round(cv.width * fx), Math.round(cv.height * fy), 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  });
};
const heroIndexes = async (page) => (await page.evaluate(paneList)).filter((p) => p.hero).map((p) => p.i);

// ---------- glass-material "Never more than two" ----------

/** Before page scripts: record the WebGL source of the frame copied into each pane. */
function trackPaneSources(selector) {
  const sources = window.__paneSources = new Map();
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
    draw.call(this, source, ...args);
    if (this.canvas.closest(selector)) sources.set(this.canvas, window.__glContexts.get(source));
  };
}

for (const path of ['/', '/projects']) {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    test(`Never more than two: ${path} at ${width}x${height}, down and back in half-viewport steps`, async () => {
      const context = await pw.newContext({ viewport: { width, height } });
      await context.addInitScript(countContexts);
      await context.addInitScript(trackPaneSources, PANES);
      const { page, errors } = await loadFooterPage(context, path, { query: '' });
      await page.waitForFunction(() => window.__glassReady === true);
      const { step, bottom } = await page.evaluate(() => ({
        step: innerHeight / 2,
        bottom: document.scrollingElement.scrollHeight - innerHeight,
      }));
      assert.ok(bottom > 0, 'the page scrolls');

      async function sample(top, direction) {
        await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
        await frames(page, 2); // let the scroll check mount or release the footer renderer
        await page.waitForFunction((atBottom) => window.__toggle?.ready === true || (!atBottom && !window.__toggle),
          top === bottom, { timeout: READY_MS });
        const { y, live, paneContexts, livePaneContexts } = await page.evaluate(() => {
          const sources = [...new Set(window.__paneSources.values())];
          return {
            y: scrollY,
            live: window.__glLive(),
            paneContexts: sources.length,
            livePaneContexts: sources.filter((ctx) => ctx && !ctx.isContextLost()).length,
          };
        });
        const where = `${direction} at scrollY ${top}`;
        assert.equal(y, top, `${where}: reached the scroll step`);
        assert.ok(live <= 2, `${where}: ${live} live WebGL contexts`);
        assert.equal(paneContexts, 1, `${where}: one context supplies the pane frames`);
        assert.equal(livePaneContexts, 1, `${where}: the panes' context is still live`);
        return live;
      }

      for (let top = 0; top < bottom; top += step) await sample(top, 'down');
      await sample(bottom, 'down');
      for (let top = bottom - step; top > 0; top -= step) await sample(top, 'up');
      assert.equal(await sample(0, 'up'), 1, 'one live context back at the top');
      assert.deepEqual(errors, []);
    });
  }
}

// ---------- the model and the shader draw the same light ----------

/** In the page: each shown pane of the hero's two shapes, its set in the look, and a grid of its canvas pixels. */
const drawnGrid = (look) => [...document.querySelectorAll('[data-glass="ribbed"]')].filter((el) => +el.dataset.light >= 5 && el.offsetParent && el.getBoundingClientRect().width > 0).map((el) => {
  const cv = el.querySelector('canvas'), box = el.getBoundingClientRect(), read = (v) => (v ? JSON.parse(v) : undefined);
  const day = { base: read(el.dataset.base), tune: read(el.dataset.tune), wash: read(el.dataset.wash), distance: +el.dataset.distance };
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, px = [];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 16; j++) {
    const x = Math.round((cv.width * i) / 24), y = Math.round((cv.height * j) / 16), o = 4 * (y * cv.width + x);
    px.push([x, y, d[o], d[o + 1], d[o + 2]]);
  }
  return { light: +el.dataset.light, set: look === 'night' ? { ...day, ...read(el.dataset.night) } : day, quiet: el.dataset.quiet !== 'off', w: cv.width, ratio: box.height / box.width, px };
});

for (const [path, width] of [['/', 1440], ['/projects', 1440], ['/projects', 390]]) {
  test(`The hero's shapes on ${path} at ${width}: what WebGL draws is what the model computes, by day and by night`, async () => {
    const { page } = await pageFor(`agree-${path}`, `${path}?t=2.4`);
    await size(page, width);
    for (const look of ['day', 'night']) {
      await turn(page, look);
      await glassLook(page, look);
      for (const t of [0, 2.4, 7.4]) {
        await page.evaluate((t) => window.__glass.at(t), t);
        await frames(page, 2);
        const panes = await page.evaluate(drawnGrid, look);
        assert.ok(new Set(panes.map((p) => p.light)).size >= 2, `${panes.length} panes`);
        for (const p of panes) {
          const k = 296 / p.w, h = 296 * p.ratio, c = p.set;
          const state = cardState(p.light, t, c.base, c.tune, c.distance, c.wash, h);
          state.quiet = p.quiet ? { y0: h * 0.79, y1: h * 0.88, keep: 0.3 } : null;
          const off = p.px.map(([x, y, ...rgb]) => { const m = pixelAt(state, (x + 0.5) * k, (y + 0.5) * k); return Math.max(...rgb.map((v, j) => Math.abs(v - m[j]))); }).sort((a, b) => a - b);
          const mid = off[off.length >> 1], high = off[Math.floor(off.length * 0.95)];
          assert.ok(mid <= 2 && high <= 10, `light ${p.light}, ${look}, t=${t}: off by ${mid.toFixed(1)} in the middle, ${high.toFixed(1)} at the 95th percentile`);
        }
      }
    }
  });
}

// ---------- glass-material "Both sets in the page" ----------

/** In the page: every pane's day attributes, its night set and its four custom properties; every .pc's pair; every inline --base or --fallback. */
const setsInPage = () => ({
  panes: [...document.querySelectorAll('[data-glass="ribbed"]')].map((el) => {
    let night = null;
    try { night = JSON.parse(el.dataset.night); } catch { /* reported as null */ }
    return {
      where: el.closest('[data-project]')?.dataset.project ?? el.closest('[data-glass-moment]')?.dataset.glassMoment,
      looks: el.hasAttribute('data-looks'),
      base: el.dataset.base, wash: el.dataset.wash, distance: el.dataset.distance, night,
      props: ['--base-day', '--base-night', '--fallback-day', '--fallback-night'].map((p) => el.style.getPropertyValue(p).trim()),
    };
  }),
  pcs: [...document.querySelectorAll('.pc')].map((el) => ({ id: el.dataset.project, looks: el.hasAttribute('data-looks'), props: ['--base-day', '--base-night'].map((p) => el.style.getPropertyValue(p).trim()) })),
  inline: [...document.querySelectorAll('[style]')].filter((el) => /(^|;)\s*--(base|fallback)\s*:/.test(el.getAttribute('style'))).map((el) => `${el.tagName}.${el.className}: ${el.getAttribute('style').slice(0, 80)}`),
});

test('Both sets in the page: every pane on the homepage and /projects carries the day attributes, data-night and both pairs; every .pc both grounds; no inline --base or --fallback', async () => {
  const home = await pageFor('home', '/?t=2.4');
  const projects = await pageFor('projects', '/projects?t=2.4', { reducedMotion: 'reduce' });
  for (const [name, page] of [['/', home.page], ['/projects', projects.page]]) {
    const s = await page.evaluate(setsInPage);
    assert.ok(s.panes.length >= 4, `${name}: ${s.panes.length} panes`);
    for (const [i, p] of s.panes.entries()) {
      const at = `${name} pane ${i} (${p.where})`;
      assert.ok(p.base && p.wash && p.distance, `${at}: data-base, data-wash and data-distance`);
      assert.ok(p.looks, `${at}: data-looks`);
      assert.ok(p.night && Array.isArray(p.night.base) && p.night.wash && typeof p.night.distance === 'number', `${at}: data-night with base, wash and distance (${JSON.stringify(p.night)})`);
      p.props.forEach((v, k) => assert.ok(v, `${at}: ${['--base-day', '--base-night', '--fallback-day', '--fallback-night'][k]}`));
    }
    assert.deepEqual(s.inline, [], `${name}: no inline --base or --fallback`);
    if (name === '/') {
      // the hero's four as config has them, by day and by night
      const hero = s.panes.filter((p) => p.where === 'hero');
      assert.equal(hero.length, 4);
      hero.forEach((p, i) => {
        const c = glassCards[i];
        assert.equal(p.base, JSON.stringify(c.base), `${c.id}: data-base as before`);
        assert.equal(p.wash, JSON.stringify(c.wash), `${c.id}: data-wash as before`);
        assert.equal(+p.distance, c.distance, `${c.id}: data-distance as before`);
        assert.deepEqual(p.night, JSON.parse(JSON.stringify(lightSet(c, 'night'))), `${c.id}: data-night is its night set`);
        assert.equal(p.props[0].replace(/\s+/g, ' '), `rgb(${c.base.join(' ')})`);
        assert.equal(p.props[1].replace(/\s+/g, ' '), `rgb(${c.night.base.join(' ')})`);
      });
    } else {
      assert.ok(s.pcs.length >= 8, `${s.pcs.length} cards`);
      for (const pc of s.pcs) {
        const card = projectLights[pc.id].card;
        assert.ok(pc.looks, `${pc.id}: data-looks`);
        assert.deepEqual(pc.props.map((v) => v.replace(/\s+/g, ' ')), [`rgb(${card.base.join(' ')})`, `rgb(${card.night.base.join(' ')})`], `${pc.id}: both grounds`);
      }
    }
  }
});

// ---------- glass-material "Lamps by night" ----------

/**
 * In the page, by night: the light drawn at 20 moments of the loop; per lamp pane that shows, the
 * brightest pixel's rise over its night ground (the largest over channels and moments; `low`, the
 * smallest of those per-moment rises; `still`, the rise at the still moment, t = 2.4), whether it sits
 * in a card (not the terminal's reflections), and the brightest channel of its top-left corner pixel
 * at any moment.
 */
const lampsAcrossTheLoop = () => {
  const ps = [...document.querySelectorAll('[data-glass="ribbed"]')];
  const info = ps.map((el, i) => {
    const night = JSON.parse(el.dataset.night);
    const cs = getComputedStyle(el);
    const card = !el.closest('[data-glass-moment="terminal"]'); // the terminal's reflections are not cards
    return { i, el, ground: night.base, lamp: (night.tune ?? []).some((t) => t?.set?.opacity !== 0), shown: cs.display !== 'none' && !!el.offsetParent, where: el.closest('[data-project]')?.dataset.project ?? el.closest('[data-glass-moment]')?.dataset.glassMoment, cls: el.className, card };
  }).filter((p) => p.lamp && p.shown);
  const out = info.map((p) => ({ i: p.i, where: p.where, cls: p.cls, card: p.card, rise: -999, low: 999, still: null, corner: 0 }));
  const read = (p) => {
    const cv = p.el.querySelector('canvas');
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data;
    let rise = -999;
    for (let q = 0; q < d.length; q += 8) if (d[q + 3] > 250) rise = Math.max(rise, d[q] - p.ground[0], d[q + 1] - p.ground[1], d[q + 2] - p.ground[2]);
    const cx = Math.round(cv.width * 0.05), cy = Math.round(cv.height * 0.05), c = (cy * cv.width + cx) * 4;
    return { rise, corner: Math.max(d[c], d[c + 1], d[c + 2]) };
  };
  for (let k = 0; k < 20; k++) {
    window.__glass.at((10 * k) / 20);
    info.forEach((p, j) => {
      const { rise, corner } = read(p);
      out[j].rise = Math.max(out[j].rise, rise);
      out[j].low = Math.min(out[j].low, rise);
      out[j].corner = Math.max(out[j].corner, corner);
    });
  }
  window.__glass.at(2.4);
  info.forEach((p, j) => { out[j].still = read(p).rise; });
  return out;
};

test('Lamps by night: on the homepage at 1440 and /projects at 1440 and 390, every lit pane\'s brightest pixel rises 90 levels over its night ground, every card\'s at every moment and at the still one, its corner stays under 110', async () => {
  const fails = [];
  const measured = [];
  const home = await pageFor('home', '/?t=2.4');
  await size(home.page, 1440);
  await turn(home.page, 'night');
  await glassLook(home.page, 'night');
  measured.push(...(await home.page.evaluate(lampsAcrossTheLoop)).map((r) => ({ ...r, at: '/ 1440' })));
  const projects = await pageFor('projects', '/projects?t=2.4', { reducedMotion: 'reduce' });
  await turn(projects.page, 'night');
  await glassLook(projects.page, 'night');
  for (const w of [1440, 390]) {
    await size(projects.page, w);
    measured.push(...(await projects.page.evaluate(lampsAcrossTheLoop)).map((r) => ({ ...r, at: `/projects ${w}` })));
  }
  for (const page of [home.page, projects.page]) { await size(page, 1440); await turn(page, 'day'); }
  assert.ok(measured.filter((m) => m.at === '/ 1440').length >= 4, 'the hero\'s four measured');
  assert.ok(measured.filter((m) => m.at === '/projects 1440').length >= 9, 'a lamp per card at 1440');
  assert.ok(measured.filter((m) => m.at === '/projects 390').length >= 9, 'a lamp per card at 390');
  for (const m of measured) {
    if (m.rise < 90) fails.push(`${m.at} ${m.where} pane ${m.i}: brightest rises ${m.rise} levels`);
    if (m.corner >= 110) fails.push(`${m.at} ${m.where} pane ${m.i}: corner reaches ${m.corner}`);
    // a card is a lamp at every moment, not once per loop (the terminal's reflections are decoration)
    if (m.card && m.low < 90) fails.push(`${m.at} ${m.where} pane ${m.i}: its lowest moment rises ${m.low} levels`);
    if (m.card && m.still < 90) fails.push(`${m.at} ${m.where} pane ${m.i}: at the still moment it rises ${m.still} levels`);
  }
  const cards = measured.filter((m) => m.card);
  assert.ok(cards.filter((m) => m.at === '/ 1440').length >= 4 && cards.filter((m) => m.at === '/projects 390').length >= 9, 'the cards told from the reflections');
  assert.ok(measured.some((m) => !m.card), 'the terminal\'s reflections measured too');
  console.log('lamps by night:', JSON.stringify(measured.map(({ at, where, i, rise, low, still, corner, card }) => [at, where, i, rise, low, still, corner, card ? 'card' : 'deco'])));
  assert.deepEqual(fails, []);
});

// ---------- glass-material "The hue ink in the page" ----------

/** In the page: every element with the class hue-ink, its text and computed colour; every index still coloured inline. */
const hueInks = () => ({
  look: document.documentElement.getAttribute('data-look'),
  inks: [...document.querySelectorAll('.hue-ink')].map((el) => ({ text: el.textContent.trim(), color: getComputedStyle(el).color, cls: el.className })),
  inline: [...document.querySelectorAll('.idx, .pi-idx, .art-idx, .art-proj-idx')].filter((el) => /(^|;)\s*color\s*:/.test(el.getAttribute('style') ?? '')).map((el) => el.className),
});
const HUE_ROUTES = [['/', '/?t=2.4', 'home', 3], ['/projects', '/projects?t=2.4', 'projects', 1], ['/projects/Henk', '/projects/Henk', 'henk', 1], ['/blog/henk-watchdog', '/blog/henk-watchdog', 'post', 1]];
for (const [name, path, key, least] of HUE_ROUTES) {
  test(`The hue ink in the page: ${name}, by day and by night, each index in its card's hue ink for the look`, async () => {
    const opts = key === 'projects' ? { reducedMotion: 'reduce' } : key === 'home' ? {} : { reducedMotion: 'reduce', ready: false };
    const { page } = await pageFor(key, path, opts);
    for (const look of ['day', 'night']) {
      await turn(page, look);
      // under reduced motion every colour still runs a 0.01 ms transition (overzicht.css): read once none runs
      await page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
      const { inks, inline, look: root } = await page.evaluate(hueInks);
      assert.equal(root, look, `${name}: the root carries ${look}`);
      assert.deepEqual(inline, [], `${name}: no index coloured inline`);
      assert.ok(inks.length >= least, `${name} ${look}: ${inks.length} hue inks`);
      for (const ink of inks) {
        const card = glassCards[+ink.text - 1];
        assert.ok(card, `${name}: "${ink.text}" is a hero card's index`);
        assert.deepEqual(rgb(ink.color), rgb(hueInk(card, look)), `${name} ${look}: "${ink.text}" (${ink.cls}) in ${card.id}'s ${look} ink`);
      }
    }
    await turn(page, 'day');
  });
}

// ---------- glass-material "Night at load" ----------

test('Night at load: the homepage stored at night, __glass.look is night and every hero card\'s corner is dark', async () => {
  const { page } = await pageFor('home-night', '/?t=2.4', { look: 'night' });
  assert.equal(await page.evaluate(() => window.__glass.look), 'night');
  const corners = await page.evaluate(cornerOf, [await heroIndexes(page), 0.05, 0.05]);
  assert.equal(corners.length, 4);
  corners.forEach((c, i) => assert.ok(c[3] > 250 && c.slice(0, 3).every((v) => v < 110), `${glassCards[i].id}: corner ${c}`));
});

// ---------- glass-material "Printing" ----------

test('Printing: the homepage stored at night prints its panes by day, and turns back to night on screen', async () => {
  const { page } = await pageFor('home-night', '/?t=2.4', { look: 'night' });
  const hero = await heroIndexes(page);
  try {
    await page.emulateMedia({ media: 'print' });
    await glassLook(page, 'day');
    const corners = await page.evaluate(cornerOf, [hero, 0.05, 0.05]);
    corners.forEach((c, i) => assert.ok(c.slice(0, 3).every((v) => v > 150), `print: ${glassCards[i].id} corner ${c}`));
  } finally {
    await page.emulateMedia({ media: 'screen' });
  }
  await glassLook(page, 'night');
  const back = await page.evaluate(cornerOf, [hero, 0.05, 0.05]);
  back.forEach((c, i) => assert.ok(c.slice(0, 3).every((v) => v < 110), `screen again: ${glassCards[i].id} corner ${c}`));
});

// ---------- glass-material "The look changes while the loop is held" ----------

test('The look changes while the loop is held (?t=2.4): every sized pane is drawn again from the night set', async () => {
  const { page } = await pageFor('home', '/?t=2.4');
  await size(page, 1440);
  await turn(page, 'day');
  await glassLook(page, 'day');
  const panes = await page.evaluate(paneList);
  const before = await page.evaluate(() => window.__glass.draws);
  await turn(page, 'night');
  await glassLook(page, 'night');
  const afterDraws = await page.evaluate(() => window.__glass.draws);
  for (const p of panes.filter((x) => x.shown)) assert.ok(afterDraws[p.i] > before[p.i], `pane ${p.i} (${p.where}) drawn again: ${before[p.i]} -> ${afterDraws[p.i]}`);
  const corners = await page.evaluate(cornerOf, [panes.filter((p) => p.hero).map((p) => p.i), 0.05, 0.05]);
  corners.forEach((c, i) => assert.ok(c.slice(0, 3).every((v) => v < 110), `${glassCards[i].id}: corner ${c}`));
  await turn(page, 'day');
});

test('The look changes while the loop is held (reduced motion): one frame replaces the other, and holds', async () => {
  const { page } = await pageFor('home-still', '/', { reducedMotion: 'reduce' });
  const panes = await page.evaluate(paneList);
  const before = await page.evaluate(() => window.__glass.draws);
  await turn(page, 'night');
  await glassLook(page, 'night');
  const afterDraws = await page.evaluate(() => window.__glass.draws);
  for (const p of panes.filter((x) => x.shown)) assert.ok(afterDraws[p.i] > before[p.i], `pane ${p.i} (${p.where}) drawn again`);
  const corners = await page.evaluate(cornerOf, [panes.filter((p) => p.hero).map((p) => p.i), 0.05, 0.05]);
  corners.forEach((c, i) => assert.ok(c.slice(0, 3).every((v) => v < 110), `${glassCards[i].id}: corner ${c}`));
  const a = await shots(page);
  await frames(page, 30);
  const b = await shots(page);
  a.forEach((x, i) => assert.equal(x, b[i], `card ${i + 1} moved`));
});

// ---------- redraw after context restoration and resize ----------

test('A lost glass context restores the new look on the same canvas', async () => {
  const { page } = await pageFor('restore-glass', '/projects?t=2.4', { init: [() => {
    const original = HTMLCanvasElement.prototype.getContext;
    const contexts = window.__testContexts = new Set();
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      const ctx = original.call(this, kind, ...args);
      if ((kind === 'webgl' || kind === 'webgl2') && ctx) contexts.add(ctx);
      return ctx;
    };
  }] });
  const canvas = page.locator(`${PC} .pc-left canvas`).first();
  const pixels = () => canvas.evaluate((el) => el.toDataURL());
  const day = await pixels();
  await turn(page, 'night');
  const night = await pixels();
  assert.notEqual(night, day);
  await turn(page, 'day');

  const contexts = await page.evaluate(() => new Promise((resolve) => {
    const gl = [...window.__testContexts].find((ctx) => ctx instanceof WebGL2RenderingContext);
    const extension = gl.getExtension('WEBGL_lose_context');
    window.__testLoss = { extension, canvas: gl.canvas };
    gl.canvas.addEventListener('webglcontextlost', () => resolve(window.__testContexts.size), { once: true });
    extension.loseContext();
  }));
  await turn(page, 'night');
  await glassLook(page, 'night');
  assert.equal(await pixels(), day, 'the copied canvas kept its last frame during context loss');
  await page.evaluate(() => new Promise((resolve) => {
    const { extension, canvas } = window.__testLoss;
    canvas.addEventListener('webglcontextrestored', resolve, { once: true });
    extension.restoreContext();
  }));
  assert.equal(await pixels(), night);
  assert.equal(await page.evaluate(() => window.__testContexts.size), contexts);
});

test('Resizing one held pane redraws only that pane from the new look', async () => {
  const { page } = await pageFor('resize-glass', '/projects?t=2.4');
  // (The old cross-over mixed two frames and had to keep each edge pixel's coverage; a plain redraw
  // mixes nothing, and no pane on /projects has a partly covered pixel, so that check went with it.)
  const pane = page.locator(`${PC} .pc-left:visible`).first();
  await turn(page, 'night');
  await glassLook(page, 'night');
  await frames(page, 2);
  const read = () => pane.evaluate((el, selector) => {
    const canvas = el.querySelector('canvas');
    const index = [...document.querySelectorAll(selector)].indexOf(el);
    return { index, width: canvas.width, draws: window.__glass.draws, image: canvas.toDataURL() };
  }, PANES);
  const before = await read();
  await pane.evaluate((el) => { el.style.width = '40%'; });
  await frames(page, 3);
  const resized = await read();
  assert.notEqual(resized.width, before.width);
  assert.ok(resized.index >= 0);
  assert.deepEqual(resized.draws.map((n, i) => n - before.draws[i]),
    before.draws.map((_, i) => Number(i === resized.index)));
  await page.evaluate(() => window.__glass.at(2.4));
  assert.equal((await read()).image, resized.image, 'resize used the night set at the held time');
});

// ---------- glass-material "Panes off screen" ----------

test('Panes off screen: the hero scrolled away, the switch flipped to night, every hero pane drawn while away and dark in the first shot back', async () => {
  const { page } = await pageFor('home-live', '/?guard=off', { colorScheme: 'light' });
  await arrived(page);
  const hero = await heroIndexes(page);
  // the cards' words and rim hidden, so the screenshot holds the light alone
  await page.addStyleTag({ content: `${CARDS} > span { visibility: hidden !important; } ${CARDS}::after { display: none !important; }` });
  await atFooter(page);
  assert.ok(await page.evaluate((s) => [...document.querySelectorAll(s)].every((c) => c.getBoundingClientRect().bottom < 0), CARDS), 'the hero is off screen');
  const before = await page.evaluate(() => window.__glass.draws);
  await clickSwitch(page, 'night');
  await glassLook(page, 'night');
  const afterDraws = await page.evaluate(() => window.__glass.draws);
  for (const i of hero) assert.ok(afterDraws[i] > before[i], `hero pane ${i} drawn while off screen: ${before[i]} -> ${afterDraws[i]}`);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const boxes = await page.$$eval(CARDS, (cs) => cs.map((c) => { const r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  const png = (await page.screenshot()).toString('base64');
  const corners = await page.evaluate(async ([png, boxes]) => {
    const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return boxes.map(([bx, by, bw, bh]) => [...x.getImageData(Math.round(bx + bw * 0.05), Math.round(by + bh * 0.05), 1, 1).data]);
  }, [png, boxes]);
  assert.equal(corners.length, 4);
  corners.forEach((c, i) => assert.ok(c.slice(0, 3).every((v) => v < 110), `${glassCards[i].id}: corner ${c} in the first shot back`));
});

// ---------- glass-material "WebGL unavailable, by night" ----------

/** In the page: per element of `sel`, its computed background colour and box. */
const groundsOf = (page, sel) => page.$$eval(sel, (es) => es.map((e) => { const r = e.getBoundingClientRect(); return { bg: getComputedStyle(e).backgroundColor, id: e.dataset.project ?? e.getAttribute('href'), box: [r.x, r.y + scrollY, r.width, r.height] }; }));
/** The spread of an element's pixels (its words hidden by the caller) and, with `ink`, the lowest contrast of that ink over `textBox`. */
async function shotOf(page, locator, ink, textSel) {
  const png = (await locator.screenshot()).toString('base64');
  const tb = textSel ? await locator.evaluate((el, s) => { const a = el.getBoundingClientRect(), b = el.querySelector(s).getBoundingClientRect(); return [b.x - a.x, b.y - a.y, b.width, b.height]; }, textSel) : null;
  return page.evaluate(async ([png, ink, tb]) => {
    const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const w = img.width, h = img.height;
    const d = x.getImageData(Math.round(w * 0.06), Math.round(h * 0.06), Math.round(w * 0.88), Math.round(h * 0.88)).data;
    let lo = 255, hi = 0;
    for (let k = 0; k < d.length; k += 8) { const l = (d[k] + d[k + 1] + d[k + 2]) / 3; lo = Math.min(lo, l); hi = Math.max(hi, l); }
    let min = null;
    if (ink && tb) {
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const t = x.getImageData(Math.round(tb[0]), Math.round(tb[1]), Math.max(1, Math.round(tb[2])), Math.max(1, Math.round(tb[3]))).data;
      min = 99;
      for (let k = 0; k < t.length; k += 4) { const a = L([t[k], t[k + 1], t[k + 2]]), b = L(ink); min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)); }
    }
    return { spread: hi - lo, min };
  }, [png, ink, tb]);
}
/** Every frosted window shows its content: visible, of a size, with words. */
const windowsShown = (page) => page.$$eval('[data-glass="frosted"]', (ws) => ws.map((w) => ({ cls: w.className, ok: getComputedStyle(w).visibility === 'visible' && w.getBoundingClientRect().height > 40 && w.textContent.trim().length > 0 })));

test('WebGL unavailable, by night: the homepage\'s cards on their night grounds, varied, their titles at 4.5:1, every window shown', async () => {
  const { page, errors } = await pageFor('home-nogl', '/', { look: 'night', reducedMotion: 'reduce', init: [noGL], ready: false });
  await frames(page, 2);
  assert.equal(await page.$$eval(CARDS, (cs) => cs.filter((c) => c.classList.contains('lit')).length), 0, 'no card claims a light it cannot draw');
  const grounds = await groundsOf(page, CARDS);
  assert.equal(grounds.length, 4);
  grounds.forEach((g, i) => {
    assert.deepEqual(rgb(g.bg), glassCards[i].night.base, `${glassCards[i].id}: its night ground (${g.bg})`);
    assert.ok(rgb(g.bg).every((v) => v < 70), `${glassCards[i].id}: dark`);
  });
  const inks = await page.$$eval(`${CARDS} .title`, (ts) => ts.map((t) => getComputedStyle(t).color));
  const tag = await page.addStyleTag({ content: `${CARDS} > span { color: transparent !important; } ${CARDS}::after { display: none !important; }` });
  for (let i = 0; i < 4; i++) {
    const { spread, min } = await shotOf(page, page.locator(CARDS).nth(i), rgb(inks[i]), '.title');
    assert.ok(spread > 10, `${glassCards[i].id}: its ground varies by ${spread} levels`);
    assert.ok(min >= 4.5, `${glassCards[i].id}: its title at ${min.toFixed(2)}:1`);
  }
  await tag.evaluate((t) => t.remove());
  for (const w of await windowsShown(page)) assert.ok(w.ok, `${w.cls}: shows its content`);
  assert.deepEqual(errors, []);
});

test('WebGL unavailable, by night: /projects, every pane and every .pc on its night ground, each card varied, its title at 4.5:1', async () => {
  const { page } = await pageFor('projects-nogl', '/projects', { look: 'night', reducedMotion: 'reduce', init: [noGL], ready: false });
  await frames(page, 2);
  const pcs = await groundsOf(page, PC);
  assert.ok(pcs.length >= 9);
  for (const pc of pcs) {
    const n = rgb(pc.bg);
    assert.ok(n.every((v) => v < 70), `${pc.id}: the .pc ground is dark (${pc.bg})`);
    assert.deepEqual(n, projectLights[pc.id].card.night.base, `${pc.id}: its night ground`);
  }
  const panes = await page.$$eval(`${PC} ${PANES}`, (ps) => ps.map((p) => ({ bg: getComputedStyle(p).backgroundColor, id: p.closest('.pc').dataset.project })));
  for (const p of panes) assert.deepEqual(rgb(p.bg), projectLights[p.id].card.night.base, `${p.id}: pane on its night ground`);
  const inks = await page.$$eval(`${PC} .pc-title`, (ts) => ts.map((t) => getComputedStyle(t).color));
  const tag = await page.addStyleTag({ content: `${PC} .pc-text { color: transparent !important; } ${PC} .pc-text * { color: transparent !important; } ${PC}::after { display: none !important; }` });
  const cards = page.locator(PC);
  for (let i = 0; i < pcs.length; i++) {
    const { spread, min } = await shotOf(page, cards.nth(i), rgb(inks[i]), '.pc-title');
    assert.ok(spread > 10, `${pcs[i].id}: its ground varies by ${spread} levels`);
    assert.ok(min >= 4.5, `${pcs[i].id}: its title at ${min.toFixed(2)}:1`);
  }
  await tag.evaluate((t) => t.remove());
  for (const w of await windowsShown(page)) assert.ok(w.ok, `${w.cls}: shows its content`);
});

// ---------- day-night "No JavaScript, dark device" (the cards and the hue ink) ----------

/** In the page: the hero's first card's ground, the first hue ink, the first .pc's ground. */
const firstOf = () => {
  const card = document.querySelector('[data-glass-moment="hero"] [data-glass="ribbed"]');
  const ink = document.querySelector('.hue-ink');
  const pc = document.querySelector('.pc');
  return {
    card: card && getComputedStyle(card).backgroundColor,
    ink: ink && { text: ink.textContent.trim(), color: getComputedStyle(ink).color },
    pc: pc && { id: pc.dataset.project, bg: getComputedStyle(pc).backgroundColor },
  };
};
for (const scheme of ['dark', 'light']) {
  test(`No JavaScript, ${scheme} device: the cards' grounds and the hue ink take the ${scheme === 'dark' ? 'night' : 'day'} values`, async () => {
    const look = scheme === 'dark' ? 'night' : 'day';
    const seen = { card: 0, ink: 0, pc: 0 };
    for (const path of ['/', '/projects', '/blog/bible-tui']) {
      const { page } = await pageFor(`nojs-${scheme}-${path}`, path, { javaScriptEnabled: false, colorScheme: scheme });
      const f = await page.evaluate(firstOf);
      if (f.card) { seen.card++; assert.deepEqual(rgb(f.card), lightSet(glassCards[0], look).base, `${path}: the hero's first card`); }
      if (f.ink) { seen.ink++; assert.deepEqual(rgb(f.ink.color), rgb(hueInk(glassCards[+f.ink.text - 1], look)), `${path}: the first hue ink "${f.ink.text}"`); }
      if (f.pc) { seen.pc++; assert.deepEqual(rgb(f.pc.bg), lightSet(projectLights[f.pc.id].card, look).base, `${path}: the first .pc (${f.pc.id})`); }
    }
    assert.deepEqual(seen, { card: 1, ink: 2, pc: 1 }, 'the homepage\'s card and ink, /projects\' ink and card');
  });
}
