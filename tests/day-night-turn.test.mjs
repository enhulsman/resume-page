// The turn as data (openspec day-night, task 8.1): "One clock" (the toggle's TIMING.theme against
// `--look-turn` in stone.css), the turning rule (design decision 9: wrapped in `:where()` so it
// carries no specificity, the toggle and everything inside it left out, the seven colour properties
// over `--look-turn` with the sine ease, no `opacity`, and only while the root carries the class),
// the hold that keeps every transition off for an instant change (task 8.4), and the count of frames
// a turn dropped ("Too slow to fade": more than two missed slots makes later turns instant).
//
//   node --test tests/day-night-turn.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIMING } from '../src/scripts/day-night/toggle/transition.js';
import { droppedFrames, tooSlow, TURNING, HELD, FOLLOW, FROM } from '../src/scripts/day-night/look.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

// ---- a small CSS reader (as in tests/day-night-tokens.test.mjs): rules with their at-rules ----

function rules(css, at = []) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).replace(/^[;}\s]+/, '').trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    const name = head.match(/^@[\w-]+/)?.[0];
    if (name === '@media' || name === '@supports' || name === '@layer' || name === '@container') out.push(...rules(body, [...at, head.replace(/\s+/g, ' ')]));
    else if (!name) out.push({ selector: head.replace(/\s+/g, ' '), decls: decls(body), at });
    i = j;
  }
  return out;
}
function decls(body) {
  return body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const k = d.indexOf(':');
    return [d.slice(0, k).trim(), d.slice(k + 1).trim().replace(/\s+/g, ' ')];
  });
}
/** Split a selector list (or a pseudo-class's argument list) on its top-level commas. */
function splitList(s) {
  const out = [];
  let cur = '', depth = 0;
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Specificity [ids, classes, types] of one complex selector, Selectors 4: `:where()` counts nothing,
 * `:is()`/`:not()`/`:has()` count their most specific argument, a pseudo-element counts as a type.
 */
function specificity(sel) {
  const s = [0, 0, 0];
  const add = (v) => { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; };
  const max = (list) => list.map(specificity).reduce((a, b) => (cmp(a, b) >= 0 ? a : b), [0, 0, 0]);
  let i = 0;
  while (i < sel.length) {
    const ch = sel[i];
    if (ch === ':' && sel[i + 1] === ':') { // pseudo-element
      i += 2; while (i < sel.length && /[\w-]/.test(sel[i])) i++; add([0, 0, 1]); continue;
    }
    if (ch === ':') {
      let j = i + 1; while (j < sel.length && /[\w-]/.test(sel[j])) j++;
      const name = sel.slice(i + 1, j);
      if (sel[j] === '(') {
        let depth = 1, k = j + 1;
        while (k < sel.length && depth) { if (sel[k] === '(') depth++; else if (sel[k] === ')') depth--; k++; }
        const arg = sel.slice(j + 1, k - 1);
        if (name === 'where') { /* nothing */ } else if (['is', 'not', 'has', 'matches'].includes(name)) add(max(splitList(arg))); else add([0, 1, 0]);
        i = k; continue;
      }
      add([0, 1, 0]); i = j; continue;
    }
    if (ch === '#') { i++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; add([1, 0, 0]); continue; }
    if (ch === '.') { i++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; add([0, 1, 0]); continue; }
    if (ch === '[') { while (i < sel.length && sel[i] !== ']') i++; i++; add([0, 1, 0]); continue; }
    if (/[a-zA-Z]/.test(ch)) { while (i < sel.length && /[\w-]/.test(sel[i])) i++; add([0, 0, 1]); continue; }
    i++; // *, combinators, spaces
  }
  return s;
}
function cmp(a, b) { for (let k = 0; k < 3; k++) if (a[k] !== b[k]) return a[k] - b[k]; return 0; }

const STONE = rules(read('src/styles/stone.css'));
const DAY = STONE.filter((r) => r.selector === ':root' && r.at.length === 0).flatMap((r) => r.decls);
const lookTurn = () => DAY.find(([p]) => p === '--look-turn')?.[1];
const withClass = (cls) => STONE.filter((r) => r.selector.includes(cls));
/** The turning rule of design decision 9: the rule under the turning class that reaches every element. */
const turningRule = () => withClass(TURNING).filter((r) => r.selector.includes('*:not('));
/** The rule for the links that follow their parent's colour (look.js marks them for the turn). */
const followRule = () => withClass(TURNING).filter((r) => r.selector.includes(`[${FOLLOW}~=`));
/** The part of a selector before a trailing ::before / ::after. */
const stem = (sel) => sel.replace(/::(before|after)$/, '');
/** True when the whole selector (bar a trailing pseudo-element) is one :where( ... ). */
function wrapped(sel) {
  const s = stem(sel);
  if (!s.startsWith(':where(')) return false;
  let depth = 0;
  for (let i = 6; i < s.length; i++) {
    if (s[i] === '(') depth++;
    if (s[i] === ')') { depth--; if (depth === 0) return i === s.length - 1; }
  }
  return false;
}
const inside = (sel) => stem(sel).slice(':where('.length, -1);

// ---------------------------------------------------------------------------------------------
// day-night "One clock"

test('One clock: TIMING.theme.start is 76, TIMING.theme.dur is 118, and --look-turn is 118ms, once in the styles', () => {
  assert.equal(TIMING.theme.start, 76);
  assert.equal(TIMING.theme.dur, 118);
  assert.equal(lookTurn(), '118ms');
  assert.equal(lookTurn(), `${TIMING.theme.dur}ms`, 'the site turns over the toggle\'s own duration');
  // the number lives once in CSS: every other sheet reads the token
  const css = ['src/styles/stone.css', 'src/styles/overzicht.css', 'src/styles/day-night.css'].map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal((css.match(/\b118ms\b/g) ?? []).length, 1, '118ms written once');
  assert.equal((css.match(/--look-turn\s*:/g) ?? []).length, 1, '--look-turn defined once');
});

// ---------------------------------------------------------------------------------------------
// The turning rule (design decision 9)

test('The turning rule: one rule, its selectors wrapped in :where(), only under the root\'s turning class', () => {
  assert.equal(TURNING, 'look-turning');
  const found = withClass(TURNING);
  assert.equal(found.length, 5, `five rules name .${TURNING}: the turning rule, the colour-scheme held per look, the followers' two: ${found.map((r) => r.selector).join(' | ')}`);
  assert.equal(turningRule().length, 1);
  const [rule] = turningRule();
  assert.deepEqual(rule.at, [], 'not inside an at-rule (print has no turn anyway: the look never changes there)');
  const list = splitList(rule.selector);
  const stems = list.map(stem);
  assert.deepEqual([...new Set(list.map((s) => s.slice(stem(s).length)))].sort(), ['', '::after', '::before'], 'the elements, their ::before and their ::after');
  for (const s of list) {
    assert.ok(wrapped(s), `${s}: wrapped in :where()`);
    // every element the rule reaches is inside the root while it carries the class
    for (const part of splitList(inside(s))) assert.match(part, new RegExp(`^html\\.${TURNING}\\s`), `${s}: under html.${TURNING} only`);
  }
  assert.equal(new Set(stems).size, 1, 'the same stem for the elements and both pseudo-elements');
});

test('The turning rule carries no specificity: 0 for the elements, and for ::before/::after only the pseudo-element\'s own (0,0,1)', () => {
  const [rule] = turningRule();
  for (const s of splitList(rule.selector)) {
    const want = s === stem(s) ? [0, 0, 0] : [0, 0, 1];
    assert.deepEqual(specificity(s), want, s);
  }
  // the calculator itself, on the shapes that matter here
  assert.deepEqual(specificity('html.look-turning *:not([data-day-night], [data-day-night] *)'), [0, 2, 1]);
  assert.deepEqual(specificity(':where(html.x) *:not([a], [a] *)'), [0, 1, 0], 'design decision 9 as first written: the :not() outside :where() counts');
  assert.deepEqual(specificity('.glass-card'), [0, 1, 0]);
});

test('The toggle is left out of the turning rule: [data-day-night] and everything inside it', () => {
  const [rule] = turningRule();
  for (const s of splitList(rule.selector)) {
    for (const part of splitList(inside(s))) {
      const not = part.match(/:not\((.*)\)$/);
      assert.ok(not, `${part}: ends in :not(...)`);
      assert.deepEqual(splitList(not[1]).sort(), ['[data-day-night]', '[data-day-night] *'].sort(), `${part}: the toggle and what is inside it`);
    }
  }
});

test('The turning rule: color, background-color, border-color, outline-color, box-shadow, fill and stroke over --look-turn, the sine ease, never opacity', () => {
  const [rule] = turningRule();
  assert.deepEqual(rule.decls.map(([p]) => p), ['transition']);
  const [, value] = rule.decls[0];
  const items = splitList(value).map((t) => t.split(' '));
  assert.deepEqual(items.map(([p]) => p), ['color', 'background-color', 'border-color', 'outline-color', 'box-shadow', 'fill', 'stroke']);
  for (const [p, dur, ...ease] of items) {
    assert.equal(dur, 'var(--look-turn)', `${p}: over --look-turn`);
    assert.equal(ease.join(' ').replace(/\s*,\s*/g, ', '), 'cubic-bezier(0.37, 0, 0.63, 1)', `${p}: the sine ease in and out`);
  }
  assert.doesNotMatch(value, /opacity|\ball\b/, 'no opacity, and not every property');
  assert.doesNotMatch(value, /!important/, 'not important: an element with a transition of its own keeps it');
});

test('The links that follow their parent\'s colour: they take it, and only the marked elements and pseudo-elements turn without color; no specificity, never inside the toggle', () => {
  assert.equal(FOLLOW, 'data-turn-follow');
  const found = followRule();
  assert.equal(found.length, 2, 'the follower\'s colour, and the turn without color');
  const own = found.find((r) => r.decls.some(([p]) => p === 'color'));
  const turn = found.find((r) => r.decls.some(([p]) => p === 'transition'));
  assert.ok(own && turn && own !== turn);
  for (const r of found) assert.deepEqual(r.at, []);

  // the follower itself takes its parent's easing colour, also over a declared ink of its own
  assert.deepEqual(splitList(own.selector), [`:where(html.${TURNING} a[${FOLLOW}~="self"]:not([data-day-night] *))`], 'the marked element only: what is inside it keeps its own colour');
  assert.deepEqual(own.decls, [['color', 'inherit !important']]);
  assert.deepEqual(specificity(own.selector), [0, 0, 0]);

  // Every element and pseudo-element needs its own mark; an ancestor's mark is insufficient.
  const list = splitList(turn.selector);
  assert.deepEqual(list, [['self', ''], ['before', '::before'], ['after', '::after']].map(([part, pseudo]) =>
    `:where(html.${TURNING} [${FOLLOW}~="${part}"]:not([data-day-night], [data-day-night] *))${pseudo}`));
  for (const sel of list) {
    assert.ok(wrapped(sel), `${sel}: wrapped in :where()`);
    assert.deepEqual(specificity(sel), sel === stem(sel) ? [0, 0, 0] : [0, 0, 1], sel);
  }
  assert.deepEqual(turn.decls.map(([p]) => p), ['transition']);
  const items = splitList(turn.decls[0][1]).map((t) => t.split(' ')[0]);
  assert.deepEqual(items, ['background-color', 'border-color', 'outline-color', 'box-shadow', 'fill', 'stroke']);
  // the same timing as the turning rule, item for item
  const main = splitList(turningRule()[0].decls[0][1]);
  assert.deepEqual(splitList(turn.decls[0][1]), main.filter((t) => !t.startsWith('color ')));
});

test('A follower takes a changed parent ink, even when its original ink matched', async () => {
  const { followsInk } = await import('../src/scripts/day-night/look.js');
  assert.equal(followsInk('rgb(17, 17, 16)', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)'), true);
  assert.equal(followsInk('rgb(17, 17, 16)', 'rgb(17, 17, 16)', 'rgb(1, 2, 3)'), false);
  assert.equal(followsInk('rgb(1, 2, 3)', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)'), false);
});

test('The colour-scheme waits for the turn: the root keeps the one of the look it turns from, and only while turning', () => {
  assert.equal(FROM, 'data-turn-from');
  const held = withClass(TURNING).filter((r) => r.selector.includes(`[${FROM}=`));
  const want = { day: 'light', night: 'dark' };
  assert.deepEqual(held.map((r) => r.selector).sort(), Object.keys(want).map((l) => `:where(html.${TURNING}[${FROM}="${l}"])`).sort());
  for (const r of held) {
    const look = r.selector.match(/="(\w+)"/)[1];
    assert.deepEqual(r.decls, [['color-scheme', `${want[look]} !important`]], r.selector);
    assert.deepEqual(r.at, []);
    assert.deepEqual(specificity(r.selector), [0, 0, 0]);
  }
  // the look blocks set the scheme the hold keeps: light by day, dark by night
  assert.ok(DAY.some(([p, v]) => p === 'color-scheme' && v === 'light'));
  assert.ok(STONE.some((r) => r.selector === ':root[data-look="night"]' && r.decls.some(([p, v]) => p === 'color-scheme' && v === 'dark')));
});

// ---------------------------------------------------------------------------------------------
// The hold (task 8.4): an instant change starts no transition

test('The hold: transition-property none, important, on the whole page while the root carries the class, and nowhere else', () => {
  assert.equal(HELD, 'look-held');
  const found = withClass(HELD);
  assert.equal(found.length, 1, `one rule names .${HELD}`);
  const [rule] = found;
  assert.deepEqual(rule.at, []);
  for (const s of splitList(rule.selector)) {
    assert.ok(wrapped(s), `${s}: wrapped in :where()`);
    for (const part of splitList(inside(s))) assert.match(part, new RegExp(`^html\\.${HELD}(\\s|$)`), `${s}: under html.${HELD} only`);
  }
  // the root itself, every element, and their pseudo-elements: the site's reduced-motion rule reaches all three
  const list = splitList(rule.selector);
  assert.deepEqual([...new Set(list.map((s) => s.slice(stem(s).length)))].sort(), ['', '::after', '::before']);
  assert.ok(list.some((s) => splitList(inside(s)).includes(`html.${HELD}`)), 'the root itself');
  // overzicht.css sets transition-duration !important under reduced motion; the hold sets only the property list, so the two never compete
  assert.deepEqual(rule.decls, [['transition-property', 'none !important']]);
});

// ---------------------------------------------------------------------------------------------
// "Too slow to fade": the frames a turn dropped

test('droppedFrames: no loss at steady cadence, with a 60 Hz fallback when cadence is unknown', () => {
  assert.equal(droppedFrames([]), 0);
  assert.equal(droppedFrames([16.7, 16.6, 17, 16.7, 16.7, 16.7, 16.7]), 0, 'a 60 Hz turn');
  assert.equal(droppedFrames([8.3, 8.4, 8.3]), 0, '120 Hz');
  assert.equal(droppedFrames([33.4, 34]), 0, 'two frames apart, still within 34 ms');
  assert.equal(droppedFrames([34.1]), 1, 'just over 34 ms: one');
  assert.equal(droppedFrames([50]), 2);
  assert.equal(droppedFrames([100]), 5);
  assert.equal(droppedFrames([16.7, 40, 16.7, 40]), 2);
  assert.equal(droppedFrames([NaN, -5, Infinity]), 0, 'nonsense counts nothing');
});

test('tooSlow: more than two dropped frames, and no fewer', () => {
  assert.equal(tooSlow([16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7]), false);
  assert.equal(tooSlow([40, 40]), false, 'two dropped');
  assert.equal(tooSlow([40, 40, 40]), true, 'three dropped');
  assert.equal(tooSlow([60]), true, 'one gap that dropped three');
  assert.equal(tooSlow([91, 91]), true, 'software GL mid-switch: about 91 ms a frame');
});

test('A reversal preserves glass weights and uses the CSS reversing shortening factor', async () => {
  const { reverseCrossing, reverseDuration, turnEase } = await import('../src/scripts/day-night/look.js');
  assert.equal(reverseCrossing(0.25), 0.75);
  assert.equal(reverseCrossing(reverseCrossing(0.25)), 0.25);
  assert.equal(reverseDuration(0.25, 1), 0.25);
  assert.equal(reverseDuration(0.5, 0.25), 0.875, 'a reversal of a reversal');
  assert.equal(reverseDuration(1, 0.25), 1);
  assert.equal(turnEase(0), 0);
  assert.equal(turnEase(0.5), 0.5);
  assert.equal(turnEase(1), 1);
  assert.ok(Math.abs(turnEase(0.25) - 0.1443) < 0.002, 'the CSS cubic-bezier at one quarter');
});

async function withTurnPage(run) {
  const root = {
    attrs: new Map([['data-look', 'day']]),
    classes: new Set(),
    getAttribute(name) { return this.attrs.get(name) ?? null; },
    setAttribute(name, value) { this.attrs.set(name, value); },
    removeAttribute(name) { this.attrs.delete(name); },
  };
  root.classList = {
    add: (value) => root.classes.add(value),
    remove: (value) => root.classes.delete(value),
  };
  const link = {
    parentElement: root, style: { getPropertyValue: () => '', getPropertyPriority: () => '', setProperty() {} },
    closest: () => null, matches: () => true, querySelectorAll: () => [],
    setAttribute: root.setAttribute, removeAttribute: root.removeAttribute, attrs: new Map(),
  };
  const motion = Object.assign(new EventTarget(), { matches: false });
  const doc = Object.assign(new EventTarget(), {
    documentElement: root, timeline: { currentTime: 50 }, readyState: 'loading', hidden: false,
    querySelector: () => null,
    querySelectorAll: (selector) => selector === 'a' || selector === `[${FOLLOW}]` ? [link] : [],
  });
  const page = new EventTarget();
  const frames = new Map();
  let id = 0;
  const globals = {
    document: doc, window: page,
    matchMedia: (query) => query.includes('reduced-motion') ? motion : new EventTarget(),
    getComputedStyle: () => ({ color: 'rgb(17, 17, 16)', content: 'none', getPropertyValue: () => '118ms' }),
    requestAnimationFrame: (fn) => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: (key) => frames.delete(key),
    addEventListener: page.addEventListener.bind(page),
  };
  const saved = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const advance = (at) => {
    doc.timeline.currentTime = at;
    for (const [id, fn] of [...frames]) if (frames.delete(id)) fn(at);
  };
  try {
    const { setLook, turnElapsed } = await import('../src/scripts/day-night/look.js?turn-page=' + turnPageId++);
    await run({ root, link, motion, setLook, turnElapsed, doc, page, advance });
  } finally {
    for (const [key, value] of saved) {
      if (value) Object.defineProperty(globalThis, key, value);
      else delete globalThis[key];
    }
  }
}

let turnPageId = 0;

test('Turning on reduced motion settles an unchanged look in the preference change task', async () => {
  await withTurnPage(({ root, link, motion, setLook, doc }) => {
    const settled = [];
    doc.addEventListener('looksettle', () => settled.push(root.getAttribute('data-look')));
    setLook('night', { source: 'switch', turn: true });
    assert.ok(root.classes.has(TURNING));
    assert.ok(link.attrs.has(FOLLOW));
    motion.matches = true;
    motion.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    assert.equal(root.getAttribute('data-look'), 'night');
    assert.equal(root.classes.has(TURNING), false);
    assert.equal(root.attrs.has(FROM), false);
    assert.equal(link.attrs.has(FOLLOW), false);
    assert.deepEqual(settled, ['night']);
  });
});

test('A fading look publishes its application time and duration with the destination', async () => {
  await withTurnPage(({ doc, root, setLook }) => {
    const changes = [];
    doc.addEventListener('lookchange', ({ detail }) => changes.push([root.getAttribute('data-look'), detail]));
    setLook('night', { source: 'switch', turn: true });
    assert.equal(changes[0][0], 'night');
    assert.equal(changes[0][1].start, 50, 'time zero precedes the first animation frame');
    assert.equal(changes[0][1].duration, 118);
  });
});

test('Frame loss is relative to the measured 60, 120 and 30 Hz cadence', () => {
  for (const hz of [60, 120, 30]) {
    const frame = 1000 / hz;
    const steady = [frame, frame + 0.2, frame - 0.2];
    assert.equal(droppedFrames(steady), 0, `${hz} Hz`);
    if (hz === 30) {
      // One early sample and one whole gap establish cadence. The remaining 84 ms
      // ends inside the third gap, after two expected refreshes.
      assert.equal(droppedFrames([frame], 0.5, 118 - frame - 0.5), 2);
      assert.equal(tooSlow([frame], 0.5, 118 - frame - 0.5), false);
      // With the turn starting right at a refresh, a full-turn stall misses all
      // three subsequent 30 Hz refreshes. There is no cadence sample in this turn.
      assert.equal(tooSlow([], 0, 118), true);
    } else {
      assert.equal(droppedFrames([frame, 3 * frame]), 2, `${hz} Hz, two missed slots`);
      assert.equal(droppedFrames([frame, 4 * frame]), 3, `${hz} Hz, three missed slots`);
      assert.equal(tooSlow([frame, 3 * frame]), false);
      assert.equal(tooSlow([frame, 4 * frame]), true);
    }
  }
});

test('One missed refresh in a 30 Hz turn does not disable fading', async () => {
  assert.equal(droppedFrames([66.7], 33.3, 18), 1);
  assert.equal(tooSlow([66.7], 33.3, 18), false);
  assert.equal(droppedFrames([66.7], 20, 31.3), 1, 'the first gap can start part-way through a refresh');
  await withTurnPage(({ doc, root, page, setLook, advance }) => {
    doc.timeline.currentTime = 0;
    setLook('night', { source: 'switch', turn: true });
    for (const at of [0, 33.3, 100, 133.3, 166.7]) advance(at);
    assert.equal(root.classes.has(TURNING), false);
    assert.equal(page.__look.slow, false);
  });
});

test('A reversal gets fresh frame counts and cleanup gaps cannot set the slow flag', async () => {
  await withTurnPage(({ root, page, setLook, advance }) => {
    setLook('night', { source: 'switch', turn: true });
    advance(110); // three missed 60 Hz slots, all from the previous turn
    setLook('day', { source: 'switch', turn: true });
    advance(120);
    advance(135);
    advance(150);
    advance(170); // the shorter reverse has completed
    advance(300); // the cleanup was delayed, outside the active interval
    assert.equal(root.classes.has(TURNING), false);
    assert.equal(page.__look.slow, false);
  });
});

test('Visibility loss and pagehide settle a turn without setting the slow flag', async () => {
  for (const event of ['visibilitychange', 'pagehide']) {
    await withTurnPage(({ root, link, doc, page, setLook, advance }) => {
      let settles = 0;
      doc.addEventListener('looksettle', () => settles++);
      setLook('night', { source: 'switch', turn: true });
      advance(120); // a stall, but a turn interrupted by visibility loss does not qualify
      if (event === 'visibilitychange') doc.hidden = true;
      (event === 'visibilitychange' ? doc : page).dispatchEvent(new Event(event));
      assert.equal(root.getAttribute('data-look'), 'night');
      assert.equal(root.classes.has(TURNING), false);
      assert.equal(root.attrs.has(FROM), false);
      assert.equal(link.attrs.has(FOLLOW), false);
      assert.equal(settles, 1);
      doc.hidden = false;
      advance(1000);
      assert.equal(page.__look.slow, false);
    });
  }
});

test('A pending CSS transition supplies the shared clock, including after reversal', async () => {
  await withTurnPage(({ doc, root, setLook, advance }) => {
    const changes = [];
    const background = (duration) => ({
      transitionProperty: 'background-color',
      currentTime: 0,
      startTime: null,
      playState: 'running',
      effect: { getComputedTiming: () => ({ endTime: duration }) },
    });
    let transition = background(118);
    doc.body = { getAnimations: () => [transition] };
    doc.addEventListener('lookchange', ({ detail }) => changes.push(detail));
    setLook('night', { source: 'switch', turn: true });
    assert.equal(changes[0].start, 50);
    assert.equal(changes[0].animation, transition);
    transition.startTime = 56;
    transition.currentTime = 44;
    advance(100);

    transition = background(38);
    setLook('day', { source: 'switch', turn: true });
    assert.equal(changes[1].start, 100);
    assert.equal(changes[1].duration, 38);
    assert.equal(changes[1].animation, transition);
    assert.equal(root.classes.has(TURNING), true);

    transition.startTime = 108;
    transition.currentTime = 37;
    advance(145);
    assert.equal(root.classes.has(TURNING), true);
    transition.currentTime = 38;
    transition.playState = 'finished';
    advance(179);
    assert.equal(root.classes.has(TURNING), true, 'cleanup margin starts at CSS end, 146 ms');
    advance(180);
    assert.equal(root.classes.has(TURNING), false);
  });
});

test('A cancelled CSS transition keeps its resolved origin for glass and cleanup', async () => {
  await withTurnPage(({ doc, root, advance, setLook, turnElapsed }) => {
    // The animation's CSS start resolves one frame after the look was applied at 50 ms.
    const bg = { transitionProperty: 'background-color', startTime: 66, currentTime: 34,
      playState: 'running', effect: { getComputedTiming: () => ({ endTime: 118 }) } };
    doc.body = { getAnimations: () => [bg] };
    let clock;
    doc.addEventListener('lookchange', ({ detail }) => { clock = detail; });
    setLook('night', { source: 'switch', turn: true });
    advance(100);
    Object.assign(bg, { startTime: null, currentTime: null, playState: 'idle' });
    advance(110);
    assert.equal(turnElapsed(clock, 110), 44);
    advance(202);
    assert.equal(root.classes.has(TURNING), true, 'cleanup still uses 66 ms as time zero');
    advance(218);
    assert.equal(root.classes.has(TURNING), false);
  });
});

test('An instant flip applies the hold before the look changes and resolves the new style before releasing it', async () => {
  await withTurnPage(({ doc, root, motion, setLook, advance }) => {
    const phases = [];
    motion.matches = true;
    const setAttribute = root.setAttribute;
    root.setAttribute = function (name, value) {
      if (name === 'data-look') phases.push(['paint', value, this.classes.has(HELD)]);
      setAttribute.call(this, name, value);
    };
    Object.defineProperty(root, 'offsetWidth', { get() {
      phases.push(['flush', root.getAttribute('data-look'), root.classes.has(HELD)]);
      return 1440;
    } });
    doc.body = { getAnimations: () => { throw new Error('an instant flip has no transition clock'); } };
    doc.addEventListener('lookchange', ({ detail }) => phases.push(['event', detail.turn, root.classes.has(HELD)]));
    setLook('night', { source: 'switch', turn: true });
    assert.ok(root.classes.has(HELD));
    advance(66);
    assert.ok(root.classes.has(HELD), 'the hold covers the first frame');
    advance(83);
    assert.equal(root.classes.has(HELD), false);
    assert.deepEqual(phases, [['paint', 'night', true], ['event', false, true], ['flush', 'night', true]]);
  });
});

test('Reduced motion disables transition properties even at rest, including on pseudo-elements', () => {
  const reduced = STONE.filter(({ at, decls }) =>
    at.includes('@media (prefers-reduced-motion: reduce)') &&
    decls.some(([prop, value]) => prop === 'transition-property' && value === 'none !important'));
  assert.ok(reduced.some(({ selector }) => ['*', '*::before', '*::after'].every((part) => splitList(selector).includes(part))));
});
