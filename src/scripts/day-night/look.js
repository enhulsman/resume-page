// The look at runtime (openspec day-night, design decisions 1, 2 and 9): the rule, the painted look,
// the visitor's choice, and what changes them while the page is open. Imported by
// src/scripts/overzicht/chrome.js on every page; the look the page loads in was already set by the
// inline boot script (boot.js), which repeats the rule below.
//
// - `resolveLook(stored, deviceDark)`: the rule. Only the exact strings `day` and `night` are a choice.
// - `getLook()`: the painted look, from the root's `data-look`.
// - `setLook(look, { source, turn })`: what the page paints: `data-look`, both theme-color metas, and
//   a `lookchange` event on `document` with `detail: { look, turn, source }`, sent on every call,
//   also when the look stays the same. `source` is one of SOURCES, so the toggle can go to rest for
//   every change but its own. `turn` asks for the fade (below, "the turn"); the event's `turn` says
//   whether the page fades.
// - `setChoice(look, { store })`: what the visitor chose: the switch's `aria-checked` (its one
//   writer) and, with `store`, the key `look`. Every source but the switch calls it with setLook.
// - Listeners: the device setting (only while nothing is stored), `storage` from other tabs (the key
//   or the whole store; never stores), and `pageshow` from the back/forward cache (re-applies the
//   rule).
// - The switch (group 6, design decisions 8 and 11): import the drawing code once, at idle after
//   load. An IntersectionObserver or a scroll check mounts it within one viewport height of the
//   footer. The hidden switch gives way to a CSS still if loading or mounting fails, or if 1.5 s
//   passes after the footer comes near. The still flips and stores the look on click, Space or
//   Enter. Any press begun on the still finishes there before mount takes over via onChoose
//   (setChoice, stored) and onTurn (setLook, source `switch`, fading when allowed). The observer and scroll check also
//   release WebGL beyond two viewport heights and restore it on the way back.
// - `window.__look = { get, set, slow }` for tests: `set(look)` applies both without storing, with
//   the source `test`; `slow` is the turn's slow-device flag.
import { groundHex } from '../../config/looks.ts';

export const KEY = 'look';
export const SOURCES = ['switch', 'device', 'storage', 'restore', 'test'];
const DARK = '(prefers-color-scheme: dark)';

const isLook = (look) => look === 'day' || look === 'night';
function check(look) {
  if (!isLook(look)) throw new TypeError(`look must be 'day' or 'night', got ${JSON.stringify(look)}`);
}

/** The look in force: the stored choice when it is exactly `day` or `night`, else the device's. */
export const resolveLook = (stored, deviceDark) =>
  stored === 'day' || stored === 'night' ? stored : deviceDark ? 'night' : 'day';

/** The stored value, or null when there is none or the store throws (private modes). */
export function readChoice() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
const deviceDark = () => {
  try { return matchMedia(DARK).matches; } catch { return false; }
};

/** The look the page paints. */
export const getLook = () => (document.documentElement.getAttribute('data-look') === 'night' ? 'night' : 'day');

function paint(look) {
  document.documentElement.setAttribute('data-look', look);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', groundHex(look));
}

/**
 * Paint `look` and say so: `lookchange` with `{ look, turn, source }`. With `turn` the page fades over
 * `--look-turn` (the root's TURNING class) unless motion is reduced or the page is too slow; the event's
 * `turn` says whether it does, with the transition clock and its duration for the panes. Without, the change
 * is instant and every transition is held off for it (HELD).
 */
export function setLook(look, { source, turn = false } = {}) {
  check(look);
  if (!SOURCES.includes(source)) throw new TypeError(`source must be one of ${SOURCES.join(', ')}, got ${JSON.stringify(source)}`);
  const fade = Boolean(turn) && canFade();
  const previous = turning;
  const active = fade ? startTurn() : null;
  if (!fade) holdStill();
  paint(look);
  const detail = { look, turn: fade, source };
  if (active) {
    // Resolving animations flushes the look change. CSS decides the reversal's actual duration
    // and may leave the transition's start time pending until the next rendering update.
    const animation = document.body?.getAnimations().find((a) => a.transitionProperty === 'background-color');
    const endTime = animation?.effect?.getComputedTiming().endTime;
    if (Number.isFinite(endTime)) {
      active.animation = animation;
      active.duration = endTime;
    } else if (previous?.duration > 0) {
      const progress = turnEase(turnElapsed(previous, active.start) / previous.duration);
      active.duration *= reverseDuration(progress, previous.duration / active.duration);
    }
    Object.assign(detail, { start: active.start, duration: active.duration, animation: active.animation });
  }
  document.dispatchEvent(new CustomEvent('lookchange', { detail }));
}

// ---- the turn (design decision 9) ----
// The page fades in step with the toggle's own page colour: the toggle calls onTurn when its colour
// starts to turn (76 ms into a timed switch) or crosses its midpoint, and the root carries TURNING
// for --look-turn (118 ms), so stone.css's turning rule eases every colour over that time. The class
// stays a frame or two past the end, so it never cancels a transition in its last frame.
//
// Count missed frame slots on the same timeline, inside each turn's active interval. The cleanup
// margin keeps the CSS rule installed through the last paint and does not enter the count.
//
// The root's colour-scheme stays the one of the look being left for the turn (FROM on the root,
// stone.css) and changes when the class goes: in Chromium a change of the root's colour-scheme starts
// every declared colour's transition again on every frame of its parent's, which held most of the
// page's text at the day ink until the turn was over. Only the scrollbars and form controls wait.
//
// A link that shows its parent's colour follows the parent's easing ink. Each descendant and
// pseudo-element that inherits from it follows too. A separate colour transition on inherited ink
// restarts every frame in Chromium; elements with their own ink keep their transitions.
//
// An instant change (reduced motion, too slow, every source but the switch) holds every transition
// off (HELD) until a frame has been drawn in the new look: the site's reduced-motion rule
// (overzicht.css) leaves every property a 0.01 ms transition, which would otherwise start one per
// colour on the page.
export const TURNING = 'look-turning';
export const HELD = 'look-held';
export const FOLLOW = 'data-turn-follow';
export const FROM = 'data-turn-from';
const REDUCED = '(prefers-reduced-motion: reduce)';
const FRAME = 1000 / 60;
const MAX_FRAME = 34; // allow a little jitter around a 30 Hz refresh
const MARGIN = 2 * FRAME; // the class stays this long past the turn's end

/** Estimate cadence from early whole gaps, then count missed slots within the active interval. */
export function droppedFrames(gaps, first = 0, tail = 0) {
  let interval = Infinity, samples = 0;
  for (const gap of gaps) {
    if (gap > 0 && gap <= MAX_FRAME) {
      // The shortest of the first two usable samples is less susceptible to a missed refresh.
      // Keep sub-frame probes (including the test clock) from setting an implausibly short cadence.
      interval = Math.min(interval, Math.max(FRAME / 2, gap));
      if (++samples === 2) break;
    }
  }
  if (!samples) {
    interval = first >= FRAME / 2 && first <= MAX_FRAME ? first : FRAME;
    // The first gap can be partial. If the sole whole gap fits one missed refresh
    // at a slower cadence, avoid treating that ambiguous sample as several losses.
    const halfGap = gaps.length === 1 ? gaps[0] / 2 : 0;
    if (halfGap <= MAX_FRAME && first > 0 && first <= halfGap && tail <= halfGap) {
      interval = Math.max(interval, halfGap);
    }
  }
  const missed = (gap) => Number.isFinite(gap) ? Math.max(0, Math.round(gap / interval) - 1) : 0;
  return gaps.reduce((total, gap) => total + missed(gap), missed(first) + missed(tail));
}
export const tooSlow = (gaps, first, tail) => droppedFrames(gaps, first, tail) > 2;

/** The output of stone.css's cubic-bezier(0.37, 0, 0.63, 1) at a fraction of the turn. */
export function turnEase(p) {
  if (p <= 0 || p >= 1 || p === 0.5) return Math.max(0, Math.min(1, p));
  let lo = 0, hi = 1;
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2;
    const x = t * t * t + 3 * t * (1 - t) * (0.37 * (1 - t) + 0.63 * t);
    if (x < p) lo = t; else hi = t;
  }
  const t = (lo + hi) / 2;
  return t * t * (3 - 2 * t);
}

// Where there is no body transition to read, use the CSS shortening rule as a fallback.
export const reverseDuration = (progress, previous) => 1 - previous * (1 - progress);
export const reverseCrossing = (k) => 1 - k;

const reduced = () => {
  try { return matchMedia(REDUCED).matches; } catch { return false; }
};
/** The turn's length from stone.css (`--look-turn`), in ms. */
function turnMs() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--look-turn').trim();
  const n = parseFloat(v);
  return Number.isFinite(n) ? (/[^m]s$/.test(v) ? n * 1000 : n) : 118;
}
/** The document timeline's time (the transitions' clock), else the frame's own stamp. */
const timeline = (stamp) => document.timeline?.currentTime ?? stamp;

const resolvedStarts = new WeakMap();
/** Sample the same CSS clock for panes and cleanup, including while its start is pending. */
export function turnElapsed({ start, duration, animation }, at) {
  if (!animation) return at - start;
  // Cancellation clears startTime. Both consumers keep the last origin CSS resolved.
  if (Number.isFinite(animation.startTime)) resolvedStarts.set(animation, animation.startTime);
  const origin = resolvedStarts.get(animation) ?? start;
  if (animation.playState === 'idle') return at - origin;
  if (animation.playState !== 'finished') return animation.currentTime ?? 0;
  // Finished animations can hold currentTime at the endpoint. Use their actual start for the
  // extra interval during which the turning rule stays installed.
  return Math.max(duration, at - origin);
}

function canFade() {
  if (reduced() || document.hidden) return false;
  if (window.__look?.slow) return false;
  // The glass guard and a turn's dropped frames no longer switch the fade off (17 December 2026):
  // on real devices one slow first turn made every later turn instant.
  return true;
}

let turning = null;
let held = 0; // the hold's pending frame

// ---- the slide: the page fades with the knob's position (17 December 2026, the owner's rule) ----
// "If the button is at 40 %, the page fade is done 40 %." When the knob leaves an end of the track the
// page is photographed in the look it has, turned to the other look underneath, and the two pictures are
// blended by the knob's share of the way (a view transition whose animations are paused and set to that
// share on every frame). The whole page is one picture, so glass, glows and text go together. Back at the
// end it left, the page is turned back; at the other end the picture is dropped. The toggle is left out of
// the picture and keeps drawing itself (stone.css). Without view transitions the page turns at the
// colour's midpoint as before (onTurn).
const SLIDING = 'look-sliding';
const SLIDE_MS = 1000; // the paused animations' length (stone.css); only the share matters
let slide = null; // { from, to, p, vt, anims }
const canSlide = () => typeof document.startViewTransition === 'function' && canFade();
function showLook(look) {
  holdStill();
  paint(look);
  document.dispatchEvent(new CustomEvent('lookchange', { detail: { look, turn: false, source: 'switch' } }));
}
function scrub() {
  if (!slide?.anims) return;
  const at = Math.min(0.9999, Math.max(0, slide.p)) * SLIDE_MS;
  for (const a of slide.anims) { try { a.currentTime = at; } catch { /* the transition has ended */ } }
}
function endSlide(look) {
  const s = slide;
  slide = null;
  if (getLook() !== look) showLook(look);
  try { s?.vt.skipTransition(); } catch { /* already over */ }
  document.documentElement.classList.remove(SLIDING);
}
function slidePage(n, { held: inHand = false, moving = false } = {}) {
  if (!slide) {
    if (!canSlide()) return;
    const from = getLook(), p = from === 'day' ? n : 1 - n;
    if (!inHand && !moving) { // at rest: the page shows the end the knob stands at
      const want = n >= 0.5 ? 'night' : 'day';
      if (want !== from) showLook(want);
      return;
    }
    if (p <= 0) return;
    if (p >= 1 && !inHand) { showLook(from === 'day' ? 'night' : 'day'); return; }
    const to = from === 'day' ? 'night' : 'day';
    const s = slide = { from, to, p, vt: null, anims: null };
    document.documentElement.classList.add(SLIDING);
    s.vt = document.startViewTransition(() => { if (slide === s) showLook(to); });
    s.vt.ready.then(() => {
      if (slide !== s) return;
      s.anims = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith('::view-transition'));
      for (const a of s.anims) a.pause();
      scrub();
    }).catch(() => {});
    s.vt.finished.then(() => { if (slide === s) endSlide(getLook()); }).catch(() => {});
    return;
  }
  slide.p = slide.from === 'day' ? n : 1 - n;
  if (!inHand && (slide.p >= 1 || slide.p <= 0 || !moving)) { endSlide(slide.p >= 0.5 ? slide.to : slide.from); return; }
  scrub();
}

function startTurn() {
  const el = document.documentElement;
  if (held) { cancelAnimationFrame(held); held = 0; }
  el.classList.remove(HELD);
  if (!turning) { markFollowers(); el.setAttribute(FROM, getLook()); } // before the look is painted
  el.classList.add(TURNING);
  const duration = turnMs();
  const start = timeline(performance.now());
  const s = turning = { start, duration, animation: null, last: 0, gaps: [], first: null, tail: 0 };
  requestAnimationFrame((stamp) => turnFrame(s, stamp));
  return s;
}
function turnFrame(s, stamp) {
  if (turning !== s) return; // ended (an instant change came)
  if (document.hidden || reduced()) { settleTurn(); return; }
  const elapsed = turnElapsed(s, timeline(stamp));
  if (s.last < s.duration && elapsed > s.last) {
    const gap = Math.min(elapsed, s.duration) - s.last;
    if (elapsed > s.duration) s.tail = gap;
    else if (s.first == null) s.first = gap; // an input task can start between refreshes
    else s.gaps.push(gap);
    s.last = Math.min(elapsed, s.duration);
  }
  if (elapsed < s.duration + MARGIN) { requestAnimationFrame((next) => turnFrame(s, next)); return; }
  endTurn();
}
function endTurn() {
  turning = null;
  document.documentElement.classList.remove(TURNING);
  document.documentElement.removeAttribute(FROM);
  for (const a of document.querySelectorAll(`[${FOLLOW}]`)) a.removeAttribute(FOLLOW);
}
/** A matching colour alone cannot tell inherited ink from an independent declaration. */
export const followsInk = (before, probed, ink) => before !== ink && probed === ink;

function markFollowers() {
  const links = [...document.querySelectorAll('a')].filter((a) =>
    a.parentElement && !a.closest('[data-day-night]')
    && getComputedStyle(a).color === getComputedStyle(a.parentElement).color);
  const candidates = links.flatMap((link) => [link, ...link.querySelectorAll('*')].map((el) => {
    const parts = [['self', null], ['before', '::before'], ['after', '::after']];
    return { el, parts: parts.flatMap(([part, pseudo]) => {
      const style = getComputedStyle(el, pseudo);
      return !pseudo || style.content !== 'none' && style.content !== 'normal' ? [[part, pseudo, style.color]] : [];
    }) };
  }));
  // Probe all links in one style update before installing the turning rule. Declared token inks
  // keep their original value, even if they happen to match the link in this look.
  const ink = 'rgb(1, 2, 3)';
  const saved = links.map((link) => [link.style.getPropertyValue('color'), link.style.getPropertyPriority('color')]);
  for (const link of links) link.style.setProperty('color', ink, 'important');
  const marks = candidates.map(({ el, parts }) => parts.filter(([part, pseudo, before]) =>
    (part === 'self' && el.matches('a')) || followsInk(before, getComputedStyle(el, pseudo).color, ink))
    .map(([part]) => part));
  links.forEach((link, i) => link.style.setProperty('color', ...saved[i]));
  candidates.forEach(({ el }, i) => { if (marks[i].length) el.setAttribute(FOLLOW, marks[i].join(' ')); });
}

function holdStill() {
  const el = document.documentElement;
  el.classList.add(HELD);
  if (turning) endTurn();
  if (held) cancelAnimationFrame(held);
  held = requestAnimationFrame(() => {
    held = requestAnimationFrame(() => {
      // Frame callbacks can run before a deferred style update. Commit the new look under the
      // hold before restoring transition properties, even if the previous frame skipped style.
      void el.offsetWidth;
      held = 0;
      el.classList.remove(HELD);
    });
  });
}

function settleTurn() {
  if (!turning) return;
  holdStill();
  document.dispatchEvent(new Event('looksettle'));
}

/** Record the visitor's choice on the switch (`aria-checked`) and, with `store`, in the store. */
export function setChoice(look, { store = false } = {}) {
  check(look);
  for (const b of document.querySelectorAll('[data-day-night] [role="switch"]')) b.setAttribute('aria-checked', String(look === 'night'));
  if (store) {
    try { localStorage.setItem(KEY, look); } catch { /* a store that throws keeps nothing; the page still turns */ }
  }
}

/** Apply the rule as it stands now, from `source`; never stores. */
function follow(source) {
  const look = resolveLook(readChoice(), deviceDark());
  setChoice(look);
  setLook(look, { source });
}

function install() {
  if (window.__look) return;
  // boot.js ran in the head; should it not have, the rule is applied here, quietly
  if (!isLook(document.documentElement.getAttribute('data-look'))) paint(resolveLook(readChoice(), deviceDark()));
  setChoice(getLook());

  try {
    matchMedia(REDUCED).addEventListener('change', (e) => { if (e.matches) settleTurn(); });
  } catch { /* no matchMedia: the preference cannot change here */ }

  try {
    matchMedia(DARK).addEventListener('change', () => { if (!isLook(readChoice())) follow('device'); });
  } catch { /* no matchMedia: the device cannot be followed */ }

  let local = null;
  try { local = localStorage; } catch { /* no store at all */ }
  addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    if (local && e.storageArea && e.storageArea !== local) return; // sessionStorage cleared elsewhere
    follow('storage');
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) settleTurn(); });
  addEventListener('pagehide', settleTurn);

  // A page restored from the back/forward cache missed the storage events of its time away.
  addEventListener('pageshow', (e) => { if (e.persisted) follow('restore'); });

  window.__look = {
    get: getLook,
    set(look) {
      check(look);
      setChoice(look);
      setLook(look, { source: 'test' });
    },
    slow: false,
  };
}

// ---- the switch and the toggle ----

const SWITCH = '[data-day-night] [role="switch"]';

/** Before the toggle mounts: a click on the switch flips the look at once and stores it. */
function flipNow(e) {
  if (!e.target?.closest?.(SWITCH)) return;
  const look = getLook() === 'night' ? 'day' : 'night';
  setChoice(look, { store: true });
  setLook(look, { source: 'switch', turn: true });
}

function toggleWhenNear() {
  const el = document.querySelector('[data-day-night]');
  if (!el) return;
  const knob = el.querySelector('[role="switch"]');
  const fallback = new AbortController();
  const { signal } = fallback;
  const pointers = new Set(), keys = new Set();
  let settling = 0;
  let drawing, failed = false;
  let handle; // Disposing a mounted toggle is final teardown. The page only releases and restores its context.
  let away = false, queued = 0, waitTimer = 0;
  // The release's native click still belongs to flipNow. Retry after the input event's default action.
  function settlePress() {
    if (!settling) settling = requestAnimationFrame(() => { settling = 0; check(); });
  }
  document.addEventListener('click', flipNow, { signal });
  knob.addEventListener('pointerdown', (e) => {
    if (e.button === 0) pointers.add(e.pointerId);
  }, { signal });
  function endPointer(e) {
    if (pointers.delete(e.pointerId)) settlePress();
  }
  addEventListener('pointerup', endPointer, { capture: true, signal });
  addEventListener('pointercancel', endPointer, { capture: true, signal });
  knob.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') keys.add(e.key);
  }, { signal });
  knob.addEventListener('keyup', (e) => {
    if (keys.delete(e.key)) settlePress();
  }, { signal });
  knob.addEventListener('blur', () => {
    if (!keys.size) return;
    keys.clear();
    settlePress();
  }, { signal });
  addEventListener('blur', () => {
    if (!pointers.size && !keys.size) return;
    pointers.clear();
    keys.clear();
    settlePress();
  }, { signal });
  // within k viewport heights of the screen, above or below
  const near = (k) => {
    const r = el.getBoundingClientRect(), h = innerHeight;
    return r.bottom > -k * h && r.top < h + k * h && (r.width > 0 || r.height > 0);
  };
  function stopWaiting() {
    clearTimeout(waitTimer);
    waitTimer = 0;
  }
  function showStill() {
    stopWaiting();
    el.dataset.toggleArrival = 'still';
  }
  function fail() {
    failed = true;
    showStill(); // flipNow remains active
  }
  async function load() {
    try {
      drawing = await import('./toggle/toggle.js');
    } catch {
      fail();
      return;
    }
    check();
  }
  function mount() {
    try {
      handle = drawing.mount(el, {
        look: getLook(),
        onChoose: (look) => setChoice(look, { store: true }),
        onTurn: (look) => { if (!canSlide()) setLook(look, { source: 'switch', turn: true }); },
        onSlide: slidePage,
      });
    } catch {
      drawing.dispose(); // drop any canvases, listeners and context left by a partial mount
      fail();
      return;
    }
    stopWaiting();
    fallback.abort();
  }
  function check() {
    if (handle) {
      const far = !near(2);
      if (far !== away) {
        away = far;
        if (far) handle.release(); else handle.restore();
      }
    } else if (!failed && near(1)) {
      if (drawing) {
        if (!pointers.size && !keys.size && !settling) mount();
      } else if (!waitTimer && el.dataset.toggleArrival === 'hidden') {
        waitTimer = setTimeout(showStill, 1500);
      }
    }
  }
  const soon = () => {
    if (!queued) queued = requestAnimationFrame(() => { queued = 0; check(); });
  };
  if (typeof IntersectionObserver === 'function') {
    for (const margin of ['100% 0px', '200% 0px']) new IntersectionObserver(soon, { rootMargin: margin }).observe(el);
  }
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon, { passive: true });
  check();

  function afterLoad() {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(load, { timeout: 1000 });
    else setTimeout(load, 0);
  }
  if (document.readyState === 'complete') afterLoad();
  else addEventListener('load', afterLoad, { once: true });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  install();
  toggleWhenNear();
}
