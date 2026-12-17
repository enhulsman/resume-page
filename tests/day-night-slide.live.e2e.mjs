// The site turns with the toggle (day-night, group 8). The toggle clock is driven by hand.
// View transitions capture on the browser's own frames. Wait for readiness before reading pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { box, facts, frames, knobCentre, load, manualAtFooter, newContext, press, sharedHome,
  stepBy, stepToRest } from './lib/day-night-footer.mjs';

const pw = useBrowser({ args: SWIFTSHADER });
const homeAt = sharedHome(pw, { deviceScaleFactor: 1 });
const DAY = [238, 234, 227], NIGHT = [29, 27, 25];
const knob = '.dn-knob';
const samples = { sampleSlide: true };
const rgb = (c) => `rgb(${c.join(', ')})`;
const center = (b) => b.x + b.w / 2;
const pixel = (im, { x, y }) => {
  const offset = (Math.floor(y) * im.width + Math.floor(x)) * 4;
  return [...im.data.subarray(offset, offset + 3)];
};
const shot = async (page) => PNG.sync.read(await page.screenshot());
const withoutTransitions = () => { delete Document.prototype.startViewTransition; };

async function fresh(path, { query, init } = {}) {
  const context = await newContext(pw, { deviceScaleFactor: 1, colorScheme: 'light' });
  if (init) await context.addInitScript(init);
  const { page } = await load(context, path, { query });
  return page;
}

async function fadeReady(page) {
  await page.waitForFunction(() => window.__look.slide?.ready === true);
  await frames(page, 2);
}

async function ends(page) {
  const day = center(await box(page, knob));
  await page.evaluate(() => window.__look.set('night'));
  const night = center(await box(page, knob));
  await page.evaluate(() => window.__look.set('day'));
  await frames(page, 2);
  assert.ok(day > night, 'night is to the left of day');
  return { day, night };
}

function checkShare(slide, centre, { day, night }) {
  assert.ok(slide, 'a fade is active');
  assert.equal(slide.from, 'day');
  assert.equal(slide.to, 'night');
  const share = (day - centre) / (day - night);
  assert.ok(Math.abs(slide.share - share) <= 0.01, `fade ${slide.share}, knob ${share}`);
  return slide.share;
}

async function dragTo(page, start, { day, night }, share) {
  await page.mouse.move(start.x - share * (day - night), start.y);
  // Let the dragged knob converge to the pointer while keeping the draw batches paced.
  await stepBy(page, 320);
  const b = await box(page, knob);
  assert.ok(Math.abs((day - center(b)) / (day - night) - share) <= 0.015, `knob at ${share}`);
}

async function groundPoint(page) {
  const [body, footer] = await Promise.all([box(page, 'body'), box(page, 'footer.foot')]);
  return { x: body.x + (footer.x - body.x) / 2, y: footer.y + footer.h / 2 };
}

function checkBlend(image, point, from, to, p, tolerance) {
  const actual = pixel(image, point);
  const expected = from.map((v, i) => v * (1 - p) + to[i] * p);
  assert.equal(actual.length, 3, 'point is inside the screenshot');
  assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= tolerance),
    `at ${JSON.stringify(point)} and share ${p}: ${actual} vs ${expected}`);
}

async function atRest(page, look, stored) {
  await frames(page, 2);
  const f = await facts(page);
  assert.deepEqual([f.look, f.ground, f.checked, f.stored, f.state.mode, f.state.theme, f.slide],
    [look, rgb(look === 'day' ? DAY : NIGHT), String(look === 'night'), stored, 'rest', look, null]);
  assert.deepEqual(await page.evaluate(() => [
    document.documentElement.classList.contains('look-sliding'),
    document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith('::view-transition')),
  ]), [false, false]);
}

// At a release the study's knob wobbles a hair against its way (measured: 1e-4 of the travel).
const WOBBLE = 0.005;
function checkTravel(steps, positions, direction, start) {
  let prev = start, seen = 0;
  for (const step of steps) {
    if (!step.slide) continue;
    const p = checkShare(step.slide, step.centre, positions);
    assert.ok(direction * (p - prev) >= -WOBBLE, `share ${prev} to ${p}`);
    prev = p;
    seen++;
  }
  assert.ok(seen > 1, 'sampled the fade during the release');
}

async function click(page) {
  const c = await knobCentre(page);
  await page.mouse.click(c.x, c.y);
  await page.mouse.move(5, 5);
}

test('The page is where the knob is', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  const ground = await groundPoint(page);
  const start = await press(page);
  let prev = 0;
  for (const target of [0.2, 0.4, 0.6, 0.9]) {
    await dragTo(page, start, positions, target);
    await fadeReady(page);
    const f = await facts(page);
    const share = checkShare(f.slide, center(await box(page, knob)), positions);
    assert.ok(share > prev);
    prev = share;
    assert.deepEqual([f.look, f.checked, f.stored], ['night', 'false', null]);
    checkBlend(await shot(page), ground, DAY, NIGHT, share, 3);
  }
  await page.mouse.up();
  await stepToRest(page);
});

test('Text and glass go with the ground', async () => {
  const page = await fresh('/projects');
  await page.waitForFunction(() => window.__glassReady === true);
  await manualAtFooter(page);
  const card = page.locator('[data-glass-moment="project-cards"] .pc').last();
  const pane = await card.locator('.pc-light').boundingBox();
  // every piece of card text that is whole on screen (the last row's titles can be above it)
  const texts = await page.evaluate(() => [...document.querySelectorAll('[data-glass-moment="project-cards"] .pc *')]
    .filter((el) => !el.closest('.pc-light') && !el.children.length && el.textContent.trim())
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.top >= 0 && r.bottom <= innerHeight)
    .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })));
  assert.ok(texts.length > 0, 'card text on screen');
  const shape = await box(page, 'footer.foot');
  assert.ok(pane.width > 0 && pane.y < 900 && pane.y + pane.height > 0 && shape.y < 900);
  const glass = { x: pane.x + pane.width / 2, y: (Math.max(0, pane.y) + Math.min(900, pane.y + pane.height)) / 2 };
  const ground = await groundPoint(page);
  const positions = await ends(page);
  const day = await shot(page);
  await page.evaluate(() => window.__look.set('night'));
  await frames(page, 2);
  const night = await shot(page);
  await page.evaluate(() => window.__look.set('day'));
  await frames(page, 2);
  // Pick the painted glyph whose ink changes most between the looks, from the endpoint pixels.
  let ink, difference = 0;
  for (const text of texts) {
    for (let y = Math.ceil(text.y); y < text.y + text.height; y++) {
      for (let x = Math.ceil(text.x); x < text.x + text.width; x++) {
        const a = pixel(day, { x, y }), b = pixel(night, { x, y });
        const d = Math.abs(b[0] - a[0]);
        if (d > difference) { difference = d; ink = { x, y }; }
      }
    }
  }
  assert.ok(difference > 60, `found text whose ink changes with the look (largest change ${difference} in ${texts.length} pieces)`);

  const readGlass = () => page.evaluate(() => ({
    look: window.__glass.look, draws: window.__glass.draws,
    sized: [...document.querySelectorAll('[data-glass="ribbed"]')].map((el) => Boolean(el.offsetParent && el.clientWidth)),
  }));
  const before = await readGlass();
  await dragTo(page, await press(page), positions, 0.4);
  await fadeReady(page);
  const share = checkShare((await facts(page)).slide, center(await box(page, knob)), positions);
  const middle = await shot(page);
  const after = await readGlass();
  assert.equal(after.look, 'night');
  assert.ok(before.sized.some(Boolean));
  assert.deepEqual(after.draws.map((n, i) => n - before.draws[i]), before.sized.map(Number));
  for (const point of [glass, ink, ground]) checkBlend(middle, point, pixel(day, point), pixel(night, point), share, 4);
  await page.mouse.up();
});

test('Back before the middle', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  const start = await press(page);
  let share;
  for (const target of [0.6, 0.3]) {
    await dragTo(page, start, positions, target);
    await fadeReady(page);
    const f = await facts(page);
    share = checkShare(f.slide, center(await box(page, knob)), positions);
    assert.equal(f.stored, null);
  }
  await page.mouse.up();
  checkTravel(await stepToRest(page, samples), positions, -1, share);
  await atRest(page, 'day', null);
  checkBlend(await shot(page), await groundPoint(page), DAY, NIGHT, 0, 3);
});

test('Released past the middle', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  await dragTo(page, await press(page), positions, 0.6);
  await fadeReady(page);
  const share = checkShare((await facts(page)).slide, center(await box(page, knob)), positions);
  await page.mouse.up();
  const f = await facts(page);
  assert.deepEqual([f.checked, f.stored], ['true', 'night']);
  checkTravel(await stepToRest(page, samples), positions, 1, share);
  await atRest(page, 'night', 'night');
});

test('A click, on a hand-driven clock', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  const ground = await groundPoint(page);
  await click(page);
  const f = await facts(page);
  assert.deepEqual([f.checked, f.stored], ['true', 'night']);
  let captured = false;
  for (let i = 0; i < 313; i++) {
    const [step] = await stepBy(page, 16, { ...samples, dt: 16 });
    assert.deepEqual([step.checked, step.stored], ['true', 'night']);
    const p = (positions.day - step.centre) / (positions.day - positions.night);
    if (p > 0.005 && p < 0.995) checkShare(step.slide, step.centre, positions);
    if (!captured && p >= 0.35 && p <= 0.65) {
      await fadeReady(page);
      checkBlend(await shot(page), ground, DAY, NIGHT, step.slide.share, 3);
      captured = true;
    }
    if (step.mode === 'rest') break;
    await frames(page, 1);
  }
  assert.ok(captured, 'captured an intermediate blend');
  await atRest(page, 'night', 'night');
});

test('The toggle is left out of the fade', async () => {
  const page = await homeAt();
  // A small reference mark lets the screenshot locate the moving DOM knob independently of its box.
  const mark = await page.addStyleTag({ content: `
    .dn-knob::after { content: ''; position: absolute; z-index: 99; width: 7px; height: 7px;
      left: calc(50% - 3.5px); top: calc(50% - 3.5px); background: rgb(255, 0, 255); }
  ` });
  try {
    const start = await knobCentre(page);
    await click(page);
    await stepBy(page, 150);
    await fadeReady(page);
    const current = await knobCentre(page);
    assert.ok(Math.abs(current.x - start.x) > 7);
    const facts = await page.evaluate(({ x, y }) => {
      const root = document.querySelector('[data-day-night]');
      const track = root.querySelector('.dn-track');
      // The clone inherits the same values the renderer just wrote and has no prior frame.
      const probe = track.cloneNode(false);
      probe.style.visibility = 'hidden';
      track.after(probe);
      const shadow = getComputedStyle(probe).boxShadow;
      probe.remove();
      return { name: getComputedStyle(root).viewTransitionName,
        animations: root.getAnimations({ subtree: true }).length, actual: getComputedStyle(track).boxShadow, shadow };
    }, current);
    assert.equal(facts.name, 'day-night');
    assert.equal(facts.animations, 0);
    assert.equal(facts.actual, facts.shadow);
    const image = await shot(page);
    assert.deepEqual(pixel(image, current), [255, 0, 255]);
    assert.notDeepEqual(pixel(image, start), [255, 0, 255]);
    await stepToRest(page);
    await atRest(page, 'night', 'night');
    assert.equal(await page.locator('[data-day-night]').evaluate((el) => getComputedStyle(el).viewTransitionName), 'none');
  } finally {
    await mark.evaluate((el) => el.remove());
  }
});

test('Caught mid-flight', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  await click(page);
  await stepBy(page, 150);
  await fadeReady(page);
  const c = await press(page);
  // Moving past the drag threshold distinguishes a grab-and-release from a second click.
  const x = Math.max(c.x + 5, positions.day - (positions.day - positions.night) * 0.4);
  await page.mouse.move(x, c.y);
  await stepBy(page, 16);
  const share = checkShare((await facts(page)).slide, center(await box(page, knob)), positions);
  assert.ok(share < 0.5);
  await page.mouse.up();
  checkTravel(await stepToRest(page, samples), positions, -1, share);
  await atRest(page, 'day', 'day');
});

test('A second click mid-flight', async () => {
  const page = await homeAt();
  await click(page);
  await stepBy(page, 150);
  await fadeReady(page);
  await click(page);
  await stepToRest(page);
  await atRest(page, 'day', 'day');
});

test('A change from outside ends the fade', async () => {
  const page = await homeAt();
  const positions = await ends(page);
  await dragTo(page, await press(page), positions, 0.3);
  await fadeReady(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => window.__toggle.state().mode === 'rest' && window.__toggle.state().theme === 'night');
  await atRest(page, 'night', null);
  await page.mouse.up();
  await stepBy(page, 50);
  await atRest(page, 'night', null);
});

test('No guard on the fade', async () => {
  const page = await fresh('/', { query: '' });
  await page.waitForFunction(() => window.__glassReady === true);
  await page.evaluate(() => window.__glass.busy(50));
  await page.waitForFunction(() => window.__glass.slow === true, null, { timeout: 30000 });
  await manualAtFooter(page);
  await click(page);
  await stepBy(page, 150);
  await fadeReady(page);
  assert.deepEqual(await page.evaluate(() => ['slow' in window.__look, window.__glass.slow]), [false, true]);
  await stepToRest(page);
});

test('Without view transitions, a click', async () => {
  const page = await fresh('/', { init: withoutTransitions });
  await manualAtFooter(page);
  await page.evaluate(() => {
    window.__transitionStarts = [];
    document.addEventListener('transitionrun', (e) => window.__transitionStarts.push(e.propertyName));
  });
  await click(page);
  const start = await facts(page);
  assert.deepEqual([start.look, start.checked, start.stored, start.slide], ['day', 'true', 'night', null]);
  const first = await stepBy(page, 70, samples);
  assert.ok(first.every((s) => s.look === 'day'));
  const second = await stepBy(page, 10, samples);
  const f = await facts(page);
  assert.deepEqual([f.look, f.ground], ['night', rgb(NIGHT)]);
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  const rest = await stepToRest(page, samples);
  assert.ok([...first, ...second, ...rest].every((s) => s.slide === null && s.checked === 'true' && s.stored === 'night'));
  assert.deepEqual(await page.evaluate(() => window.__transitionStarts), []);
  await atRest(page, 'night', 'night');
});

test('Without view transitions, a drag across the middle and back', async () => {
  const page = await fresh('/', { init: withoutTransitions });
  await manualAtFooter(page);
  const c = await press(page);
  let dx = 0, p;
  do {
    dx += 3;
    await page.mouse.move(c.x - dx, c.y);
    p = (await stepBy(page, 16)).at(-1);
  } while (p.k <= 0.5 && dx < 142);
  assert.ok(p.k > 0.5, 'past the middle');
  assert.deepEqual([p.look, p.stored], ['night', null]);
  const first = await facts(page);
  assert.deepEqual([first.ground, first.slide], [rgb(NIGHT), null]);
  do {
    dx -= 3;
    await page.mouse.move(c.x - dx, c.y);
    p = (await stepBy(page, 16)).at(-1);
  } while (p.k >= 0.5 && dx > 0);
  assert.ok(p.k < 0.5, 'back short of the middle');
  assert.deepEqual([p.look, p.stored], ['day', null]);
  const second = await facts(page);
  assert.deepEqual([second.ground, second.slide], [rgb(DAY), null]);
  await page.mouse.up();
  await stepToRest(page);
  await atRest(page, 'day', null);
});

test('Reduced motion switched on mid-flight holds the night panes', async () => {
  const page = await fresh('/', { query: '?guard=off' });
  await page.waitForFunction(() => window.__glassReady === true);
  await manualAtFooter(page);
  await click(page);
  await stepBy(page, 120);
  await fadeReady(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.__toggle.state().mode === 'rest');
  await atRest(page, 'night', 'night');
  const read = () => page.evaluate(() => ({
    look: window.__glass.look, draws: window.__glass.draws,
    panes: [...document.querySelectorAll('[data-glass-moment="hero"] canvas')].map((c) => c.toDataURL()),
  }));
  const held = await read();
  assert.equal(held.look, 'night');
  assert.ok(held.panes.length > 0);
  await frames(page, 6);
  assert.deepEqual(await read(), held, 'the loop stayed held');
  await page.evaluate(() => window.__glass.at(2.4));
  assert.deepEqual((await read()).panes, held.panes, 'the held panes already show the night still frame');
});
