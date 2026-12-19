// The day look did not move (openspec day-night, "The day look did not move"): full-page still
// screenshots of five routes by day, taken before the change and compared after it. The baselines
// stay outside the repository (screenshots differ between machines), so this runs locally only and
// skips without DAY_BASELINE:
//   DAY_BASELINE=<dir> DAY_BASELINE_WRITE=1 BASE=http://127.0.0.1:4321 node --test tests/day-night-baseline.e2e.mjs   (save)
//   DAY_BASELINE=<dir> BASE=http://127.0.0.1:4321 node --test tests/day-night-baseline.e2e.mjs                         (compare)
// A failed comparison leaves the new shot beside the baseline as <name>.actual.png.
//
// Each shot: `?t=2.4` (the light held still), reduced motion, 1440x900 and 390x844, Turnstile stubbed
// and every other outside request aborted, lazy images loaded, `[data-day-night]` hidden by an
// injected style (the toggle's light and shadow reach about 120 px above the footer), cut off at the
// footer's top edge. Tolerance: 2 levels a channel. Every wait is on state, never a fixed sleep.
//
// The page is shot as a visitor sees it, one screen at a time: scrolled to each band, the band's
// frames drawn, the viewport captured, the bands joined; the sticky bar is made relative first, so it
// sits where it does at the top and is not repeated. Not a full-page capture: that makes Chromium
// draw beyond the viewport, and a frosted window (backdrop-filter) that is not wholly on screen then
// comes out in one of several renderings depending on the compositor's timing (the ANNA window on
// /projects at 1440 and on / at 390: its edge columns, box shadow and frost up to 5 levels apart,
// flipping with CPU load and with how long after load the capture runs, 2026-12-16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { chromium } from 'playwright';
import { SWIFTSHADER } from './lib/browser.mjs';
import site from '../src/config/site.ts';

const BASE = process.env.BASE || 'http://localhost:4321';
const DIR = process.env.DAY_BASELINE;
const WRITE = process.env.DAY_BASELINE_WRITE === '1';
const ROUTES = [['/', 'home'], ['/projects', 'projects'], ['/blog', 'blog'], ['/resume', 'resume'], ['/contact', 'contact']];
const SIZES = [[1440, 900], [390, 844]];
const TOLERANCE = 2;
const SHOTS = 8;
/**
 * The day the baselines were captured (`DAY_BASELINE_DATE` when they are captured anew). The
 * homepage's terminal prints an uptime in days, worked out when the site is built
 * (Terminal.astro), so a build of a later day prints another number: the check failed at midnight
 * on 17 December ("17 days" had become "18 days"). Each shot puts the capture day's line back.
 */
const CAPTURED = process.env.DAY_BASELINE_DATE || '2026-12-16T15:28:00+01:00';
const UPTIME = (() => {
  const days = Math.floor((new Date(CAPTURED).getTime() - new Date(site.careerStart).getTime()) / 86400000);
  const years = Math.floor(days / 365), months = Math.floor((days % 365) / 30), rem = days - years * 365 - months * 30;
  const parts = [];
  if (years > 0) parts.push(`${years} year${years !== 1 ? 's' : ''}`);
  if (months > 0) parts.push(`${months} month${months !== 1 ? 's' : ''}`);
  if (rem > 0) parts.push(`${rem} day${rem !== 1 ? 's' : ''}`);
  return `up ${parts.join(', ')}, 0 unplanned restarts`;
})(); // fresh shots a pixel gets before it counts as moved (the header says why)
const STUB = "window.turnstile={render:function(){return 'stub'},getResponse:function(){return ''},reset:function(){},remove:function(){}};if(window.onTurnstileLoad)window.onTurnstileLoad();";
const HIDE = [
  'astro-dev-toolbar{display:none!important}',
  '[data-day-night],[data-day-night] *{visibility:hidden!important}',
].join('\n');

const skip = DIR ? false : 'DAY_BASELINE is not set (local only)';

/** The page as it stands, cut at the footer's top edge. */
async function shoot(page, path, width, height) {
  await page.setViewportSize({ width, height });
  await page.goto(`${BASE}${path}?t=2.4`, { waitUntil: 'load' });
  await page.addStyleTag({ content: HIDE });
  await page.evaluate((line) => {
    for (const el of document.querySelectorAll('main *')) {
      if (el.childElementCount === 0 && /^up .*, 0 unplanned restarts$/.test(el.textContent.trim())) el.textContent = line;
    }
  }, UPTIME);
  await page.evaluate(() => document.fonts.ready);
  // lazy images load now, so the shot does not depend on what was near the viewport
  await page.evaluate(() => Promise.all([...document.images].map((img) => {
    img.loading = 'eager';
    return img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); });
  })));
  // the glass, where the page has it, fitted and drawn
  await page.waitForFunction(() => !window.__glass || window.__glassReady === true);
  // the bar sticks to the top as the page scrolls: relative, it stays where it is at the top
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('body *')) if (getComputedStyle(el).position === 'sticky') el.style.setProperty('position', 'relative', 'important');
  });
  const top = await page.evaluate(() => {
    const foot = document.querySelector('footer.foot') || [...document.querySelectorAll('footer')].pop();
    return foot ? Math.floor(foot.getBoundingClientRect().top + scrollY) : document.documentElement.scrollHeight;
  });
  const out = new PNG({ width, height: top });
  for (let y = 0; y < top; y += height) {
    // scrolled to the band (the last one as far as the page goes), and two frames drawn there
    const sy = await page.evaluate((y) => {
      scrollTo({ top: y, left: 0, behavior: 'instant' });
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(scrollY))));
    }, y);
    const band = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: y - sy, width, height: Math.min(height, top - y) }, animations: 'disabled', caret: 'hide' }));
    if (band.width !== width) throw new Error(`a band ${band.width} px wide, not ${width}`);
    band.data.copy(out.data, y * width * 4);
  }
  return PNG.sync.write(out);
}

/**
 * Pixels of `b` further than TOLERANCE from `a` in any channel, among those `still` marks (all of them
 * the first time), and the largest step among them. A pixel within tolerance is unmarked in `still`.
 */
function compare(a, b, still) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  if (A.width !== B.width || A.height !== B.height) return { size: `${B.width}x${B.height} against the baseline's ${A.width}x${A.height}` };
  still ??= new Uint8Array(A.width * A.height).fill(1);
  let over = 0, max = 0, first = null;
  for (let p = 0; p < still.length; p++) {
    if (!still[p]) continue;
    let d = 0;
    for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(A.data[p * 4 + c] - B.data[p * 4 + c]));
    if (d <= TOLERANCE) { still[p] = 0; continue; }
    over++;
    if (d > max) max = d;
    first ??= { x: p % A.width, y: Math.floor(p / A.width) };
  }
  return { over, max, first, still };
}

/** One shot in a Chromium of its own: launched for it, sized before the page loads, closed after. */
async function shootFresh(path, width, height) {
  const browser = await chromium.launch({ args: SWIFTSHADER });
  try {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: 'light' });
    await context.route(/^https?:\/\//, (route) => {
      const url = route.request().url();
      if (url.startsWith(BASE)) return route.continue();
      if (url.startsWith('https://challenges.cloudflare.com/')) return route.fulfill({ contentType: 'application/javascript', body: STUB });
      return route.abort();
    });
    return await shoot(await context.newPage(), path, width, height);
  } finally {
    await browser.close();
  }
}

// A Chromium per shot, not one per file or per route (tests/lib/browser.mjs; tasks.md's one context
// per route): with a page drawn before it in the same browser, the ANNA window's edge columns on
// /projects and / at 390 came out in one of two renderings (up to 4 levels apart, about half the
// runs, idle or loaded); a fresh browser gave the same picture on an idle machine. NOT YET STABLE:
// with other browsers loading the machine the homepage's windows at 1440 come out in their other
// rendering (edge columns, 4 levels; 2026-12-16).
//
// So a pixel counts as moved only when it is off in each of SHOTS fresh shots. The renderings are the
// browser's, not the site's: with every day value unchanged, a larger stylesheet alone (group 4's
// tokens) made a second one turn up on an idle machine in three runs of four (the cards' edge rows on
// /projects, 3 levels, 204 pixels), and longer waits before a capture brought out a third. A colour
// the change did move is off in every shot, so it still fails; a rendering that comes and goes does not.
for (const [path, name] of ROUTES) {
  test(`the day look of ${path} did not move (1440x900, 390x844)`, { skip }, async () => {
    const problems = [];
    for (const [w, h] of SIZES) {
      const size = `${w}x${h}`, file = join(DIR, `${name}-${size}.png`);
      if (WRITE) {
        mkdirSync(DIR, { recursive: true });
        writeFileSync(file, await shootFresh(path, w, h));
        continue;
      }
      if (!existsSync(file)) { problems.push(`${size}: no baseline at ${file}`); continue; }
      const base = readFileSync(file);
      let r, shot;
      for (let k = 0; k < SHOTS; k++) {
        shot = await shootFresh(path, w, h);
        r = compare(base, shot, r?.still);
        if (r.size || !r.over) break;
      }
      if (r.size || r.over) {
        writeFileSync(file.replace(/\.png$/, '.actual.png'), shot);
        problems.push(r.size ? `${size}: size ${r.size}` : `${size}: ${r.over} pixels over ${TOLERANCE} levels in each of ${SHOTS} fresh shots (largest ${r.max} in the last, first at ${r.first.x},${r.first.y})`);
      }
    }
    assert.deepEqual(problems, [], `${path} against ${DIR}`);
  });
}
