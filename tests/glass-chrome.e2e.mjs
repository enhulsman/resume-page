// The shared chrome in a real browser (openspec stone-glass-homepage, "Shared chrome on every page"
// and "Phones reach every page from the bar"): the stone ground, the stone bar and footer on every
// page, no drawing-sheet frame, a dark device's night look with no theme button in the bar (openspec
// day-night, stone-homepage "Dark device"), and the phone menu. Needs a running site:
//   BASE=http://127.0.0.1:4399 node --test --test-concurrency=1 tests/glass-chrome.e2e.mjs
// Every wait is on state (load, fonts, the menu's open state, the URL), never a fixed sleep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { footer, siteNav } from '../src/config/home.ts';
import site from '../src/config/site.ts';
import { pageLights } from '../src/config/glass.ts';

const BASE = process.env.BASE || 'http://localhost:4321';
const PAGES = ['/', '/projects', '/projects/Henk', '/blog', '/blog/bible-tui', '/resume', '/contact'];
const INNER = PAGES.filter((p) => p !== '/');
const STONE = 'rgb(238, 234, 227)';
const LINKS = [['Projects', '/projects'], ['Blog', '/blog'], ['Résumé', '/resume'], ['Contact', '/contact']];

const pw = useBrowser({ args: SWIFTSHADER });

async function open(path, { width = 1440, height = 900, colorScheme = 'light', storage } = {}) {
  const context = await pw.newContext({ viewport: { width, height }, colorScheme });
  if (storage) await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  const page = await context.newPage();
  // the homepage's light held still (?t=): these checks are about the chrome, and a screenshot or a
  // click under swiftshader waits on every frame of a running light (a 3 px screenshot: ~1.4 s
  // against ~0.1 s; the whole screen: ~20 s against ~0.4 s, measured 2026-11-10). /projects has
  // ribbed cards too since stone-inner-pages chunk 9, so its light is held the same way.
  await page.goto(BASE + path + (path === '/' || path === '/projects' ? '?t=2.4' : ''), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  return { context, page };
}
const norm = (s) => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const bodyGround = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('the config holds the chrome\'s words: the four page links, "Get in touch", and the footer', () => {
  assert.deepEqual(siteNav.links.map((l) => [l.label, l.href]), LINKS);
  assert.deepEqual([siteNav.cta.label, siteNav.cta.href], ['Get in touch', '/contact']);
  assert.equal(footer.line, 'Made in Utrecht by');
  assert.equal(footer.verse, 'Proverbs 3:5-7');
  // openspec day-night (task 6.1): the switch's name, the toggle's one line of outsider text
  assert.equal(footer.switch, 'Dark mode');
});

for (const path of PAGES) {
  test(`no sheet frame on ${path}: no .frame, and the ground at the viewport edges is stone`, async () => {
    const { context, page } = await open(path);
    const frames = await page.locator('.frame').count();
    assert.equal(await bodyGround(page), STONE);
    // the edges below the bar, in pixels: the old frame drew ink lines there and the green
    // table past them; the stone page shows its own ground to the very edge
    const { w, h, top } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, top: Math.ceil(document.querySelector('.bar').getBoundingClientRect().bottom) + 1 }));
    const off = [];
    for (const x of [0, w - 3]) {
      const png = (await page.screenshot({ clip: { x, y: top, width: 3, height: h - top } })).toString('base64');
      off.push(await page.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 238) > 2 || Math.abs(d[i + 1] - 234) > 2 || Math.abs(d[i + 2] - 227) > 2) n++;
        return n;
      }, png));
    }
    await context.close();
    assert.equal(frames, 0, 'no .frame element');
    assert.deepEqual(off, [0, 0], 'pixels at the left and right edges that are not #EEEAE3');
  });
}

/** Each inner page's bar links at 1440, as the chrome test below reads them. */
const barLinks = {};

for (const path of INNER) {
  test(`${path} carries the chrome: stone ground, the bar with the name and its links, the stone footer`, async () => {
    const { context, page } = await open(path);
    assert.equal(await bodyGround(page), STONE);
    assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^"?Archivo/);
    // the bar: "EH." with the full name beside it, on one line, linking home
    const name = page.locator('.bar .bar-name');
    assert.equal(await name.getAttribute('href'), '/');
    assert.equal(norm(await name.locator('.sig').innerText()), 'EH.');
    assert.equal(norm(await name.innerText()).replace(/^EH\.\s*/, ''), site.name);
    const [sig, full] = await name.evaluate((a) => {
      const s = a.querySelector('.sig').getBoundingClientRect();
      const r = document.createRange(); r.setStart(a.lastChild, 0); r.setEnd(a.lastChild, a.lastChild.length);
      const n = r.getBoundingClientRect();
      return [{ r: s.right, t: s.top, b: s.bottom }, { l: n.left, t: n.top, b: n.bottom }];
    });
    assert.ok(full.l >= sig.r - 0.5, 'the name sits beside the mark, after it');
    assert.ok(full.t < sig.b && full.b > sig.t, 'on the same line');
    assert.equal(await page.getByRole('link', { name: site.name, exact: true }).count(), 1, 'read out as the name alone');
    // the four page links and "Get in touch", all visible at desktop width
    const nav = page.locator('.bar nav a');
    assert.deepEqual((await nav.allInnerTexts()).map(norm), LINKS.map((l) => l[0]));
    assert.deepEqual(await nav.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), LINKS.map((l) => l[1]));
    for (const a of await nav.all()) assert.equal(await a.isVisible(), true);
    const cta = page.locator('.bar a', { hasText: 'Get in touch' });
    assert.equal(await cta.count(), 1);
    assert.equal(await cta.getAttribute('href'), '/contact');
    assert.equal(await cta.isVisible(), true);
    assert.match(await page.locator('.bar').evaluate((b) => getComputedStyle(b).fontFamily), /^"?Archivo/);
    // where each link sits, and the one you are on, for the test below: read on this same load
    barLinks[path] = await nav.evaluateAll((as) => as.map((a) => ({
      left: a.getBoundingClientRect().left, width: a.getBoundingClientRect().width,
      current: a.getAttribute('aria-current') === 'page', weight: +getComputedStyle(a).fontWeight,
    })));
    // the footer, from config: the line, the name and its full stop, then the verse as a link
    const foot = page.locator('footer.foot');
    assert.equal(await foot.count(), 1);
    assert.equal(norm(await foot.innerText()), `Made in Utrecht by ${site.name}. Proverbs 3:5-7`);
    assert.equal(await foot.locator('a', { hasText: 'Proverbs 3:5-7' }).getAttribute('href'), site.quoteUrl);
    assert.doesNotMatch(await foot.innerText(), /dimension|perspective|Drawn/);
    assert.match(await foot.evaluate((f) => getComputedStyle(f).fontFamily), /^"?Archivo/);
    // and the day/night switch (openspec day-night, stone-homepage "Inner pages carry the chrome"):
    // exactly one switch in the footer, named from config, after the line
    const sw = foot.locator('button[role="switch"]');
    assert.equal(await sw.count(), 1, 'one switch in the footer');
    assert.equal(await sw.getAttribute('aria-label'), footer.switch);
    assert.match(await sw.getAttribute('aria-checked'), /^(true|false)$/);
    assert.equal(await foot.evaluate((f) => !!(f.querySelector('p').compareDocumentPosition(f.querySelector('button[role="switch"]')) & Node.DOCUMENT_POSITION_FOLLOWING)), true, 'the line comes first');
    await context.close();
  });
}

test('the bar holds still between pages: each link at the same x and width on every inner page at 1440; the one you are on in 800', () => {
  const MOVE = ['/projects', '/blog', '/resume', '/contact'];
  assert.deepEqual(Object.keys(barLinks).sort(), [...INNER].sort(), 'every inner page read');
  const first = barLinks[INNER[0]];
  for (const path of INNER) {
    barLinks[path].forEach((l, i) => {
      assert.equal(l.left, first[i].left, `${path}: ${LINKS[i][0]} starts at ${l.left}, on ${INNER[0]} at ${first[i].left}`);
      assert.equal(l.width, first[i].width, `${path}: ${LINKS[i][0]} is ${l.width} wide, on ${INNER[0]} ${first[i].width}`);
    });
  }
  for (const path of MOVE) {
    const i = LINKS.findIndex((l) => l[1] === path);
    assert.deepEqual(barLinks[path].map((l) => l.current), LINKS.map((_, k) => k === i), `${path}: only its own link is current`);
    assert.deepEqual(barLinks[path].map((l) => l.weight === 800), LINKS.map((_, k) => k === i), `${path}: its own link in 800, the others lighter`);
  }
});

// Rewritten for openspec day-night (decision 16 December 2026: the site has a night look), as
// stone-homepage "Dark device": a dark device with nothing stored under `look` gives the night look,
// and so does one that still holds the old site's leftover `theme` = `light`; the bar holds no theme
// button, and the body takes the night ground.
for (const path of PAGES) {
  test(`Dark device on ${path}: night with nothing stored and with the old theme=light, no theme button`, async (t) => {
    for (const storage of [undefined, { theme: 'light' }]) {
      const { context, page } = await open(path, { colorScheme: 'dark', storage });
      const ground = await bodyGround(page);
      const look = await page.evaluate(() => document.documentElement.dataset.look ?? null);
      const stored = await page.evaluate(() => localStorage.getItem('look'));
      const buttons = await page.locator('.theme, .bar button[aria-pressed], .lamp, .bar [role="switch"]').count();
      const theme = await page.evaluate(() => document.documentElement.dataset.theme ?? null);
      const metas = await page.$$eval('meta[name="theme-color"]', (ms) => ms.map((m) => m.content));
      await context.close();
      const how = storage ? 'theme=light left over' : 'nothing stored';
      assert.equal(look, 'night', `${how}: data-look`);
      assert.equal(stored, null, `${how}: following the device stores nothing`);
      assert.equal(buttons, 0, `${how}: no theme button in the bar`);
      assert.equal(theme, null, `${how}: the old data-theme is not set`);
      assert.deepEqual(metas, ['#1D1B19', '#1D1B19'], `${how}: the browser bar takes the night ground`);
      await t.test(`${how}: the body is #1D1B19`, () => {
        assert.equal(ground, 'rgb(29, 27, 25)');
      });
    }
  });
}

for (const path of PAGES) {
  test(`at 390 x 844 every page is reached from ${path} through the menu, with no sideways scroll`, async () => {
    for (const [label, href] of LINKS) {
      const { context, page } = await open(path, { width: 390, height: 844 });
      const btn = page.locator('.bar .menu-btn');
      // the mark and "Get in touch" stay in the bar; the links fold into the menu
      assert.equal(await page.locator('.bar .bar-name .sig').isVisible(), true, 'EH. visible');
      assert.equal(await page.locator('.bar a', { hasText: 'Get in touch' }).isVisible(), true, 'Get in touch visible');
      assert.equal(await btn.isVisible(), true, 'the menu button');
      assert.equal(await page.locator('.bar nav a').first().isVisible(), false, 'links folded away');
      await btn.click();
      assert.equal(await btn.getAttribute('aria-expanded'), 'true');
      const link = page.locator('.bar nav a', { hasText: label });
      await link.waitFor({ state: 'visible' });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, `${path}: ${over}px of sideways scroll with the menu open`);
      await link.click();
      // reached once the browser has committed to the new page's URL; waiting for its load event too
      // (and /projects drawing its cards) adds nothing to what this checks
      await page.waitForURL(new RegExp(`${href.replace('/', '\\/')}\\/?$`), { waitUntil: 'commit' });
      await context.close();
    }
  });
}

test('keyboard order: on /projects at 390 x 844, Enter on the menu button, then Tab, lands on Projects', async () => {
  const { context, page } = await open('/projects', { width: 390, height: 844 });
  await page.locator('.bar .menu-btn').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.bar .menu-btn').getAttribute('aria-expanded') === 'true');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => ({ text: document.activeElement.textContent.trim(), href: document.activeElement.getAttribute('href'), inNav: !!document.activeElement.closest('.bar nav') }));
  await context.close();
  assert.deepEqual(focused, { text: 'Projects', href: '/projects', inNav: true });
});

// ---- the current page in weight, a glow under the pointer (Ezra, 2026-11-11: sketch B3 b with c on hover) ----

for (const [path, label] of LINKS.map(([l, p]) => [p, l])) {
  test(`${path}: its own link is set in weight, not underlined, still aria-current; the others regular`, async () => {
    const { context, page } = await open(path);
    const links = await page.$$eval('.bar nav a', (as) => as.map((a) => ({ text: a.textContent.trim(), current: a.getAttribute('aria-current'), weight: +getComputedStyle(a).fontWeight, line: getComputedStyle(a).textDecorationLine })));
    await context.close();
    assert.deepEqual(links.filter((l) => l.current).map((l) => [l.text, l.current]), [[label, 'page']]);
    const cur = links.find((l) => l.current);
    assert.ok(cur.weight >= 700, `${label}: weight ${cur.weight}`);
    assert.equal(cur.line, 'none', `${label}: no underline`);
    for (const l of links.filter((x) => !x.current)) assert.ok(l.weight <= 500, `${l.text}: weight ${l.weight}`);
  });
}

test('the homepage marks no link as current', async () => {
  const { context, page } = await open('/');
  const n = await page.locator('.bar nav a[aria-current]').count();
  await context.close();
  assert.equal(n, 0);
});

test('a glow under the pointer: resting on "Blog" lights a soft glow behind it alone; it goes when the pointer leaves', async () => {
  const { context, page } = await open('/projects');
  const glows = () => page.$$eval('.bar nav a', (as) => as.map((a) => { const b = getComputedStyle(a, '::before'); return { text: a.textContent.trim(), op: +b.opacity, img: b.backgroundImage }; }));
  const rest = await glows();
  assert.ok(rest.every((g) => g.op === 0), `none at rest: ${JSON.stringify(rest)}`);
  await page.hover('.bar nav a[href="/blog"]');
  await page.waitForFunction(() => +getComputedStyle(document.querySelector('.bar nav a[href="/blog"]'), '::before').opacity > 0.5, null, { timeout: 3000 }).catch(() => {});
  const on = await glows();
  const blog = on.find((g) => g.text === 'Blog');
  assert.ok(blog.op > 0.5, `Blog glows: ${blog.op}`);
  assert.match(blog.img, /radial-gradient/);
  assert.ok(on.filter((g) => g.text !== 'Blog').every((g) => g.op === 0), 'no other link glows');
  // the glow fades to nothing: its last stop is transparent
  assert.match(blog.img, /(transparent|rgba\([^)]*,\s*0\))\)?\s*\)?$/);
  await page.mouse.move(700, 600);
  await page.waitForFunction(() => +getComputedStyle(document.querySelector('.bar nav a[href="/blog"]'), '::before').opacity === 0, null, { timeout: 3000 }).catch(() => {});
  const off = await glows();
  await context.close();
  assert.ok(off.every((g) => g.op === 0), `gone: ${JSON.stringify(off)}`);
});

// ---- each link its own light (openspec stone-inner-pages, stone-homepage: the hero's four lights
// in card order, from pageLights; Ezra, 2026-11-10 "Bar hover colours") ----

const firstRgb = (img) => { const m = img.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/); return m ? [+m[1], +m[2], +m[3]] : null; };

test('each link its own light: on /resume, resting on each link in turn lights its own page\'s near colour from pageLights, no two alike', async () => {
  const { context, page } = await open('/resume');
  const seen = [];
  for (const l of siteNav.links) {
    const sel = `.bar nav a[href="${l.href}"]`;
    await page.hover(sel);
    await page.waitForFunction((s) => +getComputedStyle(document.querySelector(s), '::before').opacity > 0.5, sel, { timeout: 3000 }).catch(() => {});
    const g = await page.$eval(sel, (a) => { const b = getComputedStyle(a, '::before'); return { op: +b.opacity, img: b.backgroundImage }; });
    assert.ok(g.op > 0.5, `${l.label} lit: ${g.op}`);
    assert.match(g.img, /radial-gradient/, `${l.label}: a radial gradient`);
    assert.deepEqual(firstRgb(g.img), pageLights[l.id].near, `${l.label}: ${g.img}`);
    seen.push(firstRgb(g.img).join(','));
  }
  await context.close();
  assert.equal(new Set(seen).size, siteNav.links.length, `no two links share a colour: ${seen.join(' | ')}`);
  // the four lights are the hero's, in card order
  assert.deepEqual(siteNav.links.map((l) => l.id), ['projects', 'blog', 'resume', 'contact']);
});

test('not on a phone: on /blog at 860 x 900 and at 390 x 844 with the menu open, no link\'s glow is drawn', async () => {
  const { context, page } = await open('/blog', { width: 860, height: 900 });
  const shown = () => page.$$eval('.bar nav a', (as) => as.map((a) => [a.textContent.trim(), getComputedStyle(a, '::before').display]));
  const at860 = await shown();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.bar .menu-btn').click();
  await page.waitForFunction(() => document.querySelector('.bar .menu-btn').getAttribute('aria-expanded') === 'true');
  const at390 = await shown();
  await context.close();
  assert.equal(at860.length, 4);
  for (const [t, d] of [...at860, ...at390]) assert.equal(d, 'none', `${t}: ::before display ${d}`);
});

test('as a real phone (mobile viewport) every page keeps its 390 px layout: nothing in the chrome, the menu\'s glows included, widens it', async () => {
  for (const path of PAGES) {
    const context = await pw.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    // the light held still on the two pages with ribbed glass, as in open()
    await page.goto(BASE + path + (path === '/' || path === '/projects' ? '?t=2.4' : ''), { waitUntil: 'load' });
    const w = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
    await context.close();
    assert.deepEqual(w, [390, 390], path);
  }
});
