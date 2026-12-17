import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as runtime from '../src/scripts/day-night/look.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const css = read('../src/styles/stone.css');

test('The page fade leaves the toggle live', () => {
  assert.match(css, /html\.look-sliding\s+\[data-day-night\]\s*\{\s*view-transition-name:\s*day-night\s*;?\s*\}/);
  assert.match(css, /::view-transition-old\(day-night\)\s*\{\s*display:\s*none\s*;?\s*\}/);
});

test('The timed colour fade and independent pane blend are gone', () => {
  assert.doesNotMatch(css, /look-turning|--look-turn|data-turn-follow|data-turn-from/);
  const removed = ['TURNING', 'FOLLOW', 'FROM', 'droppedFrames', 'tooSlow', 'turnEase', 'reverseDuration',
    'reverseCrossing', 'turnMs', 'turnElapsed', 'startTurn', 'turnFrame', 'endTurn', 'followsInk',
    'markFollowers', 'settleTurn'];
  assert.deepEqual(removed.filter((name) => name in runtime), []);
  assert.doesNotMatch(read('../src/scripts/glass/panes.js'), /from\s+['"][^'"]*\/look\.js['"]/);
});

test('The hold disables transitions on the root, its descendants and their pseudo-elements', () => {
  assert.equal(runtime.HELD, 'look-held');
  assert.match(css, /:where\(html\.look-held,\s*html\.look-held \*\),\s*:where\(html\.look-held \*\)::before,\s*:where\(html\.look-held \*\)::after\s*\{\s*transition-property:\s*none !important/);
});

test('Reduced motion disables transition properties at rest, including on pseudo-elements', () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\*,\s*\*::before,\s*\*::after\s*\{\s*transition-property:\s*none !important/);
});

test('An instant change paints and flushes while transitions are held', (t) => {
  const phases = [];
  const classes = new Set();
  const el = {
    classList: { add: (value) => classes.add(value), remove: (value) => classes.delete(value) },
    setAttribute: (name, value) => phases.push([name, value, classes.has(runtime.HELD)]),
    get offsetWidth() { phases.push(['flush', classes.has(runtime.HELD)]); return 1440; },
  };
  const doc = Object.assign(new EventTarget(), { documentElement: el, querySelectorAll: () => [] });
  doc.addEventListener('lookchange', ({ detail }) => phases.push(['event', detail, classes.has(runtime.HELD)]));
  const pending = new Map();
  let next = 0;
  const globals = {
    document: doc,
    requestAnimationFrame(fn) { pending.set(++next, fn); return next; },
    cancelAnimationFrame(id) { pending.delete(id); },
  };
  for (const [key, value] of Object.entries(globals)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else delete globalThis[key];
    });
  }
  const advance = () => { for (const [id, fn] of [...pending]) if (pending.delete(id)) fn(); };
  runtime.setLook('night', { source: 'switch' });
  assert.equal(classes.has(runtime.HELD), true);
  advance();
  assert.equal(classes.has(runtime.HELD), true);
  advance();
  assert.equal(classes.has(runtime.HELD), false);
  assert.deepEqual(phases, [['data-look', 'night', true], ['event', { look: 'night', source: 'switch' }, true], ['flush', true]]);
});

test('A press on the root at the knob\'s place is the knob\'s, and a still flip reports where the knob stands', () => {
  const toggle = read('../src/scripts/day-night/toggle/toggle.js');
  assert.match(toggle, /on\(document\.documentElement, 'pointerdown', onRootDown\)/);
  const flip = toggle.slice(toggle.indexOf('function flip()'), toggle.indexOf('// ---- controls ----'));
  assert.ok(flip.indexOf('reportSlide()') > flip.indexOf('callbacks.onTurn(to)'), 'the page hears the knob\'s place after the turn');
});
