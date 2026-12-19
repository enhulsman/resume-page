// Day/night toggle.
// Design: @kaolti, https://www.threads.com/@kaolti/post/Dfc8MwfgnRD
// Implementation: Ezra Hulsman, rebuilt from scratch; no code or assets from the original.
//
// The finished study (studies/02-toggle at 4f49c0a, src/main.js) as the site's switch (openspec day-night,
// design decisions 7 to 11). The motion, the cells, the rim light and the colour maths are the vendored modules
// beside this file, untouched; this file is main.js with its harness left behind (no reference video, no speed,
// pause, step, auto or flip controls, no readout) and with what the site needs:
//
// - mount(root, { look, onChoose, onTurn, onSlide }) and dispose(). The root is [data-day-night] and its button
//   is the knob. onChoose reports a committed choice. onSlide reports the knob's position for the page fade.
//   onTurn reports when the look changes without a fade. A lookchange from outside the switch puts it at rest.
// - The loop stops at rest and wakes on a press, a key or a look change; the first frame after waking advances the
//   clock by one frame, not by the time it slept. The draw key holds the stage's place in the document, so a
//   scroll draws nothing; the track is aligned to the device grid again on resize, a new pixel ratio and fonts.
// - One WebGL context draws the three fields (near rim, far rim, page light) and each is copied into its own 2D
//   canvas (the pattern of src/scripts/glass/panes.js). release() gives the context up (the canvases keep their
//   frame) and restore() makes a new one.
// - The page light: only the study's near glow (page.js), faded out before the stage's edge, added to the site's
//   ground and written as the least alpha that gives that over the ground; nowhere an edge, no ground of its own.
// - Still (reduced motion, or no WebGL): rest frames only; a press, Enter or Space flips at once.
// - window.__toggle for tests: ready, renderer, gl, draws, frames, arrivalFrames, at, rest, step, probe, state, manual().
import { sunCells, moonCells, cellInk, cellDims } from './glyphs.js';
import {
  TIMING, LIGHT, KNOB_TRAVEL, PRESS, DRAG, orbitTo, leadFrom, pairCells, particleAt, pressScale, releaseScale, interruptPlan, boxFade,
  clamp01, motionView, slideBox as slideOf, grabPlan, grabView, dragQ, dragShape, knobSpeed,
  wobbleClickView, dragAim, lagStart, lagStep, lagSpeed, releasePlan,
} from './transition.js';
import { roundedRect } from './rim.js';
import { mix, css, mixRgb } from './color.js';
import GLY from './glyph.json' with { type: 'json' };
import { PAGE, pageMix, trackDrop } from './page.js';
import { drawRimField, mixParams, lightK, greyFlash, FLASH_WHITE, FAR, trackDist } from './rimfield.js';
import { drawKey } from './frame.js';
import { canvasSize, alignOffset, snapCell, layoutStep, snapTo, lu, cellSpan } from './pixel.js';
import { rimUniforms, scissorOf, RIM_FRAG } from './glfield.js';
import { GROUND } from '../../../config/looks.ts';

// ---- measured inks (the study's ref/MEASURED.md); the study's `page` entry stays behind with its grey page ----
const INK = {
  // Thirteenth pass: the well, one recipe (src/style.css .track): floor (top to bottom), the floor in the top wall's
  // shadow, the wall's edge just outside the opening, the bottom lip. Measured on the rest composites (NOTES.md).
  floorTop: ['#E0DFDD', '#06070B'],
  floorBot: ['#E6E5E3', '#0A0B10'],
  shade: [['#000000', 0.12], ['#000000', 0.85]],
  wallLine: [['#A9A59F', 0.42], ['#000000', 0.6]],
  lipWell: ['#F3F1EE', '#22222A'], // the lip's top row, catching the light (day 240, night 30)
  lipUnder: ['#E4E3E1', '#1C1C22'], // its second row (day 227, night 27)
  // glass: neutral body, lit from one edge (the edge itself is the rim field's slab layer)
  faceTop: ['#F7F5F1', '#383943'], // night lifted 8 (fourth pass, gap 1: the frosted top reads 46-47 in the reference, ours 39-40)
  faceBot: ['#F1ECE7', '#34353F'], // night lifted 8 with it
  knobDrop: ['#A9A6A0', '#000000'],
};
const WELL = { shadeY: [5, 1], shadeBlur: [10, 14], wallBlur: [0.5, 1.5] }; // CSS px, day / night
const KNOB = 135, PITCH = 8.33 / 2, TRACK_W = 295, TRACK_H = 152, TRACK_R = 54, INSET = 9, TOP = 8.5;
const X = { night: INSET, day: TRACK_W - INSET - KNOB };
const GEO = { X, top: TOP, size: KNOB }; // eleventh pass: the drag's geometry (grabPlan, grabView)
const R = 36, RM = 60; // knob radius (the motion's outline), rim canvas margin
// Thirteenth pass: the knob as drawn, grown by 0.5 CSS px a side and snapped to device px (snapBox); the motion
// (V.box) keeps its fitted 135 CSS px; only the drawing grows.
const KNOB_DRAW = { grow: 0.5, dx: -0.2, dy: 0.1, r: 40 };
const GLYPH_SHIFT = { x: 0.2, y: -0.43 }; // CSS px: the cells sit this far off the knob centre in the video (study/fit_glyph.py dx, dy)

// ---- the site's stage: the track and 120 px a side (the approved pictures), transparent ----
export const STAGE = { w: TRACK_W + 240, h: TRACK_H + 240, track: { x: 120, y: 120 } };
const TRACK_BOX = { x: STAGE.track.x, y: STAGE.track.y, w: TRACK_W, h: TRACK_H, r: TRACK_R };
/** The page light's fade (CSS px from the track's outline): whole within `full`, nothing from `end` on (the stage's edge is 120). */
export const FADE = { full: 60, end: 116 };
/**
 * The study's fit lets the night glow fall to nothing in a needle straight opposite the light: a seam above the knob
 * at rest. Within `deg` degrees of that line (u = (1 + cos) / 2 below `u`) the fall carries on along its own tangent.
 */
export const SEAM = { deg: 20, u: (1 + Math.cos((160 * Math.PI) / 180)) / 2 };
const LOOKS = ['day', 'night'];
const other = (look) => (look === 'day' ? 'night' : 'day');

// ---------------------------------------------------------------------------------------------
// The page light (design decision 7): the study's near glow (page.js pageColorWith, glow 0) and nothing else, but for
// its fall within SEAM.deg of straight opposite the light, which carries on along its tangent (no seam).

/** The near glow at (x, y), video px in the stage (CSS px x 2), the knob centre at (kx, ky): pageColorWith's first glow (SEAM aside). */
export function pageGlow(look, x, y, kx, ky, ang) {
  const g = PAGE[look].glows[0];
  const d = ((ang - PAGE.restAngle[look]) * Math.PI) / 180;
  const dx = x - kx, dy = y - ky;
  const xl = dx * Math.cos(d) - dy * Math.sin(d);
  const yl = dx * Math.sin(d) + dy * Math.cos(d);
  const r2 = ((xl - g.ox) / g.sx) ** 2 + ((yl - g.oy) / g.sy) ** 2;
  let f = Math.exp(-(r2 ** (g.pw / 2)));
  if (g.am > 0) {
    const rr = Math.hypot(xl, yl), oo = Math.hypot(g.ox, g.oy);
    const c = rr > 0 && oo > 0 ? (xl * g.ox + yl * g.oy) / (rr * oo) : 1;
    const u = (1 + c) / 2;
    f *= u >= SEAM.u ? u ** g.am : SEAM.u ** g.am * (1 + g.am * (u / SEAM.u - 1));
  }
  return [f * g.col[0], f * g.col[1], f * g.col[2]];
}

/** 1 within FADE.full CSS px of the track's outline, 0 from FADE.end on, smooth between; X, Y CSS px in the stage. */
export function pageFade(X, Y) {
  const d = trackDist(X, Y, TRACK_BOX);
  if (d <= FADE.full) return 1;
  if (d >= FADE.end) return 0;
  const u = (d - FADE.full) / (FADE.end - FADE.full);
  return 1 - u * u * (3 - 2 * u);
}

/**
 * The page light at (X, Y), CSS px in the stage, for s = { src, dst, k, desat, kx, ky, ang }: the ground the site
 * paints there (GROUND mixed by the toggle's own k with the study's pageMix), the colour it should show (that ground
 * plus the faded near glow), and the least alpha a with the straight colour c that gives it over the ground.
 */
export function pageLight(s, X, Y) {
  const fade = pageFade(X, Y);
  const lit = (look) => {
    const G = GROUND[look];
    if (fade <= 0) return G;
    const g = pageGlow(look, 2 * X, 2 * Y, s.kx, s.ky, s.ang);
    return G.map((v, i) => Math.min(255, Math.max(0, v + fade * g[i])));
  };
  const k = s.k;
  const ground = k > 0 ? pageMix(GROUND[s.src], GROUND[s.dst], k, s.desat) : GROUND[s.src];
  const target = k > 0 ? pageMix(lit(s.src), lit(s.dst), k, s.desat) : lit(s.src);
  let a = 0;
  for (let i = 0; i < 3; i++) {
    const d = target[i] - ground[i];
    const ai = d > 0 ? (ground[i] < 255 ? d / (255 - ground[i]) : 0) : d < 0 ? (ground[i] > 0 ? -d / ground[i] : 0) : 0;
    if (ai > a) a = ai;
  }
  a = Math.min(1, a);
  const c = a > 0 ? target.map((v, i) => Math.min(255, Math.max(0, (v - ground[i] * (1 - a)) / a))) : [0, 0, 0];
  return { ground, target, a, c };
}

/** The page light's per-pixel twin of PAGE_LIGHT_FRAG (no WebGL): straight colour and alpha into ImageData. */
function drawPageLight(ctx, W, H, dpr, o, s) {
  const img = ctx.createImageData(W, H);
  const px = img.data;
  for (let j = 0; j < H; j++) {
    const Y = o.y + (j + 0.5) / dpr;
    for (let i = 0; i < W; i++) {
      const L = pageLight(s, o.x + (i + 0.5) / dpr, Y);
      if (L.a < 1 / 512) continue;
      const p = 4 * (j * W + i);
      px[p] = L.c[0]; px[p + 1] = L.c[1]; px[p + 2] = L.c[2]; px[p + 3] = L.a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const lookVec = (look) => {
  const g = PAGE[look].glows[0];
  return [g.ox, g.oy, g.sx, g.sy, g.pw, ...g.col, g.am ?? 0, PAGE.restAngle[look], SEAM.u, 0, ...GROUND[look], 0];
};
function pageLightUniforms(s, dpr, H, o) {
  return {
    uA: new Float32Array(lookVec(s.src)), uB: new Float32Array(lookVec(s.dst)),
    uS: new Float32Array([s.kx, s.ky, s.ang, s.k]), uT: new Float32Array([s.desat, dpr, H, 0]),
    uO: new Float32Array([o.x, o.y, 0, 0]),
    uK: new Float32Array([TRACK_BOX.x, TRACK_BOX.y, TRACK_BOX.w, TRACK_BOX.h]),
    uF: new Float32Array([TRACK_BOX.r, FADE.full, FADE.end, 0]),
  };
}
// pageGlow, pageFade, pageMix (src/color.js mixRgb) and pageLight as a fragment shader; same pixel grid and rounding
// as drawPageLight (putImageData: 8-bit straight colour and alpha, then premultiplied).
export const PAGE_LIGHT_FRAG = `precision highp float;
uniform vec4 uA[4]; // source look: glow (ox, oy, sx, sy), (pw, col), (am, rest angle, seam u, 0), ground (0..255, 0)
uniform vec4 uB[4]; // destination look, same layout
uniform vec4 uS;    // knob centre x, y (video px, stage), light angle (deg), k
uniform vec4 uT;    // desat, dpr, canvas height (device px), 0
uniform vec4 uO;    // the canvas's origin in the stage (CSS px)
uniform vec4 uK;    // the track: x, y, w, h (CSS px, stage)
uniform vec4 uF;    // track radius, fade full, fade end (CSS px)
const float PI = 3.141592653589793;

vec3 glow(vec4 g0, vec4 g1, vec4 g2, float x, float y) {
  float d = (uS.z - g2.y) * PI / 180.0;
  float dx = x - uS.x, dy = y - uS.y;
  float xl = dx * cos(d) - dy * sin(d), yl = dx * sin(d) + dy * cos(d);
  float a = (xl - g0.x) / g0.z, b = (yl - g0.y) / g0.w;
  float f = exp(-pow(a * a + b * b, g1.x / 2.0));
  if (g2.x > 0.0) {
    float rr = length(vec2(xl, yl)), oo = length(g0.xy);
    float c = rr > 0.0 && oo > 0.0 ? (xl * g0.x + yl * g0.y) / (rr * oo) : 1.0;
    float u = max((1.0 + c) / 2.0, 0.0);
    f *= u >= g2.z ? pow(u, g2.x) : pow(g2.z, g2.x) * (1.0 + g2.x * (u / g2.z - 1.0));
  }
  return f * g1.yzw;
}
float fadeAt(float X, float Y) {
  float r = uF.x, qx = abs(X - (uK.x + uK.z / 2.0)) - (uK.z / 2.0 - r), qy = abs(Y - (uK.y + uK.w / 2.0)) - (uK.w / 2.0 - r);
  float d = length(vec2(max(qx, 0.0), max(qy, 0.0))) + min(max(qx, qy), 0.0) - r;
  if (d <= uF.y) return 1.0;
  if (d >= uF.z) return 0.0;
  float u = (d - uF.y) / (uF.z - uF.y);
  return 1.0 - u * u * (3.0 - 2.0 * u);
}
float toLin(float c) { return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4); }
float toSrgb(float c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * pow(c, 1.0 / 2.4) - 0.055; }
float cbrt(float x) { return sign(x) * pow(abs(x), 1.0 / 3.0); }
vec3 oklab(vec3 c) {
  c = vec3(toLin(c.r), toLin(c.g), toLin(c.b));
  float l = cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b);
  float m = cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b);
  float s = cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return vec3(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}
vec3 srgb(vec3 k) {
  float l = k.x + 0.3963377774 * k.y + 0.2158037573 * k.z; l = l * l * l;
  float m = k.x - 0.1055613458 * k.y - 0.0638541728 * k.z; m = m * m * m;
  float s = k.x - 0.0894841775 * k.y - 1.291485548 * k.z; s = s * s * s;
  vec3 c = vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return clamp(vec3(toSrgb(c.r), toSrgb(c.g), toSrgb(c.b)), 0.0, 1.0);
}
vec3 pmix(vec3 a, vec3 b, float k) {
  if (k <= 0.0) return a;
  if (k >= 1.0) return b;
  vec3 A = oklab(a / 255.0), B = oklab(b / 255.0);
  float s = 1.0 - uT.x;
  return srgb(vec3(A.x + (B.x - A.x) * k, (A.y + (B.y - A.y) * k) * s, (A.z + (B.z - A.z) * k) * s)) * 255.0;
}
float alphaFor(float t, float g) {
  float d = t - g;
  if (d > 0.0) return g < 255.0 ? d / (255.0 - g) : 0.0;
  if (d < 0.0) return g > 0.0 ? -d / g : 0.0;
  return 0.0;
}
void main() {
  float dpr = uT.y;
  float X = uO.x + gl_FragCoord.x / dpr, Y = uO.y + (uT.z - gl_FragCoord.y) / dpr;
  float fade = fadeAt(X, Y);
  float k = uS.w;
  vec3 gA = uA[3].xyz, gB = uB[3].xyz;
  vec3 ls = gA, ld = gB;
  if (fade > 0.0) {
    ls = clamp(gA + fade * glow(uA[0], uA[1], uA[2], 2.0 * X, 2.0 * Y), 0.0, 255.0);
    if (k > 0.0) ld = clamp(gB + fade * glow(uB[0], uB[1], uB[2], 2.0 * X, 2.0 * Y), 0.0, 255.0);
  }
  vec3 G = k > 0.0 ? pmix(gA, gB, k) : gA;
  vec3 T = k > 0.0 ? pmix(ls, ld, k) : ls;
  float a = min(1.0, max(alphaFor(T.r, G.r), max(alphaFor(T.g, G.g), alphaFor(T.b, G.b))));
  if (a < 1.0 / 512.0) { gl_FragColor = vec4(0.0); return; }
  vec3 c = clamp((T - G * (1.0 - a)) / a, 0.0, 255.0);
  vec3 c8 = floor(c + 0.5) / 255.0;
  float a8 = floor(a * 255.0 + 0.5) / 255.0;
  gl_FragColor = vec4(c8 * a8, a8);
}
`;

// ---------------------------------------------------------------------------------------------
// The well's and the glass's custom properties (main.js render, unchanged in value), and the still's cells.

/** Every custom property render() writes for the well and the glass, at colour progress k from src to dst. */
export function inkVars(src, dst, kTheme, desat) {
  const idx = (th) => (th === 'day' ? 0 : 1);
  const pick = (key) => mix(INK[key][idx(src)], INK[key][idx(dst)], kTheme, desat);
  const night = idx(src) + (idx(dst) - idx(src)) * kTheme; // 0 day .. 1 night
  const td = trackDrop(night);
  const pickA = (key) => css(mix(INK[key][idx(src)][0], INK[key][idx(dst)][0], kTheme, desat), INK[key][idx(src)][1] + (INK[key][idx(dst)][1] - INK[key][idx(src)][1]) * kTheme);
  const well = (key) => `${WELL[key][0] + (WELL[key][1] - WELL[key][0]) * night}px`;
  return [
    ['--track-drop-a', String(td.a)], ['--track-drop-y', `${td.y}px`], ['--track-drop-blur', `${td.blur}px`],
    ['--floor-top', css(pick('floorTop'))], ['--floor-bot', css(pick('floorBot'))],
    ['--shade', pickA('shade')], ['--shade-y', well('shadeY')], ['--shade-blur', well('shadeBlur')],
    ['--wall-line', pickA('wallLine')], ['--wall-blur', well('wallBlur')],
    ['--lip-well', css(pick('lipWell'))], ['--lip-under', css(pick('lipUnder'))],
    ['--face-top', css(pick('faceTop'), 0.94 - 0.12 * night)],
    ['--face-bot', css(pick('faceBot'), 0.94 - 0.1 * night)],
    ['--knob-drop', css(pick('knobDrop'), 0.55)],
  ];
}
/** The custom properties of the knob's box and its canvases at rest in `look`, before any snapping to the device grid. */
export function restBox(look) {
  const G = KNOB_DRAW.grow;
  const left = X[look] - G + KNOB_DRAW.dx, top = TOP - G + KNOB_DRAW.dy;
  return [
    ['--kl', `${lu(left)}px`], ['--kt', `${lu(top)}px`], ['--kw', `${KNOB + 2 * G}px`], ['--kh', `${KNOB + 2 * G}px`], ['--kr', `${KNOB_DRAW.r}px`],
    ['--cl', `${lu(X[look] - left)}px`], ['--ct', `${lu(TOP - top)}px`],
  ];
}

// Kind of a cell as named in glyph.json; a cell drawn in the other theme's glyph takes that theme's main ink.
const kindKey = (cell, theme) => {
  const k = cell.tint ? 'tint' : cell.bright ? 'starcore' : cell.kind;
  return GLY[theme][k + '_a'] !== undefined ? k : theme === 'day' ? 'core' : 'lit';
};
const glyph = { day: sunCells(), night: moonCells() };

/**
 * The cells at rest in `look` as drawCells draws them, without the device grid: for the CSS still (Foot.astro renders
 * them as an inline SVG). halo and glow: the two blurred layers (sigma in CSS px, alpha, colour, which cells).
 */
export function restCells(look) {
  const g = GLY[look];
  const rad = (LIGHT[look] * Math.PI) / 180, lx = Math.cos(rad), ly = Math.sin(rad);
  const dims = cellDims(g), c = KNOB / 2;
  const col = (key) => [g[key + 'r'] ?? g[key + '_r'], g[key + 'g'] ?? g[key + '_g'], g[key + 'b'] ?? g[key + '_b']];
  const mixc = (a, b, k) => mixRgb(a.map((v) => v / 255), b.map((v) => v / 255), k, 0);
  const rgbOf = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
  const cells = glyph[look].map((cell) => {
    const k = kindKey(cell, look);
    const ink = cellInk(g, k, cell.x, cell.y, lx, ly);
    const rgb = mixc(ink, ink, 1);
    const w = dims.w / 2, h = dims.h / 2;
    const x = c + GLYPH_SHIFT.x + cell.x * PITCH, y = c + GLYPH_SHIFT.y + cell.y * PITCH;
    return { x: x - w / 2, y: y - h / 2, w, h, fill: rgbOf(rgb), alpha: Math.min(1, g[k + '_a']), lit: (k === 'lit' || k === 'tint') && look === 'night' };
  });
  const halo = { sigma: g.sh / 2, alpha: Math.min(1, g.ah), fill: rgbOf(mixc(col('Ch'), col('Ch'), 0)) };
  const glowCol = GLY.night.Cgr !== undefined ? [GLY.night.Cgr, GLY.night.Cgg, GLY.night.Cgb] : [255, 255, 255];
  const glow = { sigma: GLY.night.sg / 2, alpha: Math.min(1, GLY.night.ag), fill: rgbOf(glowCol.map((v) => v / 255)) };
  return { cells, halo, glow };
}

// ---------------------------------------------------------------------------------------------
// The toggle on the page. One at a time: mount() sets the state below, dispose() clears it.

let root = null, stage = null, track = null, knob = null, still = null;
let cells = null, cctx = null, halo = null, hctx = null;
let rim = null, rimFar = null, pageCanvas = null, rctx = null, fctx = null, pctx = null;
let callbacks = { onChoose: () => {}, onTurn: () => {}, onSlide: () => {} };
let dpr = 1, CS = null, RSW = null, RSH = null, PSW = null, PSH = null;
let glr = null; // the shared WebGL renderer, or null (released, lost, or never had)
let canGL = false; // a context can still be made: use WebGL and let the toggle move
let reducedMQ = null, dprMQ = null;
let pageKey = '';
let frameKey = ''; // performance pass: the last drawn frame (src/frame.js); an equal key draws nothing
let stale = false; // a frame skipped while the context was released: drawn when it comes back
let dry = false; // a test's step without drawing (window.__toggle.step): the CSS variables only, the frame drawn next time
let listeners = [];
let fadeFrame = 0;
let away = false; // the context was given up (the stage is far away) until restore()

// ---- state ----
let theme = 'night';
let angle = LIGHT.night;
let tr = null; // active transition (a switch, or a release after dragging)
let drag = null; // knob grabbed by a moving pointer (eleventh pass: from its first move, at rest or mid-flight)
let press = null; // pointer down on the knob; moved: it has gone 4 px or more, so its release is not a click
let sim = 0, last, paused = false;
let seed = 1;
let shown = 'night'; // the look the page has been told to show (onTurn)
let raf = 0, frames = 0, frameDt = 1000 / 60, draws = 0;
let stillMode = false; // reduced motion, or no WebGL: rest frames only

function startSwitch(s0 = 1) { // s0: the knob's size when a press is released (seventh pass)
  if (drag) return; // the knob is held: the drag decides
  const to = theme === 'day' ? 'night' : 'day';
  if (tr) return interrupt(to);
  const from = theme;
  tr = {
    from, to, t0: sim, x0: X[from],
    scale: Math.abs(X[to] - X[from]) / KNOB_TRAVEL,
    angleFrom: angle, angleTo: orbitTo(angle, to),
    pairs: pairCells(glyph[from], glyph[to], seed++, leadFrom(angle), from), s0,
    timed: true, // a timed switch from rest: the page turns at TIMING.theme.start (design decision 9)
  };
  theme = to;
  callbacks.onChoose(to);
}
// A press, key or click mid-flight (tenth pass, review r2 item 1): the new motion starts from everything as it is
// now (interruptPlan in src/transition.js), and the knob box it caught fades into the new motion over 90 ms.
function interrupt(to, V = view()) {
  const p = interruptPlan(V, to, X);
  tr = p.mode === 'switch'
    ? { ...p, t0: sim, scale: Math.abs(X[to] - p.x0) / KNOB_TRAVEL, pairs: pairCells(glyph[p.from], glyph[to], seed++, leadFrom(V.ang), p.from) }
    : { ...p, t0: sim };
  tr.off = caughtOff(p.b0);
  theme = to;
  callbacks.onChoose(to);
}
// The box a new motion caught (b0, drawn at scale s about its centre), as an offset from the motion's own box at
// t = 0 (knobBox fades it out with boxFade and applies the scale after).
function caughtOff(b0, s = 1) {
  const b = slideBox(0), w = b0.w / s, h = b0.h / s;
  const left = b0.left + b0.w / 2 - w / 2, top = b0.top + b0.h / 2 - h / 2;
  return { left: left - b.left, w: w - b.w, h: h - b.h, top: top - b.top };
}
function finish() {
  angle = tr.angleTo % 360;
  tr = null;
}

// ---- dragging ----
// Eleventh pass: the first pointer move grabs the knob as it is drawn, at rest or mid-flight (grabPlan).
const centreAt = (q) => X[drag.from] + KNOB / 2 + drag.dir * drag.travel * Math.min(drag.hi, Math.max(drag.lo, q));
function grab() {
  const V = view();
  const g = grabPlan(V, GEO, dragShape(0, pressScale(sim - press.t)));
  // Fourteenth pass: the light trails the angle the knob's position asks for (src/transition.js LAG), on the page
  // clock, from where it is drawn and at the speed it has (so a grab never moves it, at rest or mid-flight)
  drag = { ...g, q: g.q0, t0: sim, fromRest: !tr, samples: [], lag: lagStart(V.ang, V.omega, sim, dragAim(g, g.q0)) };
  if (!drag.pairs) drag.pairs = pairCells(glyph[g.from], glyph[g.to], seed++, leadFrom(g.angleFrom), g.from);
  // For its speed: where the knob was drawn and when, on the toggle's clock (sim); a move is stamped with the clock
  // of the frame that first draws it (advance), so two frames 33 ms apart show the knob's move over those 33 ms.
  drag.samples.push({ t: sim, c: centreAt(g.q0) });
  tr = null; // the drag carries on from everything as drawn
}
// The knob centre's speed over the last 33 ms, CSS px per ms.
const dragSpeed = () => knobSpeed(drag.samples, sim, DRAG.win);
function release(cancelled = false) {
  const V = view(), g = drag;
  let plan = releasePlan(V, g, GEO);
  // A cancelled drag takes the same release motion back to the committed look.
  if (cancelled && plan.kTo !== theme) {
    plan = releasePlan(V, { ...g, q: theme === g.from ? g.lo : g.hi }, GEO);
  }
  tr = { ...plan, t0: sim }; // fourteenth pass: the light goes on at its own speed
  const final = tr.kTo;
  drag = null;
  tr.off = caughtOff(V.box); // the pressed, stretched knob grows back into the release's own box over 90 ms
  const chosen = !cancelled && final !== theme; // a drag that falls back is not a choice
  theme = final;
  if (chosen) callbacks.onChoose(final);
}
// A press that wobbled under 4 px is still a click: the switch (or the interruption) it would have been, started
// from the knob as drawn.
function clickAfterWobble() {
  const V = view(), g = drag;
  drag = null;
  if (g.fromRest) {
    const s0 = pressScale(sim - press.t);
    startSwitch(s0);
    tr.off = caughtOff(V.box, s0);
  } else interrupt(theme === 'day' ? 'night' : 'day', wobbleClickView(g, V)); // twelfth pass: one theme shown -> a plain switch
}

// Everything a frame needs, from whichever is driving: a drag, a release, a switch, or rest.
function view() {
  if (drag) { // pressed, stretched along the drag with its speed (dragShape), centred on the pointer's knob
    const shape = dragShape(dragSpeed(), press ? pressScale(sim - press.t) : PRESS.scale);
    const g = grabView(drag, drag.q, sim - drag.t0, shape, GEO, drag.lag);
    return {
      src: drag.from, dst: drag.to, k: g.k, pairs: drag.pairs, gt: g.gt, box: g.box, ang: g.ang, omega: lagSpeed(drag.lag),
      srcAng: drag.angleFrom, dstAng: drag.angleTo,
    };
  }
  if (tr) { // a switch, a release or an interruption (src/transition.js motionView, eleventh pass)
    const t = sim - tr.t0;
    return { ...motionView(tr, t), box: knobBox(t) };
  }
  return { src: theme, dst: theme, k: 0, pairs: null, gt: 0, box: knobBox(0), ang: angle, omega: 0, srcAng: angle, dstAng: angle };
}

// Knob box at time t, scaled about its centre by the press (held) and by the release (growing back). A press
// held mid-flight shrinks the moving knob the same way (tenth pass); an interruption fades from the box it caught.
function knobBox(t) {
  let b = slideBox(t);
  if (tr && tr.off) b = boxFade(b, tr.off, t);
  const s = (tr ? releaseScale(t, tr.s0 ?? 1) : 1) * (press && !press.moved && !drag ? pressScale(sim - press.t) : 1);
  if (s === 1) return b;
  const w = b.w * s, h = b.h * s;
  return { left: b.left + (b.w - w) / 2, w, h, top: b.top + (b.h - h) / 2 };
}
// The slide's own box (src/transition.js slideBox, eleventh pass), or the rest box.
const slideBox = (t) => (tr ? slideOf(t, tr, GEO) : { left: X[theme], w: KNOB, h: KNOB, top: TOP });

// ---- the page's look (design decision 9) ----
// The page blends by knob position through onSlide. For a page that changes in one step, onTurn
// reports TIMING.theme.start on a timed switch from rest and the colour's midpoint otherwise.
function lookShown() {
  if (tr && tr.timed) return sim - tr.t0 >= TIMING.theme.start ? tr.to : tr.from;
  const V = view();
  const n = (V.src === 'night' ? 1 : 0) + ((V.dst === 'night' ? 1 : 0) - (V.src === 'night' ? 1 : 0)) * V.k;
  return n > 0.5 ? 'night' : n < 0.5 ? 'day' : shown;
}
function report() {
  const s = lookShown();
  if (s !== shown) { shown = s; callbacks.onTurn(s); }
  reportSlide();
}
// Where the knob stands on the track, as a share of the way from the day end (0) to the night end (1), from the
// centre of the box being drawn; `held` while a finger or the mouse has it, `moving` while a motion runs. The page
// fades by this share (look.js): the knob at 40 % of the way, the page 40 % turned.
let slid = '';
function reportSlide() {
  const b = view().box, c = b.left + b.w / 2;
  const n = clamp01((X.day + KNOB / 2 - c) / (X.day - X.night));
  const held = Boolean(drag), moving = Boolean(tr);
  const key = `${n}|${held}|${moving}`;
  if (key === slid) return;
  slid = key;
  callbacks.onSlide(n, { held, moving });
}

// ---- render ----
const setVar = (name, value) => stage.style.setProperty(name, value);
const trackFix = { x: 0, y: 0 }, stageFix = { x: 0, y: 0 }; // CSS px added to the track's and the stage's places

function render() {
  if (canGL && !glr && !away && !makeGL()) fallBackToStill();
  const V = view();
  // while a drag holds the cloud mid-track it shimmers with the clock (drawCells), so every frame differs
  const shimmering = drag && clamp01(drag.q) > 0 && clamp01(drag.q) < 1;
  // the stage size, read once before any style is written: a read after setVar forces a style and layout pass
  const sw = stage.clientWidth, sh = stage.clientHeight;
  const sr = stage.getBoundingClientRect(); // where the stage sits on the device grid
  const trk = track.getBoundingClientRect(); // and the track (read with the stage, before any style is written)
  // the stage's place in the document (scrolling does not change it, so a scroll draws nothing)
  const key = drawKey(V, { w: sw, h: sh, dpr, shimmer: shimmering ? performance.now() : 0, x: sr.x + scrollX, y: sr.y + scrollY });
  if (key === frameKey) return; // at rest: nothing has changed since the last frame
  frameKey = key;
  if (!dry) draws++;
  stale = false;
  const { src, dst } = V;
  const kTheme = V.k; // 0 = src theme, 1 = dst theme
  const desat = Math.sin(Math.PI * kTheme) * 0.75;

  // Thirteenth pass: the browser paints the knob's face on whole device px; the knob box is put there first, so the
  // field's cut at the outline (the slab edge, the floor) is the face's own edge (src/pixel.js). The stage and the
  // track are moved onto whole device px (each under half a device px): with either at a fraction, the browser drew
  // the rim canvas a device px off its own box (measured on the site too: a stage a tenth of a px off blurred the
  // rim's edge along the track by up to 13 levels). Every offset written is in the layout unit (lu, 1/64 CSS px).
  const sfx = lu(alignOffset(sr.x, dpr)), sfy = lu(alignOffset(sr.y, dpr));
  if (sfx || sfy) {
    stageFix.x += sfx; stageFix.y += sfy;
    stage.style.marginLeft = `${stageFix.x}px`; stage.style.marginTop = `${stageFix.y}px`;
  }
  const tfx = lu(alignOffset(trk.x + sfx, dpr)), tfy = lu(alignOffset(trk.y + sfy, dpr));
  trackFix.x += tfx; trackFix.y += tfy;
  setVar('--tfx', `${trackFix.x}px`); setVar('--tfy', `${trackFix.y}px`);
  const tx = trk.x + sfx + tfx, ty = trk.y + sfy + tfy; // where the track now sits, CSS px
  const kb = V.box, G = KNOB_DRAW.grow;
  const b = snapBox({ left: kb.left - G + KNOB_DRAW.dx, top: kb.top - G + KNOB_DRAW.dy, w: kb.w + 2 * G, h: kb.h + 2 * G }, tx, ty);
  b.left = lu(b.left); b.top = lu(b.top); b.w = lu(b.w); b.h = lu(b.h);
  const { ang, omega } = V;
  const rad = (ang * Math.PI) / 180, lx = Math.cos(rad), ly = Math.sin(rad);

  // the well and the glass (thirteenth pass: one recipe, theme values)
  for (const [name, value] of inkVars(src, dst, kTheme, desat)) setVar(name, value);

  // knob box
  setVar('--kl', `${b.left}px`); setVar('--kt', `${b.top}px`);
  setVar('--kw', `${b.w}px`); setVar('--kh', `${b.h}px`); setVar('--kr', `${KNOB_DRAW.r}px`);
  // Thirteenth pass: the cells and rim canvases where the browser shows them 1:1 (whole device px that are also whole
  // layout units: every layoutStep, src/pixel.js); what they draw moves back by the same offset, so nothing shifts but
  // the pixel grid lines up (the cells then snap to it).
  // the glyph stays where it was fitted: centred on the motion's box (fourth pass, GLYPH_SHIFT)
  const cl = kb.left + (kb.w - KNOB) / 2 - b.left, ct = kb.top + (kb.h - KNOB) / 2 - b.top;
  const gs = layoutStep(dpr), on = (x) => snapTo(x, gs) - x;
  const co = { x: on(tx + b.left + cl), y: on(ty + b.top + ct) };
  const ro = { x: on(tx - RM), y: on(ty - RM) };
  setVar('--cl', `${cl + co.x}px`); setVar('--ct', `${ct + co.y}px`);
  setVar('--rl', `${-RM + ro.x}px`); setVar('--rt', `${-RM + ro.y}px`);

  // the page light, on the device grid too, with its glow off the lit side of the knob (video px: CSS px x 2)
  const plx = on(sr.x + sfx), ply = on(sr.y + sfy);
  setVar('--pl', `${plx}px`); setVar('--pt', `${ply}px`);
  const kx = 2 * (STAGE.track.x + kb.left + kb.w / 2), ky = 2 * (STAGE.track.y + kb.top + kb.h / 2);
  const ps = { src, dst, k: kTheme, desat, kx, ky, ang, plx, ply, dpr };
  if (dry) { stale = true; frameKey = ''; return; } // nothing drawn, pageKey kept: the next frame draws all of it
  const pk = JSON.stringify(ps);
  if (pk !== pageKey) {
    const o = { x: plx, y: ply };
    if (glr) {
      glr.field('page', pageLightUniforms(ps, dpr, pageCanvas.height, o), pageCanvas.width, pageCanvas.height, null, pctx);
      pageKey = pk;
    } else if (!canGL) {
      drawPageLight(pctx, pageCanvas.width, pageCanvas.height, dpr, o, ps);
      pageKey = pk;
    } else stale = true;
  }

  drawRim(b, ang, omega, kTheme, src, dst, desat, ro);
  drawCells(V.pairs, V.gt, src, dst, kTheme, lx, ly, co);
  if (stale) frameKey = ''; // the context is away: this frame is drawn again when it comes back
}

// The box with its edges on device px (track-relative CSS px; tx, ty: the track's viewport position). The size is
// rounded once, so the drawn knob keeps one width wherever it sits (src/pixel.js snapCell).
function snapBox(b, tx, ty) {
  const sx = snapCell(tx + b.left + b.w / 2, b.w, dpr), sy = snapCell(ty + b.top + b.h / 2, b.h, dpr);
  return { left: sx.x0 - tx, w: sx.w, top: sy.x0 - ty, h: sy.w };
}

// The light: a per-pixel field around the knob's current outline (src/rimfield.js, fitted to the
// reference in study/fit_rim.py), brightest at the head while the light moves.
function drawRim(b, ang, omega, kTheme, src, dst, desat, ro = { x: 0, y: 0 }) {
  const speedK = Math.min(1, Math.abs(omega) / 0.45);
  const kL = lightK(kTheme); // the light holds its colour, then turns fast (fourth pass)
  const flash = greyFlash(kTheme); // the grey frame: the edge goes broad and white-hot
  const q = mixParams(src, dst, kL, 0, flash * FLASH_WHITE); // no desaturation: the light never goes grey
  const kbox = { x: RM - ro.x + b.left, y: RM - ro.y + b.top, w: b.w, h: b.h }; // in the canvas, which sits ro off -RM
  const RD = KNOB_DRAW.r;
  const tbox = { x: RM - ro.x, y: RM - ro.y, w: TRACK_W, h: TRACK_H, r: TRACK_R }; // the well, in the canvas
  const sLight = roundedRect(kbox.x, kbox.y, kbox.w, kbox.h, RD).sAtAngle(ang);
  // round two: the sharp canvas (every layer, the glow near the knob) over the far glow at FAR.step CSS px per pixel
  const fd = 1 / FAR.step;
  if (glr) {
    let U = rimUniforms(q, kbox, RD, sLight, speedK, flash, dpr, rim.width, rim.height, tbox, 'near');
    glr.field('rim', U, rim.width, rim.height, scissorOf({ i0: U.uWin[0], i1: U.uWin[1], j0: U.uWin[2], j1: U.uWin[3] }, rim.height), rctx);
    U = rimUniforms(q, kbox, RD, sLight, speedK, flash, fd, rimFar.width, rimFar.height, tbox, 'far');
    glr.field('rim', U, rimFar.width, rimFar.height, scissorOf({ i0: U.uWin[0], i1: U.uWin[1], j0: U.uWin[2], j1: U.uWin[3] }, rimFar.height), fctx);
  } else if (!canGL) {
    drawRimField(rctx, rim.width, rim.height, dpr, kbox, RD, sLight, q, speedK, flash, tbox, 'near');
    drawRimField(fctx, rimFar.width, rimFar.height, fd, kbox, RD, sLight, q, speedK, flash, tbox, 'far');
  } else stale = true;
}

function drawCells(pairs, t, src, dst, kTheme, lx, ly, co = { x: 0, y: 0 }) {
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.clearRect(0, 0, cells.width, cells.height);
  cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = KNOB / 2;
  // while held mid-track the cloud shimmers a little
  const shimmer = drag ? 0.3 * (1 - Math.abs(clamp01(drag.q) - 0.5) * 2) : 0;
  const now = performance.now();
  const items = pairs
    ? pairs.map((p, i) => {
      const s = particleAt(p, t);
      if (shimmer) { s.x += shimmer * Math.sin(now * 0.005 + i * 1.7); s.y += shimmer * Math.cos(now * 0.004 + i * 2.3); }
      return { p, s };
    })
    : glyph[src].map((cell) => ({ p: { a: cell, b: cell }, s: { x: cell.x, y: cell.y, alpha: 1, scale: 1, land: 1 } }));

  // Fitted at rest (study/fit_glyph.py, src/glyph.json): a soft backing behind the glyph (at night a
  // dark disc), a glow under the lit cells, then the cells. Cell ink is partly translucent by day.
  const G = { src: GLY[src], dst: GLY[dst] };
  const lerp = (key) => (G.src[key] ?? 0) + ((G.dst[key] ?? 0) - (G.src[key] ?? 0)) * kTheme;
  const col = (g, key) => [g[key + 'r'] ?? g[key + '_r'], g[key + 'g'] ?? g[key + '_g'], g[key + 'b'] ?? g[key + '_b']];
  const mixc = (a, b, k) => mixRgb(a.map((v) => v / 255), b.map((v) => v / 255), k, 0);
  // the crisp size per axis from the reference's ink by area (fifteenth pass, src/glyphs.js cellDims), video px -> CSS px
  const dims = { src: cellDims(G.src), dst: cellDims(G.dst) };
  const sizeOf = (ax, sc) => ((dims.src[ax] + (dims.dst[ax] - dims.src[ax]) * kTheme) / 2) * sc;
  const drawn = [];
  for (const { p, s } of items) {
    if (s.alpha <= 0.01) continue;
    const ka = kindKey(p.a ?? p.b, src), kb = kindKey(p.b ?? p.a, dst);
    const w = Math.max(kTheme * 0.85, s.land);
    const A = G.src, B = G.dst;
    // the ink, lit by the light (thirteenth pass, src/glyphs.js cellInk): each theme's own cell, the current light
    const ca = p.a ?? p.b, cb = p.b ?? p.a;
    const rgb = mixc(cellInk(A, ka, ca.x, ca.y, lx, ly), cellInk(B, kb, cb.x, cb.y, lx, ly), w);
    const alpha = (A[ka + '_a'] + (B[kb + '_a'] - A[ka + '_a']) * w) * s.alpha;
    const litness = ((ka === 'lit' || ka === 'tint') && src === 'night' ? 1 - w : 0) + ((kb === 'lit' || kb === 'tint') && dst === 'night' ? w : 0);
    // in the canvas, which sits co off the knob (thirteenth pass); a cell at home (not yet lifted, or landed) has its
    // edges on device pixels, a flying one does not (no stepping while it moves)
    const x = c + GLYPH_SHIFT.x + s.x * PITCH - co.x, y = c + GLYPH_SHIFT.y + s.y * PITCH - co.y;
    const szw = sizeOf('w', s.scale), szh = sizeOf('h', s.scale);
    const home = Math.max(s.land, 1 - (s.lift ?? 0));
    // edges on whole device px where the ink's edges fall, the gap never closed (fifteenth pass, src/pixel.js cellSpan)
    const sx = cellSpan(x, szw, PITCH, dpr), sy = cellSpan(y, szh, PITCH, dpr);
    const lerp = (a, b2) => a + (b2 - a) * home;
    drawn.push({ x0: lerp(x - szw / 2, sx.x0), y0: lerp(y - szh / 2, sy.x0), w: lerp(szw, sx.w), h: lerp(szh, sy.w), rgb, alpha, litness, cover: s.alpha, ka, row: (p.b ?? p.a).y });
  }
  const blurred = (sigmaVideo, colour, amount, pick) => {
    if (amount <= 0.001) return;
    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.clearRect(0, 0, halo.width, halo.height);
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.fillStyle = css(colour.map((v) => v / 255), 1);
    for (const d of drawn) {
      const k = pick(d);
      if (k <= 0) continue;
      hctx.globalAlpha = Math.min(1, k);
      hctx.fillRect(d.x0, d.y0, d.w, d.h);
    }
    hctx.globalAlpha = 1;
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.filter = `blur(${(sigmaVideo / 2) * dpr}px)`;
    cctx.globalAlpha = Math.min(1, amount);
    cctx.drawImage(halo, 0, 0);
    cctx.filter = 'none';
    cctx.globalAlpha = 1;
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const haloCol = mixc(col(G.src, 'Ch'), col(G.dst, 'Ch'), kTheme).map((v) => v * 255);
  blurred(lerp('sh'), haloCol, lerp('ah'), (d) => d.cover);
  const glowCol = (GLY.night.Cgr !== undefined ? col(GLY.night, 'Cg') : [255, 255, 255]);
  blurred(GLY.night.sg, glowCol, GLY.night.ag, (d) => d.litness * d.cover);
  for (const d of drawn) {
    cctx.fillStyle = css(d.rgb, Math.min(1, d.alpha));
    cctx.fillRect(d.x0, d.y0, d.w, d.h);
  }
}

// ---------------------------------------------------------------------------------------------
// One WebGL context for the three fields (design decision 11): each is drawn into the bottom-left corner of one
// hidden canvas and copied into its own 2D canvas in the same task (WebGL draws from the bottom-left corner up).

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
function makeRenderer(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  let gl = null;
  try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const program = (frag) => {
    const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, frag);
    if (!v || !f) return null;
    const p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
    return { p, locs: new Map() };
  };
  const progs = { rim: program(RIM_FRAG), page: program(PAGE_LIGHT_FRAG) };
  const lose = () => { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* gone already */ } };
  if (!progs.rim || !progs.page) { lose(); return null; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const r = {
    canvas, lost: false,
    // one field into a W x H corner, then copied into ctx; scissor: [x, y, w, h] in GL pixels, or null for all of it
    field(name, U, W, H, scissor, ctx) {
      if (r.lost || gl.isContextLost()) return;
      const { p, locs } = progs[name];
      gl.viewport(0, 0, W, H);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...scissor); }
      gl.useProgram(p);
      for (const k in U) {
        if (!locs.has(k)) locs.set(k, gl.getUniformLocation(p, k));
        const loc = locs.get(k);
        if (loc) gl.uniform4fv(loc, U[k]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H);
    },
    lose() { r.lost = true; lose(); },
  };
  // The replacement owns the light fields, so the browser must not restore this context.
  canvas.addEventListener('webglcontextlost', () => {
    r.lost = true;
    if (glr === r) { glr = null; frameKey = ''; pageKey = ''; }
  }, { once: true });
  return r;
}

// ---------------------------------------------------------------------------------------------
// The clock: a loop only while something moves (design decision 7, "The loop").

const busy = () => !!(tr || drag || press);
function wake() {
  if (raf || stillMode || !root) return;
  last = undefined; // the first frame advances by one frame's time, not by the time the loop slept
  raf = requestAnimationFrame(tick); frames++;
}
function tick(now) {
  raf = 0;
  let dt;
  if (last === undefined) dt = frameDt;
  else { dt = Math.min(100, now - last); frameDt = Math.min(Math.max(dt, 1), 1000 / 30); }
  last = now;
  if (!paused) advance(dt);
  render();
  if (busy()) { raf = requestAnimationFrame(tick); frames++; }
}
function advance(ms) {
  sim += ms;
  if (drag && drag.next !== undefined) { // the drag's latest move, drawn from this frame on (dragSpeed)
    drag.samples.push({ t: sim, c: drag.next });
    drag.next = undefined;
    if (drag.samples.length > 16) drag.samples.shift();
  }
  // the light this frame draws (fourteenth pass): its lag stepped to the frame's clock, the aim moving linearly from the
  // last frame's knob position to this one's, so the result does not depend on the frame rate
  if (drag) drag.lag = lagStep(drag.lag, dragAim(drag, drag.q), sim);
  if (tr && sim - tr.t0 >= (tr.end ?? TIMING.end)) finish();
  report();
}

/** At rest in `th`, with nothing said to the page (it already shows `th`). */
function rest(th) {
  tr = null; drag = null; press = null; theme = th; angle = LIGHT[th]; shown = th;
  render();
}
/** Still: flip at once, the choice and the page's look in the same task, then one draw of the new rest frame. */
function flip() {
  const to = other(theme);
  tr = null; drag = null; press = null; theme = to; angle = LIGHT[to];
  callbacks.onChoose(to);
  shown = to;
  callbacks.onTurn(to);
  reportSlide(); // the knob stands at the other end at once, and the page with it
  render();
}

// ---- controls ----
// Pointer: the knob follows the pointer from its first move (eleventh pass); a press that never went 4 px is a click.
function onDown(e) {
  // mid-flight the switch carries on under a still press; the release interrupts it (tenth pass, review r2 item 1)
  knob.setPointerCapture(e.pointerId);
  press = { x: e.clientX, moved: false, t: sim };
  wake();
}
// While the page's fade runs (a view transition, look.js) the browser hits nothing under its pictures: every press
// lands on the root. One at the knob's place is the knob's, so a second click or a grab mid-flight still works.
function onRootDown(e) {
  if (e.target !== document.documentElement || !knob) return;
  const r = knob.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
  onDown(e);
}
function onMove(e) {
  if (!press || stillMode) return; // still: the knob does not follow the pointer
  const dx = e.clientX - press.x;
  if (Math.abs(dx) >= 4) press.moved = true;
  if (!drag) { if (dx === 0) return; grab(); }
  const zoom = stage.getBoundingClientRect().width / stage.offsetWidth;
  const q = dragQ(drag, dx, zoom);
  drag.q = q;
  drag.next = centreAt(q); // several moves within one frame: where the last one left it
  wake();
}
function endPress() {
  if (!press) return;
  if (stillMode) { press = null; flip(); return; }
  if (drag) { if (press.moved) release(); else clickAfterWobble(); } else startSwitch(pressScale(sim - press.t));
  press = null;
  report();
  wake();
}
function onCancel() {
  if (!press) return;
  if (drag) release(true);
  press = null;
  report();
  wake();
}
// keyboard (Enter / Space) arrives as a click with detail 0
function onClick(e) {
  if (e.detail !== 0) return;
  if (stillMode) { flip(); return; }
  startSwitch(); report(); wake();
}
// a look set from outside (the device, another tab, a restored page, a test): at rest in it, ending a drag or flight
function onLook(e) {
  const d = e.detail;
  if (!d || d.source === 'switch' || !root) return;
  rest(d.look);
}
function onMotion() {
  const was = stillMode;
  stillMode = reducedMQ.matches || !canGL;
  if (stillMode && !was && busy()) { // switched on mid-flight: the destination's rest frame at once
    tr = null; drag = null; press = null; angle = LIGHT[theme];
    report();
    render();
  }
}

// ---- size: every canvas shows its bitmap 1:1 at the device pixel ratio, sized anew when it changes ----
function size() {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  // Thirteenth pass: every canvas shows its bitmap 1:1 (CSS size = bitmap / dpr exactly, src/pixel.js), else the
  // browser rescales it at DPR 1.5 or 2.625 and the cells and the bar blur.
  CS = canvasSize(KNOB, dpr);
  cells.width = cells.height = CS.px;
  halo.width = halo.height = cells.width;
  const RW = TRACK_W + 2 * RM, RH = TRACK_H + 2 * RM;
  RSW = canvasSize(RW, dpr); RSH = canvasSize(RH, dpr);
  rim.width = RSW.px; rim.height = RSH.px;
  // Round two (performance): the glow's wide soft field at FAR.step CSS px per pixel (src/rimfield.js FAR)
  rimFar.width = Math.ceil(RSW.css / FAR.step); rimFar.height = Math.ceil(RSH.css / FAR.step);
  PSW = canvasSize(STAGE.w, dpr); PSH = canvasSize(STAGE.h, dpr);
  pageCanvas.width = PSW.px; pageCanvas.height = PSH.px;
  stage.style.setProperty('--rfw', `${rimFar.width * FAR.step}px`); stage.style.setProperty('--rfh', `${rimFar.height * FAR.step}px`);
  stage.style.setProperty('--cw', `${CS.css}px`);
  stage.style.setProperty('--rw', `${RSW.css}px`); stage.style.setProperty('--rh', `${RSH.css}px`);
  stage.style.setProperty('--pw', `${PSW.css}px`); stage.style.setProperty('--ph', `${PSH.css}px`);
  frameKey = ''; pageKey = '';
  if (glr) { glr.lose(); glr = null; }
}
function makeGL() {
  glr = makeRenderer(Math.max(rim.width, pageCanvas.width), Math.max(rim.height, pageCanvas.height));
  return glr;
}
function fallBackToStill() {
  // A failed acquisition leaves the CPU to draw the committed look at rest.
  canGL = false; stillMode = true;
  tr = null; drag = null; press = null; angle = LIGHT[theme];
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  frameKey = ''; pageKey = '';
  report();
}
function watchRatio() {
  dprMQ?.removeEventListener('change', onRatio);
  dprMQ = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  dprMQ.addEventListener('change', onRatio);
}
function onRatio() {
  if (!root) return;
  size();
  watchRatio();
  render();
}
// a new layout (a resize, the fonts): the track onto the device grid again, drawn if anything moved
function realign() { if (root) render(); }

// ---------------------------------------------------------------------------------------------

const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); listeners.push(() => target.removeEventListener(type, fn, opts)); };

/**
 * Mount the toggle on `el` (the footer's [data-day-night], holding .dn-stage > .dn-track > button.dn-knob) at rest in
 * `look`. onChoose(look) reports a choice. onSlide(n, { held, moving }) reports the knob's position for the
 * page fade. onTurn(look) reports when to change the look if the page flips in one step.
 * Returns { dispose, release, restore }: release() gives the WebGL context up (the canvases keep their frame),
 * restore() makes a new one.
 */
export function mount(el, { look = 'day', onChoose = () => {}, onTurn = () => {}, onSlide = () => {} } = {}) {
  if (root) dispose();
  root = el;
  stage = el.querySelector('.dn-stage'); track = el.querySelector('.dn-track'); knob = el.querySelector('.dn-knob');
  still = el.querySelector('.dn-still');
  callbacks = { onChoose, onTurn, onSlide };
  const canvas = (cls) => { const c = document.createElement('canvas'); c.className = cls; c.setAttribute('aria-hidden', 'true'); return c; };
  pageCanvas = canvas('dn-light'); rimFar = canvas('dn-rim dn-rim-far'); rim = canvas('dn-rim'); cells = canvas('dn-cells');
  stage.insertBefore(pageCanvas, track);
  track.insertBefore(rim, knob); track.insertBefore(rimFar, rim);
  knob.append(cells);
  cctx = cells.getContext('2d');
  halo = document.createElement('canvas'); hctx = halo.getContext('2d'); // scratch for the blurred layers
  rctx = rim.getContext('2d'); fctx = rimFar.getContext('2d'); pctx = pageCanvas.getContext('2d');
  // a context at mount, so the first frame of a flip is not held up by compiling (design decision 11)
  dpr = Math.min(3, window.devicePixelRatio || 1);
  away = false;
  size();
  canGL = !!makeGL();
  reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  stillMode = reducedMQ.matches || !canGL;

  theme = look; angle = LIGHT[look]; shown = look;
  tr = null; drag = null; press = null; sim = 0; paused = false; seed = 1;
  trackFix.x = trackFix.y = 0; stageFix.x = stageFix.y = 0;
  frames = 0; draws = 0; frameKey = ''; pageKey = ''; stale = false;

  on(knob, 'pointerdown', onDown);
  on(document.documentElement, 'pointerdown', onRootDown);
  on(knob, 'pointermove', onMove);
  on(knob, 'pointerup', endPress);
  on(knob, 'pointercancel', onCancel);
  on(knob, 'click', onClick);
  on(document, 'lookchange', onLook);
  on(reducedMQ, 'change', onMotion);
  on(window, 'resize', realign);
  watchRatio();
  document.fonts?.ready.then(realign);

  render();
  let arrivalFrames = 0;
  const api = {
    ready: false,
    get renderer() { return canGL ? 'gl' : 'cpu'; },
    get gl() { return !!glr; },
    get draws() { return draws; },
    get frames() { return frames; },
    get arrivalFrames() { return arrivalFrames; },
    // read-only state: the clock, the theme, the motion's mode, ms into the motion, the look the page was told
    state: () => ({ sim, theme, mode: tr ? tr.mode ?? 'switch' : drag ? 'drag' : 'rest', t: tr ? sim - tr.t0 : null, shown, still: stillMode }),
    // jump to a given moment of a switch from `from` (null: at rest); `s` fixes the cell pairing
    at(from, ms, s = 1) {
      paused = true;
      tr = null; drag = null; press = null; theme = from; angle = LIGHT[from]; shown = from;
      if (ms === null) return render();
      seed = s;
      const keep = callbacks;
      callbacks = { onChoose: () => {}, onTurn: () => {}, onSlide: () => {} }; // a test's jump says nothing to the page
      startSwitch();
      callbacks = keep;
      sim = tr.t0 + ms;
      shown = lookShown();
      render();
    },
    // a hand-driven clock: manual() stops the toggle's own clock; step(ms, dt) advances it in dt steps, drawing each,
    // and returns what each drawn frame shows; probe() is that for the current frame; rest(theme) puts it at rest.
    // step(ms, dt, false) steps the same way without drawing: the CSS variables (and so probe()) as a drawn step
    // leaves them, no canvas touched, and the next render draws the frame in full (for tests of the motion alone)
    manual() { paused = true; },
    rest(th) { rest(th); },
    probe() {
      const st = stage.style, V = view();
      return { sim, theme, mode: tr ? tr.mode ?? 'switch' : drag ? 'drag' : 'rest', ang: V.ang, k: V.k, gt: V.gt,
        kl: parseFloat(st.getPropertyValue('--kl')), kw: parseFloat(st.getPropertyValue('--kw')), kh: parseFloat(st.getPropertyValue('--kh')),
        speed: drag ? dragSpeed() : 0, scale: tr ? tr.scale : 0, x0: tr ? tr.x0 : 0 };
    },
    step(ms, dt = 2, draw = true) {
      const out = [], end = sim + ms;
      dry = !draw;
      try {
        while (sim < end - 1e-9) { advance(Math.min(dt, end - sim)); render(); out.push(this.probe()); }
      } finally { dry = false; }
      return out;
    },
  };
  window.__toggle = api;
  const overStill = el.dataset.toggleArrival === 'still';
  // Fade the stage's children separately: the page light must keep its place below the page.
  const layers = overStill ? [pageCanvas, rimFar, rim, cells] : [pageCanvas, track];
  const onScreen = () => {
    const r = stage.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const done = () => {
    el.dataset.toggleArrival = 'live';
    for (const layer of layers) layer.style.removeProperty('opacity');
    still?.style.removeProperty('opacity');
    api.ready = true;
  };
  if (reducedMQ.matches || !onScreen()) done();
  else {
    for (const layer of layers) layer.style.opacity = '0';
    const start = performance.now(), duration = overStill ? 120 : 200;
    const fade = (now) => {
      fadeFrame = 0;
      const progress = clamp01((now - start) / duration);
      if (progress === 1 || reducedMQ.matches || !onScreen()) return done();
      for (const layer of layers) layer.style.opacity = String(progress);
      if (progress > 0 && el.dataset.toggleArrival === 'hidden') el.dataset.toggleArrival = 'live';
      if (overStill && still) still.style.opacity = String(1 - progress);
      queueFade();
    };
    const queueFade = () => {
      fadeFrame = requestAnimationFrame(fade);
      arrivalFrames++;
    };
    queueFade();
  }
  return { dispose, release: releaseGL, restore: restoreGL };
}

/** Give the WebGL context up (the stage is far away); the canvases keep their last frame. */
export function releaseGL() {
  away = true;
  if (glr) { glr.lose(); glr = null; }
}
/** A new context on the way back; whatever was skipped meanwhile is drawn. */
export function restoreGL() {
  away = false;
  if (!root || glr || !canGL) return;
  if (!makeGL()) {
    fallBackToStill();
    render();
  } else if (stale) { stale = false; frameKey = ''; pageKey = ''; render(); }
}

/** Final teardown of a mounted toggle. The page only calls this to clean up a failed mount. */
export function dispose() {
  if (!root) return;
  for (const off of listeners) off();
  listeners = [];
  dprMQ?.removeEventListener('change', onRatio); dprMQ = null;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (fadeFrame) cancelAnimationFrame(fadeFrame);
  fadeFrame = 0;
  releaseGL();
  away = false;
  for (const c of [pageCanvas, rimFar, rim, cells]) c?.remove();
  still?.style.removeProperty('opacity');
  track?.style.removeProperty('opacity');
  if (stage) {
    for (const name of [...stage.style].filter((n) => n.startsWith('--'))) stage.style.removeProperty(name);
    stage.style.removeProperty('margin-left'); stage.style.removeProperty('margin-top');
  }
  root.dataset.toggleArrival = 'still';
  root = stage = track = knob = still = cells = cctx = halo = hctx = rim = rimFar = pageCanvas = rctx = fctx = pctx = null;
  callbacks = { onChoose: () => {}, onTurn: () => {}, onSlide: () => {} };
  if (window.__toggle) window.__toggle.ready = false;
}
