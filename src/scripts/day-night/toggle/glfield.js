// Performance pass: the rim field (src/rimfield.js drawRimField) and the page field (src/page.js drawPage) as
// fragment shaders. Same formulas, same pixel grid, same 8-bit rounding as the JavaScript fields they replace;
// study/gl_twin.py compares the two on the harness frames. Without WebGL (or with ?cpu in the URL) main.js keeps
// the JavaScript fields.
import { RIM, rimWindow, fbar, barEnds, BAR_THIN, FAR, GLOW_HOT } from './rimfield.js';
import { PAGE } from './page.js';

// Values by name into a vec4 array (slot i = component i % 4 of element i / 4), with a #define per name.
export function packVec4(names, values, arr, prefix) {
  const data = new Float32Array(Math.ceil(names.length / 4) * 4);
  const defines = names.map((n, i) => {
    data[i] = values[n] ?? 0;
    return `#define ${prefix}${n} ${arr}[${i >> 2}].${'xyzw'[i & 3]}`;
  }).join('\n');
  return { data, defines };
}

export const Q_DEFINES = packVec4(RIM.names, {}, 'uQ', 'Q_').defines;
const NQ = Math.ceil(RIM.names.length / 4);

// The window as a GL scissor box: [x, y from the bottom, width, height]. Only the window is shaded.
export const scissorOf = (w, H) => [w.i0, H - w.j1, w.i1 - w.i0, w.j1 - w.j0];

export function rimUniforms(q, box, r, sLight, speedK, flash, dpr, W, H, track, part = 'all') {
  const P2 = 2 * (2 * (box.w - 2 * r) + 2 * (box.h - 2 * r) + 2 * Math.PI * r);
  const w = rimWindow(box, dpr, W, H, q, part);
  const e = barEnds(q, box, r, sLight, speedK); // thirteenth pass: the bar's span and end points (round caps)
  return {
    uQ: packVec4(RIM.names, q, 'uQ', 'Q_').data,
    uBox: new Float32Array([box.x, box.y, box.w, box.h]),
    uM: new Float32Array([r, sLight, speedK, flash]),
    uN: new Float32Array([P2, fbar(q, P2), dpr, H]),
    uWin: new Float32Array([w.i0, w.i1, w.j0, w.j1]),
    uE: new Float32Array([e.A.x, e.A.y, e.B.x, e.B.y]),
    uP: new Float32Array([{ all: 0, near: 1, far: 2 }[part], FAR.dn, FAR.db, q.gH ?? 0]),
    uG: new Float32Array([e.glow.A.x, e.glow.A.y, e.glow.B.x, e.glow.B.y]), // round two: the glow's spine ends
    uS: new Float32Array([e.uA, e.uB, track ? track.r : 0, track ? 1 : 0]),
    uT: new Float32Array(track ? [track.x, track.y, track.w, track.h] : [0, 0, 0, 0]), // the well (thirteenth pass)
  };
}

const themeVec = (th) => {
  const T = PAGE[th], k0 = PAGE.knobCentre[th], g0 = T.glows[0], g1 = T.glows[1];
  return [...T.c0, PAGE.restAngle[th], ...T.gx, k0[0], ...T.gy, k0[1],
    g0.ox, g0.oy, g0.sx, g0.sy, g0.pw, ...g0.col, g1.ox, g1.oy, g1.sx, g1.sy, g1.pw, ...g1.col, g0.am ?? 0, 0, 0, 0];
};
export function pageUniforms(ps, step, H) {
  return {
    uA: new Float32Array(themeVec(ps.src)), uB: new Float32Array(themeVec(ps.dst)),
    uS: new Float32Array([ps.kx, ps.ky, ps.ang, ps.k]), uT: new Float32Array([ps.desat, step, H, 0]),
  };
}

// ---- the rim field: src/rimfield.js arcAndDist, rayS, blendU, cover, barOffset, spineDist, layerAlphas, flashAt and
// drawRimField (thirteenth pass: objects) ----
export const RIM_FRAG = `precision highp float;
uniform vec4 uQ[${NQ}];
uniform vec4 uBox; // knob x, y, w, h (canvas CSS px)
uniform vec4 uM;   // radius, light arc length, speedK, flash
uniform vec4 uN;   // perimeter (video px), outline mean of the pool, dpr, canvas height (device px)
uniform vec4 uWin; // i0, i1, j0, j1 (device px)
uniform vec4 uE;   // bar end points A (x, y), B (x, y), canvas CSS px
uniform vec4 uS;   // bar span uA, uB (video px), track radius (CSS px), 1 if the track is given
uniform vec4 uT;   // track x, y, w, h (canvas CSS px)
uniform vec4 uP;   // part (0 all, 1 near, 2 far), FAR.dn, FAR.db, glow whitening gH (round two)
uniform vec4 uG;   // glow spine end points A (x, y), B (x, y), canvas CSS px (round two: the bar's half-lit span)
${Q_DEFINES}
const float PI = 3.141592653589793;

vec2 arcAndDist(float X, float Y, float x, float y, float w, float h, float r) {
  float sw = w - 2.0 * r, sh = h - 2.0 * r, q = PI * r / 2.0;
  float x0 = x + r, x1 = x + w - r, y0 = y + r, y1 = y + h - r;
  float cx = min(x1, max(x0, X)), cy = min(y1, max(y0, Y));
  float vx = X - cx, vy = Y - cy;
  if (vx == 0.0 && vy == 0.0) {
    float dt = Y - y, db = y + h - Y, dl = X - x, dr = x + w - X;
    float m = min(min(dt, db), min(dl, dr));
    float s;
    if (m == dt) s = cx - x0;
    else if (m == dr) s = sw + q + (cy - y0);
    else if (m == db) s = sw + q + sh + q + (x1 - cx);
    else s = 2.0 * sw + 3.0 * q + sh + (y1 - cy);
    return vec2(-m, s);
  }
  if (vx == 0.0) return vy < 0.0 ? vec2(-vy - r, X - x0) : vec2(vy - r, sw + 2.0 * q + sh + (x1 - X));
  if (vy == 0.0) return vx > 0.0 ? vec2(vx - r, sw + q + (Y - y0)) : vec2(-vx - r, 2.0 * sw + 3.0 * q + sh + (y1 - Y));
  float d = sqrt(vx * vx + vy * vy) - r, a = atan(vy, vx);
  float s;
  if (vx > 0.0 && vy < 0.0) s = sw + r * (a + PI / 2.0);
  else if (vx > 0.0) s = sw + q + sh + r * a;
  else if (vy > 0.0) s = 2.0 * sw + 2.0 * q + sh + r * (a - PI / 2.0);
  else s = 2.0 * sw + 3.0 * q + 2.0 * sh + r * (a + PI);
  return vec2(d, s);
}
float rayS(float X, float Y, float x, float y, float w, float h, float r) {
  float cx = x + w / 2.0, cy = y + h / 2.0, hw = w / 2.0;
  float vx = X - cx, vy = Y - cy;
  float ax = max(abs(vx), 1e-9), ay = max(abs(vy), 1e-9);
  float t = hw / max(ax, ay);
  if (min(t * ax, t * ay) > hw - r) {
    float c0 = hw - r, A = ax * ax + ay * ay, B = -2.0 * c0 * (ax + ay), C = 2.0 * c0 * c0 - r * r;
    t = (-B + sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A);
  }
  return arcAndDist(cx + sign(vx) * t * ax * 0.9999, cy + sign(vy) * t * ay * 0.9999, x, y, w, h, r).y;
}
float wrapP(float v, float P) { return mod(v + P / 2.0, P) - P / 2.0; }
float blendU(float d, float uNear, float uRay, float P) {
  float w = clamp(-d / 30.0, 0.0, 1.0);
  w = w * w * (3.0 - 2.0 * w);
  return uRay + (1.0 - w) * wrapP(uNear - uRay, P);
}
float fu(float u, float L, float p) { return exp(-pow(abs(u / max(abs(L), 1e-3)), max(abs(p), 0.2))); }
float gauss(float x, float w) { float s = max(abs(w), 0.3); return exp(-(x * x) / (2.0 * s * s)); }
float c01(float v) { return clamp(v, 0.0, 1.0); }
float cover(float x, float soft, float aa) { float t = c01(x / max(soft, aa) + 0.5); return t * t * (3.0 - 2.0 * t); }
float trackDist(float X, float Y) {
  float r = uS.z, qx = abs(X - (uT.x + uT.z / 2.0)) - (uT.z / 2.0 - r), qy = abs(Y - (uT.y + uT.w / 2.0)) - (uT.w / 2.0 - r);
  return length(vec2(max(qx, 0.0), max(qy, 0.0))) + min(max(qx, qy), 0.0) - r;
}
// normalAngle and sheen (round two): the glass edge's fixed lobe
float normalAngle(float X, float Y, float bx, float by, float bw, float bh, float r) {
  float nx = X - clamp(X, bx + r, bx + bw - r), ny = Y - clamp(Y, by + r, by + bh - r);
  if (nx == 0.0 && ny == 0.0) {
    float dl = X - bx, dr = bx + bw - X, dt = Y - by, db = by + bh - Y, m = min(min(dl, dr), min(dt, db));
    if (m == dt) { nx = 0.0; ny = -1.0; } else if (m == db) { nx = 0.0; ny = 1.0; } else if (m == dl) { nx = -1.0; ny = 0.0; } else { nx = 1.0; ny = 0.0; }
  }
  if (ny == 0.0) return nx < 0.0 ? 180.0 : 0.0; // atan(+-0, x < 0) is not reliable on every GPU
  float a = atan(-ny, nx) * 180.0 / PI;
  return a < 0.0 ? a + 360.0 : a;
}
float sheen(float th) {
  float dth = mod(mod(th - Q_sth, 360.0) + 540.0, 360.0) - 180.0;
  return exp(-(dth * dth) / (2.0 * max(Q_sw, 1.0) * max(Q_sw, 1.0)));
}
float barOffset(float u, float a, float b) {
  float v = clamp((u - (a + b) / 2.0) / max((b - a) / 2.0, 1e-6), -1.0, 1.0);
  return Q_bo + Q_bt * v * v;
}

void main() {
  float i = floor(gl_FragCoord.x), j = floor(uN.w - gl_FragCoord.y);
  if (i < uWin.x || i >= uWin.y || j < uWin.z || j >= uWin.w) { gl_FragColor = vec4(0.0); return; }
  float dpr = uN.z, P2 = uN.x, aa = 2.0 / dpr;
  float X = gl_FragCoord.x / dpr, Y = (uN.w - gl_FragCoord.y) / dpr;
  float bx = uBox.x, by = uBox.y, bw = uBox.z, bh = uBox.w, r = uM.x, sLight = uM.y;
  vec2 g = arcAndDist(X, Y, bx, by, bw, bh, r);
  float d = 2.0 * g.x;
  float uNear = wrapP(2.0 * (g.y - sLight), P2);
  float ub = wrapP(uNear - Q_u0, P2);
  // barTaper (round two): the ends thin and fade over bT; the glow is measured from the half-lit span
  float ts = min(ub - uS.x, uS.y - ub), tS = 1.0, h = 0.0;
  if (Q_bT > 0.0) { float t1 = c01(ts / Q_bT); tS = t1 * t1 * (3.0 - 2.0 * t1); h = Q_bT / 2.0; }
  float wk = ${BAR_THIN.toFixed(6)} + ${(1 - BAR_THIN).toFixed(6)} * tS;
  float gA = uS.x + h, gB = uS.y - h, sg;
  if (ub >= gA && ub <= gB) sg = abs(d - barOffset(ub, gA, gB));
  else sg = 2.0 * min(length(vec2(X, Y) - uG.xy), length(vec2(X, Y) - uG.zw));
  float cout = cover(d, 0.0, aa);
  float wall = 1.0, dT = 0.0;
  if (uS.w > 0.5) { dT = 2.0 * trackDist(X, Y); wall = exp(-max(dT, 0.0) / max(Q_gw, 0.3)); }
  // glowAlpha and glowColour (round two): whitened and brightened next to the bar at the grey frame
  float gHot = uP.w * exp(-sg / ${GLOW_HOT.toFixed(1)});
  float aG0 = c01(Q_ga) * ((1.0 - c01(Q_gm)) * exp(-sg / max(Q_gl1, 0.3)) + c01(Q_gm) * exp(-sg / max(Q_gl2, 0.3)));
  float aG = (aG0 + (1.0 - aG0) * gHot) * cout * wall;
  vec3 cG = vec3(Q_Cgr, Q_Cgg, Q_Cgb);
  cG += (255.0 - cG) * gHot;
  // lipAlpha (round two): the lip catching the glow, near the knob only (drawn on the full-resolution canvas)
  float lip = 0.0;
  if (uS.w > 0.5 && Q_lc > 0.0) {
    float t2 = c01((d - ${(FAR.dn - FAR.db).toFixed(1)}) / ${FAR.db.toFixed(1)}), w2 = 1.0 - t2 * t2 * (3.0 - 2.0 * t2);
    if (w2 > 0.0) lip = c01(Q_lc) * gauss(dT - Q_le, Q_lw) * (aG0 + (1.0 - aG0) * gHot) * cout * w2 * tS;
  }
  // the glow split (round two, src/rimfield.js FAR, nearWeight, glowSplit): uP.x 0 all, 1 near, 2 far
  if (uP.x > 0.5) {
    float t = c01((d - (uP.y - uP.z)) / uP.z), w = 1.0 - t * t * (3.0 - 2.0 * t);
    float nA = aG * w, den = 1.0 - nA;
    if (uP.x > 1.5) {
      float fA = den > 1e-9 ? c01((aG - nA) / den) : 0.0;
      if (d < uP.y - uP.z || fA < 1.0 / 512.0) { gl_FragColor = vec4(0.0); return; }
      vec3 g8 = floor(clamp(cG, 0.0, 255.0) + 0.5) / 255.0;
      float f8 = floor(fA * 255.0 + 0.5) / 255.0;
      gl_FragColor = vec4(g8 * f8, f8);
      return;
    }
    aG = 1.0 - (1.0 - nA) * (1.0 - lip);
  } else aG = 1.0 - (1.0 - aG) * (1.0 - lip);
  float uRay = d < 0.0 ? wrapP(2.0 * (rayS(X, Y, bx, by, bw, bh, r) - sLight), P2) : uNear;
  float u = blendU(d, uNear, uRay, P2) - Q_u0;
  float rho = max(abs(X - (bx + bw / 2.0)), abs(Y - (by + bh / 2.0))) / (bw / 2.0) / 0.5;
  rho = rho >= 1.0 ? 1.0 : rho * rho * (3.0 - 2.0 * rho);
  float v = clamp((by + (2.0 / 3.0) * bh - Y) / (bh / 3.0), 0.0, 1.0);
  float flash = uM.w * v * v * (3.0 - 2.0 * v);
  // spineDist
  float sd;
  if (ub >= uS.x && ub <= uS.y) sd = abs(d - barOffset(ub, uS.x, uS.y));
  else sd = 2.0 * min(length(vec2(X, Y) - uE.xy), length(vec2(X, Y) - uE.zw));

  // layerAlphas
  float cin = cover(-d, 0.0, aa), din = min(d, 0.0);
  float al[7];
  al[0] = c01(Q_a4) * (rho * fu(u, Q_L4, Q_p4) + (1.0 - rho) * uN.y) * exp(din / max(abs(Q_lam4), 0.3)) * cin;
  al[1] = c01(Q_a3) * fu(u, Q_L3, Q_p3) * gauss(d - Q_e0, Q_we) * cin;
  float sh = Q_ss > 0.0 ? Q_ss * sheen(normalAngle(X, Y, bx, by, bw, bh, r)) : 0.0;
  al[2] = c01(c01(Q_sa0) + (c01(Q_sa1) - c01(Q_sa0)) * fu(u, Q_sL, Q_sp) + sh) * exp(din / max(abs(Q_sl), 0.3)) * cin;
  al[3] = aG;
  al[4] = c01(Q_a5) * gauss(d - Q_e5, Q_w5) * cout;
  al[5] = c01(Q_ab) * tS * cover(Q_bw * wk * (1.0 + 0.8 * flash) - sd, Q_bs, aa);
  al[6] = c01(Q_ak) * tS * cover(Q_kw * wk * (1.0 + 0.8 * flash) - sd, Q_ks, aa);
  vec3 col[7];
  col[0] = vec3(Q_C4r, Q_C4g, Q_C4b); col[1] = vec3(Q_C3r, Q_C3g, Q_C3b); col[2] = vec3(Q_Csr, Q_Csg, Q_Csb);
  col[3] = cG; col[4] = vec3(Q_C5r, Q_C5g, Q_C5b); col[5] = vec3(Q_Cbr, Q_Cbg, Q_Cbb);
  col[6] = vec3(Q_Ckr, Q_Ckg, Q_Ckb);
  float A = 0.0;
  vec3 C = vec3(0.0); // premultiplied
  for (int l = 0; l < 7; l++) {
    float a = al[l];
    if (a <= 0.0) continue;
    C = col[l] * a + C * (1.0 - a);
    A = a + A * (1.0 - a);
  }
  if (A < 1.0 / 512.0) { gl_FragColor = vec4(0.0); return; }
  // as putImageData: 8-bit straight colour and alpha, then premultiplied
  vec3 c8 = floor(clamp(C / A, 0.0, 255.0) + 0.5) / 255.0;
  float a8 = floor(A * 255.0 + 0.5) / 255.0;
  gl_FragColor = vec4(c8 * a8, a8);
}
`;

// ---- the page field: src/page.js pageColor and pageMix, src/color.js mixRgb ----
export const PAGE_FRAG = `precision highp float;
uniform vec4 uA[8]; // source theme: c0 + restAngle, gx + knob x, gy + knob y, glow 0 (ox oy sx sy, pw col), glow 1,
                    // glow 0's angular fall am (round two)
uniform vec4 uB[8]; // destination theme, same layout
uniform vec4 uS;    // knob centre x, y (video px), light angle (deg), k
uniform vec4 uT;    // desat, step (video px per canvas px), canvas height (px), 0
const float PI = 3.141592653589793;

vec3 pageColor(vec4 t0, vec4 t1, vec4 t2, vec4 t3, vec4 t4, vec4 t5, vec4 t6, vec4 t7, float x, float y) {
  vec3 o = t0.xyz + t1.xyz * (x - 718.0) + t2.xyz * (y - 539.0);
  float d = (uS.z - t0.w) * PI / 180.0;
  float dx = x - uS.x, dy = y - uS.y;
  float xl = dx * cos(d) - dy * sin(d), yl = dx * sin(d) + dy * cos(d);
  float a = (xl - t3.x) / t3.z, b = (yl - t3.y) / t3.w;
  float f = exp(-pow(a * a + b * b, t4.x / 2.0));
  if (t7.x > 0.0) {
    float rr = length(vec2(xl, yl)), oo = length(t3.xy);
    float c = rr > 0.0 && oo > 0.0 ? (xl * t3.x + yl * t3.y) / (rr * oo) : 1.0;
    f *= pow(max((1.0 + c) / 2.0, 0.0), t7.x);
  }
  o += f * t4.yzw;
  a = (x - t1.w - t5.x) / t5.z; b = (y - t2.w - t5.y) / t5.w;
  o += exp(-pow(a * a + b * b, t6.x / 2.0)) * t6.yzw;
  return o;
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
void main() {
  float x = gl_FragCoord.x * uT.y, y = (uT.z - gl_FragCoord.y) * uT.y;
  float k = uS.w;
  vec3 c = pageColor(uA[0], uA[1], uA[2], uA[3], uA[4], uA[5], uA[6], uA[7], x, y);
  if (k > 0.0) {
    vec3 b = pageColor(uB[0], uB[1], uB[2], uB[3], uB[4], uB[5], uB[6], uB[7], x, y);
    if (k >= 1.0) c = b;
    else {
      vec3 A = oklab(c / 255.0), B = oklab(b / 255.0);
      float s = 1.0 - uT.x;
      c = srgb(vec3(A.x + (B.x - A.x) * k, (A.y + (B.y - A.y) * k) * s, (A.z + (B.z - A.z) * k) * s)) * 255.0;
    }
  }
  gl_FragColor = vec4(floor(clamp(c, 0.0, 255.0) + 0.5) / 255.0, 1.0);
}
`;

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

// One full-canvas triangle running `frag`. Returns null where WebGL or the shader is not available; the canvas
// then has a WebGL context, so the caller passes a fresh canvas and keeps its own for the 2D fallback.
export function glField(canvas, frag, onRestore) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  let prog = null;
  const locs = new Map();
  const build = () => {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, frag);
    if (!v || !f) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, v); gl.attachShader(prog, f);
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return false; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    locs.clear();
    return true;
  };
  if (!build()) return null;
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { if (build()) onRestore?.(); });
  return {
    // scissor: [x, y, w, h] in GL pixels; the rest of the canvas is cleared to transparent
    draw(U, scissor) {
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (scissor) {
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(...scissor);
      }
      gl.useProgram(prog);
      for (const k in U) {
        if (!locs.has(k)) locs.set(k, gl.getUniformLocation(prog, k));
        gl.uniform4fv(locs.get(k), U[k]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
