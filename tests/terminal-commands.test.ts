// The terminal's `theme` answers and the version `uname -a` gives, without a browser. That `theme`
// really turns the page, stores it and moves the footer's switch: tests/glass-terminal.e2e.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { themeCommand } from '../src/scripts/theme-command.ts';
import { majorMinor } from '../src/lib/version.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('theme says which look is on and names the other one', () => {
  assert.deepEqual(themeCommand([], 'day'), { text: 'The site is in light mode. Try: theme dark' });
  assert.deepEqual(themeCommand([], 'night'), { text: 'The site is in dark mode. Try: theme light' });
});

test('theme dark and theme light switch, also to the look already on', () => {
  for (const look of ['day', 'night'] as const) {
    assert.deepEqual(themeCommand(['dark'], look), { text: 'Dark mode it is.', look: 'night' });
    assert.deepEqual(themeCommand(['light'], look), { text: 'Light mode it is.', look: 'day' });
  }
});

test('theme with anything else answers as plain theme and switches nothing', () => {
  for (const arg of ['toggle', 'night', '--help', '']) assert.deepEqual(themeCommand([arg], 'day'), themeCommand([], 'day'), arg);
});

test('majorMinor: a package.json range as major.minor', () => {
  assert.equal(majorMinor('^7.3.3'), '7.3');
  assert.equal(majorMinor('~10.0.12'), '10.0');
  assert.throws(() => majorMinor('latest'), /latest/);
});

test('no Astro version is typed into the terminal\'s sources', () => {
  for (const f of ['src/scripts/interactive-terminal.ts', 'src/scripts/virtual-fs.ts']) assert.doesNotMatch(read(f), /Astro[ /]\d/, f);
});
