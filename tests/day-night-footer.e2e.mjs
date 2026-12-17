// The footer, the switch and the toggle in a real browser (openspec day-night, task 6.1): where it
// stands (desktop, phone, the light that takes no clicks), the switch in the HTML, by keyboard, in
// forced colours, before its code arrives and when it arrives; the same toggle as the study (motion,
// canvases, the whole composite, waking from rest, every density); its ground (the stage's edge, no
// edge, no ground of its own); still on request; loading late (not at first load, the context coming
// and going, without an observer, nothing drawn at rest, without WebGL, the harness left behind); and
// the choice and the look on an instant turn (group 8 adds the fade).
// Needs a running site:
//   BASE=http://127.0.0.1:4323 node --test tests/day-night-footer.e2e.mjs
//
// The homepage's light is held still with ?t=2.4. The toggle's clock is driven by hand
// (`__toggle.manual()`, `__toggle.step`) wherever a scenario counts milliseconds; the look is set
// through tests/lib/look.mjs or through the real switch. One shared homepage at 1440x900 and device
// pixel ratio 2 serves every scenario on a hand-driven clock; a scenario that needs its own device
// (a ratio, reduced motion, forced colours, no WebGL, a dark device, storage that throws, the code
// held back) opens its own context. Every wait is on state (load, fonts, `__toggle.ready`, frame
// counts), never a fixed sleep.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { chromium } from 'playwright';
import { useBrowser, SWIFTSHADER } from './lib/browser.mjs';
import { withLook, turn } from './lib/look.mjs';
import { footer } from '../src/config/home.ts';

const BASE = process.env.BASE || 'http://localhost:4321';
const FIX = new URL('./fixtures/toggle/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', FIX), 'utf8'));
const motion = JSON.parse(readFileSync(new URL('motion.json', FIX), 'utf8'));
const DAY = 'rgb(238, 234, 227)', NIGHT = 'rgb(29, 27, 25)';
const GROUND = { day: DAY, night: NIGHT };
const RGB = { day: [238, 234, 227], night: [29, 27, 25] };
const HEX = { day: '#EEEAE3', night: '#1D1B19' };
const INK = { day: 'rgb(17, 17, 16)', night: 'rgb(238, 234, 227)' }; // --stone-ink
const STILL = new Set(['/', '/projects']);
const url = (path) => BASE + path + (STILL.has(path) ? '?t=2.4' : '');
// the toggle's code: the entry module (dev: the file; build: its chunk), and every module it brings
const ENTRY = /(\/day-night\/toggle\/toggle\.js|\/_astro\/toggle\.[\w-]+\.js)(\?.*)?$/;
const CODE = /\/day-night\/toggle\/|\/_astro\/toggle\.[\w-]+\.js/;
const STUB = "window.turnstile={render:function(){return 'stub'},getResponse:function(){return 'stub-token'},reset:function(){},remove:function(){}};if(window.onTurnstileLoad)window.onTurnstileLoad();";
const FAR_STEP = 2; // src/scripts/day-night/toggle/rimfield.js FAR.step: the far glow, 2 CSS px a pixel

const pw = useBrowser({ args: SWIFTSHADER });

// ---------- helpers ----------

async function newContext(options = {}) {
  const context = await pw.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  return context;
}
/** A page of `context` at `path`, loaded and its fonts ready, with its errors collected. */
async function load(context, path, { page } = {}) {
  page ??= await context.newPage();
  const errors = page.__errors ?? [];
  if (!page.__errors) {
    page.__errors = errors;
    page.on('pageerror', (e) => !/\/dev-toolbar\//.test(e.stack || '') && errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  }
  await page.goto(url(path), { waitUntil: 'load' });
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
const look = (page) => page.evaluate(() => document.documentElement.getAttribute('data-look'));
const facts = (page) => page.evaluate(() => ({
  look: document.documentElement.getAttribute('data-look'),
  ground: getComputedStyle(document.body).backgroundColor,
  scheme: getComputedStyle(document.documentElement).colorScheme,
  metas: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content),
  stored: (() => { try { return localStorage.getItem('look'); } catch { return 'threw'; } })(),
  checked: document.querySelector('[data-day-night] [role="switch"]').getAttribute('aria-checked'),
  turning: document.documentElement.classList.contains('look-turning'),
  state: window.__toggle?.state?.() ?? null,
}));
const box = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
const knobCentre = async (page) => { const b = await box(page, '.dn-knob'); return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }; };
const rest = (page) => page.waitForFunction(() => window.__toggle.state().mode === 'rest', null, { timeout: 20000 });
/** Step the hand-driven clock to rest in 2 ms steps; per step the colour progress, the look, the switch and the store. */
const stepToRest = (page) => page.evaluate(() => {
  const out = [];
  for (let i = 0; i < 2500; i++) {
    const [p] = window.__toggle.step(2, 2);
    out.push({ k: p.k, mode: p.mode, look: document.documentElement.getAttribute('data-look'), checked: document.querySelector('[data-day-night] [role="switch"]').getAttribute('aria-checked'), stored: localStorage.getItem('look') });
    if (p.mode === 'rest') return out;
  }
  throw new Error('not at rest after 5 s');
});
const stepBy = (page, ms) => page.evaluate((ms) => window.__toggle.step(ms, 2).map((p) => ({ ...p, look: document.documentElement.getAttribute('data-look'), stored: localStorage.getItem('look') })), ms);
const decode = (buf) => PNG.sync.read(buf);
const dataUrl = (s) => Buffer.from(s.slice(s.indexOf(',') + 1), 'base64');
const at = (img, x, y) => { const i = (y * img.width + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };

// ---------- the shared homepage: 1440x900 at ratio 2, the toggle on a hand-driven clock ----------

let home = null; // { context, page, errors }, opened on first use (the browser launches in useBrowser's own hook)
async function openHome() {
  if (home) return home;
  const context = await pw.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.evaluate(() => window.__toggle.manual());
  home = { context, page, errors };
  return home;
}
after(async () => { await home?.context.close(); });

/** The shared homepage by `l`, nothing stored, the toggle at rest, the pointer off it, the device light. */
async function homeAt(l = 'day') {
  const { page } = await openHome();
  await page.mouse.move(5, 5);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await page.evaluate((l) => {
    localStorage.removeItem('look');
    window.__look.set(l);
    window.__toggle.manual();
    window.__toggle.rest(l);
    document.activeElement?.blur?.();
  }, l);
  await frames(page, 2);
  return page;
}

// =====================================================================================================
// Placement and the switch

for (const path of ['/', '/projects/Henk', '/blog', '/resume', '/contact']) {
  test(`Desktop: ${path} at 1440x900, the toggle full size at the right, the line at the left, bottoms level`, async () => {
    const context = await newContext();
    const { page, errors } = await load(context, path);
    await atFooter(page);
    const m = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
      const foot = document.querySelector('footer.foot'), cs = getComputedStyle(foot);
      const fr = foot.getBoundingClientRect();
      return {
        count: document.querySelectorAll('[data-day-night]').length,
        track: r(document.querySelector('[data-day-night] .dn-track')),
        line: r(foot.querySelector('p')),
        foot: { left: fr.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right: fr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth), h: fr.height },
      };
    });
    assert.equal(m.count, 1, 'one toggle on the page');
    assert.ok(Math.abs(m.track.w - 295) <= 0.5 && Math.abs(m.track.h - 152) <= 0.5, `the track is ${m.track.w} x ${m.track.h}`);
    const gap = m.foot.right - m.track.right;
    assert.ok(gap >= -0.5 && gap <= 8, `the track's right edge is ${gap} px left of the footer's content edge`);
    assert.ok(Math.abs(m.line.x - m.foot.left) <= 0.5, `the line starts at ${m.line.x}, the footer's content at ${m.foot.left}`);
    assert.ok(Math.abs(m.line.bottom - m.track.bottom) <= 8, `the line's bottom ${m.line.bottom}, the track's ${m.track.bottom}`);
    assert.ok(m.foot.h >= 230 && m.foot.h <= 280, `the footer is ${m.foot.h} px tall`);
    assert.deepEqual(errors, []);
  });
}

for (const path of ['/', '/projects/Henk', '/blog/bible-tui']) {
  test(`Phone: ${path} at 390x844 and 320x800, the toggle on the left gutter, the line under it, nothing sideways or below`, async () => {
    const context = await newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    for (const [width, height] of [[390, 844], [320, 800]]) {
      await page.setViewportSize({ width, height });
      await load(context, path, { page });
      await atFooter(page);
      const m = await page.evaluate(() => {
        const t = document.querySelector('[data-day-night] .dn-track').getBoundingClientRect();
        const l = document.querySelector('footer.foot p').getBoundingClientRect();
        const f = document.querySelector('footer.foot').getBoundingClientRect();
        return { t: { x: t.x, w: t.width, h: t.height, right: t.right, bottom: t.bottom }, lineTop: l.top, footBottom: f.bottom + scrollY, doc: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, iw: innerWidth };
      });
      const at = `${width}x${height}`;
      assert.ok(Math.abs(m.t.w - 295) <= 0.5 && Math.abs(m.t.h - 152) <= 0.5, `${at}: the track is ${m.t.w} x ${m.t.h}`);
      assert.ok(m.t.x >= 16 && m.t.x <= 19, `${at}: the track starts ${m.t.x} px from the left`);
      assert.ok(m.t.right <= m.iw, `${at}: the track ends at ${m.t.right}, inside ${m.iw}`);
      const under = m.lineTop - m.t.bottom;
      assert.ok(under >= 36 && under <= 44, `${at}: the line is ${under} px under the track`);
      assert.ok(m.sw <= m.iw, `${at}: scrollWidth ${m.sw} over ${m.iw}`);
      assert.ok(Math.abs(m.doc - m.footBottom) <= 1, `${at}: the document is ${m.doc} px, the footer ends at ${m.footBottom}`);
    }
  });
}

test('The light takes no clicks: 40 px above the track is what lies above the footer, the verse link is the link and can be clicked', async () => {
  const context = await newContext();
  await withLook(context, 'night');
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  const r = await page.evaluate(() => {
    const t = document.querySelector('.dn-track').getBoundingClientRect();
    const above = document.elementFromPoint(t.x + t.width / 2, t.y - 40);
    const a = document.querySelector('.foot a').getBoundingClientRect();
    const onLink = document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2);
    return { above: above ? { inToggle: !!above.closest('[data-day-night]'), tag: above.tagName } : null, link: onLink === document.querySelector('.foot a') };
  });
  assert.ok(r.above, 'something lies 40 px above the track');
  assert.equal(r.above.inToggle, false, `40 px above the track: ${r.above.tag}, part of the toggle`);
  assert.equal(r.link, true, 'the element at the verse link is the link');
  await page.locator('.foot a').click({ trial: true }); // actionable: visible, stable, and it receives the click
  assert.deepEqual(errors, []);
});

test('In the HTML: one switch in every footer, named from config, line first and the switch last', async () => {
  for (const path of ['/', '/projects/Henk', '/blog/bible-tui', '/resume', '/contact']) {
    const html = await (await fetch(BASE + path)).text();
    const foot = html.slice(html.indexOf('<footer'), html.indexOf('</footer>') + 9);
    assert.ok(foot.length > 20, `${path}: a footer`);
    const buttons = foot.match(/<button\b[^>]*>/g) ?? [];
    assert.equal(buttons.length, 1, `${path}: one button in the footer`);
    const b = buttons[0];
    assert.match(b, /\btype="button"/, path);
    assert.match(b, /\brole="switch"/, path);
    assert.match(b, /\baria-checked="(true|false)"/, path);
    assert.equal(/\baria-label="([^"]*)"/.exec(b)?.[1], footer.switch, `${path}: named footer.switch`);
    const dn = foot.indexOf('data-day-night');
    assert.ok(dn > 0 && foot.indexOf('<button') > dn, `${path}: the switch is inside [data-day-night]`);
    assert.ok(foot.indexOf('<p') < dn, `${path}: the line comes first`);
    for (const c of foot.match(/<canvas\b[^>]*>/g) ?? []) assert.match(c, /aria-hidden="true"/, `${path}: ${c}`);
    // the switch is the footer's last control (task 6.3; tab order across the page: "Keyboard and name")
    assert.doesNotMatch(foot.slice(foot.indexOf('<button') + 7), /<(a\s[^>]*href|button|input|select|textarea)\b/i, `${path}: nothing to focus after the switch in the footer`);
  }
});

test('Keyboard and name: /contact, Tab to the switch (the last stop), Space for night, Enter for day, an ink ring 2 px at 10 px', async () => {
  const context = await newContext();
  const { page, errors } = await load(context, '/contact');
  await atFooter(page);
  await page.evaluate(() => document.querySelector('.foot a').focus());
  for (let k = 0; k < 10 && !(await page.evaluate(() => document.activeElement?.matches('[data-day-night] [role="switch"]'))); k++) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-day-night] [role="switch"]')), true, 'Tab reaches the switch');
  // the last stop: nothing focusable follows it in the document
  const later = await page.evaluate(() => {
    const sw = document.activeElement;
    return [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), iframe')]
      .filter((el) => el !== sw && sw.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && el.getClientRects().length).map((el) => el.outerHTML.slice(0, 80));
  });
  assert.deepEqual(later, [], 'the switch is the last stop in tab order');
  assert.equal(await page.getByRole('switch', { name: footer.switch, exact: true }).count(), 1);
  assert.match(await page.locator('[data-day-night] [role="switch"]').ariaSnapshot(), new RegExp(`switch "${footer.switch}"`));
  const ring = () => page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { w: s.outlineWidth, style: s.outlineStyle, color: s.outlineColor, offset: s.outlineOffset }; });
  assert.deepEqual(await ring(), { w: '2px', style: 'solid', color: INK.day, offset: '10px' }, 'by day: the day ink');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'night');
  let f = await facts(page);
  assert.equal(f.checked, 'true');
  assert.equal(f.look, 'night');
  await rest(page);
  assert.deepEqual(await ring(), { w: '2px', style: 'solid', color: INK.night, offset: '10px' }, 'by night: the night ink');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'day');
  f = await facts(page);
  assert.equal(f.checked, 'false');
  assert.equal(f.look, 'day');
  await rest(page);
  assert.deepEqual(errors, []);
});

test('Forced colours: a boundary at rest and a ring when focused, in system colours, by day and by night; a click still flips', async () => {
  const context = await newContext({ forcedColors: 'active' });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  for (const l of ['day', 'night']) {
    await turn(page, l);
    await page.evaluate(() => document.activeElement?.blur?.());
    const s = await page.$eval('.dn-knob', (k) => { const c = getComputedStyle(k); return { ow: parseFloat(c.outlineWidth), os: c.outlineStyle, oc: c.outlineColor, bw: parseFloat(c.borderTopWidth), bs: c.borderTopStyle, bc: c.borderTopColor }; });
    const line = (s.os !== 'none' && s.ow >= 1 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(s.oc)) || (s.bs !== 'none' && s.bw >= 1 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(s.bc));
    assert.ok(line, `${l}: a visible boundary at rest (${JSON.stringify(s)})`);
    await page.evaluate(() => document.querySelector('.foot a').focus());
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => { const a = document.activeElement, c = getComputedStyle(a); return { sw: a.matches('[role="switch"]'), w: parseFloat(c.outlineWidth), s: c.outlineStyle }; });
    assert.ok(f.sw && f.w >= 2 && f.s !== 'none', `${l}: a focus ring of ${f.w} px`);
  }
  const before = await look(page);
  await page.locator('.dn-knob').click();
  await page.waitForFunction((b) => document.documentElement.getAttribute('data-look') !== b, before);
  assert.deepEqual(errors, []);
});

test('Before the drawing code arrives: its request aborted, a click and Space flip the look at once and store it; the still knob moves', async () => {
  const context = await newContext({ colorScheme: 'light' });
  await context.route(CODE, (r) => r.abort());
  const { page, errors } = await load(context, '/');
  await toBottom(page);
  await frames(page, 10);
  assert.equal(await page.evaluate(() => window.__toggle?.ready ?? null), null, 'the toggle never mounted');
  const side = () => page.evaluate(() => {
    const k = document.querySelector('.dn-knob').getBoundingClientRect(), t = document.querySelector('.dn-track').getBoundingClientRect();
    return k.x + k.width / 2 < t.x + t.width / 2 ? 'left' : 'right';
  });
  assert.equal(await side(), 'right', 'by day the still knob stands on the right');
  await page.locator('.dn-knob').click();
  let f = await facts(page);
  assert.deepEqual([f.look, f.checked, f.stored], ['night', 'true', 'night']);
  assert.equal(await side(), 'left', 'by night on the left');
  await page.locator('.dn-knob').focus();
  await page.keyboard.press('Space');
  f = await facts(page);
  assert.deepEqual([f.look, f.checked, f.stored], ['day', 'false', 'day']);
  assert.equal(await side(), 'right');
  // the browser's own line for the request the test aborted is not the site's
  assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`Mounting moves nothing: ${width}x${height}, by day and by night, the knob, the track and the footer as the CSS still drew them`, async () => {
    for (const l of ['day', 'night']) {
      const context = await newContext({ viewport: { width, height } });
      await withLook(context, l);
      let open;
      const gate = new Promise((r) => { open = r; });
      await context.route(ENTRY, async (r) => { await gate; await r.continue(); });
      const { page, errors } = await load(context, '/');
      await toBottom(page);
      await page.waitForFunction(() => document.querySelector('[data-day-night]'));
      await frames(page, 4);
      const measure = () => page.evaluate(() => {
        const r = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return [b.x, b.y + scrollY, b.width, b.height]; };
        return { knob: r('.dn-knob'), track: r('.dn-track'), foot: document.querySelector('footer.foot').getBoundingClientRect().height };
      });
      const a = await measure();
      assert.equal(await page.evaluate(() => window.__toggle?.ready ?? null), null, `${l}: held back`);
      open();
      await ready(page);
      const b = await measure();
      for (const part of ['knob', 'track']) a[part].forEach((v, i) => assert.ok(Math.abs(v - b[part][i]) < 1, `${l} ${part}[${i}]: ${v} then ${b[part][i]}`));
      assert.equal(b.foot, a.foot, `${l}: the footer's height`);
      assert.deepEqual(errors, []);
      await context.close();
    }
  });
}

// =====================================================================================================
// The same toggle

test('The same motion: five gestures from day and from night give the study\'s samples within 1e-6', async () => {
  const page = await homeAt('day');
  const F = motion.fields;
  assert.deepEqual(F, ['t', 'mode', 'theme', 'ang', 'k', 'gt', 'kl', 'kw', 'kh']);
  for (const [name, g] of Object.entries(motion.gestures)) {
    for (const from of ['day', 'night']) {
      const rec = g[from];
      await page.mouse.move(5, 5);
      await page.evaluate((th) => window.__toggle.rest(th), from);
      await frames(page, 2);
      const { x: cx, y: cy } = await knobCentre(page);
      await page.mouse.move(cx, cy);
      const sim0 = await page.evaluate(() => window.__toggle.state().sim);
      const samples = [];
      const keep = (ps) => { for (const p of ps) samples.push(F.map((f) => (f === 't' ? p.sim - sim0 : p[f]))); };
      for (const [op, arg] of rec.script) {
        if (op === 'down') await page.mouse.down();
        else if (op === 'up') await page.mouse.up();
        else if (op === 'move') await page.mouse.move(cx + arg, cy);
        else if (op === 'step') keep(await page.evaluate((ms) => window.__toggle.step(ms, 2), arg));
        else if (op === 'rest') {
          keep(await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 2500; i++) { const [p] = window.__toggle.step(2, 2); out.push(p); if (p.mode === 'rest') return out; }
            throw new Error('not at rest after 5 s');
          }));
        }
      }
      const at = `${name} from ${from}`;
      assert.equal(samples.length, rec.samples.length, `${at}: as many samples`);
      let worst = 0, where = '';
      for (let i = 0; i < samples.length; i++) {
        for (let j = 0; j < F.length; j++) {
          const a = samples[i][j], b = rec.samples[i][j];
          if (typeof b === 'string') assert.equal(a, b, `${at}: sample ${i} ${F[j]}`);
          else { const d = Math.abs(a - b); if (!(d <= worst)) { worst = d; where = `sample ${i} ${F[j]}: ${a} against ${b}`; } }
        }
      }
      assert.ok(worst <= 1e-6, `${at}: largest difference ${worst} (${where})`);
    }
  }
  await page.mouse.move(5, 5);
});

/** The fixture's canvases against the site's, compared as painted (alpha, and each channel times its alpha). */
// Where a canvas sits: each canvas is put on whole device pixels that are also whole layout units
// (src/pixel.js layoutStep: 1 CSS px at ratio 3, half a CSS px at 2, 1 at 1) and draws itself back by
// that offset, so its bitmap depends on where the track lies within that step. At ratios 1 and 2 the
// track (itself on device pixels) always lies on the step, as the study's did; at ratio 3 it lies on
// one of three thirds of a CSS px, and the footer puts it on another third than the study's stage
// did: the same picture on screen, its bitmap about two device pixels over and redrawn from a
// slightly different fraction. So at ratio 3 the track is first moved onto the study's third.
function painted(site, fixture, dx, dy, within) {
  let off = 0, worst = 0;
  const { width: w, height: h } = site;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, xs = x + dx, ys = y + dy;
      const inside = xs >= 0 && ys >= 0 && xs < w && ys < h;
      const j = (ys * w + xs) * 4;
      const a1 = inside ? site.data[j + 3] : 0, a2 = fixture.data[i + 3];
      let d = Math.abs(a1 - a2);
      for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(((inside ? site.data[j + c] : 0) * a1) / 255 - (fixture.data[i + c] * a2) / 255));
      if (d > within) off++;
      if (d > worst) worst = d;
    }
  }
  return { off, worst, dx, dy };
}
function comparePainted(site, fixture, label, { within = 1, share = 0.999, never = 3 } = {}) {
  assert.equal(site.width, fixture.width, `${label}: width`);
  assert.equal(site.height, fixture.height, `${label}: height`);
  const n = site.width * site.height;
  const { off, worst } = painted(site, fixture, 0, 0, within);
  assert.ok(off <= n * (1 - share), `${label}: ${off} of ${n} pixels further than ${within} level(s)`);
  assert.ok(worst <= never, `${label}: one pixel ${worst.toFixed(2)} levels off`);
}

test('The same pixels: the cells, rim and far-rim canvases as the study\'s at ratio 2 at rest and mid-switch, and at ratios 1 and 3 at rest', async () => {
  const files = Object.entries(manifest.fixtures.files).filter(([n]) => n.startsWith('canvas/'));
  const byRatio = new Map();
  for (const [name, f] of files) { if (!byRatio.has(f.dpr)) byRatio.set(f.dpr, []); byRatio.get(f.dpr).push([name, f]); }
  assert.deepEqual([...byRatio.keys()].sort(), [1, 2, 3]);
  for (const [dpr, list] of byRatio) {
    let page, context = null;
    if (dpr === 2) page = await homeAt('day');
    else {
      context = await newContext({ deviceScaleFactor: dpr });
      ({ page } = await load(context, '/'));
      await atFooter(page);
      await page.evaluate(() => window.__toggle.manual());
    }
    const read = (from, ms) => page.evaluate(({ from, ms }) => {
      const T = window.__toggle;
      if (ms === null) { T.at(from === 'day' ? 'night' : 'day', null); T.at(from, null); } else T.at(from, ms, 1);
      return Object.fromEntries([['cells', '.dn-cells'], ['rim', '.dn-rim:not(.dn-rim-far)'], ['rimfar', '.dn-rim-far']].map(([k, sel]) => [k, document.querySelector(sel).toDataURL('image/png')]));
    }, { from, ms });
    const fixture = (name) => decode(readFileSync(new URL(name, FIX)));
    if (dpr === 3) {
      // the track on the study's third of a CSS px (see `painted`): of the nine, the one whose rest by day fits best
      const rest = list.filter(([, f]) => f.from === 'day' && f.ms === null);
      let best = null;
      for (const dy of [0, 1 / 3, 2 / 3]) {
        for (const dx of [0, 1 / 3, 2 / 3]) {
          await page.evaluate(({ dx, dy }) => { const d = document.querySelector('.dn'); d.style.left = `${dx}px`; d.style.top = `${dy}px`; }, { dx, dy });
          await frames(page, 1);
          const urls = await read('day', null);
          const off = rest.reduce((sum, [name, f]) => sum + painted(decode(dataUrl(urls[f.layer])), fixture(name), 0, 0, 1).off, 0);
          if (!best || off < best.off) best = { dx, dy, off };
        }
      }
      await page.evaluate(({ dx, dy }) => { const d = document.querySelector('.dn'); d.style.left = `${dx}px`; d.style.top = `${dy}px`; }, best);
      await frames(page, 1);
    }
    const states = [...new Set(list.map(([, f]) => `${f.from}|${f.ms}`))];
    for (const s of states) {
      const [from, msText] = s.split('|');
      const ms = msText === 'null' ? null : Number(msText);
      const urls = await read(from, ms);
      for (const [name, f] of list.filter(([, f]) => f.from === from && f.ms === ms)) comparePainted(decode(dataUrl(urls[f.layer])), fixture(name), name);
    }
    if (context) await context.close();
  }
});

/**
 * The homepage drawn as the study's composite `f` was recorded: a browser launched for this one shot, the
 * recording's screen (1600x760, ratio 2), everything above the footer out of the flow so the page does not
 * scroll, the track where the study's stood on the screen and in the document (whole CSS px), the flat
 * ground, the page light and the footer's own rule hidden, and the toggle's clip below the track lifted.
 */
async function shootComposite(f) {
  const browser = await chromium.launch({ args: SWIFTSHADER });
  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 760 }, deviceScaleFactor: 2, colorScheme: 'light' });
    await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: STUB }));
    const { page, errors } = await load(context, '/');
    await atFooter(page);
    await page.mouse.move(5, 5);
    await page.evaluate(() => { localStorage.removeItem('look'); window.__look.set('day'); window.__toggle.manual(); window.__toggle.rest('day'); document.activeElement?.blur?.(); });
    await page.addStyleTag({ content: 'body>:not(.foot-band){display:none!important} body::before,body::after{display:none!important} .dn-light{visibility:hidden!important} .dn{overflow:visible!important} .js footer.foot{border-top-color:transparent!important}' });
    await page.evaluate((c) => { document.body.style.setProperty('background', c, 'important'); window.scrollTo(0, 0); }, f.ground);
    await frames(page, 2);
    // the track onto the study's place: the footer's right margin moves it across, its top padding down
    const want = { x: f.clip.x + 120, y: f.clip.y + 120 };
    const p = await page.evaluate(({ x, y }) => {
      const foot = getComputedStyle(document.querySelector('footer.foot'));
      const r = document.querySelector('.dn-track').getBoundingClientRect();
      return { right: parseFloat(foot.marginRight) - (x - r.left), pad: parseFloat(foot.paddingTop) + (y - r.top) };
    }, want);
    await page.addStyleTag({ content: `.js footer.foot{margin-right:${p.right}px!important;padding-top:${p.pad}px!important}` });
    await page.evaluate(() => window.scrollTo(0, 0));
    const put = ({ from, ms }) => { const T = window.__toggle; if (ms === null) { T.at(from === 'day' ? 'night' : 'day', null); T.at(from, null); } else T.at(from, ms, 1); };
    await page.evaluate(put, f);
    await frames(page, 2);
    await page.evaluate(put, f); // drawn again where the stage now sits, as the recording did
    await frames(page, 2);
    const t = await box(page, '.dn-track');
    const scrollY = await page.evaluate(() => window.scrollY);
    const img = decode(await page.screenshot({ clip: f.clip, animations: 'disabled', caret: 'hide' }));
    return { img, t, scrollY, want, errors: [...errors] };
  } finally {
    await browser.close();
  }
}

// Each composite in a browser of its own, as record.mjs now records them: Chromium keeps the blurred mask of
// a rounded box per bucket of blur sizes for the life of the process, so one shot's wall line would reuse an
// earlier shot's mask. The track stands where the study's stood on the screen and in the unscrolled page: the
// drop shadow under it changes with its height on the page (a raster tile edge, measured: 1 px lower and
// day-250 went from 11,450 pixels off to none; at the screen's place but 6,438 px scrolled, 8,145 off).
test('The same toggle, whole: the stage over a flat ground, its page light hidden, as the study\'s composites at ratio 2', { timeout: 900000 }, async () => {
  const shots = Object.entries(manifest.fixtures.files).filter(([n]) => n.startsWith('composite/'));
  assert.equal(shots.length, 10);
  const bad = []; // every composite measured before any assertion
  for (const [name, f] of shots) {
    const { img: site, t, scrollY, want, errors } = await shootComposite(f);
    assert.equal(scrollY, 0, `${name}: the page scrolled`);
    assert.ok(Math.abs(t.x - want.x) < 0.01 && Math.abs(t.y - want.y) < 0.01, `${name}: the track at ${t.x},${t.y}, not the study's ${want.x},${want.y}`);
    assert.deepEqual(errors, [], `${name}: page errors`);
    const fx = decode(readFileSync(new URL(name, FIX)));
    assert.equal(site.width, fx.width, `${name}: width`);
    assert.equal(site.height, fx.height, `${name}: height`);
    let off = 0, worst = 0;
    const n = site.width * site.height;
    for (let i = 0; i < n * 4; i += 4) {
      let d = 0;
      for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(site.data[i + c] - fx.data[i + c]));
      if (d > 2) off++;
      if (d > worst) worst = d;
    }
    console.log(`# ${name}: ${off} pixels further than 2 levels, the worst ${worst}`);
    if (off > n * 0.005 || worst > 8) bad.push(`${name}: ${off} of ${n} pixels further than 2 levels (${(100 * off / n).toFixed(2)}%), the worst ${worst} levels off`);
  }
  assert.deepEqual(bad, [], 'at least 99.5% within 2 levels and none further than 8');
});

test('Waking from rest: no frame requested over 60 frames at rest, and the first frame after a click advances the clock at most 34 ms', async () => {
  const context = await newContext();
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.mouse.move(5, 5);
  await rest(page);
  await frames(page, 2);
  const a = await page.evaluate(() => window.__toggle.frames);
  await frames(page, 60);
  const b = await page.evaluate(() => window.__toggle.frames);
  assert.equal(b, a, 'at rest the toggle requested no frame');
  await page.evaluate(() => window.addEventListener('pointerup', () => requestAnimationFrame(() => { window.__firstT = window.__toggle.state().t; }), { once: true }));
  await page.locator('.dn-knob').click();
  await page.waitForFunction(() => window.__firstT !== undefined);
  const t = await page.evaluate(() => window.__firstT);
  assert.ok(t !== null && t <= 34, `the clock after the first frame: ${t} ms`);
  await rest(page);
  assert.deepEqual(errors, []);
});

for (const dpr of [1, 1.5, 2, 2.625, 3]) {
  test(`Every density: ratio ${dpr}, by day and by night, every canvas 1:1 and the knob on whole device pixels`, async () => {
    const context = await newContext({ deviceScaleFactor: dpr });
    const { page, errors } = await load(context, '/');
    await atFooter(page);
    for (const l of ['day', 'night']) {
      await turn(page, l);
      await frames(page, 2);
      const m = await page.evaluate(() => ({
        canvases: [...document.querySelectorAll('[data-day-night] canvas')].map((c) => {
          const s = getComputedStyle(c);
          return { cls: c.className, bw: c.width, bh: c.height, cw: parseFloat(s.width), ch: parseFloat(s.height) };
        }),
        knob: (() => { const r = document.querySelector('.dn-knob').getBoundingClientRect(); return { x: r.left, y: r.top }; })(),
      }));
      assert.equal(m.canvases.length, 4, `${l}: the page light, the two rims and the cells`);
      for (const c of m.canvases) {
        // the far glow is the study's own coarse canvas: FAR.step CSS px a pixel (src/rimfield.js), upscaled by design
        const k = c.cls.includes('dn-rim-far') ? 1 / FAR_STEP : dpr;
        assert.ok(Math.abs(c.cw * k - c.bw) <= 0.01 && Math.abs(c.ch * k - c.bh) <= 0.01, `${l} ${c.cls}: bitmap ${c.bw} x ${c.bh}, CSS ${c.cw} x ${c.ch} at ${k}`);
      }
      for (const v of [m.knob.x, m.knob.y]) assert.ok(Math.abs(v * dpr - Math.round(v * dpr)) <= 0.02, `${l}: the knob at ${v} CSS px, ${v * dpr} device px`);
    }
    assert.deepEqual(errors, []);
  });
}

// =====================================================================================================
// Its ground

/** The shared homepage at rest in `l`, the footer's line and hairline hidden, a screenshot of the viewport. */
async function groundShot(l) {
  const page = await homeAt(l);
  const style = await page.addStyleTag({ content: 'footer.foot{border-top-color:transparent!important} footer.foot::before{visibility:hidden!important} footer.foot>p{visibility:hidden!important}' });
  await toBottom(page);
  await frames(page, 3);
  const img = decode(await page.screenshot({ animations: 'disabled', caret: 'hide' }));
  const s = await box(page, '.dn-stage'), t = await box(page, '.dn-track');
  const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  await style.evaluate((n) => n.remove());
  return { img, s, t, vp, dpr: 2 };
}

for (const l of ['day', 'night']) {
  test(`The ground at the stage's edge and No edge, at rest by ${l}`, async () => {
    const { img, s, t, vp, dpr } = await groundShot(l);
    const px = (x, y) => at(img, Math.floor(x * dpr), Math.floor(y * dpr));
    const inside = (x, y) => x >= 0 && y >= 0 && x < vp.w && y < vp.h;
    // a ring 1 px inside the stage
    const bad = [];
    let n = 0;
    const ring = [];
    for (let x = s.x + 1; x <= s.right - 1; x += 0.5) ring.push([x, s.y + 1], [x, s.bottom - 1.5]);
    for (let y = s.y + 1; y <= s.bottom - 1; y += 0.5) ring.push([s.x + 1, y], [s.right - 1.5, y]);
    for (const [x, y] of ring) {
      if (!inside(x, y)) continue;
      n++;
      const p = px(x, y);
      if (p[0] !== RGB[l][0] || p[1] !== RGB[l][1] || p[2] !== RGB[l][2]) bad.push(`(${x}, ${y}) ${p.slice(0, 3)}`);
    }
    assert.ok(n > 500, `${n} ring pixels on screen`);
    assert.deepEqual(bad.slice(0, 10), [], `${bad.length} ring pixels are not the ${l} ground`);
    // four lines from the middle of each edge toward the track, stopping 40 px short
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const lines = {
      top: [[cx, s.y], [cx, t.y - 40]], bottom: [[cx, s.bottom - 0.5], [cx, t.bottom + 40]],
      left: [[s.x, cy], [t.x - 40, cy]], right: [[s.right - 0.5, cy], [t.right + 40, cy]],
    };
    for (const [name, [[x0, y0], [x1, y1]]] of Object.entries(lines)) {
      const len = Math.hypot(x1 - x0, y1 - y0), steps = Math.round(len * dpr);
      let prev = null, worst = 0, seen = 0;
      for (let i = 0; i <= steps; i++) {
        const x = x0 + ((x1 - x0) * i) / steps, y = y0 + ((y1 - y0) * i) / steps;
        if (!inside(x, y)) { prev = null; continue; }
        const p = px(x, y);
        if (prev) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(p[c] - prev[c]));
        prev = p; seen++;
      }
      // the stage reaches past the screen's right edge and the page's end: those two lines count as far as they are on screen
      if (name === 'top' || name === 'left') assert.ok(seen > 40, `${name}: ${seen} pixels on screen`);
      assert.ok(worst <= 4, `${l}, the ${name} line: neighbours ${worst} levels apart`);
    }
  });
}

test('No ground of its own: the stage is transparent, the page light\'s corners clear, the study\'s greys nowhere in the toggle\'s styles', async () => {
  for (const l of ['day', 'night']) {
    const page = await homeAt(l);
    const r = await page.evaluate(() => {
      const c = document.querySelector('.dn-light'), x = c.getContext('2d');
      const corner = (i, j) => x.getImageData(i, j, 1, 1).data[3];
      const greys = /216,\s*216,\s*216|20,\s*20,\s*22|#d8d8d8|#141416/i;
      const rules = [];
      for (const sheet of document.styleSheets) {
        let list; try { list = sheet.cssRules; } catch { continue; }
        const walk = (rs) => { for (const r of rs) { if (r.cssRules) walk(r.cssRules); if (r.selectorText && /\.dn\b|\.dn-|data-day-night/.test(r.selectorText)) rules.push(r.cssText); } };
        walk(list);
      }
      return {
        stage: getComputedStyle(document.querySelector('.dn-stage')).backgroundColor,
        corners: [corner(0, 0), corner(c.width - 1, 0), corner(0, c.height - 1), corner(c.width - 1, c.height - 1)],
        rules: rules.length,
        greys: [...rules, document.querySelector('.dn-stage').getAttribute('style') ?? ''].filter((t) => greys.test(t)),
      };
    });
    assert.equal(r.stage, 'rgba(0, 0, 0, 0)', `${l}: the stage's background`);
    assert.deepEqual(r.corners, [0, 0, 0, 0], `${l}: the page light's corners`);
    assert.ok(r.rules > 5, `${r.rules} rules of the toggle read`);
    assert.deepEqual(r.greys, []);
  }
});

// =====================================================================================================
// Still on request

/** The still flip of the scenario; `counts` holds document.getAnimations().length before, after the click and at the end. */
async function stillFlip() {
  const context = await newContext({ reducedMotion: 'reduce' });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.mouse.move(5, 5);
  const anims = () => page.evaluate(() => document.getAnimations()
    .filter((a) => !a.effect?.target?.closest?.('astro-dev-toolbar'))
    .map((a) => ({ kind: a.constructor.name, name: a.transitionProperty ?? a.animationName,
      target: a.effect?.target?.outerHTML?.split('>')[0], pseudo: a.effect?.pseudoElement,
      currentTime: a.currentTime, duration: a.effect?.getTiming().duration })));
  const shot = () => page.locator('footer.foot').screenshot({ caret: 'hide' });
  const animations = [await anims()];
  const a1 = await shot(); await frames(page, 30); const a2 = await shot();
  await page.evaluate(() => {
    const starts = window.__stillFlipStarts = [];
    document.addEventListener('transitionrun', (e) => {
      if (!e.target.closest?.('astro-dev-toolbar')) starts.push({
        property: e.propertyName, target: e.target.outerHTML?.split('>')[0], pseudo: e.pseudoElement,
      });
    }, true);
  });
  await page.locator('.dn-knob').click();
  const f = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r({
    look: document.documentElement.getAttribute('data-look'), ground: getComputedStyle(document.body).backgroundColor,
    turning: document.documentElement.classList.contains('look-turning'), state: window.__toggle.state(),
  }))));
  animations.push(await anims());
  const b1 = await shot(); await frames(page, 30); const b2 = await shot();
  animations.push(await anims());
  const starts = await page.evaluate(() => window.__stillFlipStarts);
  return { before: a1.equals(a2), after: b1.equals(b2), f, counts: animations.map((list) => list.length), animations, starts, errors };
}

test('A still flip: reduced motion, the footer still before and after, the look at once, no turning class, the toggle at rest in night', async () => {
  const { before, after, f, errors } = await stillFlip();
  assert.ok(before, 'still before the click');
  assert.equal(f.look, 'night');
  assert.equal(f.ground, NIGHT);
  assert.equal(f.turning, false, 'no turning class');
  assert.equal(f.state.mode, 'rest');
  assert.equal(f.state.theme, 'night');
  assert.ok(after, 'still after the click');
  assert.deepEqual(errors, []);
});

// The scenario's last clause. Under reduced motion overzicht.css sets `transition-duration: .01ms
// !important` on every element, with the initial `transition-property: all`, so a change of look would
// start a 0.01 ms transition of every colour on the page (about 570 on `/`). look.js holds every
// transition off for an instant change (the root's `look-held` class, stone.css; task 8.4).
test('A still flip: document.getAnimations() is empty throughout', async () => {
  const { counts, animations, starts } = await stillFlip();
  assert.deepEqual(counts, [0, 0, 0], JSON.stringify({ animations, starts }));
  assert.deepEqual(starts, [], 'no CSS transition starts between samples');
});

test('A drag does not move the knob: reduced motion, pressed and moved 100 px left, the knob stays; released, the look is night', async () => {
  const context = await newContext({ reducedMotion: 'reduce' });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  const { x, y } = await knobCentre(page);
  const k0 = await box(page, '.dn-knob');
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let dx = 10; dx <= 100; dx += 10) {
    await page.mouse.move(x - dx, y);
    await frames(page, 1);
    assert.deepEqual(await box(page, '.dn-knob'), k0, `${dx} px left: the knob has not moved`);
  }
  assert.equal(await look(page), 'day', 'nothing turns while held');
  await page.mouse.up();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'night');
  assert.equal((await facts(page)).state.mode, 'rest');
  assert.deepEqual(errors, []);
});

test('Reduced motion switched on mid-flight: at rest in night within the next frames, and still', async () => {
  const context = await newContext();
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.mouse.move(5, 5);
  await page.evaluate(() => window.__toggle.manual());
  await page.locator('.dn-knob').click();
  await page.mouse.move(5, 5);
  await stepBy(page, 120);
  assert.equal((await facts(page)).state.mode, 'switch');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.__toggle.state().mode === 'rest');
  const f = await facts(page);
  assert.equal(f.state.theme, 'night');
  assert.equal(f.look, 'night');
  const a = await page.locator('footer.foot').screenshot(); await frames(page, 30);
  assert.ok(a.equals(await page.locator('footer.foot').screenshot()), 'two screenshots 30 frames apart');
  assert.deepEqual(errors, []);
});

// =====================================================================================================
// Loading

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`Not at first load: the homepage at ${width}x${height}, at the top through load and 60 frames; requested once when the footer comes near`, async () => {
    const context = await newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const asked = [];
    page.on('request', (r) => { if (ENTRY.test(r.url())) asked.push(r.url()); });
    const all = [];
    page.on('request', (r) => { if (CODE.test(r.url())) all.push(r.url()); });
    const { errors } = await load(context, '/', { page });
    await frames(page, 60);
    assert.deepEqual(all, [], 'no request names the toggle\'s code before the scroll');
    assert.equal(await page.evaluate(() => typeof window.__toggle), 'undefined');
    // the footer within one viewport height of the screen
    await page.evaluate(() => { const f = document.querySelector('footer.foot'); window.scrollTo(0, f.getBoundingClientRect().top + scrollY - 1.8 * innerHeight); });
    await ready(page);
    assert.equal(asked.length, 1, `the code requested once: ${asked.join(', ')}`);
    assert.deepEqual(errors, []);
  });
}

/** Counts the page's live WebGL contexts (created, not lost) from before load. */
const countContexts = () => {
  let live = 0;
  const seen = new WeakSet();
  window.__glLive = () => live;
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas === 'undefined' ? null : OffscreenCanvas].filter(Boolean)) {
    const get = C.prototype.getContext;
    C.prototype.getContext = function (type, ...rest) {
      const ctx = get.call(this, type, ...rest);
      if (ctx && /webgl/i.test(type) && !seen.has(ctx)) {
        seen.add(ctx); live++;
        this.addEventListener('webglcontextlost', () => { live--; });
      }
      return ctx;
    };
  }
};

test('The context comes and goes: the homepage at 390x844 holds 1, then 2 at the footer, then 1 back at the top; the panes stay lit', async () => {
  const context = await newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(countContexts);
  const { page, errors } = await load(context, '/');
  await frames(page, 4);
  assert.equal(await page.evaluate(() => window.__glLive()), 1, 'at the top');
  await atFooter(page);
  assert.equal(await page.evaluate(() => window.__toggle.gl), true);
  assert.equal(await page.evaluate(() => window.__glLive()), 2, 'at the footer');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => window.__toggle.gl === false);
  await page.waitForFunction(() => window.__glLive() === 1);
  await frames(page, 4);
  // each ribbed pane's part on screen, at least 20 px each way
  const panes = await page.$$eval('[data-glass="ribbed"]', (els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    const x = Math.max(0, r.left), y = Math.max(0, r.top), right = Math.min(innerWidth, r.right), bottom = Math.min(innerHeight, r.bottom);
    return { x, y, width: right - x, height: bottom - y };
  }).filter((c) => c.width > 20 && c.height > 20));
  assert.ok(panes.length >= 1, 'a ribbed pane on screen at the top');
  for (const p of panes) {
    const clip = p;
    const img = decode(await page.screenshot({ clip }));
    let lo = 255, hi = 0;
    for (let i = 0; i < img.data.length; i += 4) { const v = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    assert.ok(hi - lo > 40, `a pane at ${p.y}: its pixels span ${(hi - lo).toFixed(1)} levels`);
  }
  assert.deepEqual(errors, []);
});

test('Without an observer: an IntersectionObserver that never calls back, the scroll check loads the toggle and lets its context go', async () => {
  const context = await newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => { window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }; });
  const page = await context.newPage();
  const asked = [];
  page.on('request', (r) => { if (ENTRY.test(r.url())) asked.push(r.url()); });
  const { errors } = await load(context, '/', { page });
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= H; y += 600) { await page.evaluate((y) => window.scrollTo(0, y), y); await frames(page, 2); }
  await atFooter(page);
  assert.equal(asked.length, 1, 'the code requested once');
  assert.equal(await page.evaluate(() => window.__toggle.gl), true);
  for (let y = H; y >= 0; y -= 600) { await page.evaluate((y) => window.scrollTo(0, y), y); await frames(page, 2); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => window.__toggle.gl === false);
  assert.deepEqual(errors, []);
});

test('Nothing drawn at rest: scrolled up 200 px and down again in ten steps over 30 frames, the draw count holds', async () => {
  const context = await newContext();
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.mouse.move(5, 5);
  await rest(page);
  await frames(page, 2);
  const a = await page.evaluate(() => window.__toggle.draws);
  for (const dy of [-40, -40, -40, -40, -40, 40, 40, 40, 40, 40]) { await page.evaluate((dy) => window.scrollBy(0, dy), dy); await frames(page, 3); }
  assert.equal(await page.evaluate(() => window.__toggle.draws), a);
  assert.deepEqual(errors, []);
});

test('Without WebGL: no error, the renderer is cpu, a click flips at once, the rim is drawn', async () => {
  const context = await newContext();
  await context.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/i.test(type) ? null : get.call(this, type, ...rest); };
  });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  assert.equal(await page.evaluate(() => window.__toggle.renderer), 'cpu');
  await page.locator('.dn-knob').click();
  const f = await facts(page);
  assert.equal(f.look, 'night', 'at once');
  assert.equal(f.state.mode, 'rest');
  const lit = await page.evaluate(() => { const c = document.querySelector('.dn-rim:not(.dn-rim-far)'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; });
  assert.equal(lit, true, 'the rim canvas is not empty');
  assert.deepEqual(errors, []);
});

test('The harness stayed behind (the page): no video and none of the study\'s controls', async () => {
  const page = await homeAt('day');
  const r = await page.evaluate(() => ({
    video: document.querySelectorAll('video').length,
    ids: ['speed', 'pause', 'step', 'auto', 'flip', 'readout'].filter((id) => document.getElementById(id)),
  }));
  assert.deepEqual(r, { video: 0, ids: [] });
});

// =====================================================================================================
// The choice and the look (an instant turn until group 8 adds the fade)

test('The stored value after a flip: night stored and shown, and in force on the next pages, also after the device changes', async () => {
  const context = await newContext({ colorScheme: 'light' });
  const { page, errors } = await load(context, '/');
  await atFooter(page);
  await page.locator('.dn-knob').click();
  await rest(page);
  let f = await facts(page);
  assert.equal(f.stored, 'night');
  assert.equal(f.look, 'night');
  await load(context, '/projects/Henk', { page });
  f = await facts(page);
  assert.deepEqual([f.look, f.ground], ['night', NIGHT]);
  await page.emulateMedia({ colorScheme: 'light' });
  await load(context, '/resume', { page });
  f = await facts(page);
  assert.deepEqual([f.look, f.ground], ['night', NIGHT]);
  assert.deepEqual(errors, []);
});

test('Flipping back stores day: /contact on a dark device, flipped to day then to night', async () => {
  const context = await newContext({ colorScheme: 'dark' });
  const { page, errors } = await load(context, '/contact');
  await atFooter(page);
  assert.equal(await look(page), 'night');
  await page.locator('.dn-knob').click();
  await rest(page);
  assert.equal((await facts(page)).stored, 'day');
  await page.locator('.dn-knob').click();
  await rest(page);
  assert.equal((await facts(page)).stored, 'night');
  assert.deepEqual(errors, []);
});

test('Storage that throws (the flip): a dark device, the page loads as night and a flip turns it to day, no error', async () => {
  const context = await newContext({ colorScheme: 'dark' });
  await context.addInitScript(() => {
    Storage.prototype.getItem = function () { throw new Error('denied'); };
    Storage.prototype.setItem = function () { throw new Error('denied'); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => !/\/dev-toolbar\//.test(e.stack || '') && errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.__errors = errors;
  await load(context, '/', { page });
  assert.equal(await look(page), 'night');
  await atFooter(page);
  await page.locator('.dn-knob').click();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'day');
  await rest(page);
  assert.deepEqual(errors, []);
});

test('After a flip: both theme-color metas carry the night ground and the root\'s color-scheme is dark', async () => {
  const page = await homeAt('day');
  await page.locator('.dn-knob').click();
  await page.mouse.move(5, 5);
  await stepToRest(page);
  const f = await facts(page);
  assert.deepEqual(f.metas, [HEX.night, HEX.night]);
  assert.equal(f.scheme, 'dark');
  assert.equal(f.look, 'night');
});

/** Press the knob at its centre; returns the pointer's x and y. */
async function press(page) {
  const c = await knobCentre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  return c;
}

test('A slow drag across the middle and back: the page turns at each crossing, nothing stored while held, day again at rest', async () => {
  const page = await homeAt('day');
  const c = await press(page);
  let dx = 0, p = null;
  while (dx < 142) { dx += 3; await page.mouse.move(c.x - dx, c.y); [p] = await stepBy(page, 16).then((a) => a.slice(-1)); if (p.k > 0.5) break; }
  assert.ok(p.k > 0.5, 'past the middle');
  assert.equal(p.look, 'night', 'night after the first crossing');
  assert.equal(p.stored, null, 'nothing stored while held');
  while (dx > 0) { dx -= 3; await page.mouse.move(c.x - dx, c.y); [p] = await stepBy(page, 16).then((a) => a.slice(-1)); if (p.k < 0.5) break; }
  assert.ok(p.k < 0.5, 'back short of the middle');
  assert.equal(p.look, 'day', 'day after the second crossing');
  assert.equal(p.stored, null);
  await page.mouse.up();
  const end = (await stepToRest(page)).at(-1);
  assert.deepEqual([end.look, end.checked, end.stored], ['day', 'false', null]);
});

test('Released short of the middle: dragged to 40% and let go, the look never left day and nothing is stored', async () => {
  const page = await homeAt('day');
  await page.evaluate(() => { window.__looks = []; new MutationObserver(() => window.__looks.push(document.documentElement.getAttribute('data-look'))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] }); });
  const c = await press(page);
  for (let x = 3; x <= 57; x += 3) { await page.mouse.move(c.x - x, c.y); await stepBy(page, 16); }
  await page.mouse.up();
  const steps = await stepToRest(page);
  const end = steps.at(-1);
  assert.ok(steps.every((s) => s.look === 'day' && s.checked === 'false' && s.stored === null), 'day, unchecked and nothing stored at every step');
  assert.deepEqual([end.look, end.checked, end.stored], ['day', 'false', null]);
  assert.ok((await page.evaluate(() => window.__looks)).every((l) => l === 'day'), 'data-look never left day');
});

test('Released past the middle: dragged fast to 60%, night from the step where k passes 0.5, chosen and stored at the release', async () => {
  const page = await homeAt('day');
  const c = await press(page);
  const seen = [];
  for (let x = 17; x <= 85; x += 17) { await page.mouse.move(c.x - x, c.y); seen.push(...await stepBy(page, 8)); }
  await page.mouse.up();
  const atRelease = await facts(page);
  assert.equal(atRelease.checked, 'true', 'chosen at the release');
  assert.equal(atRelease.stored, 'night', 'stored at the release');
  const steps = [...seen, ...await stepToRest(page)];
  const i = steps.findIndex((s) => s.k > 0.5 && (s.mode === 'drag' || s.mode !== 'rest'));
  assert.ok(i > 0, 'k passes 0.5');
  assert.equal(steps[i].look, 'night', `night in the step where k passes 0.5 (${steps[i].k})`);
  assert.equal(steps[i - 1].look, 'day', 'day the step before');
  const end = steps.at(-1);
  assert.deepEqual([end.look, end.checked, end.stored], ['night', 'true', 'night']);
});

test('Caught mid-flight: clicked, grabbed at 150 ms and let go short of the middle, day again when k passes 0.5 downward', async () => {
  const page = await homeAt('day');
  await page.locator('.dn-knob').click();
  await page.mouse.move(5, 5);
  const fly = await stepBy(page, 150);
  assert.equal(fly.at(-1).look, 'night', 'the site has turned to night by 150 ms');
  const c = await press(page);
  const t = await box(page, '.dn-track');
  await page.mouse.move(t.x + t.w / 2 + 30, c.y); // back toward day, short of the middle
  await page.mouse.up();
  const steps = await stepToRest(page);
  const i = steps.findIndex((s) => s.look === 'day');
  assert.ok(i >= 0, 'the site returns to day');
  assert.ok(steps[i].k < 0.5 || steps[i].mode === 'rest', `in the step where k passes 0.5 (${steps[i].k})`);
  if (i > 0) assert.ok(steps[i - 1].k >= 0.5 || steps[i - 1].look === 'night');
  const end = steps.at(-1);
  assert.deepEqual([end.look, end.checked, end.stored], ['day', 'false', 'day']);
});

test('A second click mid-flight: clicked, clicked again at 150 ms, day at rest, unchecked and day stored', async () => {
  const page = await homeAt('day');
  await page.locator('.dn-knob').click();
  await page.mouse.move(5, 5);
  await stepBy(page, 150);
  const c = await knobCentre(page);
  await page.mouse.click(c.x, c.y);
  await page.mouse.move(5, 5);
  const end = (await stepToRest(page)).at(-1);
  assert.deepEqual([end.look, end.checked, end.stored], ['day', 'false', 'day']);
});

test('A change from outside ends a drag: the device turns dark while the knob is held, rest in night, the release does nothing', async () => {
  const page = await homeAt('day');
  const c = await press(page);
  for (let x = 4; x <= 47; x += 4) { await page.mouse.move(c.x - x, c.y); await stepBy(page, 16); }
  assert.equal((await facts(page)).state.mode, 'drag');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'night');
  let f = await facts(page);
  assert.equal(f.state.mode, 'rest');
  assert.equal(f.state.theme, 'night');
  await page.mouse.up();
  await stepBy(page, 50);
  f = await facts(page);
  assert.deepEqual([f.look, f.state.mode, f.state.theme, f.stored], ['night', 'rest', 'night', null]);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-look') === 'day');
  assert.deepEqual(home.errors, []);
});
