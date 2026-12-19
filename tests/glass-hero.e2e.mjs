// The glass hero in a real browser, on the homepage (`/`), where it shipped (openspec
// stone-glass-homepage, chunk 2). The fit to one screen runs since chunk 3, when the
// drawing-sheet frame and bar left and the stone bar took their place. Needs a running site:
//   BASE=http://localhost:4399 node --test tests/glass-hero.e2e.mjs
//
// Lanes (tests/lib/glass-page.mjs): this file holds the light still with ?t=2.4, or loads with
// reduced motion, and runs beside the other files; the arrival, the loop, the name's light and the
// mouse over it are in tests/glass-hero.live.e2e.mjs, which runs alone. One exception: the night
// pass of "The name reads at 4.5:1" (openspec day-night, task 7.1) lives here and holds the arrival
// with ?at=, so the light runs while it measures.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { BASE, opener, heroOpener, heroState, cardLayers, near, arrived, frames, spread } from './lib/glass-page.mjs';
import { withLook } from './lib/look.mjs';
import { parseColor, contrast } from './lib/contrast.mjs';
import { glassCards, terminalReflection } from '../src/config/glass.ts';
import { hoverA, hueAt } from '../src/scripts/glass/arrival-model.js';

const pw = useBrowser({ args: SWIFTSHADER });
const home = opener(pw);
const hero = heroOpener(home);
const HERO = '[data-glass-moment="hero"]';

test('H3: the name is real text, four cards link to their pages, every card is lit', async () => {
  const { context, page, errors } = await home('?t=2.4');
  await arrived(page);
  assert.equal((await page.textContent(`${HERO} h1`)).replace(/\s+/g, ''), 'EzraHulsman');
  const links = await page.$$eval(`${HERO} .glass-card`, as => as.map(a => [a.querySelector('.title').textContent, a.getAttribute('href')]));
  assert.deepEqual(links.map(l => l[0]), ['ANNA', 'Henk', 'Homelab', 'Claude Sandbox']);
  for (const [, href] of links) assert.match(href, /^\/projects\//);
  for (const s of await spread(page, `${HERO} .glass-card canvas`)) assert.ok(s > 40, `a lit card varies (${s})`);
  assert.deepEqual(errors, []);
  await context.close();
});

// the homepage under the stone bar: the name, the intro and the whole card row on the first screen
for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) test(`hero fits the first ${w} x ${h} screen, cards included`, async () => {
  const { context, page } = await home('?t=2.4', { width: w, height: h });
  await page.evaluate(() => document.fonts.ready);
  const { top, bottom } = await page.$eval(`${HERO} .cards`, el => el.getBoundingClientRect());
  await context.close(); // before asserting: a context left open keeps animating and starves the next test
  // the larger name (sketch round 3): on a 720 px screen the row starts on it, 90% of it inside
  if (h === 720) assert.ok(top < h && (h - top) / (bottom - top) >= 0.9, `cards ${top}..${bottom}`);
  else assert.ok(bottom <= h, `cards end at ${bottom}`);
});

// stone-homepage "Reduced motion, frozen, no WebGL", by day (reworded for day-night: by night the
// name keeps a still light, tests/day-night-hero.e2e.mjs "Still, with reduced motion")
test('reduced motion, by day: the light holds still, and the name has no light (its ::after not displayed)', async () => {
  const { context, page } = await home('', { reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.__hero?.ready === true);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'day', 'a light device, nothing stored: by day');
  const a = await page.$eval(`${HERO} .glass-card canvas`, c => c.toDataURL());
  await frames(page, 30);
  const b = await page.$eval(`${HERO} .glass-card canvas`, c => c.toDataURL());
  const r = await page.evaluate(() => ({ after: getComputedStyle(document.querySelector('#hero-name'), '::after').display, layers: window.__hero.layers }));
  await context.close();
  assert.equal(a, b);
  assert.equal(r.after, 'none', 'nothing over the name');
  assert.deepEqual(r.layers, [], 'and nothing painted for it');
});

// ---- the night pass of stone-homepage "The name reads at 4.5:1 at every moment" (openspec
// day-night, task 7.1): the same probe as the day's in tests/glass-hero.live.e2e.mjs, against the
// night ground. It needs the light running (?at=), so it waits on state with a live budget. ----
const NIGHT_GROUND = parseColor('#1D1B19').slice(0, 3);
const SLOW = 90000;

/** The lowest contrast of any pixel in the name's box against `ground`, the ink and its light painted as solid blocks. */
async function nameContrast(page, ground) {
  const tag = await page.addStyleTag({ content: '#hero-name { background: var(--name-ink) !important; color: var(--name-ink) !important; } #hero-name::after { -webkit-background-clip: border-box !important; background-clip: border-box !important; }' });
  await frames(page, 2);
  const b = await page.locator('#hero-name').boundingBox();
  const clip = { x: b.x + 2, y: Math.max(0, b.y + 2), width: b.width - 4, height: Math.min(b.height - 4, page.viewportSize().height - b.y - 2) };
  const png = await page.screenshot({ clip });
  await tag.evaluate((el) => el.remove());
  const px = await page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height); const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data;
    const out = new Map();
    for (let i = 0; i < d.length; i += 4) out.set((d[i] << 16) | (d[i + 1] << 8) | d[i + 2], [d[i], d[i + 1], d[i + 2]]);
    return [...out.values()];
  }, png.toString('base64'));
  let lo = Infinity, at = null;
  for (const p of px) { const r = contrast(p, ground); if (r < lo) { lo = r; at = p; } }
  return { ratio: lo, at, colours: px.length };
}

/** One context for the night pass, shared by its two tests and closed after the file. */
let nightPage = null;
after(async () => { await nightPage?.context().close().catch(() => {}); });
async function night(q) {
  if (!nightPage) {
    const context = await pw.browser.newContext({ viewport: { width: 1440, height: 900 } });
    await withLook(context, 'night');
    nightPage = await context.newPage();
  }
  await nightPage.setViewportSize({ width: 1440, height: 900 });
  await nightPage.goto(`${BASE}/${q}`, { waitUntil: 'load' });
  await nightPage.waitForFunction(() => window.__glassReady === true && window.__hero?.ready === true);
  await frames(nightPage, 2);
  assert.equal(await nightPage.evaluate(() => document.documentElement.dataset.look), 'night');
  return nightPage;
}
const report = (t, worst) => {
  t.diagnostic(`lowest by night: ${Math.min(...worst.map((w) => w.ratio)).toFixed(2)}:1 (${worst.map((w) => `${w.where} ${w.ratio.toFixed(2)}`).join('; ')})`);
  for (const w of worst) {
    assert.ok(w.colours > 20, `${w.where}: the light shows in the probe (${w.colours} colours)`);
    assert.ok(w.ratio >= 4.5, `${w.where}: ${w.ratio.toFixed(2)}:1 at rgb(${w.at})`);
  }
};

test('by night the name reads at 4.5:1 at every pixel on #1D1B19: at the spill\'s peak, desktop and phone, mid-swipe too', { timeout: 600000 }, async (t) => {
  const page = await night('?at=0.5');
  const worst = [];
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForFunction(() => window.__hero.spill.every((k) => k === 1) && window.__hero.layers.some((l) => l.kind === 'card'), null, { timeout: SLOW });
    await frames(page, 2);
    worst.push({ where: `peak ${w}`, ...(await nameContrast(page, NIGHT_GROUND)) });
    if (w === 390) {
      await page.$eval(`${HERO} .cards`, (row) => { row.style.scrollSnapType = 'none'; row.scrollLeft = row.querySelectorAll(':scope > li')[1].offsetLeft / 2; });
      await frames(page, 4);
      worst.push({ where: 'peak 390 mid-swipe', ...(await nameContrast(page, NIGHT_GROUND)) });
    }
  }
  report(t, worst);
});

test('by night the name reads at 4.5:1 at every pixel on #1D1B19: at rest with the mouse above each card, desktop and phone', { timeout: 600000 }, async (t) => {
  const page = await night('?at=1');
  const worst = [];
  try {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const [i, card] of glassCards.entries()) {
        if (width === 390) {
          await page.$eval(`${HERO} .cards`, (row, i) => {
            row.style.scrollSnapType = 'none';
            const first = row.firstElementChild.getBoundingClientRect();
            row.scrollLeft = row.children[i].getBoundingClientRect().left - first.left;
          }, i);
        }
        const { cards, name } = await heroState(page);
        const c = cards[i];
        const x = Math.round(Math.max(name.left + 8, Math.min(c.left + c.width / 2, name.left + name.width - 8)));
        const y = Math.round(name.top + name.height * 0.82);
        const hue = hueAt(x, cards.map((b, j) => ({ ...b, hue: glassCards[j].spill })));
        await page.mouse.move(x, y, { steps: 2 });
        await page.waitForFunction(({ full, hue, i, x, y }) => {
          const mouse = window.__hero.layers.find((l) => l.kind === 'mouse');
          const card = window.__hero.layers.find((l) => l.kind === 'card' && l.i === i);
          const name = document.querySelector('#hero-name').getBoundingClientRect();
          return card && mouse?.a === full && Math.abs(mouse.x + name.left - x) <= 1
            && Math.abs(mouse.y + name.top - y) <= 1
            && mouse.c.every((v, j) => Math.abs(v - hue[j]) < 0.25);
        }, { full: hoverA('night'), hue, i, x, y }, { timeout: SLOW });
        worst.push({ where: `rest ${width}, mouse over ${card.title}`, ...(await nameContrast(page, NIGHT_GROUND)) });
      }
    }
  } finally {
    // the last of the night pass: its running light must not starve the tests after it
    await page.context().close();
    nightPage = null;
  }
  report(t, worst);
});

test('phone width: no sideways page scroll, the cards scroll in their own row', async () => {
  const { context, page, errors } = await home('?t=2.4', { width: 390, height: 844 });
  const row = await page.$eval(`${HERO} .cards`, r => r.scrollWidth - r.clientWidth);
  assert.ok(row > 0, 'the row holds more than one screen of cards');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `page overflows by ${over}px`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the four cards fill the row: no gap after the last card', async () => {
  const { context, page } = await home('?t=2.4');
  const gap = await page.evaluate((hero) => {
    const row = document.querySelector(`${hero} .cards`).getBoundingClientRect();
    const cards = [...document.querySelectorAll(`${hero} .glass-card`)].map(c => c.getBoundingClientRect());
    return row.right - cards.at(-1).right;
  }, HERO);
  await context.close();
  assert.ok(Math.abs(gap) < 1, `${gap}px left over`);
});

// Phones keep only a few WebGL contexts alive and drop the oldest: with one context per pane the
// first hero cards went blank once the lab added ANNA's stack and the terminal (2026-11-09). The
// homepage has the four cards and the terminal's reflection minis.
test('every pane draws on a phone, however many panes the page has: one WebGL context in all', async () => {
  const { context, page, errors } = await home('?t=2.4', { width: 390, height: 844 });
  await arrived(page);
  const kinds = await page.$$eval('.glass-card[data-light] canvas', cs => cs.map(c => (c.getContext('2d') ? '2d' : 'other')));
  const spreads = await spread(page, `${HERO} .glass-card canvas`);
  await context.close();
  assert.ok(kinds.length >= 4 + terminalReflection.panes.length, `the homepage has the cards and the reflections (${kinds.length})`);
  assert.ok(kinds.every(k => k === '2d'), 'each pane shows a copy, not its own context');
  spreads.forEach((s, i) => assert.ok(s > 40, `hero card ${i + 1} is lit (${s})`));
  assert.deepEqual(errors, []);
});

// ---- the arrival and the name's light (stone-homepage: "The hero arrives and the cards' light
// reaches the name", sketch round 3, 2026-11-11). `?at=` holds one moment of the arrival; `?t=`
// freezes the light (no arrival). window.__hero: t (the arrival's clock, s), arrived, lt (the
// light's loop time at the last paint), spill (per card), layers (what lights the name). ----

test('phone: each card\'s hue sits on the name at its live position, a swipe moves it; stronger than on a desktop', async () => {
  const desk = await hero('?t=2.4');
  const d = await heroState(desk.page);
  await desk.context.close();
  const { context, page, errors } = await hero('?t=2.4', { width: 390, height: 844 });
  const before = await heroState(page);
  const moved = await page.$eval(`${HERO} .cards`, (row) => {
    const henk = row.querySelectorAll(':scope > li')[1];
    const from = row.scrollLeft;
    row.style.scrollSnapType = 'none';
    row.scrollLeft = henk.offsetLeft - row.firstElementChild.offsetLeft;
    return row.scrollLeft - from;
  });
  await frames(page, 4);
  const after_ = await heroState(page);
  await context.close();
  assert.deepEqual(errors, []);
  assert.ok(moved > 200, `the row scrolled (${moved})`);
  const L = (s, i) => cardLayers(s).find((l) => l.i === i);
  assert.ok(L(before, 0), 'ANNA lights the name before the swipe');
  assert.ok(!L(before, 2), 'a card out of view throws no light');
  // ANNA's light went left with her card, Henk's came in at his
  const annaAfter = L(after_, 0);
  if (annaAfter) assert.ok(near(annaAfter.x, L(before, 0).x - moved, 2), `ANNA's light followed her card: ${L(before, 0).x} -> ${annaAfter.x}`);
  const henk = L(after_, 1);
  assert.ok(henk, 'Henk lights the name after the swipe');
  const hc = after_.cards[1];
  assert.ok(near(henk.x, hc.left + hc.width / 2 - after_.name.left, 1), 'at his card\'s centre');
  assert.ok(henk.a > (L(before, 1)?.a ?? 0), 'more of Henk in view, more of his light');
  assert.ok(L(before, 0).a > L(d, 0).a * 1.2, `stronger than at 1440: ${L(before, 0).a} vs ${L(d, 0).a}`);
});


for (const [w, h, size] of [[1440, 900, 233], [1280, 800, 207], [1000, 800, 150], [390, 844, 88]]) test(`the name at ${w} x ${h}: ${size} px, clear of the intro and the cards`, async () => {
  const { context, page, errors } = await home('?t=2.4', { width: w, height: h });
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => {
    const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    // the name's box, as wide as its widest line of text
    const h1 = document.querySelector('#hero-name');
    const range = document.createRange(); range.selectNodeContents(h1);
    const name = box(h1);
    name.r = Math.max(name.r, ...[...range.getClientRects()].map((b) => b.right));
    return {
      size: parseFloat(getComputedStyle(h1).fontSize),
      name: [name],
      intro: box(document.querySelector('.hero-intro')),
      cards: box(document.querySelector('[data-glass-moment="hero"] .cards')),
      over: document.documentElement.scrollWidth - innerWidth,
    };
  });
  await context.close();
  const hits = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  assert.ok(near(r.size, size, 1), `the name is ${r.size}px`);
  for (const line of r.name) {
    assert.ok(!hits(line, r.intro), `the name meets the intro: ${JSON.stringify(line)} ${JSON.stringify(r.intro)}`);
    assert.ok(!hits(line, r.cards), 'the name meets the cards');
  }
  assert.ok(!hits(r.intro, r.cards), 'the intro meets the cards');
  assert.ok(r.cards.t < h, `the cards start on the first screen (${r.cards.t})`);
  assert.ok(r.over <= 0, `${r.over}px of sideways scroll`);
  assert.deepEqual(errors, []);
});
