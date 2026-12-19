// Mock pictures for the day/night work: loads a page from the dev server, optionally rewrites the
// served HTML and adds a stylesheet (a night candidate), and screenshots it. Nothing here ships.
// usage: node design/candidates/shoot.mjs <out.png> <path> <w> <h> [--css file] [--mod file.mjs] [--full] [--dpr n] [--y px] [--wait ms]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [out, path, w, h, ...rest] = process.argv.slice(2);
const opt = (n) => { const i = rest.indexOf(n); return i < 0 ? null : rest[i + 1]; };
const css = opt('--css') ? readFileSync(opt('--css'), 'utf8') : null;
const mod = opt('--mod') ? (await import(pathToFileURL(resolve(opt('--mod'))).href)) : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(opt('--dpr') ?? 1), reducedMotion: 'reduce', colorScheme: opt('--scheme') ?? 'light' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('pageerror:', e.message));
if (mod?.html || css) {
  await page.route((u) => u.origin === 'http://127.0.0.1:4321' && !/\.[a-z0-9]+$/i.test(u.pathname) && !u.pathname.startsWith('/@') && !u.pathname.startsWith('/src') && !u.pathname.startsWith('/node_modules'), async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    if ((res.headers()['content-type'] ?? '').includes('text/html')) {
      if (mod?.html) body = mod.html(body);
      if (css) body = body.replace('</head>', `<style id="night-mock">${css}</style></head>`);
    }
    await route.fulfill({ response: res, body });
  });
}
await page.route('**/__mock/*', (route) => route.fulfill({ path: new URL('./' + new URL(route.request().url()).pathname.split('/').pop(), import.meta.url).pathname }));
await page.goto(`http://127.0.0.1:4321${path}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(+(opt('--wait') ?? 1200));
if (mod?.after) await mod.after(page);
if (opt('--y')) { await page.evaluate((y) => window.scrollTo(0, y), +opt('--y')); await page.waitForTimeout(500); }
await page.screenshot({ path: out, fullPage: rest.includes('--full') });
await browser.close();
console.log('wrote', out);
