// The site turns with the toggle, in a real browser (openspec day-night, task 8.1): "A click, on a
// hand-driven clock", "The toggle is left out of the fade", "The glass turns too" (and the panes'
// cross-over on the colours' own clock), "Too slow to fade" (the flag set by hand, by a turn that
// dropped frames, and by the glass's tripped guard). The live lane: one at a time, since the fade runs
// on the page's own clock. Needs a running site:
//   BASE=http://127.0.0.1:4323 node --test --test-concurrency=1 tests/day-night-turn.live.e2e.mjs
//
// Two clocks are driven by hand: the toggle's (`__toggle.manual()`, `__toggle.step`) and the page's
// own, the document timeline the CSS transitions and the panes' cross-over run on (DevTools' animation
// playback rate: 0 holds it, a small rate lets it run slowly). So a reading is taken at a known moment
// of the fade however slow the software renderer is, and the turn's frame count (look.js) sees the
// held clock's frames, not the renderer's, so no turn here trips "too slow" by accident. One context
// per route, each test loading its page afresh by day with nothing stored (a fresh page also clears
// `__look.slow`). Every wait is on state (load, fonts, `__toggle.ready`, the turning class, frames).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';

const BASE = process.env.BASE || 'http://localhost:4321';
const DAY = 'rgb(238, 234, 227)', NIGHT = 'rgb(29, 27, 25)';
const TURNING = 'look-turning';
const EASE = 'cubic-bezier(0.37, 0, 0.63, 1)';
const READY_MS = Number(process.env.TOGGLE_READY_MS) || 60000;

const pw = useBrowser({ args: SWIFTSHADER });

// ---------- one context per route ----------

const routes = new Map();
after(async () => { for (const { context } of routes.values()) await context.close().catch(() => {}); });

/** The route's page, loaded afresh by day (nothing stored), its fonts ready; errors collected per load. */
async function fresh(path, query = '') {
  let r = routes.get(path);
  if (!r) {
    const context = await pw.browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'no-preference' });
    const page = await context.newPage();
    r = { context, page, errors: [] };
    page.on('pageerror', (e) => !/\/dev-toolbar\//.test(e.stack || '') && r.errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && r.errors.push(m.text()));
    r.cdp = await context.newCDPSession(page);
    await r.cdp.send('Animation.enable');
    routes.set(path, r);
  }
  const { page } = r;
  await r.cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  r.errors.length = 0;
  // nothing stored: the store cleared before the load, so the boot script finds none
  await r.cdp.send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'local_storage' });
  await page.goto(BASE + path + query, { waitUntil: 'load' });
  try {
    await page.evaluate(() => document.fonts.ready);
  } catch (e) {
    // the dev server may reload a page once on its first visit (new dependencies): wait for that load
    if (!/Execution context was destroyed/.test(String(e))) throw e;
    await page.waitForLoadState('load');
    await page.evaluate(() => document.fonts.ready);
  }
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'day', `${path}: by day`);
  return r;
}
/** The page's own clock (the document timeline): 0 holds it, 1 is real time. */
const rate = (r, playbackRate) => r.cdp.send('Animation.setPlaybackRate', { playbackRate });
const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : done()); f(n); }), n);
const toBottom = (page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const turnState = (page) => page.evaluate((cls) => ({
  look: document.documentElement.dataset.look,
  turning: document.documentElement.classList.contains(cls),
  slow: window.__look?.slow ?? null,
  ground: document.body ? getComputedStyle(document.body).backgroundColor : null,
  crossing: window.__glass?.crossing ?? null,
  timeline: document.timeline.currentTime,
}), TURNING);

async function waitForTurn(page, label, predicate, arg, options) {
  try {
    return await page.waitForFunction(predicate, arg, options);
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const state = await turnState(page).catch(() => null);
    throw new Error(`${label}: ${error.message}; page state: ${JSON.stringify(state)}`, { cause: error });
  }
}

/** Scrolled to the bottom, the toggle mounted and faded in, its clock driven by hand, the pointer away. */
async function atFooter(page) {
  await toBottom(page);
  await waitForTurn(page, 'toggle ready', () => window.__toggle?.ready === true, null, { timeout: READY_MS });
  await toBottom(page);
  await frames(page, 2);
  await page.evaluate(() => window.__toggle.manual());
  await page.mouse.move(5, 5);
}
/** Record every change of the root's turning class from now on (window.__turnLog: true/false per change). */
const logTurning = (page) => page.evaluate((cls) => {
  window.__turnLog = [];
  let was = document.documentElement.classList.contains(cls);
  new MutationObserver(() => {
    const is = document.documentElement.classList.contains(cls);
    if (is !== was) window.__turnLog.push(is);
    was = is;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}, TURNING);
/** Click the switch; the toggle's clock is held, so nothing moves until it is stepped. */
async function click(page) {
  await page.locator('.dn-knob').click();
  await page.mouse.move(5, 5);
}
/**
 * Step the toggle's clock by `ms` and read the page in the same task: the look, the turning class, the
 * switch, the store, the slow flag, and the body's running transitions (getAnimations flushes style,
 * so a transition the step started is there).
 */
const stepRead = (page, ms, dt = 2) => page.evaluate(({ ms, dt, cls }) => {
  if (ms) window.__toggle.step(ms, dt);
  const root = document.documentElement;
  return {
    sim: window.__toggle.state().sim,
    timeline: document.timeline.currentTime,
    look: root.dataset.look,
    turning: root.classList.contains(cls),
    checked: document.querySelector('[data-day-night] [role="switch"]').getAttribute('aria-checked'),
    stored: localStorage.getItem('look'),
    slow: window.__look.slow,
    body: document.body.getAnimations().map((a) => ({ prop: a.transitionProperty, state: a.playState, duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing })),
  };
}, { ms, dt, cls: TURNING });
/** Step the toggle's clock to rest in 10 ms steps. */
const toRest = (page) => page.evaluate(() => {
  for (let i = 0; i < 300; i++) { window.__toggle.step(10, 10); if (window.__toggle.state().mode === 'rest') return; }
  throw new Error('not at rest after 3 s');
});
/** Sample on the same elapsed clock as the hand-stepped toggle, without waiting for cleanup. */
const atElapsed = (page, start, elapsed) => waitForTurn(page, `timeline advanced ${elapsed} ms`,
  ({ start, elapsed }) => document.timeline.currentTime >= start + elapsed, { start, elapsed }, { timeout: 60000 });

/**
 * Let the page's clock run slowly until the turn is over: at a fiftieth, 118 ms take about 6 s, so even
 * a frame the software renderer holds up for a second is 20 ms on the page's clock.
 */
async function finishTurn(r) {
  await rate(r, 0.02);
  await waitForTurn(r.page, 'turn cleanup', (cls) => !document.documentElement.classList.contains(cls), TURNING, { timeout: 60000 });
  await rate(r, 1);
}

// =====================================================================================================

test('A click, on a hand-driven clock: day at 70 ms, night and turning at 80 ms with the colours easing over 118 ms, the class gone after, night ground; stored and checked from the click on', async () => {
  const r = await fresh('/', '?t=2.4');
  const { page } = r;
  await atFooter(page);
  await logTurning(page);
  await rate(r, 0); // the page's clock held: the fade waits at its first moment until we let it run
  await click(page);
  const at0 = await stepRead(page, 0);
  assert.deepEqual([at0.look, at0.checked, at0.stored, at0.turning], ['day', 'true', 'night', false], 'at the click: chosen and stored, not yet turned');

  const at70 = await stepRead(page, 70);
  assert.equal(at70.sim, at0.sim + 70);
  assert.deepEqual([at70.look, at70.turning, at70.checked, at70.stored], ['day', false, 'true', 'night'], 'at 70 ms');
  assert.deepEqual(at70.body, [], 'at 70 ms nothing eases');

  const at80 = await stepRead(page, 10);
  assert.deepEqual([at80.look, at80.turning, at80.checked, at80.stored], ['night', true, 'true', 'night'], 'at 80 ms');
  const bg = at80.body.find((a) => a.prop === 'background-color');
  assert.ok(bg, `at 80 ms the body's ground eases: ${JSON.stringify(at80.body)}`);
  assert.equal(bg.duration, 118, 'over --look-turn');
  assert.equal(bg.easing, EASE, 'the sine ease in and out');

  // mid-way, read in one frame: the bar's text (its own colour, under the body's) eases with the body's
  // (the root keeps its colour-scheme until the turn is over), and a link that shows its parent's
  // colour (`a { color: inherit }`) has its parent's, never waiting at the day ink
  await rate(r, 0.02);
  let mid = null;
  for (let i = 0; i < 80 && !mid; i++) {
    const m = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
      const ink = (el) => { const [v] = getComputedStyle(el).color.match(/\d+/g).map(Number); return (v - 17) / (238 - 17); };
      const [g] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
      const link = document.querySelector('.bar nav a:not([aria-current])'), foot = document.querySelector('footer p a');
      done({ q: (238 - g) / (238 - 29), body: ink(document.body), bar: ink(document.querySelector('.bar')),
        link: getComputedStyle(link).color, nav: getComputedStyle(link.parentElement).color, foot: getComputedStyle(foot).color, line: getComputedStyle(foot.parentElement).color,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        sig: getComputedStyle(document.querySelector('.bar .sig')).color, name: getComputedStyle(document.querySelector('.bar .sig').parentElement).color });
    })));
    if (m.q > 0.3 && m.q < 0.7) mid = m;
    else if (m.q >= 0.7) break;
    else await frames(page, 2);
  }
  assert.ok(mid, 'read half-way through the turn');
  await rate(r, 0);
  assert.ok(Math.abs(mid.body - mid.q) < 0.1, `the body's text with its ground: ${mid.body.toFixed(2)} at ${mid.q.toFixed(2)}`);
  assert.ok(Math.abs(mid.bar - mid.body) < 0.05, `the bar's text with the body's: ${mid.bar.toFixed(2)} against ${mid.body.toFixed(2)}`);
  assert.equal(mid.link, mid.nav, 'a bar link has its parent\'s colour');
  assert.equal(mid.foot, mid.line, 'a footer link its line\'s');
  assert.notEqual(mid.link, 'rgb(17, 17, 16)', 'not the day ink');
  assert.equal(mid.scheme, 'light', 'the colour-scheme waits for the end of the turn');
  assert.equal(mid.sig, mid.name, 'inside a link, the bar\'s EH. has the link\'s colour');

  await rate(r, 0.1);
  await atElapsed(page, at80.timeline, 920);
  const end = await stepRead(page, 920, 10); // sample at 1000 ms before any cleanup wait
  assert.equal(end.sim, at0.sim + 1000);
  assert.equal(end.turning, false, 'the turning class is gone');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark', 'and the colour-scheme is night\'s');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), NIGHT);
  assert.deepEqual([end.look, end.checked, end.stored], ['night', 'true', 'night']);
  await rate(r, 1);
  assert.equal(end.slow, false, 'a turn on time does not count as slow');
  assert.deepEqual(await page.evaluate(() => window.__turnLog), [true, false], 'the class came once and went once');

  // and the next turn fades too
  await toRest(page);
  await rate(r, 0);
  await click(page);
  const back = await stepRead(page, 80);
  assert.deepEqual([back.look, back.turning, back.stored], ['day', true, 'day'], 'the flip back fades as well');
  await finishTurn(r);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), DAY);
  assert.deepEqual(r.errors, []);
});

test('The toggle is left out of the fade: at 100 and 150 ms nothing of [data-day-night] eases and the track\'s shadow is the one the toggle wrote, the body eases, a hovered card keeps its transform transition', async () => {
  const r = await fresh('/', '?t=2.4');
  const { page } = r;
  await atFooter(page);
  // a hero card hovered beforehand, so its own transform transition has run
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page, 2);
  const card = page.locator('[data-glass-moment="hero"] .glass-card').first();
  await card.hover();
  await waitForTurn(page, 'hero card hover transition settled', () => document.querySelector('[data-glass-moment="hero"] .glass-card').getAnimations().length === 0);
  const hovered = await card.evaluate((el) => getComputedStyle(el).transform);
  assert.notEqual(hovered, 'none', 'the hover moved the card');
  await page.mouse.move(5, 5);
  await waitForTurn(page, 'hero card hover transition settled', () => document.querySelector('[data-glass-moment="hero"] .glass-card').getAnimations().length === 0);
  await toBottom(page);
  await frames(page, 2);

  await rate(r, 0);
  await click(page);
  const read = (ms) => page.evaluate((ms) => {
    window.__toggle.step(ms, 2);
    const dn = document.querySelector('[data-day-night]');
    const track = dn.querySelector('.dn-track');
    // the value the toggle wrote this frame: a copy of the track that was never transitioned, on the same stage
    const probe = track.cloneNode(false);
    probe.style.visibility = 'hidden';
    track.parentNode.append(probe);
    const wrote = getComputedStyle(probe).boxShadow;
    probe.remove();
    return {
      look: document.documentElement.dataset.look,
      toggle: dn.getAnimations({ subtree: true }).map((a) => `${a.constructor.name} ${a.transitionProperty ?? a.animationName} on ${a.effect?.target?.className}`),
      shadow: getComputedStyle(track).boxShadow,
      wrote,
      body: document.body.getAnimations().filter((a) => a.playState === 'running').map((a) => a.transitionProperty),
      ground: getComputedStyle(document.body).backgroundColor,
      card: getComputedStyle(document.querySelector('[data-glass-moment="hero"] .glass-card')).transitionProperty,
    };
  }, ms);
  const start = await stepRead(page, 80);
  await rate(r, 0.02);
  let ground = DAY;
  for (const [elapsed, step, label] of [[20, 20, '100 ms'], [70, 50, '150 ms']]) {
    await atElapsed(page, start.timeline, elapsed);
    const f = await read(step);
    assert.notEqual(f.ground, ground, `${label}: the body's ground has moved since the previous sample`);
    ground = f.ground;
    assert.equal(f.look, 'night', label);
    assert.deepEqual(f.toggle, [], `${label}: nothing of the toggle eases`);
    assert.equal(f.shadow, f.wrote, `${label}: the track's shadow is the toggle's own`);
    assert.ok(f.body.includes('background-color'), `${label}: the body's ground eases (${f.body.join(', ')})`);
    assert.match(f.card, /\btransform\b/, `${label}: .glass-card keeps its own transition (${f.card})`);
  }
  await finishTurn(r);
  assert.deepEqual(r.errors, []);
});

test('The glass turns too: /projects with the last row and the footer on screen, the panes cross over on the colours\' clock, at rest every pane draws the night set and a text half shows its night ground', async () => {
  const loopTime = 2.4;
  const r = await fresh('/projects', `?t=${loopTime}`);
  const { page } = r;
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await atFooter(page);
  const shown = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-glass-moment="project-cards"] .pc')];
    const last = cards[cards.length - 1].getBoundingClientRect(), foot = document.querySelector('[data-day-night]').getBoundingClientRect();
    return { last: last.bottom > 0 && last.top < innerHeight, foot: foot.top < innerHeight };
  });
  assert.deepEqual(shown, { last: true, foot: true }, 'the last row of cards and the footer on screen');
  // the card whose light half is the furthest down on screen, and what its two halves show by day
  const sample = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => {
    // the last card whose light half is on screen (its panes cross over)
    const cards = [...document.querySelectorAll('[data-glass-moment="project-cards"] .pc')]
      .filter((pc) => { const b = pc.querySelector('.pc-light').getBoundingClientRect(); return b.width > 0 && b.bottom > 0 && b.top < innerHeight; });
    const pc = cards[cards.length - 1];
    const px = (sel) => {
      const c = pc.querySelector(`${sel} canvas`);
      return [...c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3);
    };
    resolve({ id: pc.dataset.project, light: px('.pc-light'), text: px('.pc-left'), night: pc.style.getPropertyValue('--base-night').trim(), crossing: window.__glass.crossing, look: window.__glass.look,
      ground: getComputedStyle(document.body).backgroundColor });
  })));
  const capturedSource = await sample();
  assert.equal(capturedSource.look, 'day');
  assert.equal(capturedSource.crossing, null, 'no cross-over at rest');

  await rate(r, 0);
  await click(page);
  await stepRead(page, 80);
  await frames(page, 2);
  const start = await sample();
  assert.equal(start.look, 'night', 'the panes follow the look at once');
  assert.equal(start.crossing, 0, 'the cross-over waits at its first moment while the page\'s clock is held');
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(start.light[k] - capturedSource.light[k]) <= 2, `held at its start, the light half still shows the day (${start.light} vs ${capturedSource.light})`);

  // the page's clock at a fiftieth: 118 ms in about 6 s; the panes and the body's ground, read in one frame
  await rate(r, 0.02);
  const mids = [];
  for (let i = 0; i < 60 && mids.length < 3; i++) {
    const m = await sample();
    const [red] = m.ground.match(/\d+/g).map(Number);
    const k = m.crossing, q = (238 - red) / (238 - 29);
    if (k != null && k > 0.15 && k < 0.85) mids.push({ ...m, k, q });
    if (k == null) break;
    await frames(page, 3);
  }
  assert.ok(mids.length >= 1, 'read mid-way through the cross-over');
  for (const m of mids) assert.ok(Math.abs(m.k - m.q) < 0.15, `one clock: the panes at ${m.k.toFixed(2)}, the ground at ${m.q.toFixed(2)}`);
  await rate(r, 1);
  await waitForTurn(page, 'glass cross-over complete', () => window.__glass.crossing === null);
  await finishTurn(r);
  await page.evaluate(() => window.__toggle.step(1000, 10));
  await frames(page, 2);

  // With the loop held, this pure destination frame is at the same light time as every live
  // destination draw used for the intermediate samples.
  const destinationAtSample = await sample();
  assert.equal(destinationAtSample.look, 'night', '__glass.look is night');
  assert.equal(destinationAtSample.ground, NIGHT);
  const night = destinationAtSample.night.match(/\d+/g).map(Number);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(destinationAtSample.text[k] - night[k]) <= 12, `${destinationAtSample.id}: the text half's centre ${destinationAtSample.text} within 12 levels of its night ground ${night}`);
  assert.ok(destinationAtSample.light.some((v, k) => Math.abs(v - capturedSource.light[k]) > 12), `${destinationAtSample.id}: the light half turned (${capturedSource.light} to ${destinationAtSample.light})`);
  for (const m of mids) {
    assert.equal(m.id, destinationAtSample.id);
    for (const half of ['light', 'text']) for (const [channel, value] of m[half].entries()) {
      const expected = capturedSource[half][channel] * (1 - m.k) + destinationAtSample[half][channel] * m.k;
      assert.ok(Math.abs(value - expected) <= 4, `${m.id} ${half} channel ${channel}: ${value}, expected ${expected}`);
    }
  }
  assert.deepEqual(r.errors, []);
});

test('Too slow to fade: /blog with __look.slow set, the switch clicked and stepped past 80 ms, night at once, the turning class never there, no transition started', async () => {
  const r = await fresh('/blog');
  const { page } = r;
  await atFooter(page);
  await page.evaluate(() => { window.__look.slow = true; });
  await logTurning(page);
  await click(page);
  const f = await page.evaluate(() => {
    window.__toggle.step(90, 2);
    return { look: document.documentElement.dataset.look, anims: document.getAnimations().length };
  });
  assert.equal(f.look, 'night');
  assert.equal(f.anims, 0, 'an instant turn starts no transition');
  await toRest(page);
  await frames(page, 3);
  assert.deepEqual(await page.evaluate(() => window.__turnLog), [], 'the root never carried the turning class');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), NIGHT);
  assert.deepEqual(r.errors, []);
});

test('Too slow to fade: a turn that drops more than two frames sets __look.slow, and the next turn on the page is instant', async () => {
  const r = await fresh('/blog');
  const { page } = r;
  await atFooter(page);
  assert.equal(await page.evaluate(() => window.__look.slow), false);
  // every frame held up 60 ms by other work: each gap drops three frames
  await page.evaluate(() => {
    window.__jank = true;
    const busy = () => { if (!window.__jank) return; const end = performance.now() + 60; while (performance.now() < end); requestAnimationFrame(busy); };
    requestAnimationFrame(busy);
  });
  await click(page);
  const first = await stepRead(page, 80);
  assert.deepEqual([first.look, first.turning], ['night', true], 'this turn fades: nothing was known to be slow yet');
  await waitForTurn(page, 'janky turn completed', (cls) => !document.documentElement.classList.contains(cls), TURNING, { timeout: 20000 });
  await page.evaluate(() => { window.__jank = false; });
  assert.equal(await page.evaluate(() => window.__look.slow), true, 'the dropped frames were counted');
  await toRest(page);
  await logTurning(page);
  await click(page);
  const second = await stepRead(page, 80);
  assert.deepEqual([second.look, second.turning], ['day', false], 'the next turn is instant');
  await frames(page, 3);
  assert.deepEqual(await page.evaluate(() => window.__turnLog), [], 'no turning class on the second turn');
  assert.deepEqual(r.errors, []);
});

test('Too slow to fade: a page whose glass guard has tripped (__glass.slow) turns at once and sets __look.slow', async () => {
  // ?busy=50 adds 50 ms of work to every frame that draws a pane: the guard holds the lights still after a few seconds
  const r = await fresh('/', '?busy=50');
  const { page } = r;
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await waitForTurn(page, 'glass slow-device guard tripped', () => window.__glass.slow === true, null, { timeout: 30000 });
  await atFooter(page);
  await logTurning(page);
  await click(page);
  const f = await stepRead(page, 90);
  assert.deepEqual([f.look, f.turning, f.slow], ['night', false, true]);
  await frames(page, 3);
  assert.deepEqual(await page.evaluate(() => window.__turnLog), []);
  assert.deepEqual(r.errors, []);
});

test('Project card text keeps pace with the ground in both directions', async () => {
  for (const [from, look, ground] of [['day', 'night', NIGHT], ['night', 'day', DAY]]) {
    // Each direction needs a fresh guard. Finishing the first turn can legitimately flag a slow page.
    const r = await fresh('/projects', '?t=2.4');
    const { page } = r;
    if (from === 'night') await page.evaluate(() => window.__look.set('night'));
    await atFooter(page);
    await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
    const inks = () => page.evaluate(() => [...document.querySelectorAll('.pc-title, .pc-intro')]
      .map((el) => getComputedStyle(el).color.match(/\d+/g).map(Number)));
    const source = await inks();
    assert.ok(source.length > 0);
    await rate(r, 0);
    await click(page);
    const start = await stepRead(page, 80);
    assert.deepEqual([start.look, start.turning, start.slow], [look, true, false],
      `${from} to ${look} starts a fade: ${JSON.stringify(await turnState(page))}`);
    // Arm the sampler while the timeline is held so DevTools and Playwright timing cannot skip it.
    await page.evaluate((night) => {
      const sample = () => {
        if (!document.documentElement.classList.contains('look-turning')) return;
        const red = Number(getComputedStyle(document.body).backgroundColor.match(/\d+/)[0]);
        const k = (238 - red) / (238 - 29);
        const q = night ? k : 1 - k;
        if (q < 0.25 || q > 0.65) { requestAnimationFrame(sample); return; }
        window.__cardTurnMid = { crossing: window.__glass.crossing, q, ink: [...document.querySelectorAll('.pc-title, .pc-intro')]
          .map((el) => getComputedStyle(el).color.match(/\d+/g).map(Number)) };
      };
      requestAnimationFrame(sample);
    }, look === 'night');
    await rate(r, 0.02);
    const mid = await waitForTurn(page, `${from} to ${look}: card inks at 25–65% of the turn`,
      () => window.__cardTurnMid).then((h) => h.jsonValue());
    await finishTurn(r);
    const dest = await inks();
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), ground);
    assert.ok(mid.crossing > 0 && mid.crossing < 1, 'visible glass was still crossing');
    assert.ok(Math.abs(mid.crossing - mid.q) < 0.15, 'glass and the body cross together');
    for (const [i, ink] of mid.ink.entries()) {
      assert.notDeepEqual(ink, dest[i], `${look}: text ${i} must not reach the destination early`);
      for (const [j, value] of ink.entries()) {
        const a = source[i][j], b = dest[i][j];
        assert.ok(value >= Math.min(a, b) - 1 && value <= Math.max(a, b) + 1);
      }
    }
    await toRest(page);
    assert.deepEqual(r.errors, []);
  }
});

// Sample the flat text half of a card that stays in view beside the footer.
const trackPane = (page) => page.evaluate(() => {
  const pane = [...document.querySelectorAll('.pc-left')].findLast((el) => {
    const b = el.getBoundingClientRect();
    return b.width && b.bottom > 0 && b.top < innerHeight;
  });
  if (!pane) throw new Error('Expected a visible project pane at the footer');
  const canvas = pane.querySelector('canvas'), ctx = canvas.getContext('2d');
  window.__testGlassPane = pane;
  window.__testGlassIndex = [...document.querySelectorAll('[data-glass="ribbed"]')].indexOf(pane);
  window.__testGlassPixel = () => [...ctx.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data];
});

test('Glass stays continuous and ends with CSS when either turn reverses', async () => {
  // A second click while the switch is in flight reverses it. Keep the page clock separate
  // so the reversal can be inspected on the very same CSS frame.
  for (const [out, back] of [['night', 'day'], ['day', 'night']]) {
    const r = await fresh('/projects', '?t=2.4');
    const { page } = r;
    if (back === 'night') await page.evaluate(() => window.__look.set('night'));
    await atFooter(page);
    await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
    await trackPane(page);
    const source = await page.evaluate(() => window.__testGlassPixel());
    await rate(r, 0);
    await click(page);
    const start = await stepRead(page, 80);
    assert.deepEqual([start.look, start.turning], [out, true],
      `turn toward ${out}: ${JSON.stringify(await turnState(page))}`);
    await rate(r, 0.02);
    await waitForTurn(page, 'glass crossing past 25%', () => window.__glass.crossing > 0.25, null, { timeout: 60000 });
    await rate(r, 0);
    await stepRead(page, 70);
    await click(page);
    const reversal = await page.evaluate((dest) => {
      const before = window.__glass.crossing;
      const oldPixel = window.__testGlassPixel();
      const root = document.documentElement;
      let timing;
      document.addEventListener('lookchange', ({ detail }) => { timing = detail; }, { once: true });
      for (let i = 0; i < 100 && root.dataset.look !== dest; i++) window.__toggle.step(2, 2);
      const bg = document.body.getAnimations().find((a) => a.transitionProperty === 'background-color');
      const reversed = { before, oldPixel, after: window.__glass.crossing, look: root.dataset.look, duration: bg?.effect.getTiming().duration,
        sameClock: Boolean(bg) && timing?.animation === bg,
        durationMatches: Boolean(bg) && timing?.duration === bg.effect.getComputedTiming().endTime };
      const draws = window.__glass.draws[window.__testGlassIndex];
      const sample = () => {
        if (window.__glass.draws[window.__testGlassIndex] === draws) {
          requestAnimationFrame(sample);
          return;
        }
        window.__firstReverseDraw = { pixel: window.__testGlassPixel(), crossing: window.__glass.crossing };
      };
      requestAnimationFrame(sample);
      return reversed;
    }, back);
    assert.equal(reversal.look, back);
    assert.ok(reversal.before > 0.2 && reversal.before < 0.8, 'reversed a running turn');
    assert.ok(Math.abs(1 - reversal.before - reversal.after) <= 0.02, 'reversing preserves the displayed blend');
    assert.ok(reversal.duration > 0 && reversal.duration < 118, 'CSS shortens the reversal');
    assert.ok(reversal.sameClock && reversal.durationMatches, 'glass uses the running CSS transition and its actual duration');
    await rate(r, 0.02);
    const first = await waitForTurn(page, 'first reversed pane draw', () => window.__firstReverseDraw).then((h) => h.jsonValue());
    const together = await waitForTurn(page, `${out} to ${back}: glass cross-over complete`, () => {
      if (window.__glass.crossing !== null) return false;
      return { ground: getComputedStyle(document.body).backgroundColor };
    }, null, { timeout: 60000 }).then((h) => h.jsonValue());
    assert.equal(together.ground, back === 'day' ? DAY : NIGHT);
    await finishTurn(r);
    await toRest(page);
    // Sample the other endpoint from a separate instant draw at the same held light time.
    const destination = await page.evaluate((look) => {
      window.__look.set(look);
      return window.__testGlassPixel();
    }, out);
    const { oldPixel } = reversal;
    const firstPixel = first.pixel;
    assert.ok(first.crossing > reversal.after && first.crossing < 1, 'sampled the first blended draw');
    assert.ok(source.some((v, i) => Math.abs(v - destination[i]) > 12), 'the pane distinguishes the two looks');
    assert.ok(firstPixel.every((v, i) => v >= Math.min(source[i], destination[i]) - 2
      && v <= Math.max(source[i], destination[i]) + 2), JSON.stringify({ source, destination, firstPixel }));
    assert.notDeepEqual(firstPixel, source, 'the first reversed frame is still intermediate');
    assert.notDeepEqual(firstPixel, destination, 'the first reversed frame never flashes the old destination');
    const mix = (first.crossing - reversal.after) / (1 - reversal.after);
    assert.ok(firstPixel.every((v, i) => Math.abs(v - (oldPixel[i] * (1 - mix) + source[i] * mix)) <= 4),
      JSON.stringify({ oldPixel, source, firstPixel, mix }));
    assert.deepEqual(r.errors, []);
  }
});

test('Print entry settles a reversal to day and draws the day panes', async () => {
  for (const entry of ['beforeprint', 'media']) {
    const r = await fresh('/projects', '?t=2.4');
    const { page } = r;
    const emulate = entry === 'media';
    await atFooter(page);
    await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
    const pixels = () => page.evaluate(() => [...document.querySelectorAll('[data-glass="ribbed"] canvas')]
      .filter((c) => c.offsetWidth)
      .map((c) => [...c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data]));
    try {
      if (emulate) await page.emulateMedia({ media: 'print' });
      await frames(page, 3);
      const day = await pixels();
      assert.ok(day.length > 0 && day.some((px) => px[3] > 0), 'the day panes are drawn');
      if (emulate) await page.emulateMedia({ media: 'screen' });
      await atFooter(page);
      await rate(r, 0);
      await click(page);
      const start = await stepRead(page, 80);
      assert.deepEqual([start.look, start.turning], ['night', true]);
      await rate(r, 0.02);
      await waitForTurn(page, 'glass crossing past 25% before print reversal', () => window.__glass.crossing > 0.25);
      await rate(r, 0);
      await stepRead(page, 70);
      await click(page);
      const startMix = await page.evaluate(() => {
        for (let i = 0; i < 100 && document.documentElement.dataset.look !== 'day'; i++) window.__toggle.step(2, 2);
        const { look, crossing } = window.__glass;
        if (look !== 'day' || !(crossing > 0 && crossing < 1)) throw new Error('Expected a running reversal to day');
        return crossing;
      });
      await rate(r, 0.02);
      await waitForTurn(page, 'reverse crossing has advanced before print', (start) => {
        const k = window.__glass.crossing;
        return k > start + 0.04 && k < 0.95;
      }, startMix);
      await rate(r, 0);
      await page.evaluate((emulate) => {
        const record = () => { window.__printGlass = { look: window.__glass.look, crossing: window.__glass.crossing }; };
        if (emulate) matchMedia('print').addEventListener('change', record, { once: true });
        else { dispatchEvent(new Event('beforeprint')); record(); }
      }, emulate);
      if (emulate) await page.emulateMedia({ media: 'print' });
      await waitForTurn(page, `glass state on ${entry}`, () => window.__printGlass);
      assert.deepEqual(await page.evaluate(() => window.__printGlass), { look: 'day', crossing: null });
      await frames(page, 3);
      assert.deepEqual(await pixels(), day, 'every sized pane shows its day frame');
      assert.deepEqual(r.errors, []);
    } finally {
      if (emulate) await page.emulateMedia({ media: 'screen' });
      else await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    }
  }
});

test('Reduced motion settles a running site and glass turn in the preference change task', async () => {
  const r = await fresh('/projects', '?t=2.4');
  const { page } = r;
  await atFooter(page);
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await page.evaluate(() => {
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
      const root = document.documentElement;
      window.__settledTurn = { look: root.dataset.look, glass: window.__glass.look,
        turning: root.classList.contains('look-turning'), from: root.hasAttribute('data-turn-from'),
        followers: document.querySelectorAll('[data-turn-follow]').length, crossing: window.__glass.crossing };
    }, { once: true });
  });
  try {
    await rate(r, 0);
    await click(page);
    assert.equal((await stepRead(page, 80)).turning, true);
    await rate(r, 0.02);
    await waitForTurn(page, 'glass crossing past 20%', () => window.__glass.crossing > 0.2, null, { timeout: 60000 });
    await rate(r, 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await waitForTurn(page, 'reduced motion settled the turn', () => window.__settledTurn);
    assert.deepEqual(await page.evaluate(() => window.__settledTurn),
      { look: 'night', glass: 'night', turning: false, from: false, followers: 0, crossing: null });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), NIGHT);
    assert.deepEqual(r.errors, []);
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
});

test('Glass keeps edge coverage and settles a pane when it leaves the viewport', async () => {
  const r = await fresh('/projects', '?t=2.4');
  const { page } = r;
  // Give the project pane its own AA edge so the canvas alpha is observable without a screenshot.
  await page.addStyleTag({ content: '.pc .pc-left { width: calc(50% - 1px) !important; border-top-left-radius: 18px !important; }' });
  await atFooter(page);
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await page.evaluate(() => {
    const drawArrays = WebGL2RenderingContext.prototype.drawArrays;
    window.__paneRenders = 0;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      window.__paneRenders++;
      return drawArrays.apply(this, args);
    };
    window.__glass.at(2.4);
    const pane = [...document.querySelectorAll('.pc-left')].findLast((el) => {
      const b = el.getBoundingClientRect();
      return b.width && b.bottom > 0 && b.top < innerHeight;
    });
    const canvas = pane.querySelector('canvas'), ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, 24, 24).data;
    const edge = data.findIndex((alpha, i) => i % 4 === 3 && alpha > 70 && alpha < 185) >> 2;
    if (edge < 0) throw new Error('No partially covered edge pixel');
    const i = [...document.querySelectorAll('[data-glass="ribbed"]')].indexOf(pane);
    window.__testPane = () => ({
      edge: ctx.getImageData(edge % 24, edge / 24 | 0, 1, 1).data[3],
      pixel: [...ctx.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data],
      draws: window.__glass.draws[i], crossing: window.__glass.crossing,
      totalDraws: window.__glass.draws.reduce((sum, draws) => sum + draws, 0), renders: window.__paneRenders,
    });
  });
  const before = await page.evaluate(() => window.__testPane());
  await rate(r, 0);
  await click(page);
  assert.equal((await stepRead(page, 80)).turning, true);
  const start = await page.evaluate(() => window.__testPane());
  await rate(r, 0.02);
  await waitForTurn(page, 'glass crossing past 45%', () => window.__glass.crossing > 0.45, null, { timeout: 60000 });
  await rate(r, 0);
  const mid = await page.evaluate(() => window.__testPane());
  assert.ok(mid.crossing > 0.4 && mid.crossing < 0.8);
  assert.ok(Math.abs(mid.edge - before.edge) <= 2, 'crossing must preserve partial alpha');
  assert.ok(mid.renders > start.renders, 'the destination renders during the blend');
  assert.equal(mid.renders - start.renders, mid.totalDraws - start.totalDraws, 'one shader draw per pane draw during the blend');
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page, 4);
  const departed = await page.evaluate(() => window.__testPane());
  await finishTurn(r);
  const end = await page.evaluate(() => window.__testPane());
  assert.equal(end.draws, departed.draws, 'a settled off-screen pane does not draw again when the turn ends');
  assert.deepEqual(end.pixel, departed.pixel);
  assert.notDeepEqual(end.pixel, mid.pixel, 'the departing pane already shows the destination');
  await toRest(page);
  const destination = await page.evaluate(() => {
    window.__glass.at(2.4);
    return window.__testPane().pixel;
  });
  assert.deepEqual(departed.pixel, destination, 'the departing pane matches a fresh destination draw at rest');
  assert.deepEqual(r.errors, []);
});

test('Lost glass context ends the cross-over and restores the destination on the same context', async () => {
  const r = await fresh('/projects', '?t=2.4&lose-glass');
  const { page } = r;
  await page.addInitScript(() => {
    if (!new URLSearchParams(location.search).has('lose-glass')) return;
    const original = HTMLCanvasElement.prototype.getContext;
    const contexts = window.__testContexts = new Set();
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      const ctx = original.call(this, kind, ...args);
      if ((kind === 'webgl' || kind === 'webgl2') && ctx) contexts.add(ctx);
      return ctx;
    };
  });
  await page.reload({ waitUntil: 'load' });
  await atFooter(page);
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  const pixels = () => page.evaluate(() => {
    const canvas = [...document.querySelectorAll('.pc-left canvas')].findLast((c) => {
      const b = c.getBoundingClientRect();
      return b.width && b.bottom > 0 && b.top < innerHeight;
    });
    const rgb = [...canvas.getContext('2d').getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data].slice(0, 3);
    const night = canvas.closest('.pc').style.getPropertyValue('--base-night').match(/\d+/g).map(Number);
    return { rgb, night };
  });
  const day = await pixels();
  await rate(r, 0);
  await click(page);
  assert.equal((await stepRead(page, 80)).turning, true);
  await rate(r, 0.02);
  await waitForTurn(page, 'glass crossing past 25%', () => window.__glass.crossing > 0.25, null, { timeout: 60000 });
  await rate(r, 0);
  await page.evaluate(() => new Promise((resolve) => {
    const gl = [...window.__testContexts].find((ctx) => ctx instanceof WebGL2RenderingContext);
    window.__loseGlass = gl.getExtension('WEBGL_lose_context');
    window.__glassCanvas = gl.canvas;
    gl.canvas.addEventListener('webglcontextlost', resolve, { once: true });
    window.__loseGlass.loseContext();
  }));
  assert.equal(await page.evaluate(() => window.__glass.crossing), null);
  await page.evaluate(() => new Promise((resolve) => {
    window.__glassCanvas.addEventListener('webglcontextrestored', resolve, { once: true });
    window.__loseGlass.restoreContext();
  }));
  assert.equal(await page.evaluate(() => window.__glass.look), 'night');
  const recovered = await pixels();
  assert.notDeepEqual(recovered.rgb, day.rgb);
  assert.ok(recovered.rgb.every((value, i) => Math.abs(value - recovered.night[i]) <= 12));
  await finishTurn(r);
  assert.deepEqual(await pixels(), recovered, 'restoration drew the destination before CSS finished');
  assert.ok(await page.evaluate(() => window.__testContexts.size <= 2));
  assert.deepEqual(r.errors, []);
});

test('Resizing one pane during a crossing redraws only that pane in the destination look', async () => {
  const r = await fresh('/projects', '?t=2.4');
  const { page } = r;
  await atFooter(page);
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await trackPane(page);
  await rate(r, 0);
  await click(page);
  assert.equal((await stepRead(page, 80)).turning, true);
  await rate(r, 0.02);
  await waitForTurn(page, 'glass crossing past 25% before resize', () => window.__glass.crossing > 0.25);
  await rate(r, 0);
  await frames(page, 2);
  const changed = await page.evaluate(async () => {
    const pane = window.__testGlassPane, canvas = pane.querySelector('canvas');
    const index = window.__testGlassIndex;
    const before = window.__glass.draws, width = canvas.width;
    pane.style.width = '40%';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { width, resized: canvas.width, index, crossing: window.__glass.crossing,
      delta: window.__glass.draws.map((draws, i) => draws - before[i]), pixel: window.__testGlassPixel() };
  });
  assert.notEqual(changed.resized, changed.width);
  assert.ok(changed.crossing > 0 && changed.crossing < 1, 'other panes keep crossing');
  assert.ok(changed.index >= 0);
  assert.deepEqual(changed.delta, changed.delta.map((_, i) => i === changed.index ? 1 : 0));
  await finishTurn(r);
  await toRest(page);
  assert.deepEqual(changed.pixel, await page.evaluate(() => {
    window.__glass.at(2.4);
    return window.__testGlassPixel();
  }));
  assert.deepEqual(r.errors, []);
});

for (const complete of [false, true]) {
  const phase = complete ? 'on the completion frame' : 'mid-crossing';
  test(`A glass guard trip ${phase} immediately holds every pane in the destination look`, async () => {
    const r = await fresh('/projects', '?guard=off');
    const { page } = r;
    await atFooter(page);
    await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
    await rate(r, 0);
    await click(page);
    const result = await page.evaluate(async (complete) => {
      const canvases = [...document.querySelectorAll('[data-glass="ribbed"] canvas')].filter((c) => c.offsetWidth);
      const pixels = () => canvases.map((c) => c.toDataURL());
      const gl = WebGL2RenderingContext.prototype, drawArrays = gl.drawArrays;
      const now = Object.getOwnPropertyDescriptor(performance, 'now');
      let time = performance.now() + 2000;
      const frame = () => new Promise(requestAnimationFrame);
      Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
      gl.drawArrays = function (...args) {
        time += 25; // make a sampled draw cost more than the guard's limit
        return drawArrays.apply(this, args);
      };
      try {
        window.__toggle.step(80, 2);
        const bg = document.body.getAnimations().find((a) => a.transitionProperty === 'background-color');
        if (!bg) throw new Error('Expected the body transition');
        window.__glass.guard(true);
        await frame();
        const before = { crossing: window.__glass.crossing, slow: window.__glass.slow };
        time += 1999; // the next eligible sample spans the guard's 2 s window
        if (complete) bg.finish();
        else bg.currentTime = bg.effect.getComputedTiming().endTime / 2;
        await frame();
        const { crossing, slow, look, draws } = window.__glass;
        const held = pixels();
        for (let i = 0; i < 4; i++) await frame();
        const stopped = window.__glass.draws;
        window.__glass.at(2.4);
        const reference = pixels();
        return { before, crossing, slow, look, draws, stopped, count: reference.length,
          matches: held.map((image, i) => image === reference[i]) };
      } finally {
        gl.drawArrays = drawArrays;
        window.__glass.guard(false);
        if (now) Object.defineProperty(performance, 'now', now);
        else delete performance.now;
      }
    }, complete);
    assert.deepEqual(result.before, { crossing: 0, slow: false }, 'the first sample belongs to the running turn');
    assert.equal(result.slow, true);
    assert.equal(result.crossing, null);
    assert.equal(result.look, 'night');
    assert.ok(result.count > 0, 'sampled the sized panes');
    assert.deepEqual(result.matches, Array(result.count).fill(true), 'every pane already shows the destination still frame');
    assert.deepEqual(result.stopped, result.draws, 'no more draws once the guard has tripped');
    await finishTurn(r);
    assert.deepEqual(r.errors, []);
  });
}

test('Live glass advances only one ordinary frame when the cross-over ends', async () => {
  const r = await fresh('/projects', '?guard=off');
  const { page } = r;
  await atFooter(page);
  await waitForTurn(page, 'glass ready', () => window.__glassReady === true);
  await rate(r, 0);
  await click(page);

  const result = await page.evaluate(async () => {
    const canvas = document.querySelector('.pc[data-project="pytaiga"] .pc-light canvas');
    const box = canvas.getBoundingClientRect();
    if (!(box.width && box.bottom > 0 && box.top < innerHeight)) throw new Error('The tide pane needs to be visible');
    const ctx = canvas.getContext('2d');
    const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const maxDiff = (a, b) => a.reduce((max, value, i) => Math.max(max, Math.abs(value - b[i])), 0);
    const paint = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const pane = [...document.querySelectorAll('[data-glass="ribbed"]')].indexOf(canvas.parentElement);
    const realNow = Object.getOwnPropertyDescriptor(performance, 'now');
    const captureAt = 2400;
    let clock = captureAt;
    Object.defineProperty(performance, 'now', { configurable: true, value: () => clock });
    try {
      window.__glass.at(captureAt / 1000);
      window.__toggle.step(80, 2);
      const bg = document.body.getAnimations().find((a) => a.transitionProperty === 'background-color');
      if (!bg) throw new Error('Expected the body transition');
      await paint();
      const duration = bg.effect.getComputedTiming().endTime;
      const lastAt = captureAt + duration - 0.1;
      const afterAt = lastAt + 1000 / 60;

      // Advance the blend and the light independently. The final crossing sample has less
      // than one 8-bit colour level of source contribution.
      clock = lastAt;
      bg.currentTime = duration - 0.1;
      await paint();
      const last = pixels(), lastMix = window.__glass.crossing, lastDraws = window.__glass.draws[pane];
      clock = afterAt;
      bg.finish();
      await paint();
      const after = pixels(), afterMix = window.__glass.crossing, afterDraws = window.__glass.draws[pane];

      // Pure destination references at the same held loop times, plus the old capture time.
      window.__glass.at(lastAt / 1000);
      const refLast = pixels();
      window.__glass.at(afterAt / 1000);
      const refAfter = pixels();
      window.__glass.at(captureAt / 1000);
      const refCapture = pixels();
      return { lastMix, afterMix, draws: afterDraws - lastDraws, jump: maxDiff(last, after), ordinary: maxDiff(refLast, refAfter),
        frozenJump: maxDiff(refCapture, refAfter), lastError: maxDiff(last, refLast), afterError: maxDiff(after, refAfter) };
    } finally {
      if (realNow) Object.defineProperty(performance, 'now', realNow);
      else delete performance.now;
    }
  });
  assert.ok(result.lastMix > 0.999 && result.lastMix < 1, JSON.stringify(result));
  assert.equal(result.afterMix, null);
  assert.equal(result.draws, 1, 'the completion frame draws the pane once');
  assert.ok(result.frozenJump > result.ordinary + 2, 'the selected light and phase expose a frozen destination');
  assert.ok(result.lastError <= 2 && result.afterError <= 2, JSON.stringify(result));
  assert.ok(result.jump <= result.ordinary + 2, JSON.stringify(result));
  await finishTurn(r);
  assert.deepEqual(r.errors, []);
});
