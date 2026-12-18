// Shared setup and hand-driven toggle clock for the footer and page fade tests.
import { after } from 'node:test';

export const BASE = process.env.BASE || 'http://localhost:4321';
const STILL = new Set(['/', '/projects']);
export const STUB = "window.turnstile={render:function(){return 'stub'},getResponse:function(){return 'stub-token'},reset:function(){},remove:function(){}};if(window.onTurnstileLoad)window.onTurnstileLoad();";

async function newContext(pw, options = {}) {
  const context = await pw.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  return context;
}
/** A page of `context` at `path`, loaded and its fonts ready, with its errors collected. */
async function load(context, path, { page, query = STILL.has(path) ? '?t=2.4' : '' } = {}) {
  page ??= await context.newPage();
  const errors = page.__errors ?? [];
  if (!page.__errors) {
    page.__errors = errors;
    page.on('pageerror', (e) => !/\/dev-toolbar\//.test(e.stack || '') && errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  }
  await page.goto(BASE + path + query, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  return { page, errors };
}
const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : done()); f(n); }), n);
const toBottom = (page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const READY_MS = Number(process.env.TOGGLE_READY_MS) || 60000; // how long the toggle may take to mount and fade in
const ready = (page) => page.waitForFunction(() => window.__toggle?.ready === true, null, { timeout: READY_MS });
/** Scrolled to the bottom, the toggle mounted and faded in. */
async function atFooter(page) {
  await toBottom(page);
  await ready(page);
  await toBottom(page);
  await frames(page, 2);
}
/** Click the ready switch at the footer and wait for the knob and page to settle. */
export async function clickSwitch(page, look) {
  await page.locator('.dn-knob').click();
  await page.waitForFunction((wanted) => {
    const { mode, theme } = window.__toggle.state();
    return mode === 'rest' && theme === wanted && document.documentElement.dataset.look === wanted
      && window.__look.slide === null;
  }, look, { timeout: 20000 });
}
const look = (page) => page.evaluate(() => document.documentElement.getAttribute('data-look'));
const facts = (page) => page.evaluate(() => ({
  look: document.documentElement.getAttribute('data-look'),
  ground: getComputedStyle(document.body).backgroundColor,
  scheme: getComputedStyle(document.documentElement).colorScheme,
  metas: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content),
  stored: (() => { try { return localStorage.getItem('look'); } catch { return 'threw'; } })(),
  checked: document.querySelector('[data-day-night] [role="switch"]').getAttribute('aria-checked'),
  slide: window.__look?.slide,
  state: window.__toggle?.state?.() ?? null,
}));
const box = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
const knobCentre = async (page) => { const b = await box(page, '.dn-knob'); return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }; };
const rest = (page) => page.waitForFunction(() => window.__toggle.state().mode === 'rest', null, { timeout: 20000 });
/** Drive the clock in the page, giving the browser a frame after every eight steps. With `draw: false` the steps
 * draw nothing (step(ms, dt, false)): the motion and the CSS variables only, for tests that compare no pixels. */
async function stepToggle({ ms, dt = 2, sampleLook = false, sampleSlide = false, draw = true }) {
  const toggle = window.__toggle;
  const untilRest = ms === undefined;
  let { sim } = toggle.state();
  const end = sim + (ms ?? 0);
  const out = [];
  const knob = sampleSlide && document.querySelector('.dn-knob');
  // Match step(ms, dt)'s end check and final partial step.
  for (let i = 0; untilRest ? i < 2500 : sim < end - 1e-9; i++) {
    const [p] = toggle.step(untilRest ? dt : Math.min(dt, end - sim), dt, draw);
    sim = p.sim;
    if (sampleLook || sampleSlide) {
      const sample = { ...p, look: document.documentElement.getAttribute('data-look'), stored: localStorage.getItem('look') };
      if (untilRest || sampleSlide) sample.checked = document.querySelector('.dn-knob').getAttribute('aria-checked');
      if (knob) {
        const r = knob.getBoundingClientRect();
        sample.centre = r.x + r.width / 2;
        sample.slide = window.__look.slide;
      }
      out.push(sample);
    } else {
      out.push(p);
    }
    // a frame lets the page's own loop draw one: every 8 drawn steps (an unpaced burst of drawn frames starved the
    // browser), every 256 steps that draw nothing (cheap; a frame each 8 would draw 825 frames over "The same motion")
    if ((i + 1) % (draw ? 8 : 256) === 0) await new Promise(requestAnimationFrame);
    if (untilRest && p.mode === 'rest') return out;
  }
  if (untilRest) throw new Error('not at rest after 5 s');
  return out;
}
const stepToRest = (page, options = {}) => page.evaluate(stepToggle, { ...options, sampleLook: true });
const stepBy = (page, ms, options = {}) => page.evaluate(stepToggle, { ...options, ms, sampleLook: true });
/** Press the knob at its centre; returns the pointer's x and y. */
async function press(page) {
  const c = await knobCentre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  return c;
}

export async function manualAtFooter(page) {
  await atFooter(page);
  await page.evaluate(() => window.__toggle.manual());
}

/** A shared homepage at rest, with no stored choice and the toggle clock driven by hand. */
export function sharedHome(pw, { deviceScaleFactor = 2 } = {}) {
  let context, page;
  after(async () => { await context?.close(); });
  return async function homeAt(look = 'day') {
    if (!page) {
      context = await newContext(pw.browser, { deviceScaleFactor, colorScheme: 'light' });
      ({ page } = await load(context, '/'));
      await manualAtFooter(page);
    }
    await page.mouse.move(5, 5);
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await page.evaluate((look) => {
      localStorage.removeItem('look');
      window.__look.set(look);
      window.__toggle.manual();
      window.__toggle.rest(look);
      document.activeElement?.blur?.();
    }, look);
    await frames(page, 2);
    return page;
  };
}

export { newContext, load, frames, toBottom, READY_MS, ready, atFooter, look, facts, box, knobCentre, rest, stepToggle, stepToRest, stepBy, press };
