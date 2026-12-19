// The toggle (openspec day-night, "The toggle is the study's toggle, unchanged"): the twelve modules
// vendored from studies/02-toggle at 4f49c0a, the study's fourteen test files carried over, the
// expect shim they run on, the edges of the study's canvases, and the source half of "The harness
// stayed behind"; group 6 (task 6.2): "The page light is the study's near glow", "The same constants",
// "One writer", the credit in the module's first three lines, and the stylesheet's half of "No ground
// of its own" (the still's custom properties are the ones render() writes at rest).
//
//   node --test tests/day-night-toggle.test.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, basename, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { stripImports, importStatements } from './lib/imports.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOGGLE = join(ROOT, 'src/scripts/day-night/toggle');
const FIXTURES = join(ROOT, 'tests/fixtures/toggle');
const manifest = JSON.parse(readFileSync(join(FIXTURES, 'manifest.json'), 'utf8'));

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const MODULES = ['transition.js', 'rimfield.js', 'rim.js', 'glyphs.js', 'pixel.js', 'frame.js', 'color.js', 'glfield.js', 'page.js', 'rim.json', 'glyph.json', 'page.json'];
const TESTS = ['cells', 'drag', 'dragaim', 'draglag', 'frame', 'glfield', 'glyphs', 'objects', 'page', 'reclick', 'release', 'rim', 'rimfield', 'transition'];

/** Every file under `dir`, as paths relative to ROOT. */
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? [relative(ROOT, p) + '/', ...walk(p)] : [relative(ROOT, p)];
  });
}

// ---------------------------------------------------------------------------------------------
// "The modules are the study's"

describe('The modules are the study\'s', () => {
  test('the manifest names commit 4f49c0a and exactly the twelve files', () => {
    assert.match(manifest.commit, /^4f49c0a/);
    assert.deepEqual(Object.keys(manifest.modules).sort(), [...MODULES].sort());
    assert.equal(manifest.jsonAttribute, " with { type: 'json' }");
  });

  test('the toggle folder holds the twelve and nothing else but the rewritten toggle.js', () => {
    const here = existsSync(TOGGLE) ? readdirSync(TOGGLE) : [];
    for (const f of MODULES) assert.ok(here.includes(f), `${f} is missing from src/scripts/day-night/toggle/`);
    assert.deepEqual(here.filter((f) => !MODULES.includes(f) && f !== 'toggle.js'), []);
  });

  for (const f of MODULES) {
    test(`${f}: hashes to the manifest's vendored value, and to the study's with the JSON attribute removed`, () => {
      const buf = readFileSync(join(TOGGLE, f));
      assert.equal(sha256(buf), manifest.modules[f].vendored, `${f} differs from the vendored copy`);
      const back = buf.toString('utf8').split(manifest.jsonAttribute).join('');
      assert.equal(sha256(Buffer.from(back, 'utf8')), manifest.modules[f].study, `${f} without the attribute differs from the study`);
    });
  }

  test('only page.js and rimfield.js carry the attribute, once each, on their JSON import', () => {
    for (const f of MODULES.filter((m) => m.endsWith('.js'))) {
      const text = readFileSync(join(TOGGLE, f), 'utf8');
      const n = text.split(manifest.jsonAttribute).length - 1;
      assert.equal(n, f === 'page.js' || f === 'rimfield.js' ? 1 : 0, f);
      for (const s of importStatements(text).filter((s) => /\.json['"]/.test(s))) assert.match(s, /\.json' with \{ type: 'json' \};$/, `${f}: ${s}`);
    }
  });

  test('DRAG_AIM.knob is 0.5: in a slow drag the light arrives with the knob', async () => {
    const { DRAG_AIM } = await import('../src/scripts/day-night/toggle/transition.js');
    assert.equal(DRAG_AIM.knob, 0.5);
  });
});

// ---------------------------------------------------------------------------------------------
// "The study's tests come along"

describe('The study\'s tests come along', () => {
  test('the manifest lists the fourteen files, each carried as tests/toggle-<name>.test.mjs', () => {
    assert.deepEqual(Object.keys(manifest.tests).sort(), TESTS.map((t) => `${t}.test.js`).sort());
    for (const t of TESTS) assert.equal(manifest.tests[`${t}.test.js`].carriedAs, `tests/toggle-${t}.test.mjs`);
    assert.deepEqual(readdirSync(join(ROOT, 'tests')).filter((f) => /^toggle-.*\.test\.mjs$/.test(f)).sort(), TESTS.map((t) => `toggle-${t}.test.mjs`).sort());
  });

  for (const t of TESTS) {
    test(`toggle-${t}.test.mjs: its body is the study's (text without imports hashes to the manifest's)`, () => {
      const entry = manifest.tests[`${t}.test.js`];
      const text = readFileSync(join(ROOT, entry.carriedAs), 'utf8');
      assert.equal(sha256(Buffer.from(stripImports(text), 'utf8')), entry.withoutImports, `${entry.carriedAs}: more than its import lines changed`);
    });

    test(`toggle-${t}.test.mjs: its imports, one for one, point at node:test's shim, the vendored modules and the two tables`, () => {
      const entry = manifest.tests[`${t}.test.js`];
      const statements = importStatements(readFileSync(join(ROOT, entry.carriedAs), 'utf8'));
      assert.equal(statements.length, entry.imports, 'as many import statements as the study\'s file');
      for (const s of statements) {
        const spec = /(['"])([^'"]+)\1/.exec(s)[2];
        assert.ok(spec === './lib/expect.mjs' || spec.startsWith('../src/scripts/day-night/toggle/') || spec.startsWith('./fixtures/toggle/'), `${entry.carriedAs}: ${s}`);
        if (spec.endsWith('.json')) assert.match(s, / with \{ type: 'json' \};$/, `${entry.carriedAs}: ${s}`);
        assert.doesNotMatch(s, /vitest/);
      }
    });
  }

  test('the fourteen files run under node:test and report 309 passing, none failed, skipped or todo', () => {
    const files = TESTS.map((t) => `tests/toggle-${t}.test.mjs`);
    // A run of its own: without NODE_TEST_CONTEXT, which marks this process as a test file and
    // would make the child refuse to run files.
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: ROOT, env, encoding: 'utf8', timeout: 300_000 });
    const out = run.stdout ?? '';
    const count = (key) => Number((new RegExp(`^# ${key} (\\d+)$`, 'm').exec(out) ?? [])[1]);
    const summary = { tests: count('tests'), pass: count('pass'), fail: count('fail'), cancelled: count('cancelled'), skipped: count('skipped'), todo: count('todo') };
    assert.deepEqual(summary, { tests: 309, pass: 309, fail: 0, cancelled: 0, skipped: 0, todo: 0 }, out.slice(-3000) + (run.stderr ?? ''));
    assert.equal(run.status, 0);
  });
});

// ---------------------------------------------------------------------------------------------
// tests/lib/expect.mjs: the fourteen matchers on node:assert

describe('tests/lib/expect.mjs', () => {
  const load = () => import('./lib/expect.mjs');
  const fails = (fn) => assert.throws(fn, assert.AssertionError);

  test('toBeCloseTo: the digits mean |a - b| < 10^-digits / 2, two by default', async () => {
    const { expect } = await load();
    expect(0.1 + 0.2).toBeCloseTo(0.3);
    expect(1.004).toBeCloseTo(1); // 0.004 < 0.005
    fails(() => expect(1.006).toBeCloseTo(1)); // 0.006 > 0.005
    fails(() => expect(0.5).toBeCloseTo(0, 0)); // exactly 10^0 / 2: not strictly less
    expect(1.00004).toBeCloseTo(1, 4);
    fails(() => expect(1.0001).toBeCloseTo(1, 4));
    expect(1.4).toBeCloseTo(1, 0); // 0.4 < 0.5
    fails(() => expect(1.6).toBeCloseTo(1, 0));
    expect(1e-12).toBeCloseTo(0, 10);
    fails(() => expect(1e-10).toBeCloseTo(0, 10));
    expect(Infinity).toBeCloseTo(Infinity);
    expect(-Infinity).toBeCloseTo(-Infinity);
    fails(() => expect(Infinity).toBeCloseTo(-Infinity));
    fails(() => expect(NaN).toBeCloseTo(NaN));
    expect(1.006).not.toBeCloseTo(1);
    fails(() => expect(1.004).not.toBeCloseTo(1));
  });

  test('toMatchObject: a subset of keys, deep; arrays match whole, element by element', async () => {
    const { expect } = await load();
    expect({ glyphT: 0, k: 0, light: 0, extra: 3 }).toMatchObject({ glyphT: 0, k: 0, light: 0 });
    expect({ a: { b: 1, c: 2 }, d: 4 }).toMatchObject({ a: { b: 1 } });
    expect({ a: [{ x: 1, y: 2 }] }).toMatchObject({ a: [{ x: 1 }] });
    fails(() => expect({ a: [{ x: 1 }, { x: 2 }] }).toMatchObject({ a: [{ x: 1 }] }));
    fails(() => expect({ glyphT: 0, k: 0.1 }).toMatchObject({ glyphT: 0, k: 0 }));
    fails(() => expect({ a: 1 }).toMatchObject({ a: 1, b: undefined }));
    fails(() => expect({ a: { b: 1 } }).toMatchObject({ a: { b: 1, c: 2 } }));
    fails(() => expect(null).toMatchObject({}));
    expect({ a: -0 }).toMatchObject({ a: -0 });
    fails(() => expect({ a: 0 }).toMatchObject({ a: -0 }));
  });

  test('toBe and toEqual: Object.is, and deep equality that ignores undefined keys but not types', async () => {
    const { expect } = await load();
    expect(NaN).toBe(NaN);
    fails(() => expect(0).toBe(-0));
    fails(() => expect({}).toBe({}));
    expect({ a: 1, b: undefined }).toEqual({ a: 1 });
    expect([1, [2, { c: 3 }]]).toEqual([1, [2, { c: 3 }]]);
    fails(() => expect([1, 2]).toEqual([1, 2, 3]));
    fails(() => expect(new Float32Array([1])).toEqual([1]));
    fails(() => expect({ a: '1' }).toEqual({ a: 1 }));
    expect([1]).not.toEqual([2]);
    fails(() => expect([1]).not.toEqual([1]));
    expect(1).not.toBe(2);
    fails(() => expect(1).not.toBe(1));
  });

  test('the order, length, containment and definedness matchers', async () => {
    const { expect } = await load();
    expect(1).toBeLessThan(2); fails(() => expect(2).toBeLessThan(2));
    expect(2).toBeLessThanOrEqual(2); fails(() => expect(3).toBeLessThanOrEqual(2));
    expect(3).toBeGreaterThan(2); fails(() => expect(2).toBeGreaterThan(2));
    expect(2).toBeGreaterThanOrEqual(2); fails(() => expect(1).toBeGreaterThanOrEqual(2));
    fails(() => expect(NaN).toBeLessThan(1));
    expect('uniform vec4 uG;').toContain('vec4'); fails(() => expect('abc').toContain('d'));
    expect(['C4r', 'C3r']).toContain('C3r'); fails(() => expect(['C4r']).toContain('C3r'));
    expect([1, 2, 3]).toHaveLength(3); fails(() => expect('ab').toHaveLength(3));
    expect(0).toBeDefined(); fails(() => expect(undefined).toBeDefined());
  });

  test('a message as expect\'s second argument shows in the failure', async () => {
    const { expect } = await load();
    assert.throws(() => expect(5, 'w at 0.4').toBeLessThan(3), /w at 0\.4/);
  });

  test('the surface is the fourteen matchers, and not only for toBe, toEqual and toBeCloseTo', async () => {
    const { expect, describe: d, it } = await load();
    assert.equal(typeof d, 'function');
    assert.equal(typeof it, 'function');
    const m = expect(1);
    const own = Object.keys(m).filter((k) => k !== 'not').sort();
    assert.deepEqual(own, ['toBe', 'toBeCloseTo', 'toBeDefined', 'toBeGreaterThan', 'toBeGreaterThanOrEqual', 'toBeLessThan', 'toBeLessThanOrEqual', 'toContain', 'toEqual', 'toHaveLength', 'toMatchObject'].sort());
    assert.deepEqual(Object.keys(m.not).sort(), ['toBe', 'toBeCloseTo', 'toEqual']);
  });
});

// ---------------------------------------------------------------------------------------------
// "Nothing at the canvases' edges"

/** The RGBA bytes of an 8-bit, non-interlaced PNG (colour type 6 or 2). */
function readPng(file) {
  const buf = readFileSync(file);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file}: not a PNG`);
  let p = 8, width = 0, height = 0, type = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString('latin1', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'bit depth'); type = data[9]; assert.equal(data[12], 0, 'interlace');
    } else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : assert.fail(`colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      line[i] = (line[i] + pred) & 255;
    }
    for (let x = 0; x < width; x++) {
      for (let k = 0; k < bpp; k++) out[(y * width + x) * 4 + k] = line[x * bpp + k];
      if (bpp === 3) out[(y * width + x) * 4 + 3] = 255;
    }
    prev = line;
  }
  return { width, height, data: out };
}

/** The largest alpha on the outermost ring of pixels. */
function ringAlpha({ width, height, data }) {
  let max = 0;
  const at = (x, y) => data[(y * width + x) * 4 + 3];
  for (let x = 0; x < width; x++) max = Math.max(max, at(x, 0), at(x, height - 1));
  for (let y = 0; y < height; y++) max = Math.max(max, at(0, y), at(width - 1, y));
  return max;
}

describe('Nothing at the canvases\' edges', () => {
  const canvases = Object.entries(manifest.fixtures.files).filter(([, f]) => f.layer === 'rim' || f.layer === 'rimfar');
  const ring = Object.fromEntries(canvases.map(([name]) => [name, ringAlpha(readPng(join(FIXTURES, name)))]));
  const over = (layer, bound) => canvases.filter(([, f]) => f.layer === layer).map(([n]) => n).filter((n) => ring[n] > bound).map((n) => `${n}: ${ring[n]}`);

  test('the fixtures are as recorded: ten rim and ten far-rim canvases, their rings as the manifest wrote them', () => {
    assert.equal(canvases.filter(([, f]) => f.layer === 'rim').length, 10);
    assert.equal(canvases.filter(([, f]) => f.layer === 'rimfar').length, 10);
    assert.deepEqual(ring, manifest.edges.byCanvas);
  });

  test('every near-rim canvas has an alpha of at most 1 level on its outer ring', () => {
    assert.deepEqual(over('rim', 1), []);
  });

  // Ezra's decision of 17 December 2026 (design decision 7): the far glow's bound is 3 levels, the
  // toggle unchanged (the study's far-rim canvases reach 3 on their outer ring, manifest.edges)
  test('every far-rim canvas has an alpha of at most 3 levels on its outer ring', () => {
    assert.deepEqual(over('rimfar', 3), []);
  });
});

// ---------------------------------------------------------------------------------------------
// "The harness stayed behind", the source half

describe('The harness stayed behind (source)', () => {
  const VIDEO = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.avi', '.mkv']);
  const FOLDERS = new Set(['ref', 'shots', 'review', 'study']);

  test('src/ and public/ hold no video and nothing named after the study\'s ref/, shots/, review/ or study/', () => {
    const files = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'public'))];
    assert.ok(files.length > 0);
    assert.deepEqual(files.filter((f) => VIDEO.has(extname(f.replace(/\/$/, '')).toLowerCase())), []);
    assert.deepEqual(files.filter((f) => { const b = basename(f.replace(/\/$/, '')); return FOLDERS.has(b.slice(0, b.length - extname(b).length).toLowerCase()); }), []);
  });

  test('src/scripts/day-night/ names none of the harness\'s parts', () => {
    const files = walk(join(ROOT, 'src/scripts/day-night')).filter((f) => !f.endsWith('/'));
    assert.ok(files.some((f) => f.endsWith('toggle/transition.js')), 'the vendored modules are there to search');
    const found = [];
    for (const f of files) {
      const text = readFileSync(join(ROOT, f), 'utf8');
      for (const word of ['ref.mp4', '#speed', '#pause', '#step', '#auto', '#flip', '#readout', '__study']) if (text.includes(word)) found.push(`${f}: ${word}`);
    }
    assert.deepEqual(found, []);
  });

  test('tests/fixtures/toggle/ holds the two tables, the manifest, the constants, the recorder and the recorded fixtures, and nothing else', () => {
    // main-constants.json ("The same constants", task 1.3) and record.mjs (task 1.2, "commit its
    // output and the script") are there by the tasks, beside the scenario's list.
    const listed = new Set(['drag.json', 'drag_light.json', 'manifest.json', 'motion.json', 'main-constants.json', 'record.mjs', 'canvas/', 'composite/', ...Object.keys(manifest.fixtures.files)]);
    const files = walk(FIXTURES).map((f) => relative('tests/fixtures/toggle', f) + (f.endsWith('/') ? '/' : ''));
    assert.deepEqual(files.filter((f) => !listed.has(f)), []);
    assert.deepEqual(files.filter((f) => VIDEO.has(extname(f).toLowerCase())), []);
    for (const t of ['drag.json', 'drag_light.json']) assert.equal(sha256(readFileSync(join(FIXTURES, t))), manifest.tables[t], t);
  });
});

// ---------------------------------------------------------------------------------------------
// Group 6 (task 6.2): the rewritten half, toggle.js and day-night.css

const TOGGLE_JS = join(TOGGLE, 'toggle.js');
const toggleSource = () => readFileSync(TOGGLE_JS, 'utf8');
const constants = JSON.parse(readFileSync(join(FIXTURES, 'main-constants.json'), 'utf8'));

/** Where the expression that starts at `i` ends: the first `,` `;` or line end (or the bracket closing it) at depth 0 (record.mjs). */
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
/** The source text of the declaration of `name` (`name = ...`), as record.mjs read it from the study's main.js. */
function declaration(src, name) {
  const m = new RegExp(String.raw`(?:\bconst\s+|,\s*)(${name}\s*=(?!=)\s*)`).exec(src);
  if (!m) return null;
  const start = m.index + m[0].length - m[1].length;
  return src.slice(start, exprEnd(src, m.index + m[0].length)).trim();
}
/** INK's entries without comments, entry by entry. */
function inkEntries(decl) {
  const body = decl.slice(decl.indexOf('{') + 1, decl.lastIndexOf('}')).replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const out = {};
  for (let i = 0; i < body.length;) {
    const end = exprEnd(body, i);
    const entry = body.slice(i, end).trim();
    if (entry) out[entry.slice(0, entry.indexOf(':')).trim()] = entry.slice(entry.indexOf(':') + 1).trim();
    i = end + 1;
  }
  return out;
}
const squash = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, '');

describe('The same constants', () => {
  const NAMES = ['WELL', 'KNOB', 'PITCH', 'TRACK_W', 'TRACK_H', 'TRACK_R', 'INSET', 'TOP', 'X', 'GEO', 'R', 'RM', 'KNOB_DRAW', 'GLYPH_SHIFT'];

  test('the fixture is the study\'s main.js at 4f49c0a', () => {
    assert.match(constants.commit, /^4f49c0a/);
    assert.equal(constants.source, 'src/main.js');
    for (const n of [...NAMES, 'INK']) assert.ok(constants.declarations[n], n);
  });

  for (const name of NAMES) {
    test(`${name} in toggle.js is the study's text, white space aside`, () => {
      const text = declaration(toggleSource(), name);
      assert.ok(text, `no declaration of ${name} in toggle.js`);
      assert.equal(squash(text), squash(constants.declarations[name]));
    });
  }

  test('INK in toggle.js holds every entry of the study\'s but `page`, each the study\'s text', () => {
    const text = declaration(toggleSource(), 'INK');
    assert.ok(text, 'no declaration of INK in toggle.js');
    const site = inkEntries(text);
    const { page, ...study } = constants.ink;
    assert.ok(page, 'the study has a page entry');
    assert.equal(site.page, undefined, 'the grey page stays behind');
    assert.deepEqual(Object.keys(site), Object.keys(study));
    for (const k of Object.keys(study)) assert.equal(squash(site[k]), squash(study[k]), k);
  });

  test('TRACK_SHIFT and PAGE_STEP stay behind with the video\'s frame and the study\'s page', () => {
    const src = toggleSource();
    assert.equal(declaration(src, 'TRACK_SHIFT'), null);
    assert.equal(declaration(src, 'PAGE_STEP'), null);
  });
});

describe('The page light is the study\'s near glow', () => {
  const load = () => import('../src/scripts/day-night/toggle/toggle.js');
  const study = () => import('../src/scripts/day-night/toggle/page.js');

  // The share u = (1 + cos) / 2 of the way round from straight opposite the light (0) to the light's own side (1).
  const turnShare = (PAGE, look, x, y, kx, ky, ang) => {
    const g = PAGE[look].glows[0];
    const d = ((ang - PAGE.restAngle[look]) * Math.PI) / 180;
    const dx = x - kx, dy = y - ky;
    const xl = dx * Math.cos(d) - dy * Math.sin(d), yl = dx * Math.sin(d) + dy * Math.cos(d);
    const rr = Math.hypot(xl, yl), oo = Math.hypot(g.ox, g.oy);
    return rr > 0 && oo > 0 ? (1 + (xl * g.ox + yl * g.oy) / (rr * oo)) / 2 : 1;
  };

  test('pageGlow equals pageColorWith with the base colour, the gradient and the second glow set to zero, within 1e-6, outside the seam', async () => {
    const { pageGlow, STAGE, SEAM } = await load();
    const { PAGE, pageColorWith } = await study();
    assert.equal(SEAM.deg, 20);
    assert.ok(Math.abs(SEAM.u - (1 + Math.cos((160 * Math.PI) / 180)) / 2) < 1e-12);
    let n = 0, worst = 0, skipped = 0;
    for (const look of ['day', 'night']) {
      const q = { ...PAGE[look], c0: [0, 0, 0], gx: [0, 0, 0], gy: [0, 0, 0], glows: [PAGE[look].glows[0], { ...PAGE[look].glows[1], col: [0, 0, 0] }] };
      for (const knobX of [9, 80, 151]) { // the knob at night's rest, mid-track and day's rest (track px)
        const kx = 2 * (STAGE.track.x + knobX + 135 / 2), ky = 2 * (STAGE.track.y + 8.5 + 135 / 2);
        for (const ang of [PAGE.restAngle[look], 0, 85.4, 140, 266.1, 300, 445.4]) {
          for (let X = 0; X <= STAGE.w; X += 7.5) {
            for (let Y = 0; Y <= STAGE.h; Y += 7.5) {
              // within 20 degrees of straight opposite the light a fall (am) is smoothed: the tests below
              if (PAGE[look].glows[0].am > 0 && turnShare(PAGE, look, 2 * X, 2 * Y, kx, ky, ang) < SEAM.u) { skipped++; continue; }
              const a = pageGlow(look, 2 * X, 2 * Y, kx, ky, ang), b = pageColorWith(q, look, 2 * X, 2 * Y, kx, ky, ang);
              for (let c = 0; c < 3; c++) { const d = Math.abs(a[c] - b[c]); if (d > worst) worst = d; }
              n++;
            }
          }
        }
      }
    }
    assert.ok(n > 30000, `${n} points`);
    assert.ok(skipped < n / 6, `${skipped} points in the seam, ${n} outside`);
    assert.ok(worst <= 1e-6, `largest difference ${worst}`);
  });

  // The study's fit lets the night glow fall to nothing in a needle straight opposite the light: by night at rest a
  // seam above the knob, 3 levels darker than the light either side (seen by Ezra, 18 December 2026: "get rid of the crease").
  const ring = (PAGE, look, ang, r, deg) => {
    const g = PAGE[look].glows[0];
    const d = ((ang - PAGE.restAngle[look]) * Math.PI) / 180;
    const t = Math.atan2(-g.oy, -g.ox) + (deg * Math.PI) / 180; // opposite the light, in the light's own frame
    const xl = r * Math.cos(t), yl = r * Math.sin(t);
    return [xl * Math.cos(d) + yl * Math.sin(d), -xl * Math.sin(d) + yl * Math.cos(d)]; // back to the stage
  };

  test('no seam opposite the light: across that line the night glow is lit and moves by under 2 % a quarter degree', async () => {
    const { pageGlow, STAGE } = await load();
    const { PAGE } = await study();
    assert.ok(PAGE.night.glows[0].am > 0, 'the night glow falls away from the light');
    const kx = 2 * (STAGE.track.x + 9 + 135 / 2), ky = 2 * (STAGE.track.y + 8.5 + 135 / 2);
    for (const ang of [PAGE.restAngle.night, 0, 140, 300]) {
      for (const r of [60, 120, 180, 240, 320]) { // video px from the knob's centre
        const at = (deg) => { const [dx, dy] = ring(PAGE, 'night', ang, r, deg); return pageGlow('night', kx + dx, ky + dy, kx, ky, ang)[2]; };
        const side = at(3);
        assert.ok(side > 0);
        assert.ok(at(0) > 0.9 * side, `angle ${ang}, ${r} px: ${at(0)} on the line, ${side} at 3 degrees`);
        for (let deg = -3; deg < 3; deg += 0.25) {
          assert.ok(Math.abs(at(deg + 0.25) - at(deg)) <= 0.02 * side, `angle ${ang}, ${r} px, ${deg} degrees`);
        }
      }
    }
  });

  test('the smoothed fall meets the study\'s at 20 degrees from that line, in value and in slope, and never rises toward it', async () => {
    const { pageGlow, STAGE, SEAM } = await load();
    const { PAGE, pageColorWith } = await study();
    const q = { ...PAGE.night, c0: [0, 0, 0], gx: [0, 0, 0], gy: [0, 0, 0], glows: [PAGE.night.glows[0], { ...PAGE.night.glows[1], col: [0, 0, 0] }] };
    const kx = 2 * (STAGE.track.x + 9 + 135 / 2), ky = 2 * (STAGE.track.y + 8.5 + 135 / 2);
    const ang = PAGE.restAngle.night, e = 0.01;
    for (const r of [60, 180, 320]) {
      const site = (deg) => { const [dx, dy] = ring(PAGE, 'night', ang, r, deg); return pageGlow('night', kx + dx, ky + dy, kx, ky, ang)[2]; };
      const theirs = (deg) => { const [dx, dy] = ring(PAGE, 'night', ang, r, deg); return pageColorWith(q, 'night', kx + dx, ky + dy, kx, ky, ang)[2]; };
      for (const sign of [-1, 1]) {
        const edge = sign * SEAM.deg;
        assert.ok(Math.abs(site(edge + sign * e) - theirs(edge + sign * e)) <= 1e-6, 'outside: the study');
        assert.ok(Math.abs(site(edge - sign * e) - theirs(edge - sign * e)) <= 1e-4 * theirs(edge), `value at ${edge} degrees, ${r} px`);
        const slopeIn = (site(edge - sign * e) - site(edge - 2 * sign * e)) / e, slopeOut = (theirs(edge + 2 * sign * e) - theirs(edge + sign * e)) / e;
        assert.ok(Math.abs(slopeIn - slopeOut) <= 0.02 * Math.abs(slopeOut), `slope at ${edge} degrees, ${r} px: ${slopeIn} inside, ${slopeOut} outside`);
        // the fall itself (the glow divided by the study's own, whose fall is known) never rises toward the line
        for (let deg = SEAM.deg; deg > 0.5; deg -= 0.5) {
          const fall = (x) => site(sign * x) / theirs(sign * x) * (((1 + Math.cos(((180 - x) * Math.PI) / 180)) / 2) ** PAGE.night.glows[0].am);
          assert.ok(fall(deg - 0.5) <= fall(deg) + 1e-9, `${sign * deg} degrees, ${r} px`);
        }
      }
    }
  });

  test('the fade is 1 within 60 px of the track, 0 at the stage\'s edge, and never rises going outward', async () => {
    const { pageFade, STAGE } = await load();
    const T = { x: STAGE.track.x, y: STAGE.track.y, w: 295, h: 152, r: 54 };
    // inside the track and on the 60 px ring round it
    for (let X = T.x; X <= T.x + T.w; X += 5) for (let Y = T.y; Y <= T.y + T.h; Y += 5) assert.equal(pageFade(X, Y), 1, `inside (${X}, ${Y})`);
    for (let a = 0; a < 360; a += 3) {
      const r = (a * Math.PI) / 180, cx = T.x + T.w / 2, cy = T.y + T.h / 2;
      // walk outward from the centre; first point 60 px past the outline (by the rounded rect's own distance)
      let prev = 1, sixty = null;
      for (let s = 0; s < 400; s += 0.5) {
        const X = cx + Math.cos(r) * s, Y = cy + Math.sin(r) * s;
        if (X < 0 || Y < 0 || X > STAGE.w || Y > STAGE.h) break;
        const f = pageFade(X, Y);
        assert.ok(f <= prev + 1e-12, `rises at angle ${a}, ${s} px out`);
        prev = f;
        if (sixty === null && f < 1) sixty = s;
      }
      assert.ok(sixty !== null, `angle ${a}: fades before the stage's edge`);
    }
    const { trackDist } = await import('../src/scripts/day-night/toggle/rimfield.js');
    for (let X = 0; X <= STAGE.w; X += 1) for (let Y = 0; Y <= STAGE.h; Y += 1) {
      if (trackDist(X, Y, T) <= 60) assert.equal(pageFade(X, Y), 1, `(${X}, ${Y}) is within 60 px of the track`);
    }
    // the stage's edge, and the ring 1 px inside it
    for (const inset of [0, 1]) {
      for (let X = inset; X <= STAGE.w - inset; X += 0.5) for (const Y of [inset, STAGE.h - inset]) assert.equal(pageFade(X, Y), 0, `(${X}, ${Y})`);
      for (let Y = inset; Y <= STAGE.h - inset; Y += 0.5) for (const X of [inset, STAGE.w - inset]) assert.equal(pageFade(X, Y), 0, `(${X}, ${Y})`);
    }
  });

  test('the light over the ground gives the ground plus the faded glow, with the least alpha; none where the glow is nothing', async () => {
    const { pageLight, pageGlow, pageFade, STAGE } = await load();
    const { GROUND } = await import('../src/config/looks.ts');
    const { PAGE } = await study();
    for (const look of ['day', 'night']) {
      const kx = 2 * (STAGE.track.x + (look === 'day' ? 151 : 9) + 67.5), ky = 2 * (STAGE.track.y + 8.5 + 67.5);
      const s = { src: look, dst: look, k: 0, desat: 0, kx, ky, ang: PAGE.restAngle[look] };
      let lit = 0;
      for (let X = 0.25; X < STAGE.w; X += 3) {
        for (let Y = 0.25; Y < STAGE.h; Y += 3) {
          const L = pageLight(s, X, Y);
          assert.deepEqual(L.ground, GROUND[look]);
          const want = GROUND[look].map((v, i) => Math.min(255, Math.max(0, v + pageFade(X, Y) * pageGlow(look, 2 * X, 2 * Y, kx, ky, s.ang)[i])));
          for (let c = 0; c < 3; c++) {
            assert.ok(Math.abs(L.target[c] - want[c]) < 1e-9);
            // composited over the ground it gives the target
            assert.ok(Math.abs(L.c[c] * L.a + L.ground[c] * (1 - L.a) - L.target[c]) < 1e-6, `${look} (${X}, ${Y}) channel ${c}`);
            assert.ok(L.c[c] >= -1e-9 && L.c[c] <= 255 + 1e-9);
          }
          // the least alpha: one channel needs all of it (it sits at 0 or 255), unless there is none
          if (L.a > 1e-9 && L.a < 1) assert.ok(L.c.some((v) => Math.abs(v) < 1e-6 || Math.abs(v - 255) < 1e-6), `${look} (${X}, ${Y}): ${L.c}`);
          if (pageFade(X, Y) === 0) assert.equal(L.a, 0, `${look} (${X}, ${Y}): no light where the fade is 0`);
          if (L.a > 0.02) lit++;
        }
      }
      assert.ok(lit > 50, `${look}: the glow is there round the knob (${lit} samples)`);
    }
  });

  test('mid-switch the ground and the light mix with the study\'s pageMix by the toggle\'s own k', async () => {
    const { pageLight, STAGE } = await load();
    const { GROUND } = await import('../src/config/looks.ts');
    const { pageMix } = await study();
    const s = { src: 'day', dst: 'night', k: 0.4, desat: Math.sin(Math.PI * 0.4) * 0.75, kx: 2 * (STAGE.track.x + 80 + 67.5), ky: 2 * (STAGE.track.y + 76), ang: 150 };
    const L = pageLight(s, 4, 4); // at the stage's corner: no glow
    const G = pageMix(GROUND.day, GROUND.night, s.k, s.desat);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(L.ground[c] - G[c]) < 1e-9);
    assert.equal(L.a, 0);
  });
});

describe('One writer', () => {
  test('only look.js sets aria-checked; toggle.js holds no setAttribute(\'aria-checked\' and no ariaChecked =', () => {
    const files = walk(join(ROOT, 'src/scripts/day-night')).filter((f) => /\.(m?js|ts)$/.test(f));
    assert.ok(files.some((f) => f.endsWith('toggle/toggle.js')), 'toggle.js is there to search');
    const writers = files.filter((f) => /setAttribute\(\s*['"]aria-checked['"]|ariaChecked\s*=(?!=)|toggleAttribute\(\s*['"]aria-checked/.test(readFileSync(join(ROOT, f), 'utf8')));
    assert.deepEqual(writers, ['src/scripts/day-night/look.js']);
    const t = toggleSource();
    assert.doesNotMatch(t, /setAttribute\(\s*['"]aria-checked/);
    assert.doesNotMatch(t, /ariaChecked\s*=/);
    assert.doesNotMatch(t, /\[\s*['"]aria-checked['"]\s*\]\s*=/);
  });
});

describe('Credit where it is due (the module half)', () => {
  test('toggle.js opens with the approved three lines', () => {
    const lines = toggleSource().split('\n').slice(0, 3);
    assert.deepEqual(lines, [
      '// Day/night toggle.',
      '// Design: @kaolti, https://www.threads.com/@kaolti/post/Dfc8MwfgnRD',
      '// Implementation: Ezra Hulsman, rebuilt from scratch; no code or assets from the original.',
    ]);
  });
});

describe('No ground of its own (the stylesheet)', () => {
  const CSS = join(ROOT, 'src/styles/day-night.css');
  const sheet = () => readFileSync(CSS, 'utf8');

  test('day-night.css sets neither of the study\'s grey pages, and its stage paints no ground', () => {
    const text = sheet();
    for (const grey of ['#D8D8D8', '#141416', 'rgb(216 216 216', 'rgb(20 20 22', 'rgb(216, 216, 216', 'rgb(20, 20, 22']) assert.ok(!text.toUpperCase().includes(grey.toUpperCase()), grey);
    assert.doesNotMatch(text, /--page\b/);
    const stage = [...text.matchAll(/\.dn-stage\s*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
    assert.match(stage, /background:\s*transparent/);
  });

  test('the still\'s custom properties, by day and by night, are those render() writes at rest', async () => {
    const { inkVars, restBox } = await import('../src/scripts/day-night/toggle/toggle.js');
    const text = sheet().replace(/\/\*[\s\S]*?\*\//g, '');
    const block = (sel) => {
      const i = text.indexOf(sel + ' {');
      assert.ok(i >= 0, `no block ${sel}`);
      const body = text.slice(text.indexOf('{', i) + 1, text.indexOf('}', i));
      return Object.fromEntries(body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
    };
    for (const [look, sel] of [['day', '.dn-stage'], ['night', ':root[data-look="night"] .dn-stage']]) {
      const css = block(sel);
      for (const [name, value] of [...inkVars(look, look, 0, 0), ...restBox(look)]) assert.equal(css[name], value, `${look} ${name}`);
    }
  });

  // task 6.4: "the well, knob and face ... reading no site token but the focus ring's ink"; the footer's
  // layout (.foot, .dn) keeps to the page's side room and hairline like the rest of the chrome
  test('the toggle\'s own styles (every .dn-* rule) read no site token but the focus ring\'s ink', () => {
    const text = sheet().replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.dn-/.test(m[1]));
    assert.ok(rules.length >= 10, `${rules.length} rules of the toggle read`);
    const tokens = [...new Set(rules.flatMap((m) => [...m[2].matchAll(/var\(\s*(--[\w-]+)/g)].map((v) => v[1])))];
    const own = /^--(tf[xy]|k[ltwhr]|c[ltw]|r[ltwh]|rf[wh]|p[ltwh]|floor-(top|bot)|shade(-y|-blur)?|wall-(line|blur)|lip-(well|under)|face-(top|bot)|knob-drop|track-drop-(a|y|blur)|dn-[\w-]+)$/;
    assert.deepEqual(tokens.filter((t) => !own.test(t)), ['--stone-ink']);
  });
});
