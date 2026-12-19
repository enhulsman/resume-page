// The look in a browser test (openspec day-night): a test sets the look through these two, never by
// writing `data-look` itself.
//
//   const context = await pw.newContext({ viewport });
//   await withLook(context, 'night');   // stored before the page's first load: the boot script reads it
//   const page = await context.newPage(); await page.goto(url);
//   ...measure by day or night...
//   await turn(page, 'day');            // switched in the open page through window.__look.set

const LOOKS = ['day', 'night'];
const check = (look) => {
  if (!LOOKS.includes(look)) throw new TypeError(`look must be 'day' or 'night', got ${JSON.stringify(look)}`);
};

/**
 * Store `look` as the visitor's choice (`localStorage.look`) before any script of the context's pages
 * runs. It is written once per tab, before that tab's first page on the origin loads: a reload or a
 * later navigation in the same tab keeps whatever the page stored since (a flip, a removal). Every
 * new page of the context starts from `look` again.
 */
export async function withLook(context, look) {
  check(look);
  await context.addInitScript((l) => {
    try {
      if (sessionStorage.getItem('__withLook') === '1') return;
      sessionStorage.setItem('__withLook', '1');
      localStorage.setItem('look', l);
    } catch { /* a test that makes storage throw stores nothing */ }
  }, look);
}

/**
 * Switch the open page to `look` through `window.__look.set` (applied without storing, source `test`),
 * then wait until the root carries it and two frames have been painted, so canvases that redraw on
 * `lookchange` show the new look.
 */
export async function turn(page, look) {
  check(look);
  await page.waitForFunction(() => typeof window.__look?.set === 'function');
  await page.evaluate((l) => window.__look.set(l), look);
  await page.waitForFunction((l) => document.documentElement.dataset.look === l, look);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
