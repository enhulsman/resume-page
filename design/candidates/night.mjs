// The night sketches' HTML rewrite (pictures only). NIGHT=a|b|c picks the value set in night.css.
// On dark glass (a, c) the hero's four lights get a night tune of their own: the day's tunes were
// made for pale cards (a pale halo, a pale ground under the sun), and wash a dark card out.
const N = process.env.NIGHT;
const STONE = [226, 221, 213];
const dark = { a: { g: [44, 40, 36], k: 1.2 }, c: { g: [27, 27, 31], k: 0.6 } }[N];
const generic = (rgb) => rgb.map((v, i) => Math.max(0, Math.round(dark.g[i] + (v - STONE[i]) * dark.k)));
// keyed by the card's day base
const NIGHT = {
  '230,220,208': { base: { a: [38, 28, 23], c: [27, 24, 24] }, wash: { color: [150, 62, 26], opacity: 0.22 },
    tune: (t) => { t[0].set = { ...t[0].set, color: [222, 104, 44], opacity: 0.5 }; return t; } },
  '223,220,216': { base: { a: [26, 30, 40], c: [23, 25, 31] }, wash: { color: [44, 70, 130], opacity: 0.22 }, tune: (t) => t },
  '231,216,207': { base: { a: [38, 26, 30], c: [27, 23, 26] }, wash: { color: [130, 60, 62], opacity: 0.18 },
    tune: (t) => { t[1].set = { ...t[1].set, color: [104, 74, 120], color2: [46, 32, 52] }; return t; } },
  '224,222,210': { base: { a: [28, 34, 25], c: [23, 26, 23] }, wash: { color: [66, 100, 42], opacity: 0.2 },
    tune: (t) => { t[0].set = { ...t[0].set, color: [112, 150, 70], opacity: 0.45 }; return t; } },
};
const dec = (s) => s.replace(/&quot;/g, '"').replace(/&#34;/g, '"');
const enc = (o) => JSON.stringify(o).replace(/"/g, '&quot;');
const PLACE = process.env.PLACE;
const tg = (cls) => `<span class="tg ${cls}" aria-hidden="true"><img src="/__mock/sprite-${N || 'day'}.png" alt=""></span>`;
function place(body) {
  if (PLACE === 'bar') body = body.replace('<a class="bar-cta"', `${tg('tg-bar')}<a class="bar-cta"`).replace(/(<nav id="bar-nav"[^>]*>[\s\S]*?)(<\/nav>)/, `$1<span class="tg-row">${tg('tg-half')}</span>$2`);
  if (PLACE === 'foot' || PLACE === 'hero') body = body.replace(/<footer class="foot">([\s\S]*?)<\/footer>/, (m, inner) => PLACE === 'hero' && /class="hero-intro"/.test(body) ? m : `<footer class="foot tg-foot">${inner}${tg('')}</footer>`);
  if (PLACE === 'hero') body = body.replace(/(<p class="hero-intro"[^>]*>[\s\S]*?<\/p>)/, `$1${tg('tg-hero')}`);
  return body;
}
export async function after(page) {
  if (PLACE === 'bar' && page.viewportSize().width <= 860 && process.env.MENU) { await page.click('.menu-btn'); await page.waitForTimeout(500); }
}
export function html(body) {
  body = place(body);
  if (process.env.FOOT) body = body.replace('<html', `<html data-foot="${process.env.FOOT}"`);
  if (!N) return body;
  body = body.replace('<html', `<html data-night="${N}" data-glass-night="${dark ? 'dark' : 'day'}"`);
  body = body.replace(/data-spill="([\d ]+)"/g, (_, c) => `data-spill="${c}" style="--spill-c: ${c}"`);
  if (!dark) return body;
  // contrast check (16 Dec): 'opaque' = night glass body at 80 %; 'deep' = the window glows' pale colours deepened
  if (process.env.GLASSFIX === 'opaque') body = body.replace('</head>', '<style>html[data-night]{--n-glass-a:0.8 !important}</style></head>');
  if (process.env.GLASSFIX === 'deep') body = body.replace(/255 196 96/g, '226 104 36').replace(/240 160 118/g, '196 78 46').replace(/242 168 112/g, '206 92 44');
  body = body.replace(/<(?:a|span)\b[^>]*data-glass="ribbed"[^>]*>/g, (tag) => {
    const day = /data-base="\[([\d,]+)\]"/.exec(tag)?.[1];
    if (!day) return tag;
    const n = NIGHT[day];
    const base = n ? n.base[N] : generic(day.split(',').map(Number));
    tag = tag.replace(/data-base="[^"]*"/, `data-base="[${base.join(',')}]"`).replace(/--base:\s*rgb\([\d ]+\)/, `--base: rgb(${base.join(' ')})`);
    tag = tag.replace(/data-wash="([^"]*)"/, (_, w) => { const o = JSON.parse(dec(w)); return `data-wash="${enc(n ? n.wash : { ...o, opacity: o.opacity * 0.5 })}"`; });
    if (n) tag = tag.replace(/data-tune="([^"]*)"/, (_, t) => `data-tune="${enc(n.tune(JSON.parse(dec(t))))}"`);
    if (N === 'c') tag = tag.replace(/data-distance="([\d.]+)"/, (_, d) => `data-distance="${(+d * 1.6).toFixed(2)}"`);
    return tag;
  });
  // the page's other --base (the project card's own ground)
  body = body.replace(/(<a class="pc"[^>]*?)--base:\s*rgb\((\d+) (\d+) (\d+)\)/g, (_, pre, r, g, b) => `${pre}--base: rgb(${generic([+r, +g, +b]).join(' ')})`);
  return body;
}
