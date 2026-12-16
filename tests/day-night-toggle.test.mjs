// The toggle (openspec day-night, "The toggle is the study's toggle, unchanged"): the twelve modules
// vendored from studies/02-toggle at 4f49c0a, the study's fourteen test files carried over, the
// expect shim they run on, the edges of the study's canvases, and the source half of "The harness
// stayed behind". Group 6 adds the page light, the constants and the one writer here.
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
  const over = (layer) => canvases.filter(([, f]) => f.layer === layer).map(([n]) => n).filter((n) => ring[n] > 1).map((n) => `${n}: ${ring[n]}`);

  test('the fixtures are as recorded: ten rim and ten far-rim canvases, their rings as the manifest wrote them', () => {
    assert.equal(canvases.filter(([, f]) => f.layer === 'rim').length, 10);
    assert.equal(canvases.filter(([, f]) => f.layer === 'rimfar').length, 10);
    assert.deepEqual(ring, manifest.edges.byCanvas);
  });

  test('every near-rim canvas has an alpha of at most 1 level on its outer ring', () => {
    assert.deepEqual(over('rim'), []);
  });

  test('every far-rim canvas has an alpha of at most 1 level on its outer ring', {
    todo: 'pending Ezra\'s decision (design decision 7): the study\'s far-rim canvases reach 3 levels on their outer ring (manifest.edges); the spec\'s bound of 1 stays until he decides',
  }, () => {
    assert.deepEqual(over('rimfar'), []);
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
