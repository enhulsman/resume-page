// Every colour has a night value (openspec day-night, task 4.1): the token blocks of
// src/styles/stone.css read as data. day-night "The blocks agree", "No literal colours outside the
// tokens", "The grounds agree with config", "The palette, as numbers"; glass-material "Night glows,
// in config" and "The dials stay in their bounds". ("The tokens are opaque and defined once" is in
// tests/glass-home.test.mjs, beside the glass inks' other tests.)
//
// The literal scan's failure message is the worklist: every colour still written as a literal
// outside the token blocks, by file, selector and property.
//
//   node --test tests/day-night-tokens.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { GROUND } from '../src/config/looks.ts';
import { windowGlows, glowBackground } from '../src/config/glass.ts';
import { parseColor, contrast, luminance } from './lib/contrast.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const walk = (dir) => (existsSync(new URL(dir, root)) ? readdirSync(new URL(dir, root)).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(new URL(p, root)).isDirectory() ? walk(p) : [p];
}) : []);

// ---- a small CSS reader: every rule with the at-rules it sits in, and its declarations ----

/** Rules of a stylesheet, nested at-rules followed: { selector, decls: [[prop, value]], at: ['@media screen', ...] }. */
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
    else if (!name) out.push({ selector: head.replace(/:global\(([^()]*)\)/g, '$1').replace(/\s+/g, ' '), decls: decls(body), at });
    i = j;
  }
  return out;
}
/** Declarations of a rule body, in order; a semicolon inside url() or quotes does not split. */
function decls(body) {
  const out = [];
  let cur = '', paren = 0, quote = null;
  for (const ch of body) {
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(') paren++;
    if (ch === ')') paren--;
    if (ch === ';' && paren === 0) { push(cur); cur = ''; continue; }
    cur += ch;
  }
  push(cur);
  return out;
  function push(d) {
    const k = d.indexOf(':');
    if (k < 0) return;
    out.push([d.slice(0, k).trim(), d.slice(k + 1).trim().replace(/\s+/g, ' ')]);
  }
}
const styleBlocks = (src) => [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

const STONE = rules(read('src/styles/stone.css'));
const isScreen = (at) => at.some((a) => /^@media screen\b/.test(a));
const isDark = (at) => at.some((a) => /prefers-color-scheme:\s*dark/.test(a));
/** The day block: the top-level `:root` rules of stone.css (outside any at-rule), merged. */
const DAY = STONE.filter((r) => r.selector === ':root' && r.at.length === 0).flatMap((r) => r.decls);
/** The night block: `:root[data-look="night"]` inside `@media screen`. */
const NIGHT_RULES = STONE.filter((r) => r.selector === ':root[data-look="night"]');
const NIGHT = NIGHT_RULES.flatMap((r) => r.decls);
/** Its copy for pages without JavaScript: `:root:not([data-look])` under `prefers-color-scheme: dark`, inside `@media screen`. */
const NOJS_RULES = STONE.filter((r) => r.selector === ':root:not([data-look])');
const NOJS = NOJS_RULES.flatMap((r) => r.decls);
const map = (ds) => Object.fromEntries(ds);
const day = map(DAY), night = map(NIGHT);
const isColour = (v) => !!parseColor(v);
const rgb = (v) => parseColor(v).slice(0, 3);
const alpha = (v) => parseColor(v)[3];

// ---- the blocks agree ----

test('The blocks agree: one day block, one night block inside @media screen and its exact copy for pages without JavaScript', () => {
  assert.ok(DAY.length > 20, `the day block holds the tokens (${DAY.length})`);
  assert.equal(NIGHT_RULES.length, 1, 'one night block');
  assert.ok(NIGHT_RULES.every((r) => isScreen(r.at) && !isDark(r.at)), `the night block inside @media screen (${JSON.stringify(NIGHT_RULES.map((r) => r.at))})`);
  assert.equal(NOJS_RULES.length, 1, 'one copy for pages without JavaScript');
  assert.ok(NOJS_RULES.every((r) => isScreen(r.at) && isDark(r.at)), `the copy under prefers-color-scheme: dark, inside @media screen (${JSON.stringify(NOJS_RULES.map((r) => r.at))})`);
  // every colour of the day has a night value
  const missing = DAY.filter(([p, v]) => isColour(v) && !(p in night)).map(([p]) => p);
  assert.deepEqual(missing, [], 'every colour property of the day block is declared in the night block');
  assert.deepEqual(NOJS, NIGHT, 'the two night blocks have identical declarations');
  // and every night value is a value of the same kind (a colour for a colour)
  for (const [p, v] of NIGHT) if (p in day && isColour(day[p])) assert.ok(isColour(v), `${p}: ${v} is a colour`);
  // color-scheme per look
  assert.equal(day['color-scheme'], 'light');
  assert.equal(night['color-scheme'], 'dark');
});

test('The blocks agree: the day values are today\'s, the night palette is the approved one, and no opaque night value is black or white', () => {
  const want = { '--stone': '#EEEAE3', '--stone-ink': '#111110', '--stone-ink-2': '#2a2826', '--stone-hair': '#D3CCC1', '--ink-2': '#4A453F', '--faint': '#A39B90', '--label': '#5C5650', '--red': '#B8301A', '--glass-ink-quiet': '#5C5650', '--glass-ink-red': '#8F3320' };
  for (const [p, v] of Object.entries(want)) assert.equal(day[p]?.toLowerCase(), v.toLowerCase(), `day ${p}`);
  const palette = { '--stone': '#1D1B19', '--stone-ink': '#EEEAE3', '--stone-ink-2': '#C7C1B7', '--ink-2': '#C7C1B7', '--stone-hair': '#3A3631', '--label': '#A69E93', '--red': '#E4573C', '--name-ink': '#C9C2B6' };
  // a night value moves off the pictures only where a measured contrast requires it, and only as far
  // as it must (day-night "Every text reads at 4.5:1 in both looks"); each move with its measurement
  const moved = {}; // none: /resume's head light was dimmed by night instead (--page-light-near, --page-light-deep)
  for (const [p, v] of Object.entries(palette)) assert.equal(night[p]?.toLowerCase(), (moved[p]?.[0] ?? v).toLowerCase(), `night ${p}${moved[p] ? ` (moved from ${v}: ${moved[p][1]})` : ''}`);
  for (const [p, v] of NIGHT) {
    if (!isColour(v) || alpha(v) < 1) continue;
    assert.notEqual(rgb(v).join(), '0,0,0', `${p} is not pure black`);
    assert.notEqual(rgb(v).join(), '255,255,255', `${p} is not pure white`);
  }
});

test('The blocks agree: the look-switch rules stand in the same three places as the tokens', () => {
  // [data-looks] picks the pane's ground and gradient, .hue-ink its ink, [data-glow] a window's glow
  const want = { '[data-looks]': ['--base', '--fallback'], '.hue-ink': ['color'], '[data-glow]': ['background'] };
  for (const [sel, props] of Object.entries(want)) {
    const dayRule = STONE.find((r) => r.selector === sel && r.at.length === 0);
    const nightRule = STONE.find((r) => r.selector === `:root[data-look="night"] ${sel}` && isScreen(r.at) && !isDark(r.at));
    const nojsRule = STONE.find((r) => r.selector === `:root:not([data-look]) ${sel}` && isScreen(r.at) && isDark(r.at));
    assert.ok(dayRule && nightRule && nojsRule, `${sel}: a day rule, a night rule and its copy (${!!dayRule}, ${!!nightRule}, ${!!nojsRule})`);
    assert.deepEqual(dayRule.decls.map(([p]) => p), props, `${sel} by day`);
    assert.deepEqual(nightRule.decls.map(([p]) => p), props, `${sel} by night`);
    assert.deepEqual(nojsRule.decls, nightRule.decls, `${sel}: the copy equals the night rule`);
    for (const [, v] of dayRule.decls) assert.match(v, /-day\b/, `${sel} by day reads a -day value: ${v}`);
    for (const [, v] of nightRule.decls) assert.match(v, /-night\b/, `${sel} by night reads a -night value: ${v}`);
  }
});

// ---- no literal colours outside the tokens ----

const NAMED = ['white', 'black', 'red', 'green', 'blue', 'gray', 'grey', 'silver', 'yellow', 'orange', 'purple', 'navy', 'teal', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia', 'pink', 'brown', 'gold', 'ivory', 'beige', 'tan', 'crimson', 'coral', 'salmon', 'khaki', 'indigo', 'violet', 'cyan', 'magenta'];
const NAMED_RE = new RegExp(`(?<![-\\w#.])(${NAMED.join('|')})(?![-\\w])`, 'gi');
/** The colour literals in a declaration's value: hex, rgb()/hsl() with numbers (not rgb(var(...))), named colours. */
function literals(value) {
  const v = value.replace(/url\((?:[^()"']|"[^"]*"|'[^']*')*\)/g, 'url()').replace(/var\(--[\w-]+/g, 'var(');
  const out = [];
  for (const m of v.matchAll(/#[0-9a-f]{3,8}\b/gi)) out.push(m[0]);
  for (const m of v.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?!var\()[^()]*\)/gi)) out.push(m[0]);
  for (const m of v.matchAll(NAMED_RE)) out.push(m[0]);
  return out;
}

const SHEETS = walk('src/styles').filter((p) => p.endsWith('.css'));
const BLOCKS = ['src/components', 'src/layouts', 'src/pages'].flatMap(walk).filter((p) => p.endsWith('.astro'));
const SOURCES = [
  ...SHEETS.map((path) => ({ path, rules: rules(read(path)) })),
  ...BLOCKS.map((path) => ({ path, rules: rules(styleBlocks(read(path))) })),
];
const TOKEN_SELECTORS = new Set([':root', ':root[data-look="night"]', ':root:not([data-look])']);
const isTokenBlock = (path, r) => path === 'src/styles/stone.css' && TOKEN_SELECTORS.has(r.selector) && !r.at.some((a) => /print/.test(a));

/**
 * The allow-list: a literal that stays a literal, with its reason. `rule` matches the rule's at-rules
 * and selector, `prop` the property, `value` the literal.
 */
const ALLOW = [
  { path: /./, rule: (r) => r.at.some((a) => /^@media print\b/.test(a)), prop: /./, value: /./, reason: 'the print blocks: paper is white and type black in both looks' },
  { path: /./, rule: () => true, prop: /^(-webkit-)?mask(-image)?$/, value: /^(black|rgb\(0 0 0 \/ [\d.]+\))$/, reason: 'black (and black at an alpha) inside a mask: an alpha channel, not a colour anyone sees' },
  { path: /^src\/styles\/day-night\.css$/, rule: () => true, prop: /./, value: /./, reason: 'the toggle\'s own stylesheet: its well, knob and face keep the study\'s measured inks in both looks' },
  { path: /^src\/styles\/stone\.css$/, rule: (r) => /\.pw-me$/.test(r.selector), prop: /^color$/, value: /^#FFFFFF$/i, reason: 'white text on Signal\'s blue bubble, the same in both looks' },
  { path: /FinanceWindow\.astro$/, rule: (r) => /\.dc-em$/.test(r.selector), prop: /^border-left$/, value: /^rgb\(46 160 96 \/ 0\.85\)$/, reason: 'Discord\'s green bar along the summary, the same in both looks' },
  { path: /HerdrWindow\.astro$/, rule: (r) => /\[data-state="done"\] \.ag-mark$/.test(r.selector), prop: /^background$/, value: /^rgb\(52 96 190\)$/, reason: 'herdr-android\'s blue state dot (done), the same in both looks' },
  { path: /HerdrWindow\.astro$/, rule: (r) => /\[data-state="needs"\] \.ag-mark$/.test(r.selector), prop: /^background$/, value: /^rgb\(190 52 40\)$/, reason: 'herdr-android\'s red state dot (needs you), the same in both looks' },
  { path: /HerdrWindow\.astro$/, rule: (r) => /\[data-state="needs"\] \.ag-row$/.test(r.selector), prop: /^border-left$/, value: /^rgb\(190 52 40 \/ 0\.9\)$/, reason: 'herdr-android\'s red state mark, as the row\'s edge, the same in both looks' },
];
// Noted, not scanned (not a stylesheet): the terminal's "matrix" easter egg draws #0f0 on a canvas
// (src/scripts/interactive-terminal.ts); the bar's hover glows and the page lights take their
// colours from config as rgb(var(--...)) and keep them in both looks.

const found = SOURCES.flatMap(({ path, rules: rs }) => rs.filter((r) => !isTokenBlock(path, r)).flatMap((r) => r.decls.flatMap(([prop, value]) => literals(value).map((lit) => ({ path, selector: r.selector, at: r.at, prop, value, lit })))));

test('No literal colours outside the tokens: every one left is on the allow-list, with its reason', () => {
  assert.ok(SOURCES.length > 15, `${SOURCES.length} stylesheets and style blocks read`);
  const allowed = (f) => ALLOW.some((a) => a.path.test(f.path) && a.rule({ at: f.at, selector: f.selector }) && a.prop.test(f.prop) && a.value.test(f.lit));
  const left = found.filter((f) => !allowed(f)).map((f) => `${f.path} ${f.at.length ? `${f.at.join(' ')} ` : ''}${f.selector} { ${f.prop}: ${f.value} } -> ${f.lit}`);
  assert.deepEqual(left, [], `${left.length} literal colours outside the token blocks:\n${left.join('\n')}`);
  for (const a of ALLOW) assert.ok(a.reason.length > 20, 'every allow-list entry carries its reason');
});

test('No literal colours outside the tokens: the old greys occur nowhere outside the day block', () => {
  const greys = ['#5C5650', '#3a3632', '#4a453f', '#645c53', '#6b645c', '#4A453F'].map((g) => g.toLowerCase());
  const hits = [];
  for (const { path, rules: rs } of SOURCES) {
    for (const r of rs) {
      if (path === 'src/styles/stone.css' && r.selector === ':root' && r.at.length === 0) continue; // the day block
      for (const [prop, value] of r.decls) for (const g of greys) if (value.toLowerCase().includes(g)) hits.push(`${path} ${r.selector} { ${prop}: ${value} }`);
    }
  }
  assert.deepEqual(hits, []);
});

// ---- the grounds agree with config ----

test('The grounds agree with config: GROUND.day and GROUND.night are --stone in the day and the night block', () => {
  assert.deepEqual(GROUND.day, [238, 234, 227]);
  assert.deepEqual(GROUND.night, [29, 27, 25]);
  assert.deepEqual(rgb(day['--stone']), GROUND.day);
  assert.deepEqual(rgb(night['--stone']), GROUND.night);
});

// ---- the palette, as numbers ----

test('The palette, as numbers: every night text ink at 4.5:1 on the night ground, the faint and the glass line at 3:1', () => {
  const ground = rgb(night['--stone']);
  for (const ink of ['--stone-ink', '--stone-ink-2', '--ink-2', '--label', '--red', '--name-ink', '--glass-ink-quiet', '--glass-ink-red', '--glass-ink-text', '--glass-ink-2']) {
    assert.ok(night[ink], `${ink} has a night value`);
    const k = contrast(rgb(night[ink]), ground);
    assert.ok(k >= 4.5, `${ink} ${night[ink]} on ${night['--stone']}: ${k.toFixed(2)}:1`);
  }
  for (const line of ['--faint', '--glass-line']) {
    const k = contrast(rgb(night[line]), ground);
    assert.ok(k >= 3, `${line} ${night[line]}: ${k.toFixed(2)}:1`);
  }
});

// ---- night glows, in config ----

/** HSL hue in degrees (0 for a grey). */
const hue = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const hueGap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };

test('Night glows, in config: every glow has a night colour per light, deeper and of the same hue', () => {
  assert.deepEqual(Object.keys(windowGlows).sort(), ['bible', 'cards', 'dusk', 'finance', 'flame', 'henk', 'herdr', 'moss', 'sandbox']);
  for (const [id, g] of Object.entries(windowGlows)) {
    assert.ok(Array.isArray(g.night), `${id} has a night tune`);
    assert.equal(g.night.length, g.lights.length, `${id}: one night colour per light`);
    g.lights.forEach((l, i) => {
      const n = g.night[i];
      assert.equal(n.length, 3, `${id} light ${i}`);
      for (const c of n) assert.ok(Number.isInteger(c) && c >= 0 && c <= 255, `${id} light ${i}: ${n}`);
      assert.ok(luminance(n) < luminance(l.color), `${id} light ${i}: night ${n} is darker than day ${l.color}`);
      assert.ok(hueGap(n, l.color) <= 6, `${id} light ${i}: hue ${hue(n).toFixed(1)} against ${hue(l.color).toFixed(1)}`);
    });
  }
});

test('Night glows, in config: glowBackground builds the night colours at the day\'s places and opacities; the day as before', () => {
  const grad = (at, c, o) => `radial-gradient(closest-side at ${at[0]}% ${at[1]}%, rgb(${c.join(' ')} / ${o}), rgb(${c.join(' ')} / 0))`;
  for (const [id, g] of Object.entries(windowGlows)) {
    const dayWant = g.lights.map((l) => grad(l.at, l.color, l.opacity)).join(', ');
    assert.equal(glowBackground(g), dayWant, `${id}: the day, unchanged`);
    assert.equal(glowBackground(g, 'day'), dayWant, `${id}: the day, by name`);
    assert.equal(glowBackground(g, 'night'), g.lights.map((l, i) => grad(l.at, g.night[i], l.opacity)).join(', '), `${id}: the night`);
  }
});

// ---- the dials stay in their bounds ----

test('The dials stay in their bounds: the night glass bodies within their ceilings, the quiet inks no lighter than the main glass ink', () => {
  const body = alpha(night['--glass-body']), thin = alpha(night['--glass-body-thin']);
  assert.ok(body >= 0.46 && body <= 0.6, `--glass-body ${body}`);
  assert.ok(thin >= 0.38 && thin <= 0.52, `--glass-body-thin ${thin}`);
  const text = luminance(rgb(night['--glass-ink-text']));
  for (const ink of ['--glass-ink-quiet', '--glass-ink-2', '--glass-ink-red']) {
    assert.ok(luminance(rgb(night[ink])) <= text, `${ink} ${night[ink]} no lighter than --glass-ink-text ${night['--glass-ink-text']}`);
  }
  // the grain: half the approved picture's strength by night, and not turned further
  assert.equal(Number(night['--grain']), 0.08);
  assert.equal(Number(day['--grain']), 0.55);
});

test('One clock: --look-turn is 118ms, once, in the day block', () => {
  assert.equal(day['--look-turn'], '118ms');
});
