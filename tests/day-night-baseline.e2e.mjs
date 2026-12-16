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
// footer's top edge, captured in bands of 4000 px and joined, and captured again until two in a row
// agree. Tolerance: 2 levels a channel. Every wait is on state, never a fixed sleep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { chromium } from 'playwright';
import { SWIFTSHADER } from './lib/browser.mjs';

const BASE = process.env.BASE || 'http://localhost:4321';
const DIR = process.env.DAY_BASELINE;
const WRITE = process.env.DAY_BASELINE_WRITE === '1';
const ROUTES = [['/', 'home'], ['/projects', 'projects'], ['/blog', 'blog'], ['/resume', 'resume'], ['/contact', 'contact']];
const SIZES = [[1440, 900], [390, 844]];
const TOLERANCE = 2;
const BAND = 4000; // CSS px per capture
const SETTLE_TRIES = 4; // further captures at most, waiting for two equal ones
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
  await page.evaluate(() => document.fonts.ready);
  // lazy images load now, so the shot does not depend on what was near the viewport
  await page.evaluate(() => Promise.all([...document.images].map((img) => {
    img.loading = 'eager';
    return img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); });
  })));
  // the glass, where the page has it, fitted and drawn
  await page.waitForFunction(() => !window.__glass || window.__glassReady === true);
  await page.evaluate(() => new Promise((r) => { let n = 10; const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }));
  const top = await page.evaluate(() => {
    const foot = document.querySelector('footer.foot') || [...document.querySelectorAll('footer')].pop();
    return foot ? Math.floor(foot.getBoundingClientRect().top + scrollY) : document.documentElement.scrollHeight;
  });
  // Shot until two in a row are the same: under the software GL the frosted windows' edges and
  // shadows settle a few frames after the page is drawn (up to 5 levels apart, 2026-12-16).
  let prev = await capture(page, width, top);
  for (let i = 0; i < SETTLE_TRIES; i++) {
    const next = await capture(page, width, top);
    if (next.data.equals(prev.data)) break;
    prev = next;
  }
  return PNG.sync.write(prev);
}

/**
 * The page from its top to `top`, in bands: one capture taller than the software GL's largest texture
 * (8192 px) repeats the page's top below that line (seen on / at 390, 9142 px, 2026-12-16).
 */
async function capture(page, width, top) {
  const bands = [];
  for (let y = 0; y < top; y += BAND) {
    const png = await page.screenshot({ fullPage: true, clip: { x: 0, y, width, height: Math.min(BAND, top - y) }, animations: 'disabled', caret: 'hide' });
    bands.push(PNG.sync.read(png));
  }
  const out = new PNG({ width: bands[0].width, height: bands.reduce((n, b) => n + b.height, 0) });
  let at = 0;
  for (const b of bands) { b.data.copy(out.data, at); at += b.data.length; }
  return out;
}

/** Pixels further than TOLERANCE apart in any channel, and the largest step. */
function compare(a, b) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  if (A.width !== B.width || A.height !== B.height) return { size: `${B.width}x${B.height} against the baseline's ${A.width}x${A.height}` };
  let over = 0, max = 0, first = null;
  for (let i = 0; i < A.data.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(A.data[i + c] - B.data[i + c]));
    if (d > max) max = d;
    if (d > TOLERANCE) { over++; if (!first) { const p = i / 4; first = { x: p % A.width, y: Math.floor(p / A.width) }; } }
  }
  return { over, max, first };
}

// One Chromium per route, not one per file (tests/lib/browser.mjs), and every shot of a route taken
// before any is compared: in one shared browser the frosted windows' edges on / (390) and /projects
// (1440) came out up to 4 levels apart depending on what the browser had done before (a save run
// against a compare run, the same each time; fresh browsers agree to the level, 2026-12-16).
for (const [path, name] of ROUTES) {
  test(`the day look of ${path} did not move (1440x900, 390x844)`, { skip }, async () => {
    const browser = await chromium.launch({ args: SWIFTSHADER });
    const shots = [];
    try {
      const context = await browser.newContext({ viewport: { width: SIZES[0][0], height: SIZES[0][1] }, reducedMotion: 'reduce', colorScheme: 'light' });
      await context.route(/^https?:\/\//, (route) => {
        const url = route.request().url();
        if (url.startsWith(BASE)) return route.continue();
        if (url.startsWith('https://challenges.cloudflare.com/')) return route.fulfill({ contentType: 'application/javascript', body: STUB });
        return route.abort();
      });
      const page = await context.newPage();
      for (const [w, h] of SIZES) shots.push([`${w}x${h}`, await shoot(page, path, w, h)]);
    } finally {
      await browser.close();
    }
    const problems = [];
    for (const [size, shot] of shots) {
      const file = join(DIR, `${name}-${size}.png`);
      if (WRITE) {
        mkdirSync(DIR, { recursive: true });
        writeFileSync(file, shot);
        continue;
      }
      if (!existsSync(file)) { problems.push(`${size}: no baseline at ${file}`); continue; }
      const r = compare(readFileSync(file), shot);
      if (r.size || r.over) {
        writeFileSync(file.replace(/\.png$/, '.actual.png'), shot);
        problems.push(r.size ? `${size}: size ${r.size}` : `${size}: ${r.over} pixels over ${TOLERANCE} levels (largest ${r.max}, first at ${r.first.x},${r.first.y})`);
      }
    }
    assert.deepEqual(problems, [], `${path} against ${DIR}`);
  });
}
