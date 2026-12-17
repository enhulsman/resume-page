// Mounts the [04] glass on every [data-glass="ribbed"] pane on the page, all on one shared 10 s
// loop (glass-material). One WebGL context draws every pane in turn and each pane's own canvas (2D)
// gets a copy: phones keep only a few WebGL contexts alive and drop the oldest, so one context per
// pane left the first panes blank once a page had a dozen. Still on reduced motion (also when
// switched on later), paused off screen, and held still for the visit when drawing is slow
// (guard.js decides). Without WebGL a pane keeps its CSS ground and soft gradient, and its text.
//
// Test hooks: ?t=<seconds> freezes the light; ?guard=off switches the guard off; ?busy=<ms> adds
// busy work to every frame's draw (finite, at most 50 ms: guard.js busyFrom; it ships, so it can
// never freeze a tab). window.__glass: at(t), count, draws (per pane), slow, guard(on), busy(ms).
// window.__glassReady once the panes are fitted and drawn. __glass.lean: each pane's lean toward
// the pointer (pointer.js), in page order.
//
// The pointer is a light (2026-11-11): while the loop runs, each hero card's light eases (0.35 s)
// toward its lean from pointer.js, and the pointed card's light comes nearer the glass. A mouse only;
// reduced motion, the guard's still frame and ?t= hold every lean at zero.
//
// The arrival (2026-11-11, arrival.js): each hero card has a `glow` (setGlow, 0..1). Below 1 its
// light sits further behind the glass and fainter; 1 draws it as always. heroPanes and lightTime
// let arrival.js read the hero's lights for the name's tint. __glass.glow: each hero card's glow.
//
// The look (openspec day-night, design decision 4): every pane carries a day set (data-base,
// data-tune, data-wash, data-distance) and a night set (data-night); both are read at mount and the
// panes draw from the set of the look in force (`data-look` on the root). On `lookchange` every sized
// pane is drawn again from the new set, also while the loop is held (reduced motion, the guard, ?t=);
// a pane off screen is drawn once. While the page prints, the panes draw by day. __glass.look: the
// set in use.
//
// The turn (design decision 9): visible panes blend the frame on screen into the new look on
// the CSS transition's clock. Off-screen panes take the destination in one draw. __glass.crossing
// reports the eased destination weight (0..1), or null when no pane is crossing.
import { cardState, GLASS, PERIOD, REF, toRef } from './model.js';
import { createRenderer } from './shader.js';
import { slowFrom, busyFrom } from './guard.js';
import { leanToward, pointer, NEAR } from './pointer.js';
import { reverseCrossing, turnEase, turnElapsed } from '../day-night/look.js';

const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const frozen = params.has('t') ? +params.get('t') : null;
const STILL_T = 2.4; // a moment where every light is well inside its card

let guardOn = params.get('guard') !== 'off';
let busyMs = busyFrom(params.get('busy'));
let slow = false;
let readyAt = null; // performance.now() at __glassReady
let samples = [];
let lastFrame = null;

const shared = document.createElement('canvas');
let r = null;
try { r = createRenderer(shared); } catch (e) { console.warn('glass: no WebGL renderer', e); }

const printing = matchMedia('print');
let printEvent = false;
const isPrinting = () => printEvent || printing.matches;
/** The look the panes draw: the root's, except by day while the page prints. */
const lookNow = () => (isPrinting() ? 'day' : document.documentElement.getAttribute('data-look') === 'night' ? 'night' : 'day');
let look = lookNow();

/** A pane's two sets, as its attributes carry them; a pane without data-night draws its day set by night too. */
function setsOf(el) {
  const day = {
    base: JSON.parse(el.dataset.base),
    tune: el.dataset.tune ? JSON.parse(el.dataset.tune) : undefined,
    distance: +(el.dataset.distance ?? 1),
    wash: el.dataset.wash ? JSON.parse(el.dataset.wash) : undefined,
  };
  let night = day;
  if (el.dataset.night) {
    const n = JSON.parse(el.dataset.night);
    night = { base: n.base ?? day.base, tune: n.tune ?? day.tune, distance: n.distance ?? day.distance, wash: n.wash ?? day.wash };
  }
  return { day, night };
}

const panes = [...document.querySelectorAll('[data-glass="ribbed"]')].map((el) => {
  const canvas = el.querySelector('canvas');
  const ctx = r && canvas?.getContext('2d');
  if (!ctx) return null;
  el.classList.add('lit');
  const sets = setsOf(el);
  return {
    el, canvas, ctx,
    light: +el.dataset.light,
    sets,
    ...sets[look],
    visible: true, size: null, draws: 0,
    // only the hero's cards answer the pointer; the terminal's reflections stay put
    leans: !!el.closest('[data-glass-moment="hero"]'),
    off: { x: 0, y: 0, near: 0 },
    glow: 1,
  };
}).filter(Boolean);

function fit(c) {
  // the layout size, not getBoundingClientRect: a pane under a CSS transform (the terminal's
  // mirrored reflection) would report its transformed box
  const cs = getComputedStyle(c.el);
  const box = { width: parseFloat(cs.width) || 0, height: parseFloat(cs.height) || 0 };
  // a pane hidden at this width (/projects' cards keep a desktop and a phone set) has no size, so
  // it is never drawn until a resize shows it again
  if (!box.width || cs.display === 'none' || !c.el.offsetParent) { c.size = null; return; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
  if (c.canvas.width !== w || c.canvas.height !== h) { c.canvas.width = w; c.canvas.height = h; }
  // the shared canvas only ever grows: resizing it clears it, which is fine between panes
  if (shared.width < w || shared.height < h) { shared.width = Math.max(shared.width, w); shared.height = Math.max(shared.height, h); }
  const k = toRef(box.width);
  c.size = { w: REF.w, h: box.height * k };
  c.radius = (parseFloat(cs.borderTopLeftRadius) || 0) * k;
  c.px = k / dpr;
  // behind the readout; a pane with no readout (data-quiet="off") has none
  c.quiet = c.el.dataset.quiet === 'off' ? null : { y0: c.size.h * 0.79, y1: c.size.h * 0.88, keep: 0.3 };
}

/** Draw pane c's light from `set` (its base, tune, distance and wash) at time t into the shared canvas. */
function render(c, t, set) {
  const { x, y, near } = c.off;
  const leaning = Math.abs(x) > 0.01 || Math.abs(y) > 0.01 || near > 0.001;
  // the light moved by its lean: every layer shifted alike, the card's own tune kept
  const tune = leaning ? Array.from({ length: 8 }, (_, j) => ({ ...(set.tune?.[j] ?? {}), dx: (set.tune?.[j]?.dx ?? 0) + x, dy: (set.tune?.[j]?.dy ?? 0) + y })) : set.tune;
  // dim and far: until its glow is 1 the light sits further back (softer) and fainter
  const g = c.glow;
  const state = cardState(c.light, t, set.base, tune, set.distance * (1 - NEAR * near) * (g < 1 ? 1 + 2.2 * (1 - g) : 1), set.wash);
  if (g < 1) { const k = g * g * (3 - 2 * g); state.layers = state.layers.map((L) => ({ ...L, opacity: (L.opacity ?? 1) * k })); }
  state.quiet = c.quiet;
  r.draw(state, { size: c.size, radius: c.radius, px: c.px, glass: GLASS, target: { w: c.canvas.width, h: c.canvas.height } });
}
/** Copy the WebGL frame out of the bottom-left corner of the shared canvas. */
function copyFrame(ctx, w, h) {
  ctx.drawImage(shared, 0, shared.height - h, w, h, 0, 0, w, h);
}

/** Draw the destination at the current loop time and mix it with the departing frame. */
function drawPane(c, t, mix = cross?.mix) {
  if (!r || r.gl.isContextLost()) return false;
  if (!c.size) fit(c);
  if (!c.size) return false;
  const { ctx, canvas: { width: w, height: h } } = c;
  const from = c.from;
  render(c, t, c);
  ctx.clearRect(0, 0, w, h);
  if (from && mix < 1) {
    ctx.globalAlpha = 1 - mix;
    ctx.drawImage(from, 0, 0, w, h);
    // The shader emits premultiplied colour and coverage. Sum weighted premultiplied frames
    // (including alpha) so a partially covered corner never gains coverage during a turn.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = mix;
    copyFrame(ctx, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  } else {
    copyFrame(ctx, w, h);
  }
  c.draws++;
  return true;
}

/** Preserve the actual frame on screen, including the previous mix when a turn reverses. */
function captureSource(c) {
  const from = document.createElement('canvas');
  from.width = c.canvas.width;
  from.height = c.canvas.height;
  const ctx = from.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(c.canvas, 0, 0);
  return from;
}

const looping = () => frozen == null && !still.matches && !slow;
const now = () => frozen ?? (still.matches || slow ? STILL_T : (performance.now() / 1000) % PERIOD);
function drawAll(t = now()) { for (const c of panes) drawPane(c, t); }

/** The hero's cards, in order (none without WebGL). */
export const heroPanes = panes.filter((c) => c.leans);
/** The moment of the loop the lights are drawn at now (frozen, still or running). */
export const lightTime = () => now();
let dirty = false; // a glow changed: drawn next frame even while the loop is held
/** Set hero card i's glow: 0 dim and far behind the glass, 1 as it always draws. */
export function setGlow(i, g) {
  const c = heroPanes[i];
  // a card out of view (a phone's row) is drawn once more when its light is full
  if (c && c.glow !== g) { c.glow = g; dirty = true; c.stale = g === 1; }
}

const busy = (ms) => { const end = performance.now() + ms; while (performance.now() < end); };

/** Ease every pane toward its lean (dt in s); zero whenever the loop is not running. */
function aim(dt) {
  const run = looping();
  const ease = 1 - Math.exp(-dt / 0.35);
  for (const c of panes) {
    const want = run && c.leans && pointer ? leanToward(pointer, c.el.getBoundingClientRect()) : { x: 0, y: 0, near: 0 };
    for (const k of ['x', 'y', 'near']) {
      c.off[k] = run ? c.off[k] + (want[k] - c.off[k]) * ease : 0;
      if (Math.abs(c.off[k] - want[k]) < 1e-3) c.off[k] = want[k];
    }
  }
}

// The cross-over uses the start and duration of the page's colour transition.
let cross = null;
/** Advance once for every pane before drawing this frame. */
function advanceCross(at) {
  const { clock } = cross;
  const p = clock.duration > 0 ? turnElapsed(clock, at) / clock.duration : 1;
  cross.mix = turnEase(p);
  cross.k = cross.startK + (1 - cross.startK) * cross.mix;
}

let reducedDrawn = still.matches;
let ran = false; // whether the loop ran last frame
function tick(stamp) {
  aim(lastFrame == null ? 0 : Math.min(0.1, (stamp - lastFrame) / 1000));
  const run = looping();
  // Reading .matches during a frame can precede its change event in Chromium.
  // Leave an active turn for look.js to settle; it removes the CSS transition in the same task.
  if (!cross && still.matches !== reducedDrawn) settlePanes();
  const previousMix = cross?.mix;
  const waitingForSettle = cross && still.matches;
  if (cross && !waitingForSettle) advanceCross(document.timeline?.currentTime ?? stamp);
  const all = !waitingForSettle && ((ran && !run) || (!run && dirty));
  ran = run;
  dirty = false;
  const t = now();
  const start = performance.now();
  let drawn = 0;
  let crossing = false;
  for (const c of panes) {
    if (c.from) {
      if (waitingForSettle) { crossing = true; continue; }
      const settled = !c.visible || cross.mix === 1;
      if (settled) c.from = null;
      if ((run || settled || cross.mix !== previousMix) && drawPane(c, t)) {
        drawn++;
        c.stale = false;
      }
      crossing ||= !settled;
    } else if ((all || run && (c.visible || c.stale)) && drawPane(c, t)) {
      drawn++;
      c.stale = false;
    }
  }
  if (!crossing) cross = null;
  if (run) {
    if (drawn && busyMs > 0) busy(busyMs);
    const draw = performance.now() - start;
    // only frames that drew a pane are sampled, so idle frames off screen do not dilute the mean
    if (drawn && guardOn && readyAt != null) {
      samples.push({ t: (start - readyAt) / 1000, interval: lastFrame == null ? 0 : stamp - lastFrame, draw });
      // keep the first sample (where the window starts) and the last 2 s
      const cut = samples[samples.length - 1].t - 2.1;
      if (samples.length > 2 && samples[1].t < cut) samples = [samples[0], ...samples.filter((s) => s.t >= cut)];
      if (slowFrom(samples)) {
        slow = true;
        // Hold the destination still frame in the same task that trips the guard.
        settlePanes();
      }
    }
  }
  lastFrame = stamp;
  requestAnimationFrame(tick);
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) { const c = panes.find((x) => x.el === e.target); if (c) c.visible = e.isIntersecting; }
});
panes.forEach((c) => io.observe(c.el));

const ro = new ResizeObserver((entries) => {
  const t = now();
  for (const { target } of entries) {
    const c = panes.find((pane) => pane.el === target);
    const { size, radius, px, canvas: { width, height } } = c;
    fit(c);
    if (!c.size) { c.from = null; continue; }
    if (size?.h === c.size.h && radius === c.radius && px === c.px
        && width === c.canvas.width && height === c.canvas.height) continue;
    // The captured frame has the old geometry. This pane goes straight to the destination.
    c.from = null;
    if (drawPane(c, t)) c.stale = false;
  }
  if (cross && !panes.some((c) => c.from)) cross = null;
});
panes.forEach((c) => ro.observe(c.el));

function clearCross() {
  cross = null;
  for (const c of panes) c.from = null;
}
shared.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  r = null;
  clearCross();
});
shared.addEventListener('webglcontextrestored', () => {
  try { r = createRenderer(shared); } catch (e) { console.warn('glass: no restored WebGL renderer', e); }
  drawAll();
});

function settlePanes() {
  clearCross();
  reducedDrawn = still.matches;
  if (!looping()) {
    aim(0);
    ran = false;
    dirty = false;
  }
  drawAll();
}
document.addEventListener('looksettle', settlePanes);
still.addEventListener('change', () => {
  if (still.matches !== reducedDrawn && !cross) settlePanes();
});

/**
 * Draw every pane from the set of the look in force (also while the loop is held). When the page fades
 * (a `lookchange` whose `turn` is true, motion allowed) the panes on screen cross over from the old set
 * over the turn's time; the rest, and every pane otherwise, are drawn once at once.
 */
function follow(e) {
  const next = lookNow();
  const enteringPrint = isPrinting() && (e?.type === 'beforeprint' || e?.type === 'change');
  if (enteringPrint && (cross || next !== look)) {
    look = next;
    for (const c of panes) { Object.assign(c, c.sets.day); fit(c); }
    settlePanes();
    return;
  }
  if (next === look) {
    if (cross && e?.type === 'lookchange' && !e.detail.turn) settlePanes();
    return;
  }
  look = next;
  const fade = e?.type === 'lookchange' && e.detail.turn && !still.matches && !isPrinting()
    && r && !r.gl.isContextLost();
  // On reversal, the new source is the frame actually on screen. Its destination weight is 1 − k;
  // the saved frame then fades to the new endpoint over CSS's shortened reverse duration.
  const startK = cross ? reverseCrossing(cross.k) : 0;
  const t = now();
  for (const c of panes) {
    Object.assign(c, c.sets[look]);
    c.from = fade && c.visible && c.size && c.draws ? captureSource(c) : null;
  }
  cross = fade && panes.some((c) => c.from)
    ? { clock: e.detail, startK, k: startK, mix: 0 } : null;
  if (!cross) { settlePanes(); return; }
  // The panes on screen already show the source frame; the others take the new look now.
  for (const c of panes) if (!c.from) drawPane(c, t);
}
document.addEventListener('lookchange', follow);
printing.addEventListener('change', follow);
addEventListener('beforeprint', (e) => { printEvent = true; follow(e); });
addEventListener('afterprint', (e) => { printEvent = false; follow(e); });

window.__glass = {
  /** Draw every pane at that moment of the loop (tests, screenshots). */
  at(t) { drawAll(t); },
  count: panes.length,
  /** How often each pane has been drawn, in page order. */
  get draws() { return panes.map((c) => c.draws); },
  /** True once the guard has held the lights still for this visit. */
  get slow() { return slow; },
  /** Switch the slow-device guard on or off; off also lets a held loop run again. */
  guard(on) { guardOn = !!on; samples = []; if (!on) slow = false; },
  /** Each pane's lean toward the pointer, in page order: x, y (study px), near (0..1). */
  get lean() { return panes.map((c) => ({ ...c.off })); },
  /** Each hero card's glow (setGlow), in order. */
  get glow() { return heroPanes.map((c) => c.glow); },
  /** Add this much busy work (ms, finite, at most 50) to every frame's draw; returns what it took. */
  busy(ms) { busyMs = busyFrom(ms); return busyMs; },
  /** The set the panes draw from: 'day' or 'night' (by day while printing). */
  get look() { return look; },
  /** The turn's cross-over: its eased progress (0..1) while the panes on screen cross over, else null. */
  get crossing() { return cross ? cross.k : null; },
};
document.fonts.ready.then(() => {
  panes.forEach(fit);
  if (panes.length) drawAll();
  readyAt = performance.now();
  window.__glassReady = true;
});
requestAnimationFrame(tick);
