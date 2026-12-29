// A project card opens into its page: the pressed title travels word by word to
// the page's head and the card's light to the page's window; Back runs the same road home. Cross-
// document view transitions, so a browser without them just opens the page. Needs a running site:
//   BASE=http://127.0.0.1:4399 node --test tests/card-to-page.e2e.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser } from './lib/browser.mjs';

const BASE = process.env.BASE || 'http://localhost:4321';
// not the glass files' SwiftShader flags: with them a page change takes seconds and Chrome drops the transition
const pw = useBrowser();

/** Records, in every document, what each arriving transition moved. */
const watch = () => addEventListener('pagereveal', (e) => {
  const log = (window.__reveal = { vt: !!e.viewTransition, names: [], done: false });
  if (!e.viewTransition) return;
  e.viewTransition.ready.then(() => {
    log.names = [...new Set(document.getAnimations().map((a) => a.effect?.pseudoElement).filter((p) => /group\((carry|light)/.test(p ?? '')))].map((p) => p.replace(/.*\((.*)\)/, '$1')).sort();
    log.moves = document.getAnimations().filter((a) => /group\((carry|light)/.test(a.effect?.pseudoElement ?? '')).length;
  }, (err) => { log.error = String(err); });
  e.viewTransition.finished.then(() => { log.done = true; }, () => { log.done = true; });
});

/** A browser without WebGL: the panes keep their soft gradient. */
function noGL() {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/i.test(kind) ? null : orig.call(this, kind, ...rest); };
}

async function open(path, { width = 1440, height = 900, motion = 'no-preference', glass = true } = {}) {
  const context = await pw.newContext({ viewport: { width, height }, reducedMotion: motion });
  await context.addInitScript(watch);
  if (!glass) await context.addInitScript(noGL); // the names are the subject; drawn in software the glass takes seconds a page
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + path, { waitUntil: 'load' });
  return { page, errors, close: () => context.close() };
}
const settled = async (page) => { await page.waitForFunction(() => window.__reveal && (!window.__reveal.vt || window.__reveal.done)); return page.evaluate(() => window.__reveal); };
/** At this path: some servers add the closing slash (Cloudflare), some do not (astro preview). */
const at = (path) => (url) => url.pathname.replace(/\/$/, '') === path;
const go = async (page, sel, url) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.locator(sel).first().click(); await page.waitForURL(url); return settled(page); };
/** Nothing of the trick may stay behind in the page. */
const clean = (page) => page.evaluate(() => ({ named: [...document.querySelectorAll('[style*="view-transition-name"]')].length, split: document.querySelectorAll('[data-carry-word]').length }));

/** The names a title's words travel under: by their letters, so the two spellings of a title meet. */
const words = (t) => t.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean).map((w) => `carry-${w}-1`);

for (const width of [1440, 390]) test(`a card's title and light travel to its page and home again (${width})`, async () => {
  const { page, errors, close } = await open('/projects', { width, glass: false });
  const card = '.pc[data-project="henk"]';
  const title = (await page.locator(`${card} .pc-title`).textContent()).trim();
  const there = await go(page, card, at('/projects/Henk'));
  assert.ok(there.vt, 'a transition ran'); assert.equal(there.error, undefined);
  if (width > 760) assert.ok(there.names.includes('light'), 'the light travels');
  for (const w of words(title)) assert.ok(there.names.includes(w), w);
  assert.deepEqual(await clean(page), { named: 0, split: 0 });
  assert.match(await page.locator('.art-title').textContent(), /^Henk — Homelab Agent$/, 'the page keeps its own spelling');
  await page.goBack(); await page.waitForURL(at('/projects'));
  const home = await settled(page);
  assert.equal(home.error, undefined);
  assert.ok(home.vt); for (const w of words(title)) assert.ok(home.names.includes(w), `back: ${w}`);
  assert.deepEqual(await clean(page), { named: 0, split: 0 });
  assert.equal((await page.locator(`${card} .pc-title`).textContent()).trim(), title);
  assert.deepEqual(errors, []); await close();
});

test('every project page takes its title over, and the light where it has a window', async () => {
  const { page, errors, close } = await open('/projects', { glass: false });
  const cards = await page.locator('.pc').evaluateAll((els) => els.map((e) => ({ id: e.dataset.project, href: e.getAttribute('href'), title: e.querySelector('.pc-title').textContent.trim() })));
  assert.ok(cards.length >= 8);
  for (const c of cards) {
    const r = await go(page, `.pc[data-project="${c.id}"]`, at(c.href));
    assert.equal(r.error, undefined, c.id);
    const pageTitle = await page.locator('.art-title').textContent();
    const hasWindow = await page.locator('.art-window').count();
    assert.ok(r.vt, `${c.id}: a transition ran`);
    const shared = words(c.title).filter((x) => words(pageTitle).includes(x));
    assert.ok(shared.length > 0, `${c.id}: card and page share a word`);
    for (const x of shared) assert.ok(r.names.includes(x), `${c.id}: ${x}`);
    if (hasWindow) assert.ok(r.names.includes('light'), c.id);
    await page.goto(BASE + '/projects', { waitUntil: 'load' });
  }
  assert.deepEqual(errors, []); await close();
});

test("ANNA's title and window travel as well", async () => {
  const { page, close } = await open('/projects', { glass: false });
  const r = await go(page, '.pi-lead-title a', at('/projects/AnnaAssistant'));
  assert.ok(r.names.some((x) => x.startsWith('carry-')) && r.names.includes('light')); await close();
});

test('other links, reduced motion and direct visits stay as they were', async () => {
  let s = await open('/projects', { glass: false });
  assert.equal((await settled(s.page)).vt, false, 'direct visit');
  assert.equal((await go(s.page, '.bar a[href="/blog"]', at('/blog'))).vt, false, 'to the blog'); await s.close();
  s = await open('/projects', { motion: 'reduce', glass: false });
  assert.equal((await go(s.page, '.pc[data-project="henk"]', at('/projects/Henk'))).vt, false, 'reduced motion'); await s.close();
});

// The homepage: its hero cards, and the project titles further down, open into their pages the same way.
const hero = (href) => `.hero a.glass-card[href="${href}"]`;
for (const width of [1440, 390]) test(`a homepage card's title and glass travel to its page and home again (${width})`, async () => {
  const { page, errors, close } = await open('/', { width, glass: false });
  const card = hero('/projects/Henk');
  const there = await go(page, card, at('/projects/Henk'));
  assert.ok(there.vt); assert.equal(there.error, undefined);
  assert.ok(there.names.includes('carry-henk-1')); assert.ok(there.names.includes('light'));
  assert.deepEqual(await clean(page), { named: 0, split: 0 });
  await page.goBack(); await page.waitForURL(at(''));
  const home = await settled(page);
  assert.ok(home.vt); assert.equal(home.error, undefined);
  assert.ok(home.names.includes('carry-henk-1')); assert.ok(home.names.includes('light'));
  assert.deepEqual(await clean(page), { named: 0, split: 0 });
  assert.equal((await page.locator(`${card} .title`).textContent()).trim(), 'Henk');
  assert.deepEqual(errors, []); await close();
});

test('every homepage link to a project takes its title over', async () => {
  const { page, errors, close } = await open('/', { glass: false });
  const find = '.hero a.glass-card, .pj-grid .title a';
  const links = await page.locator(find).evaluateAll((els) => els.map((e) => ({ href: e.getAttribute('href'), title: (e.querySelector('.title') ?? e).textContent.trim() })));
  assert.ok(links.length >= 8);
  for (const [i, l] of links.entries()) {
    if (!/^\/projects\/[^/]+$/.test(l.href)) continue;
    await page.locator(find).nth(i).scrollIntoViewIfNeeded();
    await page.locator(find).nth(i).click(); await page.waitForURL(at(l.href));
    const r = await settled(page), pageTitle = await page.locator('.art-title').textContent();
    const shared = words(l.title).filter((x) => words(pageTitle).includes(x));
    assert.ok(shared.length > 0, `${l.title}: the link and the page share a word`);
    assert.ok(r.vt, l.title); assert.equal(r.error, undefined, l.title);
    for (const x of shared) assert.ok(r.names.includes(x), `${l.title}: ${x}`);
    await page.goto(BASE + '/', { waitUntil: 'load' });
  }
  assert.deepEqual(errors, []); await close();
});

test('the link that was pressed is the one that travels', async () => {
  // tall enough that Henk's hero card and Henk's chapter are both on screen
  const { page, close } = await open('/', { height: 3200, glass: false });
  await page.evaluate(() => addEventListener('pageswap', () => { const el = [...document.querySelectorAll('[style*="view-transition-name: light"]')]; sessionStorage.light = el.map((e) => e.className).join('|'); }));
  await go(page, '.pj-henk .title a', at('/projects/Henk'));
  assert.match(await page.evaluate(() => sessionStorage.light), /pj-stage/); await close();
});

test('coming home on a fresh load, the cards are there for the light to land on', async () => {
  const { page, close } = await open('/projects/Henk', { glass: false });
  await page.evaluate(() => { sessionStorage.probe = '1'; });
  await page.addInitScript(() => addEventListener('pagereveal', () => { window.__cards = [...document.querySelectorAll('.cards > li')].map((li) => getComputedStyle(li).opacity); }));
  const r = await go(page, '.bar a[href="/"]', at(''));
  assert.ok(r.names.includes('carry-henk-1') && r.names.includes('light'));
  assert.deepEqual(await page.evaluate(() => window.__cards), ['1', '1', '1', '1']); await close();
});

test("on a phone the swiped row comes back to the card its page belongs to", async () => {
  const { page, close } = await open('/projects/ClaudeSandbox', { width: 390, glass: false });
  const r = await go(page, '.bar a[href="/"]', at(''));
  assert.ok(r.names.includes('light') && r.names.includes('carry-sandbox-1'), JSON.stringify(r.names));
  const box = await page.locator(hero('/projects/ClaudeSandbox')).boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  assert.equal(await page.evaluate(() => scrollY), 0, 'the page itself stays where it was'); await close();
});

test('with the title scrolled away the glass still travels, both ways, and from deep in a page the pages melt', async () => {
  const { page, errors, close } = await open('/', { glass: false });
  const card = hero('/projects/AnnaAssistant');
  await page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height * 0.4); }, card);
  await page.waitForTimeout(100);
  await page.evaluate((sel) => { document.querySelector(sel).click(); }, card); await page.waitForURL(at('/projects/AnnaAssistant'));
  let r = await settled(page);
  assert.ok(r.vt && r.names.includes('light'), `there: ${JSON.stringify(r)}`);
  await page.evaluate(() => scrollTo(0, 400)); await page.waitForTimeout(100);
  await page.goBack(); await page.waitForURL(at('')); r = await settled(page);
  assert.ok(r.vt && r.names.includes('light'), `home: ${JSON.stringify(r)}`);
  await go(page, hero('/projects/Henk'), at('/projects/Henk'));
  await page.evaluate(() => scrollTo(0, 2500)); await page.waitForTimeout(100);
  await page.goBack(); await page.waitForURL(at('')); r = await settled(page);
  assert.ok(r.vt, 'from deep in the page'); assert.equal(r.error, undefined);
  assert.deepEqual(await clean(page), { named: 0, split: 0 });
  assert.deepEqual(errors, []); await close();
});

test("the card and the window are one shape all the way: both pictures fill the same box, and the card's small print stays out of it", async () => {
  const context = await pw.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(noGL);
  await context.addInitScript(() => addEventListener('pagereveal', (e) => e.viewTransition?.ready.then(() => {
    const root = document.documentElement, box = (p) => { const c = getComputedStyle(root, `::view-transition-${p}(light)`); return { w: Math.round(parseFloat(c.width)), h: Math.round(parseFloat(c.height)), fit: c.objectFit }; };
    const all = document.getAnimations().filter((a) => /view-transition/.test(a.effect?.pseudoElement ?? ''));
    window.__notes = all.filter((a) => /old\(card-note/.test(a.effect.pseudoElement)).length;
    window.__boxes = [0, 180, 360, 540].map((t) => { all.forEach((a) => { a.pause(); a.currentTime = t; }); return [box('group'), box('old'), box('new')]; });
    all.forEach((a) => a.play());
  })));
  const page = await context.newPage();
  for (const href of ['/projects/HomelabInfrastructure', '/projects/ClaudeSandbox']) {
    await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(200);
    await page.locator(hero(href)).click(); await page.waitForURL(at(href));
    await page.waitForFunction(() => window.__boxes);
    for (const [group, was, is] of await page.evaluate(() => window.__boxes)) {
      assert.deepEqual([was.w, was.h, was.fit], [group.w, group.h, 'fill'], href);
      assert.deepEqual([is.w, is.h, is.fit], [group.w, group.h, 'fill'], href);
    }
    assert.ok(await page.evaluate(() => window.__notes) >= 3, 'the readout, the index and the arrow leave on their own');
  }
  await context.close();
});

test('the homepage arrives as before on a direct visit, and its other links and reduced motion move nothing', async () => {
  let s = await open('/', { glass: false });
  assert.equal((await settled(s.page)).vt, false, 'direct visit');
  assert.equal((await go(s.page, '.bar a[href="/blog"]', at('/blog'))).vt, false, 'to the blog'); await s.close();
  s = await open('/', { glass: false });
  assert.deepEqual((await go(s.page, '.bar a[href="/projects"]', at('/projects'))).names, [], 'to /projects'); await s.close();
  s = await open('/', { motion: 'reduce', glass: false });
  assert.equal((await go(s.page, hero('/projects/Henk'), at('/projects/Henk'))).vt, false, 'reduced motion'); await s.close();
});

/** How deep any two title words run into each other on the way, in px of the shallower side. */
const collide = () => {
  const moves = document.getAnimations().filter((a) => /group\(carry-/.test(a.effect?.pseudoElement ?? ''));
  let worst = { depth: 0 };
  for (let t = 0; t <= 720; t += 40) {
    moves.forEach((a) => { a.pause(); a.currentTime = t; });
    const boxes = [...new Set(moves.map((a) => a.effect.pseudoElement))].map((p) => { const c = getComputedStyle(document.documentElement, p), m = new DOMMatrixReadOnly(c.transform); return { p, x: m.m41, y: m.m42, w: parseFloat(c.width), h: parseFloat(c.height) }; });
    for (const a of boxes) for (const b of boxes) {
      if (a.p >= b.p) continue;
      // a line box is taller than its letters: count the middle 70% of it
      const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), dy = Math.min(a.y + a.h * 0.85, b.y + b.h * 0.85) - Math.max(a.y + a.h * 0.15, b.y + b.h * 0.15);
      const depth = Math.min(dx, dy); if (depth > worst.depth) worst = { depth: Math.round(depth), t, a: a.p, b: b.p };
    }
  }
  moves.forEach((a) => a.play());
  return { worst, boxes: moves.length };
};
for (const width of [1440, 390]) test(`the title's words stay clear of each other both ways (${width})`, async () => {
  const context = await pw.newContext({ viewport: { width, height: 900 } });
  await context.addInitScript(noGL);
  await context.addInitScript(`addEventListener('pagereveal', (e) => e.viewTransition?.ready.then(() => setTimeout(() => { window.__c = (${collide})(); })));`);
  const page = await context.newPage();
  await page.goto(BASE + '/projects', { waitUntil: 'load' });
  await page.locator('.pc[data-project="henk"]').click();
  for (const way of ['there', 'home']) {
    await page.waitForFunction(() => window.__c);
    const { worst, boxes } = await page.evaluate(() => window.__c);
    assert.ok(boxes >= 3, way); assert.ok(worst.depth <= 6, `${way}: ${JSON.stringify(worst)}`);
    if (way === 'there') { await page.waitForTimeout(900); await page.goBack(); await page.waitForURL(at('/projects')); }
  }
});
