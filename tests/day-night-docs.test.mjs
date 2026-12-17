import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseColor } from './lib/contrast.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readme = read('README.md');
const brief = read('design-brief.md');
const tokensText = read('design-tokens.json');
const tokens = JSON.parse(tokensText);
const stone = read('src/styles/stone.css').replace(/\/\*[\s\S]*?\*\//g, '');
const { scripts } = JSON.parse(read('package.json'));

function readmeSection(title) {
  const sections = readme.split(/^## /m);
  const section = sections.find((part) => part.startsWith(`${title}\n`));
  assert.ok(section, `README has a ${title} section`);
  return section.slice(title.length + 1);
}

function stylesheetColors(selector) {
  const block = stone.split(`${selector} {`)[1]?.split('}')[0];
  assert.ok(block, `stone.css has a ${selector} block`);
  const declarations = [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)];
  const colors = declarations
    .map(([, name, value]) => [name, value.trim()])
    .filter(([, value]) => parseColor(value));
  assert.ok(colors.length, `${selector} declares colour tokens`);
  return Object.fromEntries(colors);
}

test('Both credits, word for word: the approved README entry is one Features list item', () => {
  const approved = '**Day and night**: a pixel toggle in the footer switches the whole site. Toggle design by [@kaolti](https://www.threads.com/@kaolti/post/Dfc8MwfgnRD); rebuilt from scratch here.';
  const items = [...readmeSection('Features').matchAll(/^[*+-] (.+)$/gm)].map(([, item]) => item);
  assert.ok(items.includes(approved), 'Features includes the approved credit verbatim');
});

test('Tokens match the stylesheet: the token file uses schema version 2', () => {
  assert.equal(tokens.meta.schemaVersion, '2');
});

for (const [look, selector] of [['day', ':root'], ['night', ':root[data-look="night"]']]) {
  test(`Tokens match the stylesheet: every ${look} colour has its exact stylesheet value`, () => {
    assert.deepEqual(tokens.colors[look], stylesheetColors(selector));
  });
}

test('Tokens match the stylesheet: the retired palette is absent', () => {
  assert.doesNotMatch(tokensText, /#(?:141018|1e1b28|d4a030|2dd4a8)/i);
});

test('The brief and the README: the brief ends with the Evidence manifest', () => {
  const headings = [...brief.matchAll(/^#{1,6} (.+)$/gm)];
  const last = headings.at(-1);
  assert.equal(last?.[1], 'Evidence manifest');
  const manifest = brief.slice(last.index + last[0].length);
  for (const picture of [
    '01-night-first-screens.png', '02-night-a-pages.png', '03-night-phones.png',
    '04-placement-desktop.png', '05-placement-phone.png', '07-footer-phone.png',
  ]) {
    assert.ok(manifest.includes(picture), `the manifest names ${picture}`);
  }
  assert.match(manifest, /\bB\b[^\n]*Lit windows/);
  assert.match(manifest, /\bC\b[^\n]*Far lights/);
});

test('The brief and the README: the brief leaves out the retired design', () => {
  assert.doesNotMatch(brief, /\b(?:Neon Dashboard|gold|purple)\b/i);
});

test('The brief and the README: the Stack styling row names the two looks and their stylesheets', () => {
  const row = readmeSection('Stack').match(/^\| Styling \|.+$/m)?.[0];
  assert.ok(row, 'the Stack table has a Styling row');
  assert.match(row, /\bday\b/i);
  assert.match(row, /\bnight\b/i);
  for (const filename of ['stone.css', 'overzicht.css', 'day-night.css']) {
    assert.ok(row.includes(`\`src/styles/${filename}\``), `the Styling row names ${filename}`);
  }
});

test('The brief and the README: Tests gives the package commands for both suites', () => {
  const section = readmeSection('Tests');
  const entries = Object.entries(scripts);
  const unit = entries.find(([, command]) => command.startsWith('node --test ') && command.includes('tests/day-night-docs.test.mjs'));
  const browser = entries.find(([, command]) => command.includes('npm run test:e2e:still') && command.includes('npm run test:e2e:live'));
  for (const entry of [unit, browser]) {
    assert.ok(entry, 'package.json defines the suite entry point');
    const [name] = entry;
    const command = name === 'test' ? 'npm test' : `npm run ${name}`;
    assert.ok(section.split('\n').some((line) => line.split(/\s+#/)[0].trimEnd().endsWith(command)),
      `the Tests section gives ${command}`);
  }
});
