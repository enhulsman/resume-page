// Night glass, measured (pictures and numbers only, nothing ships). For every frosted window on the
// routes below, in night look A as mocked (night.css, night.mjs), it measures in a real browser the
// contrast of each text against the brightest pixel behind it, grain and sheen on, as the site's own
// tests do by day. Each text is measured in the night ink it will carry (design.md, decision 3):
// the mock re-inks only part of the windows, so a text still in a day ink is mapped to its night one.
// One page load serves every recipe: a recipe is a brightness per window glow (1 = the day's colours,
// as in picture 02) and optional extra CSS (the grain's strength, the bubbles' wash).
// usage: node design/candidates/glass-measure.mjs <outdir> <recipes.json> [--stills name,name]
// Needs the dev server on 127.0.0.1:4321. The drawing pane (pytaiga-mcp, post drawings) is not in
// the mock and is left out.
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

process.env.NIGHT = 'a';
const { html } = await import('./night.mjs');
const { windowGlows, glowBackground } = await import('../../src/config/glass.ts');
const { contrast, luminance, parseColor } = await import('../../tests/lib/contrast.mjs');

const [outdir, recipesFile, ...rest] = process.argv.slice(2);
if (!outdir || !recipesFile) throw new Error('usage: glass-measure.mjs <outdir> <recipes.json> [--stills name,name]');
mkdirSync(outdir, { recursive: true });
const css = readFileSync(new URL('./night.css', import.meta.url), 'utf8');
const GLOWS = Object.keys(windowGlows);
// [{ name, factors: number | { glow: number }, css?: string }]
const recipes = JSON.parse(readFileSync(recipesFile, 'utf8')).map((r) => ({ css: '', ...r, factors: Object.fromEntries(GLOWS.map((k) => [k, typeof r.factors === 'number' ? r.factors : (r.factors?.[k] ?? 1)])) }));
const si = rest.indexOf('--stills');
const stills = si >= 0 ? rest[si + 1].split(',') : [];

// day ink -> night ink (design.md, decision 3), for texts the mock left in a day ink
const NIGHT_INK = { '#111110': '#EEEAE3', '#2a2826': '#C7C1B7', '#3a3632': '#DDD7CD', '#4a453f': '#B8B0A4', '#5c5650': '#B8B0A4', '#645c53': '#A69E93', '#6b645c': '#8A8278', '#8f3320': '#F2937C', '#b8301a': '#E4573C', '#a39b90': '#6F685F' };
const INK_NAME = { '#EEEAE3': 'page ink', '#C7C1B7': 'second ink', '#DDD7CD': 'main', '#B8B0A4': 'quiet', '#A69E93': 'label', '#8A8278': 'line', '#F2937C': 'red', '#E4573C': 'mark red', '#6F685F': 'faint' };
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function nightInk(color) {
  const c = parseColor(color);
  if (!c || c[3] < 0.5) return null;
  if (luminance(c) > 0.12) { const h = hex(c).toUpperCase(); return { ink: h, name: INK_NAME[h] ?? `as mocked ${h}` }; }
  let best = null;
  for (const [dayHex, n] of Object.entries(NIGHT_INK)) { const d = parseColor(dayHex); const dist = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]); if (!best || dist < best.dist) best = { dist, n }; }
  return best.dist <= 14 ? { ink: best.n, name: INK_NAME[best.n] } : { ink: '#B8B0A4', name: `unmapped ${hex(c)} (as quiet)` };
}

const bg = (k, f) => glowBackground({ ...windowGlows[k], lights: windowGlows[k].lights.map((l) => ({ ...l, color: l.color.map((c) => Math.round(c * f)) })) });
const day = Object.fromEntries(GLOWS.map((k) => [k, bg(k, 1)]));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const slug = (s) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
const ROUTES = ['/?t=2.4', '/contact', '/projects/Henk', '/projects/ClaudeSandbox', '/projects/BibleTui', '/projects/HomelabInfrastructure',
  '/projects/FinanceBot', '/projects/HerdrAndroid', '/blog/henk-watchdog'];
const WIDTHS = [[1440, 900], [390, 844]];

/** One frosted window: its glow, its box, and the boxes and colours of its texts. */
const collect = (page, i) => page.evaluate((i) => {
  const win = document.querySelectorAll('[data-glass="frosted"]')[i];
  const wr = win.getBoundingClientRect();
  if (wr.width < 40 || wr.height < 40 || win.classList.contains('dp-window')) return null;
  const glow = win.closest('.glass-stage')?.querySelector(':scope > .glass-glow')?.dataset.k ?? null;
  const rects = []; let plated = 0;
  const walker = document.createTreeWalker(win, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    let onPlate = false, hidden = false;
    for (let e = n.parentElement; e && e !== win; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || +cs.opacity === 0) hidden = true;
      const m = cs.backgroundColor.match(/[\d.]+/g) ?? [];
      const alpha = m.length > 3 ? +m[3] : (cs.backgroundColor === 'transparent' ? 0 : 1);
      // a pale wash is part of the night glass; a solid plate (Signal's blue, a day chip) is not measured here
      if (alpha > 0.2 || cs.backgroundImage !== 'none') onPlate = true;
    }
    if (hidden) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rs = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rs.length) continue;
    if (onPlate) { plated++; continue; }
    const color = getComputedStyle(n.parentElement).color;
    for (const r of rs) {
      const x0 = Math.max(r.left, wr.left), y0 = Math.max(r.top, wr.top), x1 = Math.min(r.right, wr.right), y1 = Math.min(r.bottom, wr.bottom);
      if (x1 - x0 > 1 && y1 - y0 > 1) rects.push({ x: x0 - wr.left, y: y0 - wr.top, w: x1 - x0, h: y1 - y0, text: text.slice(0, 40), color });
    }
  }
  return { cls: win.className.replace('glass-window', '').trim(), glow, w: wr.width, h: wr.height, rects, plated };
}, i);

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 200)))));

/** Per night ink, the text with the lowest contrast against the brightest pixel behind it. */
async function lowest(png, win) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sx = info.width / win.w, sy = info.height / win.h;
  const out = {};
  for (const r of win.rects) {
    const ink = nightInk(r.color);
    if (!ink) continue;
    const x0 = Math.max(0, Math.floor(r.x * sx)), x1 = Math.min(info.width, Math.ceil((r.x + r.w) * sx));
    const y0 = Math.max(0, Math.floor(r.y * sy)), y1 = Math.min(info.height, Math.ceil((r.y + r.h) * sy));
    let top = { lum: -1 };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * info.width + x) * 4, px = [data[i], data[i + 1], data[i + 2]], lum = luminance(px);
      if (lum > top.lum) top = { lum, px };
    }
    if (top.lum < 0) continue;
    const ratio = +contrast(ink.ink, top.px).toFixed(2);
    if (!out[ink.name] || ratio < out[ink.name].ratio) out[ink.name] = { ratio, ink: ink.ink, px: top.px.join(' '), text: r.text };
  }
  return out;
}

for (const [width, height] of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'light' });
  for (const route of ROUTES) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('pageerror:', route, e.message));
    await page.route((u) => u.origin === 'http://127.0.0.1:4321' && !/\.[a-z0-9]+$/i.test(u.pathname) && !u.pathname.startsWith('/@') && !u.pathname.startsWith('/src') && !u.pathname.startsWith('/node_modules'), async (r) => {
      const res = await r.fetch();
      let body = await res.text();
      if ((res.headers()['content-type'] ?? '').includes('text/html')) body = html(body).replace('</head>', `<style id="night-mock">${css} .bar { visibility: hidden !important; }</style><style id="recipe"></style></head>`);
      await r.fulfill({ response: res, body });
    });
    await page.goto(`http://127.0.0.1:4321${route}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // name every glow once, by its day colours, before any of them is recoloured
    await page.evaluate((day) => document.querySelectorAll('.glass-glow').forEach((g) => {
      const s = g.getAttribute('style') ?? ''; const k = Object.keys(day).find((k) => s.includes(day[k]));
      if (k) g.dataset.k = k;
    }), day);
    await settle(page);
    const count = await page.locator('[data-glass="frosted"]').count();
    for (let i = 0; i < count; i++) {
      const loc = page.locator('[data-glass="frosted"]').nth(i);
      if (!(await loc.isVisible())) continue;
      await loc.scrollIntoViewIfNeeded(); await settle(page);
      for (const recipe of recipes) {
        const night = Object.fromEntries(GLOWS.map((k) => [k, bg(k, recipe.factors[k])]));
        await page.evaluate(({ night, css }) => {
          document.querySelectorAll('.glass-glow[data-k]').forEach((g) => { g.style.background = night[g.dataset.k]; });
          document.getElementById('recipe').textContent = css;
        }, { night, css: recipe.css });
        await settle(page);
        const win = await collect(page, i);
        if (!win || !win.rects.length) continue;
        const name = `${slug(route)}-${i}-${width}-${recipe.name}`;
        if (stills.includes(recipe.name)) {
          // the still: the window and 70 px of its glow round it, as far as the screen shows
          const box = await loc.boundingBox();
          const clip = { x: Math.max(0, box.x - 70), y: Math.max(0, box.y - 70) };
          clip.width = Math.min(width, box.x + box.width + 70) - clip.x; clip.height = Math.min(height, box.y + box.height + 70) - clip.y;
          if (clip.width > 10 && clip.height > 10) await page.screenshot({ path: resolve(outdir, `${name}.png`), clip });
        }
        const hide = await page.addStyleTag({ content: '[data-glass="frosted"], [data-glass="frosted"] * { color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; text-shadow: none !important; }' });
        await settle(page);
        const inks = await lowest(await loc.screenshot(), win);
        await hide.evaluate((el) => el.remove());
        results.push({ recipe: recipe.name, route, width, index: i, glow: win.glow, cls: win.cls, factor: recipe.factors[win.glow], texts: win.rects.length, plated: win.plated, still: `${name}.png`, inks });
      }
    }
    await page.close();
    console.error('measured', route, width);
  }
  await ctx.close();
}
await browser.close();
writeFileSync(resolve(outdir, 'results.json'), JSON.stringify({ recipes, results }, null, 1));

// the summary: per recipe and glow, each ink's lowest ratio over every window and both widths
for (const recipe of recipes) {
  console.log(`\n== ${recipe.name}`);
  const rows = {};
  for (const r of results.filter((x) => x.recipe === recipe.name)) {
    const key = `${r.glow} ${r.cls.split(' ').pop()}`;
    const row = (rows[key] ??= { factor: r.factor });
    for (const [ink, m] of Object.entries(r.inks)) if (!row[ink] || m.ratio < row[ink].ratio) row[ink] = { ...m, at: `${r.width}` };
  }
  for (const [key, row] of Object.entries(rows)) {
    const { factor, ...inks } = row;
    console.log(`  ${key.padEnd(22)} x${String(factor).padEnd(5)}` + Object.entries(inks).map(([n, m]) => ` ${n} ${m.ratio}${m.ratio < 4.5 ? '!' : ''}`).join(' |'));
  }
}
