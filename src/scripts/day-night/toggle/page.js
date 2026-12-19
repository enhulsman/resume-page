// The page behind the toggle, fitted to the reference (study/fit_page.py writes page.json):
// a linear gradient, a near glow that turns with the light around the knob, and a broad fixed one.
// Units: full-frame video px (CSS px x 2), origin at the stage's top-left.
import P from './page.json' with { type: 'json' };
import { mixRgb } from './color.js';

export const PAGE = P;

export function pageColor(theme, x, y, kx, ky, ang) {
  return pageColorWith(P[theme], theme, x, y, kx, ky, ang);
}
export function pageColorWith(q, theme, x, y, kx, ky, ang) {
  const out = [0, 1, 2].map((c) => q.c0[c] + q.gx[c] * (x - 718) + q.gy[c] * (y - 539));
  let g = q.glows[0];
  const d = ((ang - P.restAngle[theme]) * Math.PI) / 180;
  const dx = x - kx, dy = y - ky;
  const xl = dx * Math.cos(d) - dy * Math.sin(d);
  const yl = dx * Math.sin(d) + dy * Math.cos(d);
  let r2 = ((xl - g.ox) / g.sx) ** 2 + ((yl - g.oy) / g.sy) ** 2;
  let f = Math.exp(-(r2 ** (g.pw / 2)));
  if (g.am > 0) { // round two: falling away from the light's direction (the direction of its offset)
    const rr = Math.hypot(xl, yl), oo = Math.hypot(g.ox, g.oy);
    const c = rr > 0 && oo > 0 ? (xl * g.ox + yl * g.oy) / (rr * oo) : 1;
    f *= ((1 + c) / 2) ** g.am;
  }
  for (let c = 0; c < 3; c++) out[c] += f * g.col[c];
  g = q.glows[1];
  const k0 = P.knobCentre[theme];
  r2 = ((x - k0[0] - g.ox) / g.sx) ** 2 + ((y - k0[1] - g.oy) / g.sy) ** 2;
  f = Math.exp(-(r2 ** (g.pw / 2)));
  for (let c = 0; c < 3; c++) out[c] += f * g.col[c];
  return out;
}

// 0..255 sRGB in and out; OKLab mix with the same mid-way desaturation as the inks.
export function pageMix(a, b, k, desat) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return mixRgb(a.map((v) => v / 255), b.map((v) => v / 255), k, desat).map((v) => v * 255);
}

// Draw the page into a canvas whose pixels each cover `step` video px.
export function drawPage(ctx, W, H, step, s) {
  const img = ctx.createImageData(W, H);
  const px = img.data;
  for (let j = 0; j < H; j++) {
    const y = (j + 0.5) * step;
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) * step;
      const a = pageColor(s.src, x, y, s.kx, s.ky, s.ang);
      const c = s.k > 0 ? pageMix(a, pageColor(s.dst, x, y, s.kx, s.ky, s.ang), s.k, s.desat) : a;
      const o = 4 * (j * W + i);
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// The well's shadow on the page (CSS px; night 0..1): alpha, blur radius (2 sigma) and offset down, fitted per theme
// (thirteenth pass, round two: the night shadow is broad and nearly centred, the day one 9 px down).
export function trackDrop(night) {
  const a = P.day.shadow, b = P.night.shadow, m = (x, y) => x + (y - x) * night;
  return { a: m(a.a, b.a), blur: m(a.sigma, b.sigma), y: m(a.dy, b.dy) / 2 };
}
