// The light around the knob as a per-pixel field (thirteenth pass: modelled as objects, study/fit_objects.py writes
// rim.json and describes the layers). Lengths are video px (CSS px x 2).
import RIM from './rim.json' with { type: 'json' };
import { mixRgb } from './color.js';

export { RIM };
// Thirteenth pass: objects, in drawing order. Inside the glass: pool, edge (the fitted light in the glass) and slab
// (its lit edge, one-sided). On the floor: glow (from the bar) and ring (the slab's shadow). Then the bar and its core.
export const LAYERS = ['pool', 'edge', 'slab', 'glow', 'ring', 'bar', 'core'];

// Signed distance to a rounded rect and arc length of the nearest outline point
// (s = 0 at the left end of the top edge, clockwise on screen, as roundedRect in rim.js).
export function arcAndDist(X, Y, x, y, w, h, r) {
  const sw = w - 2 * r, sh = h - 2 * r, q = (Math.PI * r) / 2;
  const x0 = x + r, x1 = x + w - r, y0 = y + r, y1 = y + h - r;
  const cx = Math.min(x1, Math.max(x0, X)), cy = Math.min(y1, Math.max(y0, Y));
  const vx = X - cx, vy = Y - cy;
  if (vx === 0 && vy === 0) {
    const dt = Y - y, db = y + h - Y, dl = X - x, dr = x + w - X;
    const m = Math.min(dt, db, dl, dr);
    let s;
    if (m === dt) s = cx - x0;
    else if (m === dr) s = sw + q + (cy - y0);
    else if (m === db) s = sw + q + sh + q + (x1 - cx);
    else s = 2 * sw + 3 * q + sh + (y1 - cy);
    return { d: -m, s };
  }
  if (vx === 0) return vy < 0 ? { d: -vy - r, s: X - x0 } : { d: vy - r, s: sw + 2 * q + sh + (x1 - X) };
  if (vy === 0) return vx > 0 ? { d: vx - r, s: sw + q + (Y - y0) } : { d: -vx - r, s: 2 * sw + 3 * q + sh + (y1 - Y) };
  const d = Math.hypot(vx, vy) - r, a = Math.atan2(vy, vx);
  let s;
  if (vx > 0 && vy < 0) s = sw + r * (a + Math.PI / 2);
  else if (vx > 0) s = sw + q + sh + r * a;
  else if (vy > 0) s = 2 * sw + 2 * q + sh + r * (a - Math.PI / 2);
  else s = 2 * sw + 3 * q + 2 * sh + r * (a + Math.PI);
  return { d, s };
}

// Arc length of the outline point on the ray from the centre through (X, Y): smooth inside the
// glass, where the nearest point creases along the diagonals (study/fit_rim.py ray_s).
export function rayS(X, Y, x, y, w, h, r) {
  const cx = x + w / 2, cy = y + h / 2, hw = w / 2;
  const vx = X - cx, vy = Y - cy;
  const ax = Math.max(Math.abs(vx), 1e-9), ay = Math.max(Math.abs(vy), 1e-9);
  let t = hw / Math.max(ax, ay);
  if (Math.min(t * ax, t * ay) > hw - r) {
    const c0 = hw - r, A = ax * ax + ay * ay, B = -2 * c0 * (ax + ay), C = 2 * c0 * c0 - r * r;
    t = (-B + Math.sqrt(Math.max(B * B - 4 * A * C, 0))) / (2 * A);
  }
  return arcAndDist(cx + Math.sign(vx) * t * ax * 0.9999, cy + Math.sign(vy) * t * ay * 0.9999, x, y, w, h, r).s;
}
const wrap = (v, P) => (((v + P / 2) % P) + P) % P - P / 2;
// Nearest-point u at and outside the outline, ray u deep inside, mixed over d = 0 .. -30 video px.
export function blendU(d, uNear, uRay, P) {
  let w = Math.min(1, Math.max(0, -d / 30));
  w = w * w * (3 - 2 * w);
  return uRay + (1 - w) * wrap(uNear - uRay, P);
}

const PERIM = 2 * (2 * (270 - 2 * 72)) + 2 * Math.PI * 72; // knob outline, video px
// Average of f over the outline: the pool fades to it towards the centre (no pinch there).
export const fbar = (q, P) => Math.min(1, (2 * Math.abs(q.L4) * gamma1(1 + 1 / Math.max(Math.abs(q.p4), 0.2))) / P);
// Gamma on [1, 6] (Lanczos), enough for 1 + 1/p.
function gamma1(z) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}
const f = (u, L, p) => Math.exp(-(Math.abs(u / Math.max(Math.abs(L), 1e-3)) ** Math.max(Math.abs(p), 0.2)));
const gauss = (x, w) => Math.exp(-(x * x) / (2 * Math.max(Math.abs(w), 0.3) ** 2));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Thirteenth pass: an edge antialiased over its measured softness or one device pixel (aa = 2 / dpr video px),
// whichever is wider. x: signed distance into the shape (video px).
export function cover(x, soft, aa) {
  const t = clamp01(x / Math.max(soft, aa) + 0.5);
  return t * t * (3 - 2 * t);
}

// The bar's span along the outline (u, video px from the light's centre, u < 0 the head). Moving, the head leads and
// the tail stretches (as the fourth-pass strip did: peak 0.25 of the half length ahead, tail 0.6 longer).
export function barSpan(q, speedK = 0) {
  const H = (q.bB - q.bA) / 2;
  return [q.bA - 0.25 * H * speedK, q.bB + 0.35 * H * speedK];
}
// Its distance off the outline: bo in the middle, bo + bt at both ends (the ends close in, measured).
export function barOffset(q, u, a, b) {
  const v = Math.max(-1, Math.min(1, (u - (a + b) / 2) / Math.max((b - a) / 2, 1e-6)));
  return q.bo + q.bt * v * v;
}
// End points of the bar (canvas CSS px) on the outline of box (CSS px, radius r) with the light at arc length
// sLight (CSS px): the round caps are drawn about them.
export function barEnds(q, box, r, sLight, speedK = 0) {
  const [uA, uB] = barSpan(q, speedK);
  const h = q.bT > 0 ? q.bT / 2 : 0;
  const x0 = box.x + r, x1 = box.x + box.w - r, y0 = box.y + r, y1 = box.y + box.h - r;
  const P = 2 * (box.w - 2 * r) + 2 * (box.h - 2 * r) + 2 * Math.PI * r;
  const end = (u, a, b) => {
    const p = outlineAt(box, r, sLight + (q.u0 + u) / 2, P);
    const cx = Math.min(x1, Math.max(x0, p.x)), cy = Math.min(y1, Math.max(y0, p.y));
    const n = Math.hypot(p.x - cx, p.y - cy) || 1, off = barOffset(q, u, a, b) / 2;
    return { x: p.x + ((p.x - cx) / n) * off, y: p.y + ((p.y - cy) / n) * off };
  };
  const A = end(uA, uA, uB), B = end(uB, uA, uB);
  const glow = h > 0 ? { uA: uA + h, uB: uB - h, A: end(uA + h, uA + h, uB - h), B: end(uB - h, uA + h, uB - h) } : { uA, uB, A, B };
  return { uA, uB, A, B, glow };
}
// Point at arc length s on the rounded rect (as roundedRect in rim.js, without allocating its segment table).
function outlineAt(b, r, s, P) {
  const sw = b.w - 2 * r, sh = b.h - 2 * r, q = (Math.PI * r) / 2;
  s = ((s % P) + P) % P;
  const arc = (cx, cy, a0, t) => { const a = ((a0 + 90 * t) * Math.PI) / 180; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; };
  if (s <= sw) return { x: b.x + r + s, y: b.y }; s -= sw;
  if (s <= q) return arc(b.x + b.w - r, b.y + r, -90, s / q); s -= q;
  if (s <= sh) return { x: b.x + b.w, y: b.y + r + s }; s -= sh;
  if (s <= q) return arc(b.x + b.w - r, b.y + b.h - r, 0, s / q); s -= q;
  if (s <= sw) return { x: b.x + b.w - r - s, y: b.y + b.h }; s -= sw;
  if (s <= q) return arc(b.x + r, b.y + b.h - r, 90, s / q); s -= q;
  if (s <= sh) return { x: b.x, y: b.y + b.h - r - s }; s -= sh;
  return arc(b.x + r, b.y + r, 180, Math.min(1, s / q));
}
// Round two: the bar thins and fades at its ends over bT video px along the arc (measured on the reference: by day
// about 40, at night about 24) instead of ending in round caps. ts: how far inside the span the point is (video px,
// negative beyond the ends). The taper scales the bar and its core (alpha, and the width from BAR_THIN to 1). The
// glow is measured from the part at least half lit (barEnds .glow: the span shortened by bT / 2 at each end).
export const BAR_THIN = 0.6;
const smooth01 = (t) => { const v = t < 0 ? 0 : t > 1 ? 1 : t; return v * v * (3 - 2 * v); };
export function barTaper(q, ts) {
  if (!(q.bT > 0) || ts === undefined) return 1;
  return smooth01(ts / q.bT);
}
// Round two: a fixed sheen on the glass edge, whatever the light does (the reference's night edge is bright across the
// top and down the upper left, dim down the right). normalAngle: the outline's outward direction at (X, Y) (box CSS
// px, radius r), degrees counter-clockwise from +x with screen up; deep inside (no nearest edge) NaN.
export function normalAngle(X, Y, box, r) {
  const cx = Math.min(box.x + box.w - r, Math.max(box.x + r, X)), cy = Math.min(box.y + box.h - r, Math.max(box.y + r, Y));
  let nx = X - cx, ny = Y - cy;
  if (nx === 0 && ny === 0) {
    // on the straight parts inside the corner box: the nearest side
    const dl = X - box.x, dr = box.x + box.w - X, dt = Y - box.y, db = box.y + box.h - Y, m = Math.min(dl, dr, dt, db);
    if (m === dt) { nx = 0; ny = -1; } else if (m === db) { nx = 0; ny = 1; } else if (m === dl) { nx = -1; ny = 0; } else { nx = 1; ny = 0; }
  }
  const a = (Math.atan2(-ny, nx) * 180) / Math.PI;
  return a < 0 ? a + 360 : a;
}
// The sheen's lobe: 1 at sth, a Gaussian of width sw (degrees) in the wrapped angle; 0 without ss.
export function sheen(q, th) {
  if (!(q.ss > 0) || th === undefined) return 0;
  const dth = ((((th - q.sth) % 360) + 540) % 360) - 180;
  return Math.exp(-(dth * dth) / (2 * Math.max(q.sw, 1) ** 2));
}

// How far inside the bar's span u is (video px; negative beyond an end).
export const spanDepth = (u, ends) => Math.min(u - ends.uA, ends.uB - u);

// Distance (video px) from (X, Y) (canvas CSS px; d and u of that point, video px) to the bar's centre line:
// across it inside the span, to the nearer end point beyond it (round caps).
export function spineDist(X, Y, d, u, q, ends) {
  if (u >= ends.uA && u <= ends.uB) return Math.abs(d - barOffset(q, u, ends.uA, ends.uB));
  return 2 * Math.min(Math.hypot(X - ends.A.x, Y - ends.A.y), Math.hypot(X - ends.B.x, Y - ends.B.y));
}

// Alphas of the layers at (d, u). o.sd: distance to the bar's centre line (video px); o.aa: one device pixel in
// video px; o.speedK (0..1): how fast the light moves; o.flash (0..1): the grey frame, the bar broader; o.rho: the
// pool's light direction towards the centre of the glass.
// o.dT: signed distance to the track's outline (video px, negative inside): beyond the well's wall the glow is light
// grazing over the lip and falls by exp(-dT / gw) more (thirteenth pass; without gw nothing is stopped).
// o.ts: how far inside the bar's span (video px; barTaper): the bar's ends fade; o.sg: distance to the glow's spine
// (barEnds .glow; the bar's own sd when not given) (round two).
export function layerAlphas(q, d, u, o = {}) {
  const sd = o.sd ?? Infinity, aa = o.aa ?? 1, flash = o.flash ?? 0, rho = o.rho ?? 1, perim = o.perim ?? PERIM;
  const sg = o.sg ?? sd, tp = barTaper(q, o.ts), wk = BAR_THIN + (1 - BAR_THIN) * tp;
  const wall = q.gw === undefined || o.dT === undefined || o.dT <= 0 ? 1 : Math.exp(-o.dT / Math.max(q.gw, 0.3));
  const cin = cover(-d, 0, aa), cout = cover(d, 0, aa); // inside the glass / on the floor, cut at the outline
  const din = Math.min(d, 0);
  // the glow, and the lip over it (round two); o.gl0 and o.lip keep the two apart for the near/far split
  o.gl0 = glowAlpha(q, sg, cout * wall);
  o.lip = q.lc > 0 ? lipAlpha(q, o.dT, d, glowAlpha(q, sg, cout)) * tp : 0; // alongside the bar only (its taper)
  return [
    clamp01(q.a4) * (rho * f(u, q.L4, q.p4) + (1 - rho) * fbar(q, perim)) * Math.exp(din / Math.max(Math.abs(q.lam4), 0.3)) * cin, // pool
    clamp01(q.a3) * f(u, q.L3, q.p3) * gauss(d - q.e0, q.we) * cin, // edge: lit band inside the glass
    clamp01(clamp01(q.sa0) + (clamp01(q.sa1) - clamp01(q.sa0)) * f(u, q.sL, q.sp) + (q.ss > 0 ? q.ss * sheen(q, o.th) : 0)) * Math.exp(din / Math.max(Math.abs(q.sl), 0.3)) * cin, // slab edge (+ its fixed sheen, round two)
    1 - (1 - o.gl0) * (1 - o.lip), // glow from the bar, and the lip catching it
    clamp01(q.a5) * gauss(d - q.e5, q.w5) * cout, // ring: the slab's shadow on the floor, all round
    clamp01(q.ab) * tp * cover(q.bw * wk * (1 + 0.8 * flash) - sd, q.bs, aa), // bar
    clamp01(q.ak) * tp * cover(q.kw * wk * (1 + 0.8 * flash) - sd, q.ks, aa), // its core
  ];
}

// Signed distance (CSS px, negative inside) to the rounded rectangle t = { x, y, w, h, r }: the track's outline.
export function trackDist(X, Y, t) {
  const hx = t.w / 2 - t.r, hy = t.h / 2 - t.r;
  const qx = Math.abs(X - (t.x + t.w / 2)) - hx, qy = Math.abs(Y - (t.y + t.h / 2)) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - t.r;
}

// How far (video px) the glow reaches from the bar before it is under a quarter level per term.
export function glowReach(q) {
  const a = clamp01(q.ga), m = clamp01(q.gm);
  const r = (amp, L) => (amp * 1020 > 1 ? Math.max(L, 0.3) * Math.log(amp * 1020) : 0);
  return Math.max(r(a * (1 - m), q.gl1), r(a * m, q.gl2));
}
// How far (video px) outside the outline anything is lit: glow, ring and the bar at its widest (grey-frame flash).
export function windowMargin(q) {
  const a5 = clamp01(q.a5);
  const ring = a5 * 510 > 1 ? q.e5 + Math.max(Math.abs(q.w5), 0.3) * Math.sqrt(2 * Math.log(a5 * 510)) : 0;
  const bar = q.bo + Math.max(q.bt, 0) + 1.8 * Math.max(q.bw, q.kw) + Math.max(q.bs, q.ks);
  return Math.max(ring, bar, q.bo + Math.max(q.bt, 0) + glowReach(q)) + 2;
}

// Round two (performance): the glow's wide soft field goes on its own canvas, FAR.step CSS px per pixel, upscaled by
// the browser; the full-resolution canvas keeps every other layer and the glow within FAR.dn video px of the outline
// (the bar, its gap, the outline's cut and the glow's ridge along the bar stay sharp). The halves blend over FAR.db.
export const FAR = { step: 2, dn: 36, db: 16 };
export const nearWeight = (d) => 1 - smooth01((d - (FAR.dn - FAR.db)) / FAR.db);
// Round two: the track's lip catching the bar's light: a band around the outline (dT = le, width lw, video px) as
// strong as the glow arriving there (g, before the wall) times lc, only near the knob (nearWeight(d): the full-
// resolution canvas holds all of it). 0 without lc or the track. layerAlphas also scales it by the bar's taper at
// that point: the lip catches the bar facing it, so beyond the bar's ends it is dark (the reference's left wall).
export function lipAlpha(q, dT, d, g) {
  if (!(q.lc > 0) || dT === undefined) return 0;
  const w = nearWeight(d);
  return w > 0 ? clamp01(q.lc) * gauss(dT - q.le, q.lw) * g * w : 0;
}
// The glow alpha a split so that near (full resolution, above) over far (below) composites back to a exactly.
export function glowSplit(a, w) {
  const near = a * w, den = 1 - near;
  return { near, far: den > 1e-9 ? Math.min(1, Math.max(0, (a - near) / den)) : 0 };
}
// The near canvas's reach: the bar at its widest, the ring, the near glow.
export function nearMargin(q) {
  const a5 = clamp01(q.a5);
  const ring = a5 * 510 > 1 ? q.e5 + Math.max(Math.abs(q.w5), 0.3) * Math.sqrt(2 * Math.log(a5 * 510)) : 0;
  const bar = q.bo + Math.max(q.bt, 0) + 1.8 * Math.max(q.bw, q.kw) + Math.max(q.bs, q.ks);
  return Math.min(windowMargin(q), Math.max(ring, bar, FAR.dn) + 2);
}

// Round two: the glow's colour at distance sg (video px) from its spine: its own colour, whitened by the grey frame's
// share q.gH within about GLOW_HOT px of the bar (the old strip's white-hot width; far out the glow keeps its colour).
export const GLOW_HOT = 24;
// The glow's alpha: from the bar's half-lit spine, cut at the outline and stopped by the wall (k = cout * wall); at
// the grey frame it rises towards 1 by the whitening share next to the bar (the old white-hot strip, round two).
function glowAlpha(q, sg, k) {
  const g = clamp01(q.ga) * ((1 - clamp01(q.gm)) * Math.exp(-sg / Math.max(q.gl1, 0.3)) + clamp01(q.gm) * Math.exp(-sg / Math.max(q.gl2, 0.3)));
  const h = (q.gH ?? 0) * Math.exp(-sg / GLOW_HOT);
  return (g + (1 - g) * h) * k;
}
export function glowColour(q, sg) {
  const h = (q.gH ?? 0) * Math.exp(-sg / GLOW_HOT);
  return [q.Cgr + (255 - q.Cgr) * h, q.Cgg + (255 - q.Cgg) * h, q.Cgb + (255 - q.Cgb) * h];
}

const COL = { pool: 'C4', edge: 'C3', slab: 'Cs', glow: 'Cg', ring: 'C5', bar: 'Cb', core: 'Ck' };
const rgb = (q, k) => [q[k + 'r'], q[k + 'g'], q[k + 'b']];

const HOT = new Set(['bar', 'core', 'slab', 'pool']);
// Share of the light's colour change for a page share k (fourth pass): the reference light is still blue
// at 113 ms (page 0.23) and white-hot peach at 146 ms (page 0.64); it holds, then turns fast.
export const lightK = (k) => {
  const u = clamp01((k - 0.2) / 0.65);
  return u * u * (3 - 2 * u);
};
// The grey frame (tenth pass, study/flip_glow.py): the flash follows the page colour k, not the light's delayed
// colour, so it is near full 11 ms before the page's half crossing as in the reference; at its peak the hot layers go
// fully white (FLASH_WHITE; ninth pass 0.6 on sin(pi lightK)). Brightest 2 % at the flip 204-214 to 234-241 (ref 239-252).
export const FLASH_WHITE = 1.0;
export const greyFlash = (k) => Math.sin(Math.PI * k);
// Parameters between the two themes (k = 0: src, 1: dst); colours in OKLab with mid-way desaturation.
export function mixParams(src, dst, k, desat, white = 0) {
  const A = RIM[src], B = RIM[dst];
  const q = {};
  for (const n of RIM.names) q[n] = A[n] + (B[n] - A[n]) * k;
  for (const L of LAYERS) {
    const key = COL[L];
    let c = mixRgb(rgb(A, key).map((v) => clamp01(v / 255)), rgb(B, key).map((v) => clamp01(v / 255)), k, desat);
    if (HOT.has(L)) c = c.map((v) => v + (1 - v) * white); // the bar, the glass edge and the glass go white-hot, not the glow (no haze, fourth pass)
    q[key + 'r'] = c[0] * 255; q[key + 'g'] = c[1] * 255; q[key + 'b'] = c[2] * 255;
  }
  q.gH = white; // round two: the glow next to the bar whitens with the grey frame (glowColour)
  return q;
}

// Draw the field into ctx (device px). box: knob in canvas CSS px; r: radius CSS px; sLight: arc
// length (CSS px) of the light's centre on that outline.
// The grey frame's broadening reaches above the knob only (ninth pass, study/haze.py): full over the top
// half of the knob, none over the bottom third, smooth between.
export function flashAt(flash, Y, box) {
  const v = Math.min(1, Math.max(0, (box.y + (2 / 3) * box.h - Y) / (box.h / 3)));
  return flash * v * v * (3 - 2 * v);
}
// Device px that can carry light: the knob plus windowMargin (thirteenth pass: where every layer is under half a
// level, so the field has no visible end), clamped to the canvas (shared with the shader, src/glfield.js).
export function rimWindow(box, dpr, W, H, q, part = 'all') {
  const m = (part === 'near' ? nearMargin(q) : windowMargin(q)) / 2;
  return {
    i0: Math.max(0, Math.floor((box.x - m) * dpr)), i1: Math.min(W, Math.ceil((box.x + box.w + m) * dpr)),
    j0: Math.max(0, Math.floor((box.y - m) * dpr)), j1: Math.min(H, Math.ceil((box.y + box.h + m) * dpr)),
  };
}
// part: 'all' (every layer), 'near' (the glow weighted by nearWeight) or 'far' (the rest of the glow only, in its
// colour; drawn below the near canvas, round two).
export function drawRimField(ctx, W, H, dpr, box, r, sLight, q, speedK, flash, track, part = 'all') {
  const img = ctx.createImageData(W, H);
  const px = img.data;
  const P2 = 2 * (2 * (box.w - 2 * r) + 2 * (box.h - 2 * r) + 2 * Math.PI * r); // perimeter, video px
  const cols = LAYERS.map((L) => rgb(q, COL[L]));
  const { i0, i1, j0, j1 } = rimWindow(box, dpr, W, H, q, part);
  const GI = LAYERS.indexOf('glow');
  const ends = barEnds(q, box, r, sLight, speedK);
  const u0 = q.u0, aa = 2 / dpr, fb = fbar(q, P2);
  const o = { sd: 0, aa, flash: 0, rho: 1, perim: P2 };
  for (let j = j0; j < j1; j++) {
    const Y = (j + 0.5) / dpr;
    o.flash = flashAt(flash, Y, box);
    for (let i = i0; i < i1; i++) {
      const X = (i + 0.5) / dpr;
      const g = arcAndDist(X, Y, box.x, box.y, box.w, box.h, r);
      const d = 2 * g.d;
      const uNear = wrap(2 * (g.s - sLight), P2);
      const uRay = d < 0 ? wrap(2 * (rayS(X, Y, box.x, box.y, box.w, box.h, r) - sLight), P2) : uNear;
      const u = blendU(d, uNear, uRay, P2) - u0;
      let rho = Math.max(Math.abs(X - (box.x + box.w / 2)), Math.abs(Y - (box.y + box.h / 2))) / (box.w / 2) / 0.5;
      o.rho = rho >= 1 ? 1 : rho * rho * (3 - 2 * rho);
      const ub = wrap(uNear - u0, P2);
      o.sd = spineDist(X, Y, d, ub, q, ends);
      o.ts = spanDepth(ub, ends);
      o.sg = spineDist(X, Y, d, ub, q, ends.glow);
      if (track) o.dT = 2 * trackDist(X, Y, track);
      o.th = q.ss > 0 ? normalAngle(X, Y, box, r) : undefined;
      if (part === 'far' && d < FAR.dn - FAR.db) continue;
      const al = layerAlphas(q, d, u, o);
      if (q.gH > 0) cols[GI] = glowColour(q, o.sg);
      if (part !== 'all') {
        const sp = glowSplit(o.gl0, nearWeight(d));
        if (part === 'near') al[GI] = 1 - (1 - sp.near) * (1 - o.lip); // the lip is drawn here only
        else { const a = sp.far; if (a < 1 / 512) continue; const k = 4 * (j * W + i); px[k] = cols[GI][0]; px[k + 1] = cols[GI][1]; px[k + 2] = cols[GI][2]; px[k + 3] = a * 255; continue; }
      }
      let A = 0, R = 0, G = 0, Bc = 0; // premultiplied
      for (let l = 0; l < al.length; l++) {
        const a = al[l];
        if (a <= 0) continue;
        R = cols[l][0] * a + R * (1 - a); G = cols[l][1] * a + G * (1 - a); Bc = cols[l][2] * a + Bc * (1 - a);
        A = a + A * (1 - a);
      }
      if (A < 1 / 512) continue;
      const k = 4 * (j * W + i);
      px[k] = R / A; px[k + 1] = G / A; px[k + 2] = Bc / A; px[k + 3] = A * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
