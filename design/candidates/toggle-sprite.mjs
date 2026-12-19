// Captures the [02] toggle at rest, day and night, from its own dev server (port 5191), for the
// placement mocks. Pictures only.
import { chromium } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: 2 })).newPage();
await page.goto('http://127.0.0.1:5191/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__study);
await page.waitForTimeout(1500);
for (const th of ['day', 'night']) {
  await page.evaluate((t) => { window.__study.manual(); window.__study.rest(t); }, th);
  await page.waitForTimeout(600);
  await page.locator('#stage').screenshot({ path: `${out}/toggle-${th}-stage.png` });
  console.log(th, await page.evaluate(() => { const s = document.getElementById('stage'), t = document.getElementById('track').getBoundingClientRect(), r = s.getBoundingClientRect(); return JSON.stringify({ stage: [r.width, r.height], track: [t.left - r.left, t.top - r.top, t.width, t.height], page: getComputedStyle(s).getPropertyValue('--page') }); }));
}
await browser.close();
