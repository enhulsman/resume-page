// Timing and particle paths for the glyph dissolve. Times in ms (1x speed).
// Values come from ref/MEASURED.md (30 fps reading of the reference).

// t = 0 is the last rest frame (frame 36 of the reference, day to night).
export const TIMING = {
  break: { start: 0, dur: 150, spread: 90 }, // leading edge first; the glyph is still legible at frame 39
  knob: { start: 0, impact: 250 }, // fourth pass: fitted to the glyph position after impact (was 233, frame 43)
  theme: { start: 76, dur: 118 }, // fourth pass: sine ease fitted to the page level (was 85/100 cubic, MAE 0.067 -> 0.022)
  light: { start: 100, whip: 367, tau: 180, lag: 0.06 }, // see lightProgress
  // core first, rays last. Tenth pass (study/glyph_corr.py, glyph shape against the landed glyph): a damped landing
  // (LAND.tau) over 200 ms with 100 ms of core-to-rays spread, and day to night 16 ms later than night to day
  // (lag, keyed by the theme it leaves). Was start 145, dur 160, spread 50, an in-out landing for both.
  gather: { start: 106, dur: 200, spread: 100, lag: { day: 16, night: 0 } },
  jitter: 20,
};
TIMING.total = TIMING.gather.start + Math.max(0, ...Object.values(TIMING.gather.lag)) + TIMING.gather.spread + TIMING.jitter + TIMING.gather.dur;
// The light and the squash settle slowly; keep the transition alive until both are done.
TIMING.end = Math.max(TIMING.total, 1000);

// Share of the light's journey done at time t, from the strip centroid measured on every frame
// (frames 36-63 day to night, 7-35 night to day). It hangs back a little while the knob launches,
// swings at a steady rate (about 0.45 deg/ms) until just after the knob hits the end, then settles slowly.
export function lightProgress(t) {
  const { start, whip, tau, lag } = TIMING.light;
  if (t >= TIMING.end) return 1;
  const back = t > 0 && t < 200 ? -lag * Math.sin((Math.PI * t) / 200) : 0;
  const atWhip = 0.61;
  let p;
  if (t <= start) p = 0;
  else if (t <= whip) {
    const u = (t - start) / (whip - start);
    p = atWhip * (u < 0.15 ? (u * u) / 0.3 : u - 0.075) / (1 - 0.075); // soft start, then linear
  } else {
    const rest = (1 - atWhip) * Math.exp(-(t - whip) / tau);
    const leftAtEnd = (1 - atWhip) * Math.exp(-(TIMING.end - whip) / tau);
    p = 1 - rest + leftAtEnd * ((t - whip) / (TIMING.end - whip)); // lands exactly on 1 at the end
  }
  return p + back;
}

// ---- knob squash and stretch ----
// Edges measured on frames 36-55 (ref/MEASURED.md), in CSS px along the travel direction.
export const KNOB_TRAVEL = 142; // 295 track - 2 x 9 inset - 135 knob
const OVERSHOOT = 7.4; // front edge runs into the inset, then settles back (tau 28 ms)
const STRETCH = 23; // extra width while travelling (+16 %)
const SQUASH = 13.9; // width lost after impact (-10 %)
const FOLD = 136, RELAX = 247; // ms: stretch folds into the squash, which holds and then eases back (fourth pass)

// Width change over time: stretch at launch, hold, fold into a squash at impact, relax slowly.
export function widthDelta(t) {
  const TI = TIMING.knob.impact;
  if (t <= 0) return 0;
  if (t < STRETCH_IN) { const v = t / STRETCH_IN; return STRETCH * v * v * (3 - 2 * v); } // sixth pass: arrives over 60 ms
  if (t <= TI) return STRETCH;
  if (t <= TI + FOLD) {
    const u = (t - TI) / FOLD;
    return STRETCH - (STRETCH + SQUASH) * (1 - (1 - u) ** 3);
  }
  // cosine ease back: the reference holds near the squash, then returns (an exponential returned too early)
  const v = Math.min(1, (t - TI - FOLD) / RELAX);
  return -SQUASH * 0.5 * (1 + Math.cos(Math.PI * v));
}

// Displacement of the front (lead) and back (trail) edges, 0 at start, KNOB_TRAVEL at rest.
// Slide share at u = t / impact (sixth pass: knob edges tracked on all six switches, study/edges_track.py
// and study/fit_slide.py): a sine ease started before the click, raised to a power, rescaled to run 0..1.
// The knob barely moves in the first frame, then runs fast and is still moving at impact. The two
// directions differ: day to night gets going sooner (centre MAE 6.8 to 2.8 CSS px), night to day
// later and harder (5.5 to 3.8).
const SLIDE = { day: { t0: -43, p: 1.34 }, night: { t0: -105, p: 2.46 } }; // keyed by the theme it leaves
const STRETCH_IN = 60;
function slide(u, from = 'day') {
  const TI = TIMING.knob.impact, { t0, p } = SLIDE[from] ?? SLIDE.day;
  const g = (x) => (0.5 * (1 - Math.cos((Math.PI * (x * TI - t0)) / (TI - t0)))) ** p;
  return (g(u) - g(0)) / (g(1) - g(0));
}
export function knobEdges(t, from = 'day') {
  const TI = TIMING.knob.impact, D = KNOB_TRAVEL;
  let lead;
  if (t <= 0) lead = 0;
  else if (t <= TI) lead = (D + OVERSHOOT) * slide(t / TI, from); // holds, accelerates, runs fast, still moving at impact
  else lead = D + OVERSHOOT * Math.exp(-(t - TI) / 28);
  return { lead, trail: lead - widthDelta(t) };
}

// The knob box of a slide t ms in (moved from main.js, eleventh pass): front edge slides and overshoots, back edge lags
// (stretch) then squashes. tr: { from, to, kTo?, x0: knob left at the start, scale: distance / KNOB_TRAVEL };
// G: { X: knob left at rest per theme, top, size } in CSS px.
export function slideBox(t, tr, G) {
  const K = G.size, target = G.X[tr.kTo ?? tr.to];
  const dir = Math.sign(target - tr.x0) || 1;
  // a slide longer than the track (an interruption caught past a rest: up to 1.11 x) takes that much longer, so it
  // never runs faster than a plain switch; a shorter one keeps the plain timing
  const e = knobEdges((t - TIMING.knob.start) / Math.max(1, tr.scale), tr.from);
  const soft = Math.min(1, tr.scale * 1.6); // a short hop squashes less
  const lead = e.lead * tr.scale, trail = lead - (e.lead - e.trail) * soft;
  const left = dir > 0 ? tr.x0 + trail : tr.x0 - lead;
  const right = dir > 0 ? tr.x0 + K + lead : tr.x0 + K - trail;
  const w = right - left;
  const h = K * Math.sqrt(K / w); // keep the area: wider is shorter
  return { left, w, h, top: G.top + (K - h) / 2 };
}

// Rim light rest angles, degrees counter-clockwise from +x (screen up is +y).
export const LIGHT = { day: 85.4, night: 266.1 }; // fourth pass: centroid of the rest medians (was 82, 270)

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const phase = (t, seg) => clamp01((t - seg.start) / seg.dur);
export const easeOut = (u) => 1 - (1 - u) ** 3;
export const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
// Share of the colour change at t (page, glass, light and ink all follow it).
export const themeK = (t) => 0.5 * (1 - Math.cos(Math.PI * phase(t, TIMING.theme)));
export const easeOutSine = (u) => Math.sin((u * Math.PI) / 2);
export const easeInOutBack = (u, s = 0.7) => {
  const c = s * 1.525;
  return u < 0.5
    ? ((2 * u) ** 2 * ((c + 1) * 2 * u - c)) / 2
    : ((2 * u - 2) ** 2 * ((c + 1) * (u * 2 - 2) + c) + 2) / 2;
};
export const easeOutBack = (u, s = 0.9) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
const lerp = (a, b, k) => a + (b - a) * k;

// The light always turns counter-clockwise: the next angle congruent to the theme's rest angle.
export function orbitTo(angle, theme) {
  const base = LIGHT[theme];
  let target = base + 360 * Math.ceil((angle - base) / 360);
  if (target <= angle) target += 360;
  return target;
}

// Direction the light is heading as it leaves `angle`: the glyph breaks on that side first.
export function leadFrom(angle) {
  const a = ((angle + 60) * Math.PI) / 180;
  return { x: Math.cos(a), y: -Math.sin(a) };
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pairCells(from, to, seed = 1, lead = { x: 1, y: 0 }, leaving = null) { // leaving: the theme it leaves
  const rnd = mulberry32(seed);
  // Pair roughly by angle around the centre, with noise, so paths swirl locally rather than cross.
  const order = (cells) =>
    cells
      .map((c) => ({ c, k: Math.atan2(c.y, c.x) + (rnd() - 0.5) * 1.6 }))
      .sort((p, q) => p.k - q.k)
      .map((p) => p.c);
  const A = order(from);
  const B = order(to);
  const n = Math.max(A.length, B.length);

  // Spread the shorter list evenly across the longer one, leaving nulls in between.
  const spread = (list) => {
    const out = new Array(n).fill(null);
    list.forEach((c, i) => (out[Math.floor((i * n) / list.length)] = c));
    return out;
  };
  const As = A.length === n ? A : spread(A);
  const Bs = B.length === n ? B : spread(B);

  const projs = from.map((c) => c.x * lead.x + c.y * lead.y);
  const pMin = Math.min(...projs), pMax = Math.max(...projs);
  const rMax = Math.max(...to.map((c) => Math.hypot(c.x, c.y)));

  return As.map((a, i) => {
    const b = Bs[i];
    const s = a ?? b, e = b ?? a;
    const ang = rnd() * Math.PI * 2;
    const rad = 0.8 + rnd() * 2.5;
    const scatter = { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad };
    // The cloud keeps the glyph's size and swirls: the halfway point is the midpoint of start and
    // end, turned counter-clockwise (the light's direction) around the centre, pushed out a little.
    const sw = 0.45 + rnd() * 0.35;
    const hx = (s.x + e.x) / 2, hy = (s.y + e.y) / 2, push = 1.15;
    const mid = {
      x: (hx * Math.cos(sw) + hy * Math.sin(sw)) * push + scatter.x,
      y: (-hx * Math.sin(sw) + hy * Math.cos(sw)) * push + scatter.y,
    };
    const drift = { x: (rnd() - 0.5) * 1.5, y: (rnd() - 0.5) * 1.5 };
    const lead01 = a ? (a.x * lead.x + a.y * lead.y - pMin) / (pMax - pMin || 1) : rnd();
    const r01 = b ? Math.hypot(b.x, b.y) / (rMax || 1) : rnd();
    return {
      a, b, scatter, mid, drift,
      swing: 0.3 + rnd() * 0.35, // radians of arc while landing
      breakDelay: TIMING.break.spread * (1 - lead01) + rnd() * TIMING.jitter,
      gatherDelay: (TIMING.gather.lag?.[leaving] ?? 0) + TIMING.gather.spread * r01 + rnd() * TIMING.jitter,
    };
  });
}

// Position (cells), alpha, scale and landing progress of one particle at time t (ms).
// LAND: the landing ease's overshoot (easeInOutBack s) and how much of the swing is left near the spot (tenth
// pass: mutable like TIMING so study/gather_proxy.mjs can try values; the page never changes it).
export const LAND = { back: 0.7, swingPow: 1, tau: 0.12 };
// Critically damped approach from rest (tau: share of the landing time), rescaled to end on 1: the cell gets near
// its spot early and creeps in, instead of easing in and out.
const damped = (u, tau) => { const f = (x) => 1 - (1 + x / tau) * Math.exp(-x / tau); return f(clamp01(u)) / f(1); };
const SHIVER = 0.4; // cells
const smoothstep01 = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export function particleAt(p, t) {
  const brk = { start: TIMING.break.start + p.breakDelay, dur: TIMING.break.dur };
  const gat = { start: TIMING.gather.start + p.gatherDelay, dur: TIMING.gather.dur };
  const u = easeInOut(phase(t, brk)); // holds its shape, then lets go (legible until about frame 39)
  const hold = phase(t, { start: brk.start + brk.dur, dur: Math.max(1, gat.start - brk.start - brk.dur) });
  const v = LAND.tau ? damped(phase(t, gat), LAND.tau) : easeInOutBack(phase(t, gat), LAND.back); // unhurried, with a little swing past the spot and back

  // Shiver: at launch every cell shifts a little in its own direction while the shape holds (fourth
  // pass: reference frame 8, 45 ms in, all cells 0.2-0.4 cells off their spots, the moon still whole).
  const sh = SHIVER * smoothstep01(t / 90);
  const sl = Math.hypot(p.scatter.x, p.scatter.y) || 1;
  const start = p.a ? { x: p.a.x + (p.scatter.x / sl) * sh, y: p.a.y + (p.scatter.y / sl) * sh } : p.mid;
  const m = { x: p.mid.x + p.drift.x * hold, y: p.mid.y + p.drift.y * hold };
  const broken = { x: lerp(start.x, m.x, u), y: lerp(start.y, m.y, u) };
  const end = p.b ?? m;
  // Swing: while landing, the cell sweeps around the centre (counter-clockwise, with the light)
  // and comes back onto its spot, so it arcs in rather than sliding straight.
  const lx = lerp(broken.x, end.x, v), ly = lerp(broken.y, end.y, v);
  const sa = p.swing * Math.sin(Math.PI * Math.min(1, Math.max(0, v)) ** LAND.swingPow);
  const x = lx * Math.cos(sa) + ly * Math.sin(sa);
  const y = -lx * Math.sin(sa) + ly * Math.cos(sa);

  let alpha = 1;
  if (!p.a) alpha = clamp01((t - (brk.start + brk.dur * 0.5)) / 80);
  if (!p.b) alpha = Math.min(alpha, 1 - phase(t, { start: gat.start, dur: gat.dur * 0.6 }));
  if (t <= 0 && !p.a) alpha = 0;
  if (t >= TIMING.total) alpha = p.b ? 1 : 0;

  const scale = 1 - 0.25 * Math.sin(Math.PI * Math.max(u * (1 - v), 0));
  return { x, y, alpha, scale, land: v, lift: u };
}

// ---- dragging ----
// A held knob scrubs the switch: q = 0 at the knob's start, 1 at the far end.
// The glyph timeline is mapped so the middle of the track is the fullest cloud; colours pass the
// grey moment at the middle. light: the knob's share of the track, which grabAngle maps the light from when no lag
// state is given (the grab's own bookkeeping, and test/reclick.test.js's model of a wobbled click). Fourteenth pass:
// the light main.js draws aims at the colour's share k instead and trails it (dragAim, LAG); sixteenth pass: at the
// mean of q and k (aimShare), so it arrives with the knob.
const CLOUD_T = 190;
const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export function dragView(q) {
  q = clamp01(q);
  const glyphT = q <= 0.5 ? (q / 0.5) * CLOUD_T : CLOUD_T + ((q - 0.5) / 0.5) * (TIMING.total - CLOUD_T);
  return { glyphT, k: smooth(0.2, 0.8, q), light: q };
}
export const releaseWillComplete = (q) => q >= 0.5;

// ---- grabbing the knob (eleventh pass) ----
// Owner: "it freezes shortly and only after half a second or so starts moving along". Pointer moves were ignored
// while any motion was alive, the light's settle included (1000 ms; the knob looks still from about 620 ms), and
// inside a 4 px dead zone. Now the first pointer move grabs the knob as it is drawn, at rest or mid-flight.
// V: the view being drawn (main.js view()); G: { X: knob left at rest per theme, top, size } in CSS px.
// shape0: the shape the drag would draw at the grab (dragShape, still).
// When V shows one theme (colour and glyph done, or not begun) the drag runs from it to the other theme; part way
// through a switch it keeps that switch's themes, cells and light angles. The knob's centre follows the pointer
// exactly from the grab on; colour, glyph time, light and the knob's shape start where they were drawn and fade
// into the drag's own over GRAB_FADE ms (150: a whole colour change spread over it turns no faster than a plain
// switch's steepest, 1.5 / 150 against pi / 2 / 118 per ms).
export const GRAB_FADE = 150;
const otherTheme = (th) => (th === 'day' ? 'night' : 'day');
export function grabPlan(V, G, shape0) {
  const shown = V.k >= 1 && V.gt >= TIMING.total ? V.dst : V.k <= 0 && V.gt <= 0 ? V.src : null;
  const from = shown ?? V.src, to = shown ? otherTheme(shown) : V.dst;
  const angleFrom = shown ? restNear(V.ang, from) : V.srcAng;
  const angleTo = shown ? orbitTo(angleFrom, to) : V.dstAng;
  const dir = Math.sign(G.X[to] - G.X[from]) || 1, travel = Math.abs(G.X[to] - G.X[from]);
  const q0 = ((V.box.left + V.box.w / 2 - G.size / 2 - G.X[from]) * dir) / travel; // the drawn centre, on the track
  const d = dragView(q0);
  // Colour and glyph time as drawn, in the drag's own frame (from -> to). Twelfth pass: when V shows its dst theme
  // (k 1, glyph landed), the drag runs from that theme, where it is k 0 and glyph time 0 with the drag's new pairs;
  // V.k and V.gt were taken over unchanged, so the colour snapped to the other theme on the grab.
  const k0 = shown ? 0 : V.k, gt0 = shown ? 0 : V.gt;
  return {
    from, to, shown, pairs: shown ? null : V.pairs, angleFrom, angleTo, q0, dir, travel, lo: Math.min(0, q0), hi: Math.max(1, q0),
    off: { k: k0 - d.k, gt: gt0 - d.glyphT, ang: V.ang - (angleFrom + (angleTo - angleFrom) * d.light) },
    box: { w: V.box.w - shape0.w, h: V.box.h - shape0.h, dy: V.box.top + V.box.h / 2 - (G.top + G.size / 2) },
  };
}
// Pointer moved dx client px since the press (zoom: client px per CSS px) -> drag position q (0 = from, 1 = to).
export const dragQ = (g, dx, zoom = 1) => g.q0 + ((dx / zoom) * g.dir) / g.travel;
// What a grabbed knob shows t ms after the grab at drag position q; shape: dragShape() now. lag: the light's lag state
// (lagStart / lagStep, fourteenth pass), whose angle is drawn; without it, the angle the light aims at (grabAngle).
export function grabView(g, q, t, shape, G, lag = null) {
  const f = 1 - smooth01(t / GRAB_FADE);
  const qc = Math.min(g.hi, Math.max(g.lo, q));
  const d = dragView(qc);
  const cx = G.X[g.from] + G.size / 2 + g.dir * g.travel * qc;
  const cy = G.top + G.size / 2 + g.box.dy * f;
  const w = shape.w + g.box.w * f, h = shape.h + g.box.h * f; // what the grab caught beyond the drag's own shape
  return {
    k: d.k + g.off.k * f, gt: d.glyphT + g.off.gt * f, light: d.light,
    ang: lag ? lag.y : grabAngle(g, q, t),
    box: { left: cx - w / 2, w, h, top: cy - h / 2 },
  };
}

// ---- the light's lag (fourteenth pass) ----
// Owner: "when dragging, in the original the light bar has a small delay following. This is the case when clicking,
// but not while dragging for us right now." Measured (study/drag_light.py, study/fit_drag_light.py, ref/drag_light.json;
// 240 drag frames, 206 click frames): the reference's light trails the angle its colour share asks for through two
// first-order lags in series, a and b ms (fitted on drags and clicks together: mean error 3.3 deg on the drags, 2.1
// on the clicks; a delay of 40 ms then one lag of 203 ms fits nearly as well, 3.5 / 2.7). The same lag, driven by the
// click's own colour (themeK), is within 3.8 deg of lightProgress on average (NOTES.md, fourteenth pass).
// State { t, x, u, y }: the clock (page ms), the aim at t, the first lag's output, the drawn angle (deg).
export const LAG = { a: 52, b: 190 };
// The angle a grabbed knob's position asks for, between the two rest angles.
// Sixteenth pass, the owner's deliberate departure from the reference (16 Dec 2026). The fourteenth pass aimed at the
// colour share k (smooth(0.2, 0.8, q)), as the reference's light does (mean error 3.3 deg on its drags), so in a slow
// drag the light reached its end with a fifth of the track to go. The owner: "when dragging, the light bar reaches the
// top already before reaching the side, which feels off"; asked whether to keep the original: "Have it arrive together
// with the knob." The aim is now the mean of the knob's share and the colour's (aimShare): on an end angle only when the
// knob is at that end, strictly monotone, at half the knob's pace over the last stretch at either end, and the closest
// to the reference of the mappings that keep that pace (4.7 deg mean on its drags; study/fit_drag_aim.py,
// review/r7/drag_aim_fit.txt). The page colour and glyph keep dragView's mapping.
export const DRAG_AIM = { knob: 0.5 };
export const aimShare = (q) => DRAG_AIM.knob * clamp01(q) + (1 - DRAG_AIM.knob) * dragView(q).k;
export const dragAim = (g, q) => g.angleFrom + (g.angleTo - g.angleFrom) * aimShare(Math.min(g.hi, Math.max(g.lo, q)));
// Fifteenth pass: after a drag is released the reference's light keeps trailing, with the slow stage shortened
// (study/fit_release_light.py on drag 2's release, frames 194-219: 52 and 140 ms, mean error 1.2 deg; the drag's own
// 52 and 190 ms 3.8, the fourteenth pass Hermite 2.5). L below: the constants in use, the drag's by default.
export const RELEASE_LAG = { a: 52, b: 140 };
// Start from the light as drawn (ang) and moving as drawn (omega, deg/ms): no jump in angle or speed.
export const lagStart = (ang, omega, t, aim = ang, L = LAG) => ({ t, x: aim, u: ang + L.b * omega, y: ang });
// The light's speed, deg per ms.
export const lagSpeed = (s, L = LAG) => (s.u - s.y) / L.b;
// Advance to time t with the aim moving linearly from s.x to `aim` (exact: the same result whatever the frame rate
// for an aim that moves linearly between the frames). No time passing (several moves in one frame): the aim steps.
export function lagStep(s, aim, t, L = LAG) {
  const dt = t - s.t;
  if (!(dt > 1e-6)) return { ...s, x: aim };
  const { a, b } = L;
  const v = (aim - s.x) / dt;
  const C = s.u - s.x + v * a; // u(t) = x(t) - v a + C e^(-t/a)
  const K = (C * a) / (a - b); // y(t) = x(t) - v (a + b) + K e^(-t/a) + D e^(-t/b)
  const D = s.y - (s.x - v * (a + b) + K);
  const ea = Math.exp(-dt / a), eb = Math.exp(-dt / b);
  const u = aim - v * a + C * ea, y = aim - v * (a + b) + K * ea + D * eb;
  // settled (aim still, both stages within 1e-4 deg): land exactly, so a held knob stops being redrawn (src/frame.js)
  if (v === 0 && Math.abs(u - aim) < 1e-4 && Math.abs(y - aim) < 1e-4) return { t, x: aim, u: aim, y: aim };
  return { t, x: aim, u, y };
}

// A drag's release (moved from main.js, fourteenth pass): V the view drawn at the release, g the drag (grabPlan plus
// q and pairs). Fifteenth pass: the light carries the drag's lag on (releaseLight), so a light still trailing the knob
// goes on trailing, as the reference's does; the motion ends when the light has landed (tr.end, 950 to 1400 ms).
export function releasePlan(V, g, G) {
  const complete = releaseWillComplete(g.q);
  const final = complete ? g.to : g.from;
  const g1 = complete ? TIMING.total : 0;
  const x0 = V.box.left + V.box.w / 2 - G.size / 2; // left of a rest-size knob on the same centre
  const angleTo = complete ? g.angleTo : g.angleFrom;
  // sixteenth pass: the release's aim starts where the drag's aim was (aimShare), not on the colour, so it carries on
  // without a step (released at 90 % the colour is done but the aim is 9 deg short of its end)
  const light = releaseLight(V, complete ? 1 : 0, g.angleFrom, g.angleTo, angleTo, aimShare(Math.min(g.hi, Math.max(g.lo, g.q))));
  return {
    mode: 'release', from: g.from, to: g.to, pairs: g.pairs,
    x0, kTo: final, scale: Math.abs(G.X[final] - x0) / KNOB_TRAVEL,
    k0: V.k, k1: complete ? 1 : 0, g0: V.gt, g1, dur: Math.max(220, Math.abs(g1 - V.gt) * 1.1),
    a0: V.ang, angleTo, light, end: light.end,
    srcAng: g.angleFrom, dstAng: g.angleTo,
  };
}

// Fifteenth pass: the light of a drag release. It aims where the release takes the colour (k from V.k to k1 on the
// release's 160 ms ease, releaseView) between the drag's two rest angles, through RELEASE_LAG from the light as drawn
// and at the speed it has. Stepped once here, every RELEASE_STEP ms, so a frame needs one lagStep from the knot before
// it (exact for an aim linear between knots; the ease is close to linear over 4 ms) and the angle is a function of
// time alone. The lag only nears its aim: the motion ends at the first knot from 950 ms on where the light is within
// 0.05 deg and still (at most 1400 ms), and what is left is taken up smoothly after the colour has stopped, so the
// light lands exactly on angleTo without a step. Sixteenth pass: a0, the share the aim starts from, is the drag's
// own aim at the release (releasePlan); it was the colour share V.k, as the reference (and its fit) has it.
const RELEASE_STEP = 4;
const RELEASE_END = { min: 950, max: 1400 };
export function releaseLight(V, k1, srcAng, dstAng, angleTo, a0 = V.k) {
  const k0 = a0;
  const aimAt = (t) => srcAng + (dstAng - srcAng) * (k0 + (k1 - k0) * easeInOut(phase(t, { start: 0, dur: 160 })));
  let s = lagStart(V.ang, V.omega ?? 0, 0, aimAt(0), RELEASE_LAG);
  const knots = [s];
  let end = RELEASE_END.max;
  for (let t = RELEASE_STEP; t <= RELEASE_END.max; t += RELEASE_STEP) {
    s = lagStep(s, aimAt(t), t, RELEASE_LAG);
    knots.push(s);
    if (t >= RELEASE_END.min && Math.abs(s.y - angleTo) < 0.05 && Math.abs(lagSpeed(s, RELEASE_LAG)) < 1e-3) { end = t; break; }
  }
  return { knots, aimAt, end, angleTo, fix: angleTo - knots[knots.length - 1].y, from: 160 };
}
// The release light t ms in: { ang, omega }.
export function releaseLightAt(L, t) {
  if (t >= L.end) return { ang: L.angleTo, omega: 0 };
  const tc = Math.max(0, t);
  const s = lagStep(L.knots[Math.min(L.knots.length - 1, Math.floor(tc / RELEASE_STEP))], L.aimAt(tc), tc, RELEASE_LAG);
  const span = L.end - L.from, v = Math.min(1, Math.max(0, (tc - L.from) / span));
  const ramp = v * v * (3 - 2 * v), dramp = (6 * v * (1 - v)) / span;
  return { ang: s.y + L.fix * ramp, omega: lagSpeed(s, RELEASE_LAG) + L.fix * dramp };
}
// The light angle a grabbed knob draws t ms after the grab at drag position q (grabView's ang).
export function grabAngle(g, q, t) {
  const d = dragView(Math.min(g.hi, Math.max(g.lo, q)));
  return g.angleFrom + (g.angleTo - g.angleFrom) * d.light + g.off.ang * (1 - smooth01(t / GRAB_FADE));
}
// The light's speed while the knob is held (twelfth pass): knobSpeed over the angles the drag has drawn, one sample
// per drawn frame on the page clock, seeded at the grab with the speed the light was caught at. Before, main.js took
// it from each pointer move: (mapped angle - last drawn angle) / real ms since the last event, where the mapped angle
// left out the grab's own offset (g.off.ang, up to 45 deg while the light settles), so the first move of a press
// read the offset as motion over about 1 ms: 7 deg/ms, and a wobbled click handed that to the interruption.
export const lightSeed = (V, now, win = DRAG.win) => [{ t: now - win, c: V.ang - V.omega * win }, { t: now, c: V.ang }];
// A press that moved under 4 px is a click (eleventh pass, main.js clickAfterWobble): the view its interruption starts
// from. When the grab caught one theme shown (g.shown; main.js fills in g.pairs) it is that theme, as drawn at the grab: the wobble's own
// scrub (a 1 px move into the track is about 2.7 ms of glyph time, colour unchanged below a fifth of the track) would
// otherwise read as part way and make the click a release instead of the switch a still click gives (twelfth pass).
export const wobbleClickView = (g, V) => (g.shown ? { ...V, k: 0, gt: 0 } : V);

// The dragged knob's shape (eleventh pass; study/drag_track.py, study/fit_drag.py, ref/drag.json). The reference's
// held knob stays pressed (3.5 % smaller) and stretches along the drag with its speed while getting shorter:
// 258 x 263 video px held still, 291 x 244 at the fastest drags (rest 268 x 272). Speed v: the knob centre's move
// over the last frame of 33 ms, CSS px per ms; the shape follows it within that frame. Fitted with the pressed level
// pinned at the press scale (no jump when a press turns into a drag): mean error 1.76 CSS px wide, 0.87 high.
export const DRAG = { Aw: 0.1425, vw: 0.395, Ah: 0.075, vh: 0.355, win: 1000 / 30 };
export function dragShape(speed, press = PRESS.scale, size = 135) {
  const v = Math.abs(speed);
  return { w: size * (press + DRAG.Aw * Math.tanh(v / DRAG.vw)), h: size * (press - DRAG.Ah * Math.tanh(v / DRAG.vh)) };
}
// Speed of the knob centre over the last `win` ms from samples [{ t, c }] (ascending t; linear between samples, held
// after the last), so it falls back to 0 once the pointer stops.
export function knobSpeed(samples, now, win = DRAG.win) {
  const n = samples.length;
  if (n < 2) return 0;
  const at = (T) => {
    if (T <= samples[0].t) return samples[0].c;
    if (T >= samples[n - 1].t) return samples[n - 1].c;
    for (let i = n - 2; i >= 0; i--) {
      const a = samples[i], b = samples[i + 1];
      if (a.t <= T) return b.t > a.t ? a.c + ((b.c - a.c) * (T - a.t)) / (b.t - a.t) : b.c;
    }
    return samples[0].c;
  };
  return (at(now) - at(now - win)) / win;
}

// Pointer-down press (seventh pass, study/edges_track.py on k -6..0 of all six switches): while held, the knob
// shrinks about 3.5 % (width 269 to 258-261 video px, height 272 to 264-266), centred, within two frames, and
// holds until release. The switch starts on release and the knob grows back as it stretches.
export const PRESS = { scale: 0.965, in: 50 };
const smooth01 = (x) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v); };
export function pressScale(ms) {
  return 1 - (1 - PRESS.scale) * smooth01(ms / PRESS.in);
}
export function releaseScale(t, s0) {
  return s0 + (1 - s0) * smooth01(t / STRETCH_IN);
}

// ---- interrupting a switch mid-flight (tenth pass, review r2 item 1) ----
// V is the view being drawn when the press lands: themes (src, dst), cell pairs, colour k, glyph time gt, light
// angle and speed (ang, omega), knob box, and the light's angle for each theme (srcAng, dstAng). The new motion
// starts from all of it. While the colour or the glyph is part way, it runs the same pairs forwards (towards
// dst) or backwards (towards src), as a drag release does. Once both have finished (or not begun), the toggle
// shows one theme, and a press there gets the full switch, started from the knob and the light where they are.
// X: knob left at rest per theme, CSS px.
// The plain switch's fastest light, deg per ms (twelfth pass): an interruption starts the light no faster than this,
// whatever speed it was handed (the Hermite below turns a starting speed w0 into w0 x 66 deg of swing past the line).
const maxLightSpeed = () => {
  const d = Math.max(...['day', 'night'].map((th) => orbitTo(LIGHT[th], th === 'day' ? 'night' : 'day') - LIGHT[th]));
  let m = 0;
  for (let t = 0; t < TIMING.end; t += 0.25) m = Math.max(m, Math.abs(lightProgress(t + 0.25) - lightProgress(t)) * d * 4);
  return m;
};
export const LIGHT_PEAK = maxLightSpeed();
export function interruptPlan(V, target, X) {
  const b0 = { ...V.box };
  const shown = V.k >= 1 && V.gt >= TIMING.total ? V.dst : V.k <= 0 && V.gt <= 0 ? V.src : null;
  if (shown && shown !== target) {
    // the light starts where it is, but the theme it leaves rests at its own angle (eleventh pass: srcAng was the
    // caught angle, so a later toggle back landed the light short of its rest)
    const angleTo = orbitTo(V.ang, target);
    return { mode: 'switch', from: shown, to: target, x0: b0.left, b0, angleFrom: V.ang, angleTo, srcAng: restNear(V.ang, shown), dstAng: angleTo };
  }
  const forward = target === V.dst;
  const g1 = forward ? TIMING.total : 0;
  return {
    mode: 'release', from: V.src, to: V.dst, pairs: V.pairs, kTo: target, x0: b0.left, b0,
    scale: Math.abs(X[target] - b0.left) / KNOB_TRAVEL,
    k0: V.k, k1: forward ? 1 : 0, g0: V.gt, g1, dur: Math.max(220, Math.abs(g1 - V.gt) * 1.1),
    a0: V.ang, w0: Math.max(-LIGHT_PEAK, Math.min(LIGHT_PEAK, V.omega)), srcAng: V.srcAng, dstAng: V.dstAng, angleTo: forward ? V.dstAng : V.srcAng, end: 950,
  };
}

// Colour, glyph time and light of a release-mode motion (a drag release or an interruption) t ms in.
// The light: a drag release's carried lag (tr.light, fifteenth pass); with a starting speed w0 (deg/ms, an
// interruption) a cubic Hermite that leaves at the light's own speed and lands still over 450 ms; without either the
// old ease-out.
const LIGHT_SETTLE = 450;
// The colour: an interruption turns it on the plain switch's sine, over the plain flip's time times the share
// still to go, so it never turns faster than a plain switch (a drag release keeps its 160 ms cubic, 1.4x faster).
export function releaseView(tr, t) {
  const dk = tr.k1 - tr.k0;
  const k = tr.w0 === undefined
    ? tr.k0 + dk * easeInOut(phase(t, { start: 0, dur: 160 }))
    : tr.k0 + dk * 0.5 * (1 - Math.cos(Math.PI * phase(t, { start: 0, dur: Math.max(1, TIMING.theme.dur * Math.abs(dk)) })));
  const gt = tr.g0 + (tr.g1 - tr.g0) * easeInOut(phase(t, { start: 0, dur: tr.dur }));
  // a drag release's light carries the drag's lag on (fifteenth pass, releaseLight)
  if (tr.light) return { k, gt, ...releaseLightAt(tr.light, t) };
  const u = clamp01(t / LIGHT_SETTLE), dA = tr.angleTo - tr.a0;
  // the light's starting speed: an interruption's w0
  const w0 = tr.w0;
  if (w0 === undefined) {
    return { k, gt, ang: tr.a0 + dA * (1 - (1 - u) ** 3), omega: u < 1 ? (dA * 3 * (1 - u) ** 2) / LIGHT_SETTLE : 0 };
  }
  const w = w0 * LIGHT_SETTLE;
  const ang = tr.a0 + dA * (3 * u * u - 2 * u ** 3) + w * (u - 2 * u * u + u ** 3);
  const omega = u < 1 ? (dA * (6 * u - 6 * u * u) + w * (1 - 4 * u + 3 * u * u)) / LIGHT_SETTLE : 0;
  return { k, gt, ang, omega };
}

// The turn of a theme's rest angle nearest a given angle (eleventh pass).
export function restNear(angle, theme) {
  const base = LIGHT[theme];
  return base + 360 * Math.round((angle - base) / 360);
}

// What a motion shows t ms in (main.js view() without the knob box): themes, colour k, glyph time, the light's angle
// and speed, and each theme's light angle. tr is a plain switch ({ from, to, angleFrom, angleTo }) or a release-mode
// motion (a drag release or an interruption, see releaseView). Eleventh pass: moved here from main.js to be tested.
export function motionView(tr, t) {
  if (tr.mode === 'release') {
    const r = releaseView(tr, t);
    return { src: tr.from, dst: tr.to, pairs: tr.pairs, k: r.k, gt: r.gt, ang: r.ang, omega: r.omega, srcAng: tr.srcAng, dstAng: tr.dstAng };
  }
  const d = tr.angleTo - tr.angleFrom;
  const ang = tr.angleFrom + d * lightProgress(t);
  const omega = (d * (lightProgress(t + 8) - lightProgress(t - 8))) / 16; // degrees per ms
  return { src: tr.from, dst: tr.to, pairs: tr.pairs, k: themeK(t), gt: t, ang, omega,
    srcAng: tr.srcAng ?? tr.angleFrom, dstAng: tr.dstAng ?? tr.angleTo };
}

// The knob box an interruption caught (b + off at t = 0) fades into the new motion's own box b over 90 ms.
export function boxFade(b, off, t, dur = 90) {
  const f = 1 - smooth01(t / dur);
  return { left: b.left + off.left * f, w: b.w + off.w * f, h: b.h + off.h * f, top: b.top + off.top * f };
}
