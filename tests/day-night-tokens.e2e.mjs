// Every colour has a night value, in a real browser (openspec day-night, task 4.2): text on stone in
// both looks, focus in both looks, a page printed by night, the tokens and the glows without
// JavaScript; glass-material "A dark body, still glass", "No day wash left inside", "The dialog by
// night", "The day's glass did not move"; stone-blog "Code by night"; stone-resume "Print by night".
// Needs a running site:
//   BASE=http://127.0.0.1:4321 node --test tests/day-night-tokens.e2e.mjs
//
// Pages load by day and switch to night in the same page (tests/lib/look.mjs `turn`); a test that
// needs night from the first paint stores it first (`withLook`). Every wait is on state (load, the
// glass, the conversation, the artefacts, the drawings, frame counts), never a fixed sleep.
//
// Left to later groups, each marked where it waits: the hue inks' night colour (group 5, 5.5) is
// measured by night in a `todo` subtest; the ribbed cards' text on /projects (`.pc`, on its own
// ground) is stone-projects-index's, with its night pass in group 5 (5.3); the switch's focus stop
// and its `display: none` without JavaScript are group 6's (6.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { withLook, turn } from './lib/look.mjs';
import { parseColor, contrast } from './lib/contrast.mjs';
import { innerGlass, windowGlows } from '../src/config/glass.ts';
import { annaCalls } from '../src/config/home.ts';
import { annaDemo } from '../src/config/anna-demo.ts';
import { certifications, experience } from '../src/config/resume.ts';
import { timeline } from '../src/scripts/glass/anna-window-model.js';

const BASE = process.env.BASE || 'http://localhost:4321';
const END = timeline({ lines: annaCalls.work.lines, reply: annaDemo.reply }).done;
const STILL = new Set(['/', '/projects']);
const ANNA = new Set(['/projects', '/projects/AnnaAssistant']);
const STUB = "window.turnstile={render:function(){return 'stub'},getResponse:function(){return 'stub-token'},reset:function(){},remove:function(){}};if(window.onTurnstileLoad)window.onTurnstileLoad();";
const GROUND = { day: [238, 234, 227], night: [29, 27, 25] };
const WIDTHS = [[1440, 900], [390, 844]];

const pw = useBrowser({ args: SWIFTSHADER });

const url = (path) => {
  const q = [];
  if (STILL.has(path)) q.push('t=2.4');
  if (ANNA.has(path) || path === '/') q.push(`chat=${END}`);
  return `${BASE}${path}${q.length ? `?${q.join('&')}` : ''}`;
};

/** A context for one route: reduced motion, Turnstile stubbed, page and console errors collected. */
async function contextFor({ viewport = { width: 1440, height: 900 }, look, ...rest } = {}) {
  const context = await pw.newContext({ viewport, reducedMotion: 'reduce', colorScheme: 'light', ...rest });
  await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  if (look) await withLook(context, look);
  return context;
}
const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : done()); f(n); }), n);

const watched = new WeakMap();
/** Load `path` and wait until everything on it has finished: the glass, ANNA, the artefacts, the drawings, the fonts. */
async function arrive(page, path) {
  if (!watched.has(page)) {
    const log = { path, errors: [] };
    watched.set(page, log);
    page.on('pageerror', (e) => log.errors.push(`${log.path}: ${e}`));
    page.on('console', (m) => m.type() === 'error' && log.errors.push(`${log.path}: ${m.text()}`));
  }
  const log = watched.get(page);
  log.path = path;
  const errors = (log.errors = []);
  await page.goto(url(path), { waitUntil: 'load' });
  // measured, not watched: no transition between a style a measurement adds or removes and what is read
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important} *, *::before, *::after { transition: none !important; }' });
  await page.evaluate(() => document.fonts.ready);
  // the artefacts and the drawings play once they are in view: bring each into view once
  const n = await page.locator('[data-play], .dwg').count();
  for (let i = 0; i < n; i++) {
    await page.locator('[data-play], .dwg').nth(i).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await frames(page, 2);
  }
  await page.waitForFunction(() => {
    if (document.querySelector('[data-glass="ribbed"]') && window.__glassReady !== true) return false;
    if (document.querySelector('.anna-window') && !window.__annaWindow?.state().done) return false;
    if ([...document.querySelectorAll('[data-play]')].some((p) => !p.classList.contains('done'))) return false;
    if ([...document.querySelectorAll('.dwg')].some((d) => !d.classList.contains('drawn'))) return false;
    return true;
  }, null, { timeout: 30000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page, 3);
  return errors;
}

// ---- pixels ----

const decode = (buf) => PNG.sync.read(buf);
const pixel = (img, x, y) => { const i = (Math.max(0, Math.min(img.height - 1, Math.round(y))) * img.width + Math.max(0, Math.min(img.width - 1, Math.round(x)))) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
/** The lowest contrast of `color` (a CSS colour, alpha blended) against every second pixel of `box` ([x, y, w, h]). */
function lowest(img, color, [x, y, w, h]) {
  const c = parseColor(color);
  let min = 99;
  for (let yy = Math.ceil(y); yy < y + h - 0.5; yy += 2) for (let xx = Math.ceil(x); xx < x + w - 0.5; xx += 2) {
    const bg = pixel(img, xx, yy);
    const fg = c.slice(0, 3).map((v, j) => v * c[3] + bg[j] * (1 - c[3]));
    min = Math.min(min, contrast(fg, bg));
  }
  return min;
}
const rgbOf = (s) => parseColor(s).slice(0, 3);

// ---------- day-night "Text on stone, measured in both looks" ----------

const HIDE_TEXT = '*, *::before, *::after, *::marker { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; text-decoration-color: transparent !important; } svg text, svg tspan { fill: transparent !important; stroke: transparent !important; }';

/**
 * Every text outside the glass (each text node's line boxes, and each SVG `text`), with its colour;
 * then all text made transparent and the page screenshotted one screen at a time, top to bottom;
 * each text's lowest contrast against the pixels behind it. `within` narrows it to one part.
 */
async function stoneContrast(page, { within = 'body', screens = true } = {}) {
  const n = await page.evaluate((within) => {
    const skip = '[data-glass], [data-glow], [data-day-night], .pc, script, style, noscript, template, astro-dev-toolbar, dialog';
    const visible = (el) => {
      if (getComputedStyle(el).visibility !== 'visible') return false;
      for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || +s.opacity === 0) return false; }
      return true;
    };
    const items = [];
    const scope = document.querySelector(within);
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const el = t.parentElement;
      if (!t.textContent.trim() || !el || el.closest(skip) || el.closest('svg') || !visible(el)) continue;
      items.push({ node: t, svg: false, el, color: getComputedStyle(el).color });
    }
    for (const t of scope.querySelectorAll('svg text')) {
      if (!t.textContent.trim() || t.closest(skip) || !visible(t)) continue;
      const fill = getComputedStyle(t).fill;
      if (/^rgb/.test(fill)) items.push({ node: t, svg: true, el: t, color: fill });
    }
    for (const it of items) {
      it.hue = !!it.el.closest('.hue-ink, [style*="color"]');
      it.inBar = !!it.el.closest('.bar');
      it.text = it.node.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
      it.where = `${it.el.tagName.toLowerCase()}${typeof it.el.className === 'string' && it.el.className ? `.${it.el.className.trim().split(/\s+/).join('.')}` : ''}`;
    }
    window.__stone = items;
    return items.length;
  }, within);
  const tag = await page.addStyleTag({ content: HIDE_TEXT });
  const min = new Map();
  try {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const { innerHeight: vh, bar } = await page.evaluate(() => ({ innerHeight, bar: document.querySelector('.bar').getBoundingClientRect().height }));
    const step = Math.max(200, vh - bar - 40);
    const tops = screens ? [] : [await page.evaluate(() => scrollY)];
    if (screens) for (let y = 0; ; y += step) { tops.push(Math.min(y, Math.max(0, height - vh))); if (y + vh >= height) break; }
    for (const top of tops) {
      if (screens) await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
      await frames(page, 2);
      const boxes = await page.evaluate(() => {
        const barB = document.querySelector('.bar').getBoundingClientRect().bottom;
        const out = [];
        window.__stone.forEach((it, i) => {
          let rs;
          if (it.svg) rs = [it.el.getBoundingClientRect()];
          else { const r = document.createRange(); r.selectNodeContents(it.node); rs = [...r.getClientRects()]; }
          rs = rs.filter((r) => r.width >= 2 && r.height >= 4 && r.left >= 0 && r.right <= innerWidth && r.top >= (it.inBar ? 0 : barB) && r.bottom <= innerHeight);
          if (rs.length) out.push({ i, rs: rs.map((r) => [r.left, r.top, r.width, r.height]) });
        });
        return out;
      });
      if (!boxes.length) continue;
      const img = decode(await page.screenshot());
      const meta = await page.evaluate(() => window.__stone.map(({ color, hue, text, where }) => ({ color, hue, text, where })));
      for (const { i, rs } of boxes) {
        const r = Math.min(...rs.map((b) => lowest(img, meta[i].color, b)));
        const prev = min.get(i);
        if (!prev || r < prev.ratio) min.set(i, { ...meta[i], ratio: +r.toFixed(2) });
      }
    }
  } finally {
    await tag.evaluate((t) => t.remove());
  }
  return { count: n, measured: [...min.values()] };
}

const STONE_ROUTES = ['/', '/projects', '/projects/Henk', '/projects/ClaudeSandbox', '/blog', '/blog/henk-watchdog', '/resume', '/contact'];
for (const path of STONE_ROUTES) {
  test(`Text on stone, measured in both looks: ${path} at 1440 and 390, by day and by night`, async (t) => {
    const context = await contextFor();
    const page = await context.newPage();
    const errors = await arrive(page, path);
    const results = [];
    for (const [width, height] of WIDTHS) {
      await page.setViewportSize({ width, height });
      await frames(page, 3);
      for (const look of ['day', 'night']) {
        await turn(page, look);
        const { measured } = await stoneContrast(page);
        results.push(...measured.map((m) => ({ ...m, width, look })));
        if (width <= 860) {
          // the open phone menu, on the first screen
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.click('.menu-btn');
          await page.waitForFunction(() => document.querySelector('.bar').classList.contains('open') && getComputedStyle(document.querySelector('.bar nav')).visibility === 'visible');
          await frames(page, 3);
          const menu = await stoneContrast(page, { within: '.bar nav', screens: false });
          assert.ok(menu.measured.length >= 4, `${path} ${width} ${look}: the open menu's links measured (${menu.measured.length})`);
          results.push(...menu.measured.map((m) => ({ ...m, width, look, menu: true })));
          await page.click('.menu-btn');
          await page.waitForFunction(() => !document.querySelector('.bar').classList.contains('open'));
        }
      }
    }
    await turn(page, 'day');
    await context.close();
    for (const look of ['day', 'night']) for (const [width] of WIDTHS) assert.ok(results.filter((r) => r.look === look && r.width === width).length >= 5, `${path} ${look} ${width}: texts measured`);
    assert.ok(results.some((r) => r.where.startsWith('p') && r.width === 1440), `${path}: the footer's line and other paragraphs measured`);
    const low = (rs) => rs.filter((r) => r.ratio < 4.5).map(({ look, width, where, text, color, ratio }) => ({ look, width, where, text, color, ratio }));
    assert.deepEqual(low(results.filter((r) => !(r.hue && r.look === 'night'))), [], `${path}: every text on stone at 4.5:1`);
    const hue = results.filter((r) => r.hue && r.look === 'night');
    if (hue.length) {
      await t.test(`${path}: the hue inks by night`, { todo: 'the hue inks\' night colour arrives in group 5 (5.5)' }, () => {
        assert.deepEqual(low(hue), []);
      });
    }
    assert.deepEqual(errors, []);
  });
}

// ---------- day-night "Focus is visible in both looks" ----------

/** The focused element's ring: its width, its colour, and the points just outside it. */
const ringOf = (page) => page.evaluate(() => {
  const el = document.activeElement, cs = getComputedStyle(el), r = el.getBoundingClientRect();
  let width = 0, color = null, out = 0;
  if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) {
    width = parseFloat(cs.outlineWidth); color = cs.outlineColor; out = Math.max(0, parseFloat(cs.outlineOffset) || 0) + width + 2;
  } else {
    // a ring drawn as a box-shadow with no blur and a spread: `[inset] 0 0 0 2px <colour>`
    const m = cs.boxShadow.match(/(rgba?\([^)]*\))\s+0px\s+0px\s+0px\s+([\d.]+)px(\s+inset)?|(inset\s+)?0px\s+0px\s+0px\s+([\d.]+)px\s+(rgba?\([^)]*\))/);
    if (m) { color = m[1] ?? m[6]; width = parseFloat(m[2] ?? m[5]); out = (m[3] || m[4]) ? 2 : width + 2; }
  }
  const pts = [];
  for (const f of [0.25, 0.5, 0.75]) {
    pts.push([r.left + r.width * f, r.top - out], [r.left + r.width * f, r.bottom + out - 1]);
    pts.push([r.left - out, r.top + r.height * f], [r.right + out - 1, r.top + r.height * f]);
  }
  return { tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', id: el.id, text: el.textContent.trim().slice(0, 30), visible: el.matches(':focus-visible'), width, color, pts: pts.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) };
});

async function measureFocus(page) {
  await page.evaluate(() => document.activeElement.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await frames(page, 2);
  const ring = await ringOf(page);
  const img = decode(await page.screenshot());
  const ratio = ring.color ? Math.min(...ring.pts.map(([x, y]) => contrast(rgbOf(ring.color), pixel(img, x, y)))) : 0;
  return { ...ring, ratio: +ratio.toFixed(2) };
}

for (const path of ['/', '/contact']) {
  test(`Focus is visible in both looks: ${path} at 1440, the bar's links, ${path === '/' ? 'a hero card' : 'the Name input'} and the footer's verse link`, async () => {
    const context = await contextFor();
    const page = await context.newPage();
    const errors = await arrive(page, path);
    const report = [];
    for (const look of ['day', 'night']) {
      await turn(page, look);
      await page.mouse.move(2, 2);
      // Tab from the top of the page: the skip link, the first stop, is where the keyboard starts
      // (the terminal, scrolled past on the way in, may hold the starting point otherwise)
      await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
      await page.focus('.skip');
      const target = path === '/' ? '.glass-card' : '#name';
      const seen = { bar: 0, target: false, foot: false };
      for (let k = 0; k < 120 && !seen.target; k++) {
        await page.keyboard.press('Tab');
        const where = await page.evaluate((target) => { const a = document.activeElement; return a.closest('.bar') ? 'bar' : a.matches(target) ? 'target' : a.closest('.foot') ? 'foot' : ''; }, target);
        if (where === 'bar' || where === 'target') { report.push({ look, where, ...(await measureFocus(page)) }); seen[where] = where === 'bar' ? seen.bar + 1 : true; }
      }
      assert.ok(seen.bar >= 4 && seen.target, `${look}: Tab reached the bar's links (${seen.bar}) and ${target}`);
      // the footer's verse link: Tab from the target on; on the homepage the terminal keeps Tab for
      // its completion, so there focus moves on from the keyboard's last stop by script (still a
      // keyboard focus: :focus-visible is asserted)
      if (path === '/') await page.evaluate(() => document.querySelector('.foot a').focus());
      for (let k = 0; k < 60 && !(await page.evaluate(() => !!document.activeElement.closest('.foot a'))); k++) await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => !!document.activeElement.closest('.foot a')), `${look}: the footer's verse link has focus`);
      report.push({ look, where: 'foot', ...(await measureFocus(page)) });
    }
    await context.close();
    const bad = report.filter((r) => !r.visible || r.width < 2 || r.ratio < 3).map(({ look, where, tag, cls, id, text, visible, width, color, ratio }) => ({ look, where, tag, cls, id, text, visible, width, color, ratio }));
    assert.deepEqual(bad, [], `every focus ring at least 2 px and 3:1 against the pixels just outside it`);
    assert.deepEqual(errors, []);
  });
}

// ---------- day-night "A page printed by night"; stone-resume "Print by night" ----------

test('A page printed by night: /blog/bible-tui and /resume, stored night, print with the day ink on a light ground, the switch not printed', async () => {
  const context = await contextFor({ look: 'night' });
  const page = await context.newPage();
  for (const path of ['/blog/bible-tui', '/resume']) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'night', `${path} loads by night`);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(29, 27, 25)', `${path} on screen: the night ground`);
    await page.emulateMedia({ media: 'print' });
    try {
      const p = await page.evaluate(() => ({
        ink: getComputedStyle(document.documentElement).getPropertyValue('--stone-ink').trim(),
        h1: getComputedStyle(document.querySelector('h1')).color,
        bg: getComputedStyle(document.body).backgroundColor,
        switches: [...document.querySelectorAll('[data-day-night]')].map((s) => getComputedStyle(s).display),
      }));
      assert.equal(p.ink.toLowerCase(), '#111110', `${path}: --stone-ink in print is the day ink`);
      assert.ok(['rgb(255, 255, 255)', 'rgb(238, 234, 227)'].includes(p.bg), `${path}: printed on white or the day ground (${p.bg})`);
      const k = contrast(rgbOf(p.h1), rgbOf(p.bg));
      assert.ok(k >= 4.5, `${path}: the h1 ${p.h1} on ${p.bg}: ${k.toFixed(2)}:1`);
      for (const d of p.switches) assert.equal(d, 'none', `${path}: the switch is not printed`);
    } finally {
      await page.emulateMedia({ media: null });
    }
  }
});

test('Print by night: /resume, stored night on a dark device, prints black type on white; no bar, footer, actions or page light; every role and certification', async () => {
  const context = await contextFor({ look: 'night', colorScheme: 'dark' });
  const page = await context.newPage();
  await page.goto(`${BASE}/resume`, { waitUntil: 'load' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'night');
  await page.emulateMedia({ media: 'print' });
  const p = await page.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    inks: [...document.querySelectorAll('main h1, main .cv-row h4, main p')].filter((el) => el.getClientRects().length > 0).map((el) => [el.tagName + '.' + el.className, getComputedStyle(el).color]),
    hidden: ['.bar', '.foot', '.cv-actions', '[data-page-light]'].map((s) => [s, document.querySelector(s) ? getComputedStyle(document.querySelector(s)).display : 'missing']),
    switches: [...document.querySelectorAll('[data-day-night]')].map((s) => getComputedStyle(s).display),
    text: document.querySelector('main').innerText,
  }));
  await page.emulateMedia({ media: null });
  assert.equal(p.bg, 'rgb(255, 255, 255)');
  assert.ok(p.inks.length >= experience.length + 2, `${p.inks.length} headings and paragraphs read`);
  for (const [el, c] of p.inks) assert.equal(c, 'rgb(0, 0, 0)', el);
  for (const [s, d] of p.hidden) assert.equal(d, 'none', `${s} in print`);
  for (const d of p.switches) assert.equal(d, 'none', 'the toggle is not printed');
  for (const e of experience) assert.ok(p.text.includes(e.role), `${e.role} printed`);
  for (const c of certifications) assert.ok(p.text.includes(c.name), `${c.name} printed`);
});

// ---------- day-night "No JavaScript, dark device" (the tokens and the glows) ----------

/** The colours in a computed background-image, as 'r,g,b' strings. */
const coloursIn = (img) => [...new Set([...img.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)].map((m) => `${m[1]},${m[2]},${m[3]}`))];
const glowColours = (key, look) => [...new Set((look === 'night' ? windowGlows[key].night : windowGlows[key].lights.map((l) => l.color)).map((c) => c.join()))];

test('No JavaScript, dark device: /, /projects and /blog/bible-tui take the night ground and the glows\' night colours; on a light device the day\'s', async () => {
  for (const [colorScheme, look] of [['dark', 'night'], ['light', 'day']]) {
    const context = await contextFor({ javaScriptEnabled: false, colorScheme });
    const page = await context.newPage();
    for (const path of ['/', '/projects', '/blog/bible-tui']) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
      const s = await page.evaluate(() => ({
        look: document.documentElement.getAttribute('data-look'),
        ground: getComputedStyle(document.body).backgroundColor,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        glows: [...document.querySelectorAll('[data-glow]')].map((g) => ({ key: g.dataset.glowKey, img: getComputedStyle(g).backgroundImage })),
        foot: document.querySelector('.foot p')?.textContent.replace(/\s+/g, ' ').trim(),
        verse: document.querySelector('.foot a')?.textContent.trim(),
      }));
      assert.equal(s.look, null, `${path}: no script ran`);
      assert.equal(s.ground, `rgb(${GROUND[look].join(', ')})`, `${path} on a ${colorScheme} device: the ${look} ground`);
      assert.equal(s.scheme, look === 'night' ? 'dark' : 'light', `${path}: color-scheme`);
      assert.ok(s.glows.length >= 1, `${path}: a window's glow`);
      for (const g of s.glows) assert.deepEqual(coloursIn(g.img).sort(), glowColours(g.key, look).sort(), `${path} ${g.key}: the ${look} colours`);
      assert.ok(s.foot.startsWith('Made in Utrecht by Ezra Hulsman.'), `${path}: the footer's line (${s.foot})`);
      assert.equal(s.verse, 'Proverbs 3:5-7');
    }
    await context.close();
  }
});

// ---------- glass-material: the frosted windows by night, and by day as before ----------

const GLASS_ROUTES = ['/', ...Object.keys(innerGlass).filter((r) => innerGlass[r].some((m) => m !== 'project-cards'))];
// Read once, on first use, by the three tests below (a `before` registered this late in the file
// would run before the browser is launched)
const G = {};
let reading = null;
const glassData = () => (reading ??= readGlass());
async function readGlass() {
  const context = await pw.browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light' });
  await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  const page = await context.newPage();
  const read = () => page.evaluate(() => {
    const parse = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--stone-ink').trim();
    return [...document.querySelectorAll('[data-glass="frosted"]')].filter((w) => !w.closest('dialog:not([open])')).map((w) => {
      const cs = getComputedStyle(w), after = getComputedStyle(w, '::after');
      const glow = w.parentElement.querySelector(':scope > [data-glow]');
      const inside = [...w.querySelectorAll('*')].map((el) => {
        const s = getComputedStyle(el);
        const borders = ['Top', 'Right', 'Bottom', 'Left'].filter((side) => parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none').map((side) => s[`border${side}Color`]);
        return { el: `${el.tagName}.${typeof el.className === 'string' ? el.className : ''}`, mini: !!el.closest('.glass-card'), bg: s.backgroundColor, shadow: s.boxShadow, borders };
      });
      return {
        cls: w.className, project: w.classList.contains('pj-window'), bg: cs.backgroundColor, rgba: parse(cs.backgroundColor),
        blur: cs.backdropFilter, grain: +after.opacity, glow: glow && { key: glow.dataset.glowKey, img: getComputedStyle(glow).backgroundImage, z: +getComputedStyle(glow).zIndex, below: +getComputedStyle(w).zIndex },
        inside, ink,
      };
    });
  });
  for (const path of GLASS_ROUTES) {
    const errors = await arrive(page, path);
    G[path] = { day: await read() };
    await turn(page, 'night');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await frames(page, 2);
    G[path].night = await read();
    G[path].errors = errors;
  }
  await context.close();
}

const nightBody = (w) => w.rgba.length === 4 ? w.rgba : [...w.rgba, 1];

test('A dark body, still glass: every frosted window by night, dark and translucent, blurring, its grain at 0.08, over its glow\'s night colours', async () => {
  await glassData();
  let n = 0;
  for (const path of GLASS_ROUTES) {
    assert.ok(G[path].night.length >= 1, `${path}: a frosted window`);
    for (const w of G[path].night) {
      n++;
      const where = `${path} .${w.cls.split(' ').join('.')}`;
      const [r, g, b, a] = nightBody(w);
      assert.ok(r <= 80 && g <= 80 && b <= 80, `${where}: a dark body (${w.bg})`);
      assert.ok(a >= 0.3 && a <= (w.project ? 0.52 : 0.6), `${where}: translucent (${a})`);
      assert.match(w.blur, /blur\(\d/, `${where}: still blurs`);
      assert.equal(w.grain, 0.08, `${where}: the grain by night`);
      assert.ok(w.glow, `${where}: a [data-glow] beneath it`);
      assert.ok(w.glow.z < w.glow.below, `${where}: the glow beneath the window`);
      assert.ok(w.glow.key in windowGlows, `${where}: the glow names its config (${w.glow.key})`);
      assert.deepEqual(coloursIn(w.glow.img).sort(), glowColours(w.glow.key, 'night').sort(), `${where}: the glow's night colours`);
    }
  }
  assert.ok(n >= 15, `${n} windows read`);
  for (const path of GLASS_ROUTES) assert.deepEqual(G[path].errors, [], path);
});

test('No day wash left inside: no white wash and no ink-coloured shadow or border in any frosted window by night', async (t) => {
  await glassData();
  const bad = [], minis = [];
  for (const path of GLASS_ROUTES) {
    for (const w of G[path].night) {
      const ink = rgbOf(w.ink).join();
      for (const el of w.inside) {
        const c = parseColor(el.bg);
        // a pane of the terminal's reflection draws its card's ground: the cards' night sets are group 5's
        if (el.mini) { if (c && c[3] >= 0.2 && c.slice(0, 3).every((v) => v >= 200)) minis.push(`${path} ${el.el}: background ${el.bg}`); continue; }
        if (c && c[3] >= 0.2 && c.slice(0, 3).every((v) => v >= 200) && c.slice(0, 3).join() !== ink) bad.push(`${path} ${el.el}: background ${el.bg}`);
        if (/rgba?\(17, 17, 16[,)]/.test(el.shadow)) bad.push(`${path} ${el.el}: box-shadow ${el.shadow}`);
        for (const bc of el.borders) if (/^rgba?\(17, 17, 16[,)]/.test(bc)) bad.push(`${path} ${el.el}: border ${bc}`);
      }
    }
  }
  assert.deepEqual(bad, []);
  await t.test('the terminal\'s reflection by night', { todo: 'the cards\' night sets arrive in group 5 (5.4 to 5.6)' }, () => {
    assert.deepEqual(minis, []);
  });
});

test('The day\'s glass did not move: the homepage\'s windows at 0.42, the project windows at 0.32, by day', async () => {
  await glassData();
  const home = G['/'].day.filter((w) => !w.project);
  assert.ok(home.length >= 2);
  for (const w of home) assert.equal(w.bg, 'rgba(250, 248, 244, 0.42)', w.cls);
  const projects = G['/projects/Henk'].day.filter((w) => w.project);
  assert.ok(projects.length >= 1);
  for (const w of projects) assert.equal(w.bg, 'rgba(250, 248, 244, 0.32)', w.cls);
  for (const path of GLASS_ROUTES) for (const w of G[path].day) assert.equal(w.grain, 0.55, `${path} ${w.cls}: the day's grain`);
});

test('The dialog by night, and its panel by day as before: /projects/Henk at 390, opened through "View larger"', async () => {
  const context = await contextFor({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = await arrive(page, '/projects/Henk');
  const open = async () => {
    await page.locator('.art .dv-open').first().click();
    await page.waitForFunction(() => document.querySelector('dialog[data-glass-moment="diagram"]').open);
    await frames(page, 2);
    const s = await page.evaluate(() => {
      const d = document.querySelector('dialog[data-glass-moment="diagram"]');
      return { backdrop: getComputedStyle(d, '::backdrop').backgroundColor, panel: getComputedStyle(d.querySelector('.dv-panel')).backgroundColor };
    });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog[data-glass-moment="diagram"]').open);
    return s;
  };
  const day = await open();
  await turn(page, 'night');
  const night = await open();
  await context.close();
  assert.equal(day.panel, 'rgba(250, 248, 244, 0.82)', 'the day\'s panel did not move');
  assert.equal(night.backdrop, 'rgba(29, 27, 25, 0.6)', 'the backdrop: the night ground at 60%');
  const [r, g, b, a] = parseColor(night.panel);
  assert.ok(r <= 80 && g <= 80 && b <= 80 && a >= 0.8, `the panel by night: ${night.panel}`);
  assert.deepEqual(errors, []);
});

// ---------- stone-blog "Code by night" ----------

test('Code by night: /blog/henk-watchdog at 1440 and 390, every code span in the night artefact ink at 4.5:1, inline code in the night ink', async () => {
  const context = await contextFor();
  const page = await context.newPage();
  const errors = await arrive(page, '/blog/henk-watchdog');
  await turn(page, 'night');
  const report = [];
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    await frames(page, 3);
    const want = await page.evaluate(() => {
      const probe = document.createElement('span'); probe.style.color = 'var(--glass-ink-text)'; document.body.append(probe);
      const c = getComputedStyle(probe).color; probe.remove(); return c;
    });
    const inks = await page.$$eval('.art-code pre, .art-code pre *', (els) => [...new Set(els.map((e) => getComputedStyle(e).color))]);
    assert.deepEqual(inks, [want], `${width}: every code span in --glass-ink-text by night (${want})`);
    const inline = await page.$$eval('.art .prose code', (els) => els.filter((e) => !e.closest('pre')).map((e) => getComputedStyle(e).color));
    for (const c of inline) assert.equal(c, 'rgb(238, 234, 227)', `${width}: inline code on stone in the night ink`);
    const n = await page.locator('.art-code [data-glass="frosted"]').count();
    assert.ok(n >= 1, 'code windows');
    for (let i = 0; i < n; i++) {
      const W = page.locator('.art-code [data-glass="frosted"]').nth(i);
      await W.evaluate((w) => w.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await frames(page, 2);
      const boxes = await W.evaluate((w) => {
        const bar = document.querySelector('.bar').getBoundingClientRect().bottom, out = [];
        const walker = document.createTreeWalker(w.querySelector('pre'), NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          if (!t.textContent.trim()) continue;
          const r = document.createRange(); r.selectNodeContents(t);
          for (const b of r.getClientRects()) if (b.width >= 2 && b.top >= bar && b.bottom <= innerHeight) out.push({ color: getComputedStyle(t.parentElement).color, box: [b.left, b.top, b.width, b.height], text: t.textContent.trim().slice(0, 30) });
        }
        return out;
      });
      const tag = await page.addStyleTag({ content: HIDE_TEXT });
      await frames(page, 2);
      const img = decode(await page.screenshot());
      await tag.evaluate((t) => t.remove());
      for (const b of boxes) report.push({ width, window: i, text: b.text, ratio: +lowest(img, b.color, b.box).toFixed(2) });
    }
  }
  await context.close();
  assert.ok(report.length > 5, `${report.length} code lines measured`);
  const low = report.filter((r) => r.ratio < 4.5);
  assert.deepEqual(low, []);
  assert.deepEqual(errors, []);
});
