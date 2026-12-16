// The look in a real browser (openspec day-night, task 2.2): which look a page loads in (device,
// stored choice, throwing storage, the old site's key), that it is there from the first painted frame
// and without any other script, the inline boot script as served, the page following the device,
// other tabs and a page brought back from the back/forward cache, the browser's own chrome (the
// `color-scheme` and `theme-color` metas), and Turnstile on /contact rendered in the look
// (stone-contact "Rendered in the look", "The look changes with the form half filled").
// Needs a running site:
//   BASE=http://127.0.0.1:4322 node --test tests/day-night-look.e2e.mjs
//
// The night tokens arrive with group 4: until then every assertion of the body's night ground or of
// the root's night `color-scheme` sits in a subtest marked `todo` (TODO4), which 4.1 removes.
// The switch arrives with group 6 (6.3): until then a page without one gets an invisible stand-in
// button after DOMContentLoaded, so the `aria-checked` that look.js writes can be read; a page that
// has the real switch is left alone. Two tabs and the removed choice set the look through
// `window.__look` (and the store) until the switch can be flipped (9.1).
// Every wait is on state (load, the root's attribute, frame counts), never a fixed sleep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { withLook, turn } from './lib/look.mjs';
import { boot } from '../src/scripts/day-night/boot.js';
import { innerGlass } from '../src/config/glass.ts';

const BASE = process.env.BASE || 'http://localhost:4321';
const DAY = 'rgb(238, 234, 227)';
const NIGHT = 'rgb(29, 27, 25)';
const GROUND = { day: DAY, night: NIGHT };
const HEX = { day: '#EEEAE3', night: '#1D1B19' };
const TODO4 = 'the night tokens arrive in group 4 (4.1 removes this todo)';
const todoBy = (look) => (look === 'night' ? TODO4 : false);
const STILL = new Set(['/', '/projects']); // pages with ribbed glass: their light held still with ?t=

const pw = useBrowser({ args: SWIFTSHADER });

const url = (path) => BASE + path + (STILL.has(path) ? '?t=2.4' : '');

/** Until the footer holds the switch (group 6), an invisible stand-in for look.js to write on. */
async function standIn(context) {
  await context.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.querySelector('[data-day-night]')) return;
      const d = document.createElement('div');
      d.setAttribute('data-day-night', '');
      d.hidden = true;
      d.innerHTML = '<button type="button" role="switch" aria-checked="false"></button>';
      document.body.append(d);
    });
  });
}

/** A context on a device (`colorScheme`), with the look stored first when `look` is given. */
async function contextFor({ colorScheme = 'light', look, viewport = { width: 1440, height: 900 }, ...rest } = {}) {
  const context = await pw.newContext({ viewport, colorScheme, ...rest });
  if (look) await withLook(context, look);
  await standIn(context);
  return context;
}

/** A page of `context` at `path`, loaded, with its console errors and page errors collected. */
async function load(context, path) {
  const page = await context.newPage();
  const errors = [];
  // Astro's dev toolbar (the dev server only, never in a build) reads its settings from the store
  // unguarded; its throw under "Storage that throws" is not the site's
  page.on('pageerror', (e) => !/\/dev-toolbar\//.test(e.stack || '') && errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url(path), { waitUntil: 'load' });
  return { page, errors };
}

const state = (page) => page.evaluate(() => ({
  look: document.documentElement.getAttribute('data-look'),
  ground: getComputedStyle(document.body).backgroundColor,
  scheme: getComputedStyle(document.documentElement).colorScheme,
  metas: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content),
  stored: (() => { try { return localStorage.getItem('look'); } catch { return 'threw'; } })(),
  checked: document.querySelector('[data-day-night] [role="switch"]')?.getAttribute('aria-checked') ?? null,
}));
const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : done()); f(n); }), n);
const lookIs = (page, look) => page.waitForFunction((l) => document.documentElement.getAttribute('data-look') === l, look);

/** Assert the body's ground for `look`, in a todo subtest by night until group 4's tokens. */
async function ground(t, s, look, where) {
  await t.test(`${where}: the body is the ${look} ground`, { todo: todoBy(look) }, () => {
    assert.equal(s.ground, GROUND[look]);
  });
}

// ---------- which look a page loads in ----------

const FIRST = ['/', '/projects', '/projects/Henk', '/blog', '/blog/bible-tui', '/resume', '/contact'];
for (const path of FIRST) {
  test(`A first visit follows the device on ${path}`, async (t) => {
    const context = await contextFor({ colorScheme: 'light' });
    const { page } = await load(context, path);
    let s = await state(page);
    assert.equal(s.look, 'day', 'light device');
    assert.equal(s.ground, DAY);
    assert.equal(s.stored, null, 'following the device stores nothing');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(url(path), { waitUntil: 'load' });
    s = await state(page);
    assert.equal(s.look, 'night', 'dark device');
    assert.equal(s.stored, null, 'following the device stores nothing');
    await ground(t, s, 'night', `${path} on a dark device`);
  });
}

for (const path of ['/', '/blog/bible-tui']) {
  test(`A stored choice beats the device on ${path}`, async (t) => {
    for (const [colorScheme, look] of [['dark', 'day'], ['light', 'night']]) {
      const context = await contextFor({ colorScheme, look });
      const { page } = await load(context, path);
      const s = await state(page);
      assert.equal(s.look, look, `${colorScheme} device, ${look} stored`);
      await ground(t, s, look, `${path}, ${colorScheme} device, ${look} stored`);
      await context.close();
    }
  });
}

test('Storage that throws (the load half): no error, the page loads as night on a dark device', async (t) => {
  const context = await contextFor({ colorScheme: 'dark' });
  await context.addInitScript(() => {
    // what a private mode does; an Error rather than a DOMException so its stack says who called
    const no = () => { const e = new Error('The operation is insecure.'); e.name = 'SecurityError'; throw e; };
    Storage.prototype.getItem = no;
    Storage.prototype.setItem = no;
  });
  const { page, errors } = await load(context, '/');
  const s = await state(page);
  assert.equal(s.look, 'night');
  assert.equal(s.stored, 'threw', 'the store really throws in this page');
  assert.equal(await page.evaluate(() => typeof window.__look?.get), 'function', 'look.js ran');
  assert.deepEqual(errors, [], 'no error reaches the console');
  await ground(t, s, 'night', 'throwing storage');
});

test("The old site's key is ignored: theme=dark on a light device gives day, and the key stays", async () => {
  const context = await contextFor({ colorScheme: 'light' });
  await context.addInitScript(() => { if (!sessionStorage.getItem('__theme')) { sessionStorage.setItem('__theme', '1'); localStorage.setItem('theme', 'dark'); } });
  const { page } = await load(context, '/');
  const s = await state(page);
  assert.equal(s.look, 'day');
  assert.equal(s.ground, DAY);
  assert.equal(await page.evaluate(() => localStorage.getItem('theme')), 'dark', 'left untouched');
  assert.equal(s.stored, null);
});

// ---------- no flash of the wrong look ----------

/** Records the root's data-look and the body's background in every animation frame from the start
 * until 30 frames after load; `__firstStyled` is set in the first frame whose body has a ground. */
function recordFrames() {
  window.__frames = [];
  let after = -1;
  addEventListener('load', () => { after = 0; });
  const tick = () => {
    const b = document.body;
    const bg = b ? getComputedStyle(b).backgroundColor : null;
    window.__frames.push({ look: document.documentElement.getAttribute('data-look'), bg });
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && !window.__firstStyled) window.__firstStyled = bg;
    if (after >= 0 && ++after > 30) { window.__framesDone = true; return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

for (const path of ['/', '/blog/bible-tui']) {
  for (const [colorScheme, look] of [['light', 'night'], ['dark', 'day']]) {
    for (const held of [false, true]) {
      test(`The first painted frame on ${path}: ${look} stored on a ${colorScheme} device${held ? ', stylesheets held back 400 ms' : ''}`, async (t) => {
        const context = await contextFor({ colorScheme, look });
        await context.addInitScript(recordFrames);
        const page = await context.newPage();
        if (held) {
          await page.route((u) => /\.css(\?|$)/.test(u.pathname + u.search) || /[?&]lang\.css/.test(u.search), async (r) => {
            await new Promise((done) => setTimeout(done, 400)); // the held response, not a wait of the test
            await r.continue();
          });
        }
        await page.goto(url(path), { waitUntil: 'commit' });
        await page.waitForFunction(() => !!window.__firstStyled, null, { polling: 'raf', timeout: 15000 });
        // the screenshot as close to the first styled frame as the test can take it
        const png = await page.screenshot({ clip: { x: 8, y: 300, width: 1, height: 1 }, animations: 'allow', caret: 'initial' });
        await page.waitForFunction(() => window.__framesDone === true, null, { timeout: 30000 });
        const rec = await page.evaluate(() => window.__frames);
        assert.ok(rec.length > 30, `${rec.length} frames recorded`);
        const wrong = rec.filter((f) => f.look !== look);
        assert.deepEqual(wrong.slice(0, 3), [], `every frame has data-look ${look}`);
        const styled = rec.filter((f) => f.bg && f.bg !== 'rgba(0, 0, 0, 0)');
        assert.ok(styled.length > 0, 'some frame had a styled body');
        const px = await page.evaluate(async (b64) => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
          const c = document.createElement('canvas'); c.width = 1; c.height = 1;
          const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
        }, png.toString('base64'));
        const other = look === 'night' ? 'day' : 'night';
        await t.test(`every styled frame has the ${look} ground, none the ${other} ground, and the first shows it at (8, 300)`, { todo: todoBy(look) }, () => {
          assert.deepEqual(styled.filter((f) => f.bg !== GROUND[look]).slice(0, 3), [], `every styled frame is ${GROUND[look]}`);
          assert.equal(styled.filter((f) => f.bg === GROUND[other]).length, 0, `no frame has ${GROUND[other]}`);
          const want = GROUND[look].match(/\d+/g).map(Number);
          px.forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 2, `(8, 300) is ${px} against ${want}`));
        });
      });
    }
  }
}

/** A fake window and document for the served script, as the unit test builds for `boot`. */
function fake({ stored = null, dark = false, throws = false, noMatchMedia = false } = {}) {
  const attrs = {};
  const metas = [{ content: HEX.day }, { content: HEX.night }].map((m) => ({ ...m, setAttribute(k, v) { this[k] = String(v); } }));
  const window = { localStorage: { getItem(k) { if (throws) throw new Error('SecurityError'); return k === 'look' ? stored : null; }, setItem() { throw new Error('boot stored'); } } };
  if (!noMatchMedia) window.matchMedia = (q) => ({ matches: q === '(prefers-color-scheme: dark)' && dark });
  const document = {
    documentElement: { setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return attrs[k] ?? null; } },
    querySelectorAll: (sel) => (sel === 'meta[name="theme-color"]' ? metas : []),
  };
  return { window, document, out: () => ({ look: attrs['data-look'], metas: metas.map((m) => m.content) }) };
}
const BOOT_CASES = [{ stored: 'night', dark: false }, { stored: null, dark: true }, { throws: true, dark: false }, { noMatchMedia: true }];

/** The <head> of a served page, as text. */
async function head(path) {
  const res = await fetch(BASE + path);
  assert.equal(res.status, 200, `${path} is served`);
  const html = await res.text();
  return { html, head: html.slice(0, html.indexOf('</head>')) };
}
const scripts = (h) => [...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => ({ attrs: m[1], text: m[2], at: m.index }));

for (const path of ['/', '/projects/Henk', '/blog/bible-tui', '/resume', '/contact']) {
  test(`The script in the head of ${path}: one small inline boot script after the theme-color metas, the same as boot`, async () => {
    const { head: h } = await head(path);
    const lookScripts = scripts(h).filter((s) => !/\bsrc\s*=/.test(s.attrs) && s.text.includes('look'));
    assert.equal(lookScripts.length, 1, `one inline script naming look, found ${lookScripts.length}`);
    const [s] = lookScripts;
    assert.doesNotMatch(s.attrs, /\b(src|defer|async)\b|type\s*=\s*["']?module/, `attributes: ${s.attrs}`);
    assert.ok(Buffer.byteLength(s.text, 'utf8') <= 1024, `${Buffer.byteLength(s.text, 'utf8')} bytes`);
    const metaAt = [...h.matchAll(/<meta\b[^>]*name="theme-color"[^>]*>/g)].map((m) => m.index);
    assert.equal(metaAt.length, 2, 'two theme-color metas');
    assert.ok(metaAt.every((i) => i < s.at), 'placed after the theme-color metas');
    for (const c of BOOT_CASES) {
      const served = fake(c);
      vm.runInContext(s.text, vm.createContext({ window: served.window, document: served.document }));
      const ref = fake(c);
      boot(ref.window, ref.document);
      assert.deepEqual(served.out(), ref.out(), JSON.stringify(c));
    }
  });
}

test('Alone: every script file aborted, a stored night still paints night', async (t) => {
  const context = await contextFor({ colorScheme: 'light', look: 'night' });
  const page = await context.newPage();
  const aborted = [];
  // Every script file aborted; and since a build inlines small module scripts into the page (chrome.js
  // with look.js among them), the document's module scripts are cut out too, so nothing but the
  // inline classic scripts of the head can run.
  await page.route('**/*', async (r) => {
    const req = r.request();
    if (req.resourceType() === 'script') { aborted.push(req.url()); return r.abort(); }
    if (req.resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    const body = (await res.text()).replace(/<script\b[^>]*type="module"[^>]*>[\s\S]*?<\/script>/g, '');
    return r.fulfill({ response: res, body });
  });
  await page.goto(url('/'), { waitUntil: 'load' });
  await frames(page);
  // (on the dev server the page asks for script files, all aborted; a build may ask for none)
  assert.equal(await page.evaluate(() => document.querySelectorAll('script[type="module"]').length), 0, 'no module script left in the page');
  assert.equal(await page.evaluate(() => typeof window.__look), 'undefined', 'look.js did not run');
  const s = await state(page);
  assert.equal(s.look, 'night');
  assert.deepEqual(s.metas, [HEX.night, HEX.night]);
  await ground(t, s, 'night', 'alone');
});

// ---------- the page follows the device, other tabs, the kept page ----------

test('The device turns dark while the page is open: night, then day, and nothing stored', async () => {
  const context = await contextFor({ colorScheme: 'light' });
  const { page } = await load(context, '/projects');
  await page.waitForFunction(() => document.querySelector('[data-day-night] [role="switch"]'));
  let s = await state(page);
  assert.deepEqual([s.look, s.checked], ['day', 'false']);
  await page.emulateMedia({ colorScheme: 'dark' });
  await lookIs(page, 'night');
  s = await state(page);
  assert.deepEqual([s.look, s.checked, s.stored], ['night', 'true', null]);
  assert.deepEqual(s.metas, [HEX.night, HEX.night], 'the metas follow');
  await page.emulateMedia({ colorScheme: 'light' });
  await lookIs(page, 'day');
  s = await state(page);
  assert.deepEqual([s.look, s.checked, s.stored], ['day', 'false', null]);
  assert.deepEqual(s.metas, [HEX.day, HEX.day]);
});

test('A stored choice holds: with day stored, a dark device changes nothing', async () => {
  const context = await contextFor({ colorScheme: 'light', look: 'day' });
  const { page } = await load(context, '/projects');
  await page.evaluate(() => { window.__changes = []; document.addEventListener('lookchange', (e) => window.__changes.push(e.detail)); });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => matchMedia('(prefers-color-scheme: dark)').matches);
  await frames(page, 4);
  const s = await state(page);
  assert.equal(s.look, 'day');
  assert.equal(s.stored, 'day');
  assert.deepEqual(await page.evaluate(() => window.__changes), [], 'no lookchange');
});

test('Two tabs: a choice stored in one page turns the other, without a reload', async () => {
  const context = await contextFor({ colorScheme: 'light' });
  const { page: home } = await load(context, '/');
  const { page: blog } = await load(context, '/blog');
  await blog.evaluate(() => { window.__changes = []; window.__loaded = performance.timeOrigin; document.addEventListener('lookchange', (e) => window.__changes.push(e.detail)); });
  assert.equal((await state(blog)).look, 'day');
  // a flip, until the switch exists (9.1 flips the real one): the choice stored, the look applied
  await home.evaluate(() => { window.__look.set('night'); localStorage.setItem('look', 'night'); });
  await lookIs(blog, 'night');
  const s = await state(blog);
  assert.deepEqual([s.look, s.checked], ['night', 'true']);
  assert.deepEqual(await blog.evaluate(() => window.__changes.map((d) => d.source)), ['storage']);
  assert.equal(await blog.evaluate(() => typeof window.__loaded), 'number', 'the same document: no reload');
});

test('The choice removed elsewhere: removing look in one page turns the other back to the device', async () => {
  const context = await contextFor({ colorScheme: 'light', look: 'night' });
  const { page: home } = await load(context, '/');
  const { page: blog } = await load(context, '/blog');
  await lookIs(blog, 'night');
  await lookIs(home, 'night');
  await home.evaluate(() => localStorage.removeItem('look'));
  await lookIs(blog, 'day');
  assert.equal((await state(blog)).stored, null, 'nothing stored again');
});

test('Back to a kept page: a pageshow with persisted re-applies the rule, source restore, nothing stored', async () => {
  const context = await contextFor({ colorScheme: 'light' });
  const { page } = await load(context, '/blog');
  assert.equal((await state(page)).look, 'day');
  await page.evaluate(() => {
    window.__changes = [];
    document.addEventListener('lookchange', (e) => window.__changes.push(e.detail));
    localStorage.setItem('look', 'night'); // what another tab did while this page was kept
    window.__writes = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...a) { window.__writes++; return set.apply(this, a); };
    const rm = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (...a) { window.__writes++; return rm.apply(this, a); };
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await lookIs(page, 'night');
  const s = await state(page);
  assert.deepEqual([s.look, s.checked], ['night', 'true']);
  const changes = await page.evaluate(() => window.__changes);
  assert.equal(changes.at(-1).source, 'restore');
  assert.equal(changes.at(-1).look, 'night');
  assert.equal(await page.evaluate(() => window.__writes), 0, 'nothing new stored');
  // a pageshow that is not from the cache does nothing
  await page.evaluate(() => { localStorage.setItem('look', 'day'); window.__changes = []; window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })); });
  await frames(page);
  assert.equal((await state(page)).look, 'night');
  assert.deepEqual(await page.evaluate(() => window.__changes), []);
});

test('window.__look: get, set without storing (source test), and the lookchange detail', async () => {
  const context = await contextFor({ colorScheme: 'light' });
  const { page } = await load(context, '/blog');
  await page.evaluate(() => { window.__changes = []; document.addEventListener('lookchange', (e) => window.__changes.push(e.detail)); });
  assert.equal(await page.evaluate(() => window.__look.get()), 'day');
  assert.equal(await page.evaluate(() => window.__look.slow), false);
  await turn(page, 'night');
  const s = await state(page);
  assert.deepEqual([s.look, s.checked, s.stored], ['night', 'true', null]);
  assert.deepEqual(s.metas, [HEX.night, HEX.night]);
  assert.equal(await page.evaluate(() => window.__look.get()), 'night');
  assert.deepEqual(await page.evaluate(() => window.__changes), [{ look: 'night', turn: false, source: 'test' }]);
  await assert.rejects(page.evaluate(() => window.__look.set('dark')), /look/);
});

// ---------- the browser's own chrome ----------

test('By look: color-scheme and both theme-color metas follow the look in force', async (t) => {
  for (const [colorScheme, look] of [['light', 'night'], ['dark', 'day']]) {
    const context = await contextFor({ colorScheme, look });
    const { page } = await load(context, '/');
    const s = await state(page);
    assert.equal(s.look, look);
    assert.deepEqual(s.metas, [HEX[look], HEX[look]], `${look}: both metas carry its ground`);
    await t.test(`${look} on a ${colorScheme} device: the root's color-scheme is ${look === 'night' ? 'dark' : 'light'}`, { todo: todoBy(look) }, () => {
      assert.equal(s.scheme, look === 'night' ? 'dark' : 'light');
    });
    await context.close();
  }
});

test('In the HTML: one color-scheme meta, two theme-color metas by media, no #c9942b', async () => {
  for (const path of ['/', ...Object.keys(innerGlass)]) {
    const { html, head: h } = await head(path);
    const metas = [...h.matchAll(/<meta\b[^>]*>/g)].map((m) => m[0]);
    const attr = (m, k) => (m.match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1];
    const scheme = metas.filter((m) => attr(m, 'name') === 'color-scheme');
    assert.deepEqual(scheme.map((m) => attr(m, 'content')), ['light dark'], `${path}: color-scheme`);
    const theme = metas.filter((m) => attr(m, 'name') === 'theme-color').map((m) => [attr(m, 'media'), attr(m, 'content')]);
    assert.deepEqual(theme, [['(prefers-color-scheme: light)', HEX.day], ['(prefers-color-scheme: dark)', HEX.night]], `${path}: theme-color`);
    assert.doesNotMatch(html, /#c9942b/i, `${path}: no old amber`);
  }
});

// ---------- Turnstile on /contact (stone-contact) ----------

/** A Turnstile stand-in that records every render and remove; the token is the test's to give. */
const TURNSTILE = "window.__ts=[];window.turnstile={render:function(el,o){window.__ts.push(['render',o.theme]);return 'w'+window.__ts.length},remove:function(id){window.__ts.push(['remove',id])},getResponse:function(){return 'stub-token'},reset:function(){}};if(window.onTurnstileLoad)window.onTurnstileLoad();";
async function contact(look) {
  const context = await contextFor({ colorScheme: 'light', look });
  await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: TURNSTILE }));
  const { page, errors } = await load(context, '/contact');
  await page.waitForFunction(() => window.__ts?.length > 0);
  return { context, page, errors };
}
const calls = (page) => page.evaluate(() => window.__ts);

test('Rendered in the look: one render, theme dark by night and light by day', async () => {
  for (const [look, theme] of [['night', 'dark'], ['day', 'light']]) {
    const { context, page, errors } = await contact(look === 'night' ? 'night' : undefined);
    assert.equal((await state(page)).look, look);
    await frames(page);
    assert.deepEqual(await calls(page), [['render', theme]]);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('The look changes with the form half filled: one remove, a second render in dark, the fields kept', async () => {
  const { page, errors } = await contact();
  await page.fill('#name', 'Ada');
  await page.fill('#message', 'hello');
  await turn(page, 'night');
  await page.waitForFunction(() => window.__ts.length >= 3);
  assert.deepEqual(await calls(page), [['render', 'light'], ['remove', 'w1'], ['render', 'dark']]);
  assert.equal(await page.inputValue('#name'), 'Ada');
  assert.equal(await page.inputValue('#message'), 'hello');
  // and the form sends with the new widget's token
  assert.equal(await page.evaluate(() => window.__turnstileWidgetId), 'w3');
  assert.deepEqual(errors, []);
});

test('Not while a message is being sent: the widget waits for the send, then follows the look', async () => {
  const { page, errors } = await contact();
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route('**/api/contact', async (r) => { await held; await r.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  await page.fill('#name', 'Ada');
  await page.fill('#email', 'ada@example.com');
  await page.fill('#message', 'hello');
  const sent = page.waitForRequest('**/api/contact');
  await page.click('#submitButton');
  await sent;
  assert.equal(await page.evaluate(() => document.getElementById('submitButton').disabled), true, 'sending');
  await turn(page, 'night');
  await frames(page, 4);
  assert.deepEqual(await calls(page), [['render', 'light']], 'nothing removed while the message is sent');
  release();
  await page.waitForFunction(() => !document.getElementById('submitButton').disabled);
  await page.waitForFunction(() => window.__ts.length >= 3);
  assert.deepEqual(await calls(page), [['render', 'light'], ['remove', 'w1'], ['render', 'dark']]);
  assert.deepEqual(errors, []);
});
