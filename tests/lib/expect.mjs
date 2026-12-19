// The study's tests (studies/02-toggle, written for vitest) run here under node:test, their bodies
// unchanged (openspec day-night, design decision 7): their one line `import { describe, it, expect }
// from 'vitest'` becomes `... from './lib/expect.mjs'`. This module gives them node:test's
// `describe` and `it`, and an `expect` with only the fourteen matchers they use, on node:assert:
// toBe, toEqual, toBeCloseTo, toBeLessThan, toBeGreaterThan, toBeLessThanOrEqual,
// toBeGreaterThanOrEqual, toContain, toHaveLength, toMatchObject, toBeDefined, and `not` for toBe,
// toEqual and toBeCloseTo. Each follows vitest's meaning; anything else is not there and throws.
//
// Two of the files also load a module inside a test body (`await import('../src/page.js')` in
// page.test.js, `await import('../src/rimfield.js')` and `'../src/transition.js'` in
// rimfield.test.js). That is body text, so it stays; a resolve hook sends `../src/<file>`, asked
// for by tests/toggle-*.test.mjs and by nothing else, to the vendored src/scripts/day-night/toggle/<file>.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { inspect } from 'node:util';

export { describe, it } from 'node:test';

const CARRIED = /\/tests\/toggle-[a-z]+\.test\.mjs$/;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('../src/') && !specifier.startsWith('../src/scripts/') && CARRIED.test(context.parentURL ?? '')) {
      return next('../src/scripts/day-night/toggle/' + specifier.slice('../src/'.length), context);
    }
    return next(specifier, context);
  },
});

const show = (v) => inspect(v, { depth: 6, breakLength: 120 });
const tag = (v) => Object.prototype.toString.call(v);

/** Own enumerable keys (and symbols) whose value is not undefined, as vitest's equality counts them. */
const definedKeys = (o) => [...Object.keys(o), ...Object.getOwnPropertySymbols(o).filter((s) => Object.prototype.propertyIsEnumerable.call(o, s))].filter((k) => o[k] !== undefined);

/** vitest's `equals` for toEqual: Object.is on primitives, the same kind of object, keys holding undefined ignored. */
function equals(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const kind = tag(a);
  if (kind !== tag(b)) return false;
  if (kind === '[object Number]' || kind === '[object String]' || kind === '[object Boolean]') return Object.is(a.valueOf(), b.valueOf());
  if (kind === '[object Date]') return Object.is(+a, +b);
  if (kind === '[object RegExp]') return a.source === b.source && a.flags === b.flags;
  if (a instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && equals(v, b.get(k)));
  if (a instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v) || [...b].some((w) => equals(v, w)));
  if (Array.isArray(a) || ArrayBuffer.isView(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!equals(a[i], b[i])) return false;
  }
  const ka = definedKeys(a), kb = definedKeys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && equals(a[k], b[k]));
}

/** vitest's toMatchObject: every key of the expected object present and matching, deep; arrays whole. */
function matches(received, expected) {
  if (Array.isArray(expected)) return Array.isArray(received) && received.length === expected.length && expected.every((e, i) => matches(received[i], e));
  if (expected !== null && typeof expected === 'object' && tag(expected) === '[object Object]') {
    if (received === null || typeof received !== 'object') return false;
    return definedKeysAll(expected).every((k) => k in received && matches(received[k], expected[k]));
  }
  return equals(received, expected);
}
const definedKeysAll = (o) => [...Object.keys(o), ...Object.getOwnPropertySymbols(o)];

function numbers(name, ...values) {
  for (const v of values) if (typeof v !== 'number' && typeof v !== 'bigint') throw new TypeError(`${name}: ${show(v)} is not a number`);
}

function check(pass, message, received, expected, operator, label) {
  if (pass) return;
  throw new assert.AssertionError({ message: label ? `${label}: ${message}` : message, actual: received, expected, operator });
}

/** vitest's toBeCloseTo: |expected - received| < 10^-digits / 2; equal infinities pass. */
function close(received, expected, digits) {
  numbers('toBeCloseTo', received, expected);
  if (received === Infinity && expected === Infinity) return true;
  if (received === -Infinity && expected === -Infinity) return true;
  return Math.abs(expected - received) < 10 ** -digits / 2;
}

export function expect(received, label) {
  const ok = (pass, message, expected, operator) => check(pass, message, received, expected, operator, label);
  return {
    toBe: (expected) => ok(Object.is(received, expected), `expected ${show(received)} to be ${show(expected)} (Object.is)`, expected, 'toBe'),
    toEqual: (expected) => ok(equals(received, expected), `expected ${show(received)} to equal ${show(expected)}`, expected, 'toEqual'),
    toBeCloseTo: (expected, digits = 2) => ok(close(received, expected, digits), `expected ${show(received)} to be close to ${show(expected)} (${digits} digits: difference < ${10 ** -digits / 2})`, expected, 'toBeCloseTo'),
    toBeLessThan: (n) => { numbers('toBeLessThan', received, n); ok(received < n, `expected ${show(received)} < ${show(n)}`, n, '<'); },
    toBeGreaterThan: (n) => { numbers('toBeGreaterThan', received, n); ok(received > n, `expected ${show(received)} > ${show(n)}`, n, '>'); },
    toBeLessThanOrEqual: (n) => { numbers('toBeLessThanOrEqual', received, n); ok(received <= n, `expected ${show(received)} <= ${show(n)}`, n, '<='); },
    toBeGreaterThanOrEqual: (n) => { numbers('toBeGreaterThanOrEqual', received, n); ok(received >= n, `expected ${show(received)} >= ${show(n)}`, n, '>='); },
    toContain: (item) => {
      const pass = typeof received === 'string' ? typeof item === 'string' && received.includes(item) : received != null && Array.from(received).includes(item);
      ok(pass, `expected ${show(received)} to contain ${show(item)}`, item, 'toContain');
    },
    toHaveLength: (n) => ok(received != null && received.length === n, `expected length ${n}, got ${received == null ? show(received) : received.length}`, n, 'toHaveLength'),
    toMatchObject: (expected) => ok(received !== null && typeof received === 'object' && matches(received, expected), `expected ${show(received)} to match ${show(expected)}`, expected, 'toMatchObject'),
    toBeDefined: () => ok(received !== undefined, 'expected a defined value, got undefined', undefined, 'toBeDefined'),
    not: {
      toBe: (expected) => ok(!Object.is(received, expected), `expected ${show(received)} not to be ${show(expected)} (Object.is)`, expected, 'not.toBe'),
      toEqual: (expected) => ok(!equals(received, expected), `expected ${show(received)} not to equal ${show(expected)}`, expected, 'not.toEqual'),
      toBeCloseTo: (expected, digits = 2) => ok(!close(received, expected, digits), `expected ${show(received)} not to be close to ${show(expected)} (${digits} digits)`, expected, 'not.toBeCloseTo'),
    },
  };
}
