// One-off: records the toggle's fixtures from the finished study (openspec day-night, design decision 7,
// task 1.2 to 1.4). Its output is committed beside it; it is not part of any test run.
//
//   TOGGLE_STUDY=/home/wsl/Coding/studies/02-toggle node tests/fixtures/toggle/record.mjs
//   ... record.mjs --composites   the ten composites alone: their PNGs and their entries in manifest.json;
//                                 every other file, and the rest of the manifest, stay byte for byte
//
// It stops unless the study's checkout is at commit 4f49c0a with src/ and index.html as committed.
// Files are read from that commit (git show), never from the working tree; the browser half serves the
// study with its own Vite (its node_modules, a cache directory outside the study) on 127.0.0.1:5191,
// under the software GL of tests/lib/browser.mjs. Nothing in the study is written.
//
// Writes, in this directory:
//   drag.json, drag_light.json   the study's measurement tables (ref/), byte for byte
//   main-constants.json          the source text of the declarations toggle.js takes from main.js
//   motion.json                  five gestures from day and from night at DPR 2, stepped to rest in 2 ms
//   canvas/<dpr>x-<state>-<layer>.png   the cells, rim and far-rim canvases as their bitmaps (toDataURL)
//   composite/<state>-on-<ground>.png   the stage 120 px round the track, page canvas hidden, flat ground
//   manifest.json                the commit, hashes of the modules and tests, the fixtures, edge alphas
// <state> is `<from>-rest` or `<from>-<ms>`: at rest in that look, or ms into a switch from it (seed 1).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { SWIFTSHADER } from '../../lib/browser.mjs';
import { stripImports, importStatements } from '../../lib/imports.mjs';

const OUT = dirname(fileURLToPath(import.meta.url));
const STUDY = process.env.TOGGLE_STUDY;
const COMMIT = '4f49c0a';
const PORT = 5191;
const STATIC_ONLY = process.argv.includes('--static'); // the tables, constants and manifest hashes only
const COMPOSITES_ONLY = process.argv.includes('--composites'); // the composites and their manifest entries only

const MODULES = ['transition.js', 'rimfield.js', 'rim.js', 'glyphs.js', 'pixel.js', 'frame.js', 'color.js', 'glfield.js', 'page.js', 'rim.json', 'glyph.json', 'page.json'];
const TESTS = ['cells', 'drag', 'dragaim', 'draglag', 'frame', 'glfield', 'glyphs', 'objects', 'page', 'reclick', 'release', 'rim', 'rimfield', 'transition'];
const TABLES = ['drag.json', 'drag_light.json'];
const CONSTANTS = ['INK', 'WELL', 'KNOB', 'PITCH', 'TRACK_W', 'TRACK_H', 'TRACK_R', 'INSET', 'TOP', 'X', 'GEO', 'R', 'RM', 'KNOB_DRAW', 'GLYPH_SHIFT'];
const JSON_ATTR = " with { type: 'json' }";
const GROUNDS = { day: '#EEEAE3', night: '#1D1B19' };
const MOMENTS = [135, 250];

const sha = (data) => createHash('sha256').update(data).digest('hex');
const die = (msg) => { console.error(`record.mjs: ${msg}`); process.exit(1); };
const git = (...args) => execFileSync('git', ['-C', STUDY, ...args], { maxBuffer: 64 << 20 });
const show = (path) => git('show', `${COMMIT}:${path}`); // a Buffer, as committed

// ---- the study, at its commit ----
if (!STUDY) die('set TOGGLE_STUDY to the study checkout (/home/wsl/Coding/studies/02-toggle)');
const head = git('rev-parse', 'HEAD').toString().trim();
if (!head.startsWith(COMMIT)) die(`the study is at ${head}, not ${COMMIT}`);
const dirty = git('status', '--porcelain', '--', 'src', 'index.html', 'public').toString().trim();
if (dirty) die(`the study's src/, index.html or public/ differ from the commit:\n${dirty}`);

// ---- 1.3: the measurement tables and the constants ----
if (!COMPOSITES_ONLY) for (const t of TABLES) writeFileSync(join(OUT, t), show(`ref/${t}`));

/** Where the expression that starts at `i` ends: the first `,` or `;` (or `}` closing it) at depth 0. */
function exprEnd(src, i) {
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { i = src.indexOf('\n', i); if (i < 0) return src.length; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i + 2) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) return i; depth--; }
    else if ((c === ',' || c === ';' || c === '\n') && depth === 0) return i;
  }
  return i;
}
const mainJs = show('src/main.js').toString();
const declarations = {};
for (const name of CONSTANTS) {
  const m = new RegExp(String.raw`(?:\bconst\s+|,\s*)(${name}\s*=\s*)`).exec(mainJs);
  if (!m) die(`no declaration of ${name} in main.js`);
  const start = m.index + m[0].length - m[1].length;
  declarations[name] = mainJs.slice(start, exprEnd(mainJs, m.index + m[0].length)).trim();
}
// INK entry by entry, comments left out (the site's INK has no `page` entry)
const inkBody = declarations.INK.slice(declarations.INK.indexOf('{') + 1, declarations.INK.lastIndexOf('}'));
const noComments = inkBody.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const ink = {};
for (let i = 0; i < noComments.length;) {
  const end = exprEnd(noComments, i);
  const entry = noComments.slice(i, end).trim();
  if (entry) { const k = entry.slice(0, entry.indexOf(':')).trim(); ink[k] = entry.slice(entry.indexOf(':') + 1).trim(); }
  i = end + 1;
}
if (!COMPOSITES_ONLY) writeFileSync(join(OUT, 'main-constants.json'), JSON.stringify({
  note: "Source text of the declarations toggle.js takes from the study's main.js (openspec day-night, \"The same constants\"); compare white space aside. `ink`: INK's entries without comments; the site leaves out `page`.",
  commit: head, source: 'src/main.js', declarations, ink,
}, null, 1) + '\n');

// ---- 1.4: hashes of the modules and of the tests without their imports ----
const modules = {};
for (const f of MODULES) {
  const study = show(`src/${f}`);
  let vendored = study;
  if (f === 'page.js' || f === 'rimfield.js') {
    const text = study.toString();
    const re = /^(import \w+ from '\.\/[\w-]+\.json')(;)$/m;
    if ((text.match(new RegExp(re.source, 'gm')) || []).length !== 1) die(`${f}: expected exactly one JSON import`);
    vendored = Buffer.from(text.replace(re, `$1${JSON_ATTR}$2`));
  }
  modules[f] = { study: sha(study), vendored: sha(vendored), ...(vendored === study ? {} : { edit: `${JSON_ATTR.trim()} on the JSON import` }) };
}
const tests = {};
for (const t of TESTS) {
  const text = show(`test/${t}.test.js`).toString();
  tests[`${t}.test.js`] = { carriedAs: `tests/toggle-${t}.test.mjs`, imports: importStatements(text).length, withoutImports: sha(stripImports(text)) };
}
const tables = Object.fromEntries(TABLES.map((t) => [t, sha(show(`ref/${t}`))]));

const manifest = {
  note: 'openspec day-night, design decision 7: the study\'s commit; per module the study\'s SHA-256 and the vendored one (page.js and rimfield.js carry `with { type: \'json\' }` on their JSON import, nothing else changes); per test file the SHA-256 of its text without its import statements (tests/lib/imports.mjs stripImports); the fixtures recorded by record.mjs and the largest alpha on the outer ring of every rim and far-rim canvas.',
  study: 'studies/02-toggle',
  commit: head,
  jsonAttribute: JSON_ATTR,
  modules, tests, tables,
};

if (STATIC_ONLY) {
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  console.log('static fixtures written (no browser)');
  process.exit(0);
}

// ---- 1.2: the browser half ----
const { createServer } = await import(pathToFileURL(join(STUDY, 'node_modules/vite/dist/node/index.js')).href);
const cacheDir = mkdtempSync(join(tmpdir(), 'toggle-record-vite-'));
const server = await createServer({
  root: STUDY, configFile: false, cacheDir, logLevel: 'warn', clearScreen: false,
  server: { port: PORT, host: '127.0.0.1', strictPort: true, watch: null },
});
await server.listen();
const browser = await chromium.launch({ args: SWIFTSHADER });

const rafs = (page, n = 2) => page.evaluate((k) => new Promise((r) => { let i = k; const f = () => (--i ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }), n);

/** The study at a pixel ratio, its own clock stopped (the harness's pause), its reference video not loaded. */
async function openStudy(dpr, from = browser) {
  const context = await from.newContext({ viewport: { width: 1600, height: 760 }, deviceScaleFactor: dpr });
  await context.route(/\.mp4(\?|$)/, (r) => r.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__study);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.__study.manual());
  await rafs(page);
  const renderer = await page.evaluate(() => window.__study.renderer);
  if (renderer !== 'gl') die(`the study drew with "${renderer}", not the shaders`);
  return { context, page, errors, renderer };
}

// (a) motion.json
const GESTURES = {
  // a click: down and up in the same frame
  click: () => [['down'], ['up'], ['rest']],
  // a press held 300 ms and released without moving
  hold: () => [['down'], ['step', 300], ['up'], ['rest']],
  // a slow drag across the middle (to 99 px, 70% of the 142 px travel) and back to 57 px (40%), released:
  // 3 px a move, one move every 16 ms (0.19 px/ms); it falls back
  slowDrag: (dir) => {
    const ops = [['down']];
    const path = [];
    for (let x = 3; x <= 99; x += 3) path.push(x);
    for (let x = 96; x >= 57; x -= 3) path.push(x);
    for (const x of path) ops.push(['move', dir * x], ['step', 16]);
    return [...ops, ['up'], ['rest']];
  },
  // a fast drag to 85 px (60%), 17 px a move every 8 ms (2.1 px/ms), released; it completes
  fastDrag: (dir) => {
    const ops = [['down']];
    for (let x = 17; x <= 85; x += 17) ops.push(['move', dir * x], ['step', 8]);
    return [...ops, ['up'], ['rest']];
  },
  // a second click 150 ms into the switch the first one started, on the knob where it is drawn then
  // ('aim': the pointer moved, unpressed, to the knob's centre at that moment; recorded as a move)
  reclick: () => [['down'], ['up'], ['step', 150], ['aim'], ['down'], ['up'], ['rest']],
};
const FIELDS = ['t', 'mode', 'theme', 'ang', 'k', 'gt', 'kl', 'kw', 'kh'];

async function recordMotion() {
  const { context, page, errors } = await openStudy(2);
  const gestures = {};
  for (const [name, make] of Object.entries(GESTURES)) {
    gestures[name] = {};
    for (const from of ['day', 'night']) {
      const dir = from === 'day' ? -1 : 1; // the knob travels left from day (right) to night (left)
      const script = make(dir);
      await page.mouse.move(5, 5);
      await page.evaluate((th) => window.__study.rest(th), from);
      await rafs(page);
      const r = await page.locator('#knob').boundingBox();
      const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
      await page.mouse.move(cx, cy); // no press yet: the study ignores it
      const sim0 = await page.evaluate(() => window.__study.state().sim);
      const samples = [];
      const keep = (probes) => { for (const p of probes) samples.push(FIELDS.map((f) => (f === 't' ? p.sim - sim0 : p[f]))); };
      const ops = [];
      for (const [op, arg] of script) {
        if (op === 'aim') {
          const b = await page.locator('#knob').boundingBox();
          const dx = Math.round(b.x + b.width / 2) - cx;
          await page.mouse.move(cx + dx, cy);
          ops.push(['move', dx]);
          continue;
        }
        ops.push(arg === undefined ? [op] : [op, arg]);
        if (op === 'down') await page.mouse.down();
        else if (op === 'up') await page.mouse.up();
        else if (op === 'move') await page.mouse.move(cx + arg, cy);
        else if (op === 'step') keep(await page.evaluate((ms) => window.__study.step(ms, 2), arg));
        else if (op === 'rest') {
          keep(await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 2500; i++) { const [p] = window.__study.step(2, 2); out.push(p); if (p.mode === 'rest') return out; }
            throw new Error('not at rest after 5 s');
          }));
        }
      }
      const last = samples[samples.length - 1];
      gestures[name][from] = { press: { x: cx, y: cy }, script: ops, end: { theme: last[2], t: last[0] }, samples };
      console.log(`motion ${name} from ${from}: ${samples.length} samples, ends ${last[2]} at ${last[0].toFixed(1)} ms`);
    }
  }
  if (errors.length) die(`page errors: ${errors.join('; ')}`);
  await context.close();
  return gestures;
}

// (b) the canvases, (c) the composites
const decode = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
/** The largest alpha on the outermost ring of pixels of a PNG. */
function ringAlpha(buf) {
  const { width: w, height: h, data } = PNG.sync.read(buf);
  let max = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y !== 0 && y !== h - 1 && x !== 0 && x !== w - 1) continue;
    max = Math.max(max, data[(y * w + x) * 4 + 3]);
  }
  return max;
}
const states = (withMoments) => [
  ...['day', 'night'].map((from) => ({ from, ms: null, name: `${from}-rest` })),
  ...(withMoments ? ['day', 'night'].flatMap((from) => MOMENTS.map((ms) => ({ from, ms, name: `${from}-${ms}` }))) : []),
];

async function recordCanvases(dpr, edges, files) {
  const { context, page, errors } = await openStudy(dpr);
  mkdirSync(join(OUT, 'canvas'), { recursive: true });
  for (const s of states(dpr === 2)) {
    // drawn and read in one task: the rim canvases are WebGL without preserveDrawingBuffer. A rest is
    // preceded by the other look's rest, so the frame is drawn now and not skipped as unchanged.
    const urls = await page.evaluate(({ from, ms }) => {
      const S = window.__study;
      if (ms === null) { S.at(from === 'day' ? 'night' : 'day', null); S.at(from, null); } else S.at(from, ms, 1);
      return ['cells', 'rim', 'rimfar'].map((id) => document.getElementById(id).toDataURL('image/png'));
    }, s);
    for (const [i, layer] of ['cells', 'rim', 'rimfar'].entries()) {
      const name = `canvas/${dpr}x-${s.name}-${layer}.png`;
      const buf = decode(urls[i]);
      writeFileSync(join(OUT, name), buf);
      const { width, height } = PNG.sync.read(buf);
      files[name] = { dpr, from: s.from, ms: s.ms, layer, width, height };
      if (layer !== 'cells') edges[name] = ringAlpha(buf);
    }
  }
  if (errors.length) die(`page errors: ${errors.join('; ')}`);
  await context.close();
}

// Every composite in a browser of its own, launched for that one shot: Chromium keeps the blurred mask of a
// rounded box per bucket of blur sizes for the life of the process, so a shot taken after another reused
// the first one's mask (the wall line's 1 px blur at 135 ms drew with day-rest's 0.5 px mask).
async function recordComposites(files) {
  mkdirSync(join(OUT, 'composite'), { recursive: true });
  const shots = [
    { from: 'day', ms: null, ground: 'day' },
    { from: 'night', ms: null, ground: 'night' },
    ...['day', 'night'].flatMap((from) => MOMENTS.flatMap((ms) => ['day', 'night'].map((ground) => ({ from, ms, ground })))),
  ];
  for (const s of shots) {
    const own = await chromium.launch({ args: SWIFTSHADER });
    try {
    const { page, errors } = await openStudy(2, own);
    await page.mouse.move(5, 5);
    await page.evaluate(() => { window.__study.hide('#page'); document.activeElement?.blur(); });
    const colour = GROUNDS[s.ground];
    const name = `composite/${s.from}-${s.ms ?? 'rest'}-on-${colour.slice(1)}.png`;
    const at = ({ from, ms }) => {
      const S = window.__study;
      if (ms === null) { S.at(from === 'day' ? 'night' : 'day', null); S.at(from, null); } else S.at(from, ms, 1);
    };
    await page.evaluate((c) => document.getElementById('stage').style.setProperty('background', c, 'important'), colour);
    await page.evaluate(at, s);
    await rafs(page); // the canvases, CSS variables and the knob's backdrop painted
    await page.evaluate(at, s); // drawn again where the stage now sits on the device grid
    await rafs(page);
    const t = await page.evaluate(() => { const r = document.getElementById('track').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const clip = { x: t.x - 120, y: t.y - 120, width: t.w + 240, height: t.h + 240 };
    const buf = await page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
    writeFileSync(join(OUT, name), buf);
    const { width, height } = PNG.sync.read(buf);
    files[name] = { dpr: 2, from: s.from, ms: s.ms, ground: colour, width, height, clip };
    if (errors.length) die(`page errors: ${errors.join('; ')}`);
    console.log(`${name}: in a browser of its own`);
    } finally {
      await own.close();
    }
  }
}

try {
  if (COMPOSITES_ONLY) {
    // the manifest as committed, its composite entries replaced in place (same keys, same order)
    const kept = JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8'));
    rmSync(join(OUT, 'composite'), { recursive: true, force: true });
    const fresh = {};
    await recordComposites(fresh);
    const old = Object.keys(kept.fixtures.files).filter((n) => n.startsWith('composite/'));
    if (old.length !== Object.keys(fresh).length || old.some((n) => !fresh[n])) die('the composites recorded are not the ones in the manifest');
    for (const n of old) kept.fixtures.files[n] = fresh[n];
    writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(kept, null, 1) + '\n');
    console.log(`composites: ${old.length} recorded, each in a browser of its own`);
  } else {
  rmSync(join(OUT, 'canvas'), { recursive: true, force: true });
  rmSync(join(OUT, 'composite'), { recursive: true, force: true });
  const gestures = await recordMotion();
  writeFileSync(join(OUT, 'motion.json'), JSON.stringify({
    note: "The study's motion (openspec day-night, \"The same motion\"): five gestures from day and from night at DPR 2 on the study's hand-driven clock (__study.manual, __study.step in 2 ms steps), with real pointer events. Replay: rest in `from`, press at `press` (CSS px of the knob's centre at rest), then run `script` in order: down / up = pointer down / up where the pointer is; move dx = pointer to press.x + dx, same y (pressed or not: in reclick an unpressed move puts the pointer on the knob where it is drawn 150 ms in); step ms = advance the clock ms in 2 ms steps, one sample each; rest = 2 ms steps until the first sample at rest. `samples` are rows of `fields`; t is the clock in ms since the gesture began (the first sample is at t = 2).",
    commit: head, dpr: 2, viewport: { width: 1600, height: 760 }, stepMs: 2, fields: FIELDS, gestures,
  }) + '\n');
  const edges = {}, files = {};
  for (const dpr of [2, 1, 3]) await recordCanvases(dpr, edges, files);
  await recordComposites(files);
  const maxEdge = Math.max(...Object.values(edges));
  manifest.fixtures = {
    recordedWith: { browser: `chromium ${browser.version()}`, args: SWIFTSHADER, renderer: 'gl', server: `the study's own vite, port ${PORT}` },
    motion: 'motion.json',
    files,
  };
  manifest.edges = { note: 'largest alpha (0-255) on the outermost ring of pixels of every rim and far-rim canvas; "Nothing at the canvases\' edges" holds each at most 1', max: maxEdge, byCanvas: edges };
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  const bytes = Object.keys(files).reduce((n, f) => n + statSync(join(OUT, f)).size, 0);
  console.log(`canvases and composites: ${Object.keys(files).length} files, ${bytes} bytes; largest edge alpha ${maxEdge}`);
  if (maxEdge > 1) console.log(`STOP (design decision 7): an outer ring reaches alpha ${maxEdge}: ${Object.entries(edges).filter(([, a]) => a > 1).map(([f, a]) => `${f} ${a}`).join(', ')}`);
  }
} finally {
  await browser.close();
  await server.close();
  rmSync(cacheDir, { recursive: true, force: true });
}
