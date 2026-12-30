// WebGL2 renderer for one glass card, carried over from the [04] study (src/shader.js).
// The fragment shader is the GLSL twin of pixelAt() in model.js; keep the two in step.
// The card is drawn in the study's units (296 x 360), whatever its CSS size.
export const MAX_LAYERS = 8;
/** vec4s per layer; the last holds ox, rot, and the pivot (px, py) it turns about. */
export const STRIDE = 8;
const KIND = { ellipse: 0, band: 1, drop: 2, pool: 3 };

const VS = `#version 300 es
in vec2 aPos;           // 0..1 over the card quad
uniform vec2 uSize;     // the card in study px
out vec2 vLocal;        // card-local study px
void main() {
  vLocal = aPos * uSize;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}`;

/**
 * What a card's layers need beyond an ellipse, one bit each. Each combination is a program of its own:
 * a software renderer runs every branch of a shader for every pixel, so one program for all shapes
 * made every card pay for them (drawing the hero took half as long again).
 */
const WALLS = 1, POOL = 2, DRAWN = 4; // DRAWN: the band and the drop
export const needs = (layers) => layers.reduce((n, L) => n | (L.kind === 'pool' ? POOL : L.kind === 'ellipse' ? (L.ws > 0 ? WALLS : 0) : DRAWN), 0);

const FS = (need) => `#version 300 es
precision highp float;
in vec2 vLocal;
uniform vec3 uBase;          // 0..255
uniform vec4 uL[${MAX_LAYERS * STRIDE}];
uniform int uCount;
uniform vec4 uGlass;         // pitch, m, seamDepth, seamWidth
uniform vec3 uLine;          // groove depth (levels), groove width, seam blur radius
uniform float uD[9];         // measured rib profile: sample offset from the rib centre at s = 0..8
uniform float uA[9];         // and how much of the light survives there
uniform int uTable;
uniform vec4 uSeam2;         // offset, right seam width, groove fraction, on
uniform vec3 uCard;          // w, h, radius
uniform float uPx;           // stage px per device px
uniform float uGlassOn;
uniform vec3 uQuiet;         // readout band: y0, y1 (study px), light kept behind the text
uniform sampler2D uInk;      // ink: a drawing behind the glass over the lights; its alpha is coverage
uniform vec4 uInkP;          // on, strength, mip level (its distance: blur), unused
uniform vec3 uInkCol;        // 0..255
out vec4 outColor;

// clamp first: tanh of a large argument is NaN on some GPUs (it is computed as inf/inf)
float Phi(float x) { x = clamp(x, -6.0, 6.0); return 0.5 * (1.0 + tanh(0.7978845608 * (x + 0.044715 * x * x * x))); }
float soft(float sd, float s) { return Phi(-sd / max(s, 1e-4)); }

float bridge(vec2 at, vec2 a, vec2 b, vec2 fl, float half_, float melt) {
  vec2 pa = (at - a) * fl, ba = (b - a) * fl;
  return exp((half_ - length(pa - clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0) * ba)) / melt);
}

float coverage(int i, float X0, float Y0) {
  int o = i * ${STRIDE};
  vec4 a = uL[o], b = uL[o+1], c = uL[o+2], d = uL[o+3], r = uL[o+${STRIDE - 1}];
  // the light's own frame: slid by ox, turned by rot about (px, py), as layerFrame() in model.js
  float X = X0 - r.x, Y = Y0;
  if (r.y != 0.0) {
    float cr = cos(r.y), sr = sin(r.y), dx = X - r.z, dy = Y - r.w;
    X = r.z + cr * dx + sr * dy; Y = r.w - sr * dx + cr * dy;
  }
  int kind = int(a.x + 0.5);
  float cx = a.y, cy = a.z, sx = a.w, sy = b.x, sigma = b.y, h = b.z, shear = b.w;
  float x = X - shear * (Y - cy);
  if (kind == 0) {
    vec2 q = abs(vec2((x - cx) / max(abs(sx), 4.0), (Y - cy) / max(abs(sy), 4.0))); // sizes never cross zero
    float pn = uL[o+6].w; // superellipse norm, 2 = ellipse
    float dq = pn == 2.0 ? length(q) : pow(pow(q.x, pn) + pow(q.y, pn), 1.0 / pn);
    float cov = soft(dq - 1.0, sigma);
${need & WALLS ? `    // between walls (c = left, right, softness): as shapeCoverage() in model.js
    if (c.z > 0.0) cov *= soft(c.x + c.z - X, 0.5 * c.z) * soft(X - c.y + c.z, 0.5 * c.z);` : ''}
    return cov;
  }
${need & DRAWN ? `  if (kind == 1) {
    vec4 w2 = uL[o+6];
    float yc = c.x + c.y * sin(6.283185307 * x / c.z + c.w) + w2.x * sin(6.283185307 * x / w2.y + w2.z);
    float hh = a.y > 0.5 ? 10.0 + abs(d.x) : d.x;            // band: a.y = 1 when d.x is hq (floor 10 px)
    float sg = b.z != 0.0 ? abs(b.z) / max(abs(hh), 1e-3) : sigma; // band: b.z = edge softness in px
    return soft((abs(Y - yc) - hh) / hh, sg);
  }
  float px = abs((x - cx) / sx), py = -(Y - cy) / sy;
  float bb = 1.0 / h, aa = sqrt(max(1.0 - bb * bb, 1e-6));
  float k = -px * bb + py * aa;
  float sd = k < 0.0 ? length(vec2(px, py)) - 1.0
           : (k > aa * h ? length(vec2(px, py - h)) : px * aa + py * bb - 1.0);
  ${need & POOL ? 'if (kind == 2) ' : ''}return soft(sd, sigma);` : ''}
${need & POOL ? `  // a pool: up to four discs melted together, as in model.js; packLayers() says what sits where
  vec4 w = uL[o+6]; float melt = uL[o+5].w, e = 0.0; vec2 at = vec2(X - cx, Y - cy), fl = vec2(1.0, shear);
  vec3 q0 = vec3(sx, sy, h), q1 = c.xyz, q2 = vec3(c.w, d.x, w.x), q3 = w.yzw;
${[0, 1, 2, 3].map((n) => `  if (q${n}.z > 0.0) e += exp((q${n}.z - length((at - q${n}.xy) * fl)) / melt);`).join('\n')}
  if (r.z > 0.0) { // bridges: r.z half their width, r.w the ring closed
    e += bridge(at, q0.xy, q1.xy, fl, r.z, melt) + bridge(at, q1.xy, q2.xy, fl, r.z, melt) + bridge(at, q2.xy, q3.xy, fl, r.z, melt);
    if (r.w > 0.5) e += bridge(at, q3.xy, q0.xy, fl, r.z, melt);
  }
  return soft(-melt * log(max(e, 1e-30)), sigma);` : '  return 0.0;'}
}

vec3 field(float X, float Y) {
  vec3 P = vec3(0.0); float A = 0.0;
  for (int i = 0; i < ${MAX_LAYERS}; i++) {
    if (i >= uCount) break;
    int o = i * ${STRIDE};
    vec4 d = uL[o+3], e = uL[o+4], f = uL[o+5];
    float cov = coverage(i, X, Y) * d.y;
    vec3 col = e.rgb;
    if (e.a > 0.5) col = mix(col, f.rgb, clamp((Y - d.z) / (d.w - d.z), 0.0, 1.0));
    P = P * (1.0 - cov) + col * cov;
    A = A * (1.0 - cov) + cov;
  }
  if (uInkP.x > 0.5) { // ink over the lights, as fieldAt() in model.js
    float a = clamp(textureLod(uInk, vec2(X / uCard.x, Y / uCard.y), uInkP.z).a, 0.0, 1.0) * uInkP.y;
    P = P * (1.0 - a) + uInkCol * a;
    A = A * (1.0 - a) + a;
  }
  return uBase * (1.0 - A) + P; // unclipped: the seams mix the light before it is clipped
}

void main() {
  vec3 acc = vec3(0.0);
  // seams fade toward a broad average of the light, not toward the card colour
  vec3 T = uBase;
  if (uGlassOn > 0.5 && uLine.z > 0.0) {
    T = 0.25 * (field(vLocal.x - 1.5 * uLine.z, vLocal.y) + field(vLocal.x - 0.5 * uLine.z, vLocal.y)
              + field(vLocal.x + 0.5 * uLine.z, vLocal.y) + field(vLocal.x + 1.5 * uLine.z, vLocal.y));
  }
  const int SS = 4;
  for (int s = 0; s < SS; s++) {
    float u = vLocal.x + uPx * ((float(s) + 0.5) / float(SS) - 0.5);
    float xs = u, alpha = 1.0, line = 0.0, mul = 0.0;
    if (uGlassOn > 0.5 && uSeam2.w > 0.5) {
      float uu = u - uSeam2.x, k = floor(uu / uGlass.x), c = k * uGlass.x + 0.5 * uGlass.x + uSeam2.x;
      float sr = uu - k * uGlass.x, e = min(sr, uGlass.x - sr), sR = uGlass.x - sr;
      xs = c + uGlass.y * (u - c);
      alpha = 1.0 - uGlass.z * (exp(-(sr / uGlass.w) * (sr / uGlass.w)) + exp(-(sR / uSeam2.y) * (sR / uSeam2.y)));
      mul = uSeam2.z * exp(-(e / uLine.y) * (e / uLine.y));
    } else if (uGlassOn > 0.5) {
      float k = floor(u / uGlass.x), c = k * uGlass.x + 0.5 * uGlass.x;
      float e = min(u - k * uGlass.x, (k + 1.0) * uGlass.x - u);
      if (uTable == 1) {
        float sr = u - k * uGlass.x; int i = min(7, int(floor(sr))); float f = sr - float(i);
        xs = c + mix(uD[i], uD[i + 1], f);
        alpha = 1.0 - uGlass.z * exp(-(e / uGlass.w) * (e / uGlass.w));
      } else if (uTable == 2) {
        float sr = u - k * uGlass.x; int i = min(7, int(floor(sr))); float f = sr - float(i);
        xs = c + mix(uD[i], uD[i + 1], f);
        alpha = mix(uA[i], uA[i + 1], f);
      } else {
        xs = c + uGlass.y * (u - c);
        alpha = 1.0 - uGlass.z * exp(-(e / uGlass.w) * (e / uGlass.w));
      }
      line = uLine.x * exp(-(e / uLine.y) * (e / uLine.y));
    }
    vec3 F = field(xs, vLocal.y);
    vec3 v = T + alpha * (F - T);
    acc += clamp(mix(v, uBase, mul) - line, 0.0, 255.0); // the groove pulls the light toward the card, never shades the card
  }
  vec3 px = acc / float(SS);
  if (uQuiet.y > uQuiet.x) px = uBase + (px - uBase) * (1.0 - (1.0 - uQuiet.z) * smoothstep(uQuiet.x, uQuiet.y, vLocal.y));
  vec3 col = px / 255.0;
  // rounded-rect coverage, antialiased over one device px
  vec2 q = abs(vLocal - 0.5 * uCard.xy) - (0.5 * uCard.xy - uCard.z);
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCard.z;
  float cov = clamp(0.5 - sd / uPx, 0.0, 1.0);
  outColor = vec4(col * cov, cov);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export function packLayers(layers) {
  const a = new Float32Array(MAX_LAYERS * STRIDE * 4);
  layers.slice(0, MAX_LAYERS).forEach((L, i) => {
    const o = i * STRIDE * 4;
    const v = [
      KIND[L.kind], L.kind === 'band' ? (L.hq != null ? 1 : 0) : (L.cx ?? 0), L.cy ?? 0, L.sx ?? 1,
      L.sy ?? 1, L.sigma ?? 0, L.kind === 'band' ? (L.soft ?? 0) : (L.h ?? 2), L.shear ?? 0,
      L.y0 ?? 0, L.amp ?? 0, L.lam ?? 1e9, L.phase ?? 0,
      L.hq ?? L.half ?? 1, L.opacity ?? 1, L.g0 ?? 0, L.g1 ?? 1,
      ...L.color, L.color2 ? 1 : 0,
      ...(L.color2 ?? [0, 0, 0]), 0,
      L.amp2 ?? 0, L.lam2 ?? 1e9, L.phase2 ?? 0, L.pn ?? 2,
      L.ox ?? 0, L.rot ?? 0, L.px ?? L.cx ?? 0, L.py ?? L.cy ?? L.y0 ?? 0,
    ];
    if (L.kind === 'ellipse') [v[8], v[9], v[10]] = [L.wl ?? 0, L.wr ?? 0, L.ws ?? 0];
    if (L.kind === 'pool') { // four discs (x, y, r) in the slots the other kinds use for their own shape
      const disc = (n) => [L['x' + n] ?? 0, L['y' + n] ?? 0, L['r' + n] ?? 0];
      [v[3], v[4], v[6]] = disc(1); [v[8], v[9], v[10]] = disc(2); [v[11], v[12], v[24]] = disc(3); [v[25], v[26], v[27]] = disc(4);
      v[7] = L.flat; v[23] = L.melt; v[30] = L.link ?? 0; v[31] = L.ring ?? 0;
    }
    a.set(v, o);
  });
  return a;
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VS);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const programs = new Map();
  /** The program for these needs, built when a pane first asks for it. */
  function program(need) {
    if (programs.has(need)) return programs.get(need);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS(need)));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const U = {};
    for (const n of ['uSize', 'uBase', 'uL', 'uCount', 'uGlass', 'uLine', 'uD', 'uA', 'uTable', 'uSeam2', 'uCard', 'uPx', 'uGlassOn', 'uQuiet', 'uInk', 'uInkP', 'uInkCol']) U[n] = gl.getUniformLocation(prog, n);
    const made = { prog, U, loc: gl.getAttribLocation(prog, 'aPos') };
    programs.set(need, made);
    return made;
  }
  program(DRAWN); // a context that cannot build one says so here, where panes.js catches it

  // one texture per ink source: a shared renderer draws many panes, each may bring its own ink
  const inks = new WeakMap();
  function uploadInk(ink) {
    let t = inks.get(ink.source);
    if (!t) { t = { tex: gl.createTexture(), version: -1 }; inks.set(ink.source, t); }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (ink.version === t.version) return;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink.source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    t.version = ink.version;
  }

  return {
    gl,
    /**
     * state: cardState(); size: the card in study px; radius in study px; px: study px per device px.
     * target: the device px to draw into, from the canvas's bottom-left corner (default: all of it),
     * so one shared canvas can draw panes of any size in turn.
     */
    draw(state, { size, radius, px, glass, glassOn = true, target }) {
      const w = target?.w ?? canvas.width, h = target?.h ?? canvas.height;
      gl.viewport(0, 0, w, h);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.SCISSOR_TEST);
      const { prog, U, loc } = program(needs(state.layers.slice(0, MAX_LAYERS)));
      gl.useProgram(prog);
      gl.enableVertexAttribArray(loc);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(U.uSize, size.w, size.h);
      gl.uniform4f(U.uGlass, glass.pitch, glass.m, glass.seamDepth, glass.seamWidth);
      gl.uniform3f(U.uLine, glass.lineDepth ?? 0, glass.lineWidth ?? 0.5, glass.blurR ?? 0);
      gl.uniform1i(U.uTable, glass.D ? (glass.A ? 2 : 1) : 0);
      gl.uniform4f(U.uSeam2, glass.offset ?? 0, glass.seamWidthR ?? 1, glass.groove ?? 0, glass.seamWidthR != null ? 1 : 0);
      if (glass.D) gl.uniform1fv(U.uD, glass.D);
      if (glass.A) gl.uniform1fv(U.uA, glass.A);
      gl.uniform3f(U.uCard, size.w, size.h, radius);
      gl.uniform1f(U.uPx, px);
      gl.uniform1f(U.uGlassOn, glassOn ? 1 : 0);
      const q = state.quiet;
      gl.uniform3f(U.uQuiet, q ? q.y0 : 0, q ? q.y1 : 0, q ? q.keep : 1);
      gl.uniform3f(U.uBase, ...state.base);
      gl.uniform4fv(U.uL, packLayers(state.layers));
      gl.uniform1i(U.uCount, Math.min(state.layers.length, MAX_LAYERS));
      // ink: { source: a canvas (or image), version: bump it when the canvas is redrawn, color, strength, lod }
      const ink = state.ink;
      if (ink?.source) {
        uploadInk(ink);
        gl.uniform1i(U.uInk, 0);
        gl.uniform4f(U.uInkP, 1, ink.strength ?? 1, ink.lod ?? 0, 0);
        gl.uniform3f(U.uInkCol, ...ink.color);
      } else gl.uniform4f(U.uInkP, 0, 0, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
