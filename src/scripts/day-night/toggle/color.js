// Hex <-> OKLab mixing, so day/night crossovers pass through a clean grey rather than mud.

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function rgbToOklab([r, g, b]) {
  [r, g, b] = [r, g, b].map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, toSrgb(c))));
}

const cache = new Map();
const lab = (hex) => {
  if (!cache.has(hex)) cache.set(hex, rgbToOklab(hexToRgb(hex)));
  return cache.get(hex);
};

// Mix two hex colours in OKLab; `desat` (0..1) pulls chroma toward grey for the in-between frame.
export function mix(h1, h2, k, desat = 0) {
  const A = lab(h1), B = lab(h2);
  const L = A[0] + (B[0] - A[0]) * k;
  const c = 1 - desat;
  const a = (A[1] + (B[1] - A[1]) * k) * c;
  const b = (A[2] + (B[2] - A[2]) * k) * c;
  return oklabToRgb([L, a, b]);
}

export const css = ([r, g, b], alpha = 1) =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${alpha})`;

// Pull a colour toward white (used for the neutral mid-transition rim).
export const whiten = ([r, g, b], k) => [r + (1 - r) * k, g + (1 - g) * k, b + (1 - b) * k];

// Same OKLab mix for colours already in 0..1 sRGB (per-pixel use, no hex round trip).
export function mixRgb(c1, c2, k, desat = 0) {
  const A = rgbToOklab(c1), B = rgbToOklab(c2);
  const c = 1 - desat;
  return oklabToRgb([A[0] + (B[0] - A[0]) * k, (A[1] + (B[1] - A[1]) * k) * c, (A[2] + (B[2] - A[2]) * k) * c]);
}

