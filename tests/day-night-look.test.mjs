// The look rule and the boot function (openspec day-night, task 2.1): "The rule, as a function",
// "The boot function", `boot` and `resolveLook` agreeing over the whole table, and the boot
// function's size and closure (it is inlined in every <head> from boot.toString(), so it may name
// nothing but its own parameters and the globals it is handed).
//
//   node --test tests/day-night-look.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { resolveLook } from '../src/scripts/day-night/look.js';
import { boot } from '../src/scripts/day-night/boot.js';
import { LOOKS, GROUND, groundHex } from '../src/config/looks.ts';

const HEX = { day: '#EEEAE3', night: '#1D1B19' };

/**
 * A fake window and document, enough for `boot`: a store (`stored` = null for an empty one,
 * `throws` to make getItem throw), a device (`dark`, or `noMatchMedia` for a browser without it),
 * a root that records its attributes, and the two theme-color metas.
 */
function fake({ stored = null, dark = false, throws = false, noMatchMedia = false } = {}) {
  const attrs = {};
  const metas = [
    { media: '(prefers-color-scheme: light)', content: HEX.day },
    { media: '(prefers-color-scheme: dark)', content: HEX.night },
  ].map((m) => ({ ...m, setAttribute(k, v) { this[k] = String(v); }, getAttribute(k) { return this[k] ?? null; } }));
  const writes = [];
  const window = {
    localStorage: {
      getItem(k) { if (throws) throw new Error('SecurityError'); return k === 'look' ? stored : null; },
      setItem(k, v) { writes.push([k, v]); },
    },
  };
  if (!noMatchMedia) window.matchMedia = (q) => ({ matches: q === '(prefers-color-scheme: dark)' ? dark : false, media: q });
  const document = {
    documentElement: { setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return attrs[k] ?? null } },
    querySelectorAll(sel) { return sel === 'meta[name="theme-color"]' ? metas : []; },
  };
  return { window, document, attrs, metas, writes };
}
const result = (f) => ({ look: f.attrs['data-look'], metas: f.metas.map((m) => m.content) });

for (const [stored, name] of [
  ['night', 'Install follows a stored look missed between boot and listener registration'],
  ['day', 'Install stays quiet when storage agrees with the painted look'],
]) {
  test(name, async (t) => {
    const f = fake({ stored: 'day' });
    boot(f.window, f.document);
    assert.equal(f.attrs['data-look'], 'day');

    let current = 'day';
    const storage = { ...f.window.localStorage, getItem: () => current };
    const events = [];
    const listeners = new EventTarget();
    const knob = { setAttribute(key, value) { this[key] = value; } };
    const document = Object.assign(new EventTarget(), f.document, {
      querySelector: () => null,
      querySelectorAll: (selector) => selector === '[data-day-night] [role="switch"]'
        ? [knob] : f.document.querySelectorAll(selector),
    });
    document.documentElement.classList = new Set();
    document.addEventListener('lookchange', ({ detail }) => events.push(detail));

    for (const [key, value] of Object.entries({
      window: f.window, document, localStorage: storage, requestAnimationFrame: () => 1,
      matchMedia: (query) => ({ ...f.window.matchMedia(query), addEventListener() {} }),
      addEventListener(type, listener) {
        if (type === 'storage') current = stored;
        listeners.addEventListener(type, listener);
      },
    })) {
      const saved = Object.getOwnPropertyDescriptor(globalThis, key);
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
      t.after(() => {
        if (saved) Object.defineProperty(globalThis, key, saved);
        else delete globalThis[key];
      });
    }

    await import(`../src/scripts/day-night/look.js?install=${stored}`);

    assert.deepEqual(result(f), { look: stored, metas: [HEX[stored], HEX[stored]] });
    assert.equal(knob['aria-checked'], String(stored === 'night'));
    assert.deepEqual(events, stored === 'night' ? [{ look: 'night', source: 'storage' }] : []);
    assert.deepEqual(f.writes, []);
  });
}

test('The rule, as a function: only the exact strings day and night count as a choice', () => {
  const table = [
    [['night', false], 'night'],
    [['day', true], 'day'],
    [[null, true], 'night'],
    [[null, false], 'day'],
    [['dark', false], 'day'],
    [['', true], 'night'],
    [['NIGHT', false], 'day'],
  ];
  for (const [[stored, dark], want] of table) {
    assert.equal(resolveLook(stored, dark), want, `resolveLook(${JSON.stringify(stored)}, ${dark})`);
  }
});

test('The rule is pure: the same input gives the same answer, and undefined is no choice', () => {
  assert.equal(resolveLook(undefined, true), 'night');
  assert.equal(resolveLook(undefined, false), 'day');
  assert.equal(resolveLook(' night', false), 'day');
  assert.equal(resolveLook('theme', true), 'night');
  for (let i = 0; i < 3; i++) assert.equal(resolveLook('night', false), 'night');
});

test('looks.ts: the two looks and their grounds', () => {
  assert.deepEqual([...LOOKS], ['day', 'night']);
  assert.deepEqual(GROUND.day, [238, 234, 227]);
  assert.deepEqual(GROUND.night, [29, 27, 25]);
  assert.equal(groundHex('day'), HEX.day);
  assert.equal(groundHex('night'), HEX.night);
});

test('The boot function: stored night on a light device, nothing stored on a dark one, a throwing store, no matchMedia', () => {
  const cases = [
    [{ stored: 'night', dark: false }, 'night'],
    [{ stored: null, dark: true }, 'night'],
    [{ throws: true, dark: false }, 'day'],
    [{ noMatchMedia: true }, 'day'],
  ];
  for (const [opts, want] of cases) {
    const f = fake(opts);
    assert.doesNotThrow(() => boot(f.window, f.document), JSON.stringify(opts));
    assert.deepEqual(result(f), { look: want, metas: [HEX[want], HEX[want]] }, JSON.stringify(opts));
    assert.deepEqual(f.writes, [], 'boot never stores');
  }
});

test('The boot function: a throwing store on a dark device follows the device; no matchMedia keeps a stored choice', () => {
  let f = fake({ throws: true, dark: true });
  boot(f.window, f.document);
  assert.equal(f.attrs['data-look'], 'night');
  f = fake({ stored: 'night', noMatchMedia: true });
  boot(f.window, f.document);
  assert.equal(f.attrs['data-look'], 'night');
  // a matchMedia that throws (an old engine) is the same as none
  f = fake({ stored: null });
  f.window.matchMedia = () => { throw new Error('nope'); };
  assert.doesNotThrow(() => boot(f.window, f.document));
  assert.equal(f.attrs['data-look'], 'day');
  // a browser with no localStorage at all (the property itself missing)
  f = fake({ dark: true });
  delete f.window.localStorage;
  assert.doesNotThrow(() => boot(f.window, f.document));
  assert.equal(f.attrs['data-look'], 'night');
});

/** Every stored value the rule may meet, times both devices, times the two failures. */
const TABLE = [];
for (const stored of ['day', 'night', null, '', 'dark', 'light', 'NIGHT', 'Day', 'auto'])
  for (const dark of [false, true])
    for (const failure of [null, 'throws', 'noMatchMedia'])
      TABLE.push({ stored, dark, failure });

test('boot and resolveLook agree over the whole table', () => {
  for (const { stored, dark, failure } of TABLE) {
    const f = fake({ stored, dark, throws: failure === 'throws', noMatchMedia: failure === 'noMatchMedia' });
    boot(f.window, f.document);
    const want = resolveLook(failure === 'throws' ? null : stored, failure === 'noMatchMedia' ? false : dark);
    assert.equal(f.attrs['data-look'], want, JSON.stringify({ stored, dark, failure }));
    assert.deepEqual(f.metas.map((m) => m.content), [groundHex(want), groundHex(want)]);
  }
});

test('boot.toString() is under 1024 bytes and names no outer variable', () => {
  const src = boot.toString();
  assert.ok(Buffer.byteLength(src, 'utf8') < 1024, `boot is ${Buffer.byteLength(src, 'utf8')} bytes`);
  assert.match(src, /^function boot\s*\(/, 'a plain named function, as the layout inlines it');
  // Run the text alone in an empty realm that holds only a fake window and document: any name
  // boot took from its module (an import, a constant) would throw a ReferenceError here.
  for (const { stored, dark, failure } of TABLE) {
    const f = fake({ stored, dark, throws: failure === 'throws', noMatchMedia: failure === 'noMatchMedia' });
    const realm = vm.createContext({ window: f.window, document: f.document });
    assert.doesNotThrow(() => vm.runInContext(`(${src})()`, realm), JSON.stringify({ stored, dark, failure }));
    const g = fake({ stored, dark, throws: failure === 'throws', noMatchMedia: failure === 'noMatchMedia' });
    boot(g.window, g.document);
    assert.deepEqual(result(f), result(g));
  }
  // and it reaches the store and the device only through window, never as bare globals
  assert.doesNotMatch(src.replace(/\.localStorage|\.matchMedia/g, ''), /\blocalStorage\b|\bmatchMedia\b/);
});
