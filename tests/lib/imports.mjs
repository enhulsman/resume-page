// A module's text without its import statements (openspec day-night, "The study's tests come along"):
// the manifest holds each carried-over test file's SHA-256 of this text, so only import lines may
// change when a study test comes over (tests/toggle-*.test.mjs).
//
// An import statement here is a static one that starts its line: `import x from '...'`,
// `import { a,\n  b } from '...'` (over several lines), `import * as m from '...'`, `import '...'`,
// each optionally with `with { ... }` (or `assert { ... }`) and a semicolon. One in the middle of a file
// counts the same as one at the top. Dynamic `import(...)` and `import.meta` are not statements and
// stay. The statement goes with the rest of its last line, so adding, removing or splitting import
// lines leaves the remaining text identical.

const IMPORT = new RegExp(
  String.raw`^[ \t]*import(?=[\s{*'"])` + // the keyword at the start of a line
  String.raw`(?:[\s\w$,{}*]*?\bfrom)?` + // the bindings and "from", when there are any (no quotes, no code)
  String.raw`\s*(['"])[^'"\r\n]+\1` + // the module specifier
  String.raw`(?:\s*(?:with|assert)\s*\{[^}]*\})?` + // an import attribute
  String.raw`[ \t]*;?[ \t]*(?:\r?\n|$)`, // the semicolon and the line's end
  'gm',
);

/** Every static import statement in `text`, as written. */
export function importStatements(text) {
  return [...String(text).matchAll(IMPORT)].map((m) => m[0].replace(/\r?\n$/, ''));
}

/** `text` with every static import statement removed, each with the line break that ends it. */
export function stripImports(text) {
  return String(text).replace(IMPORT, '');
}
