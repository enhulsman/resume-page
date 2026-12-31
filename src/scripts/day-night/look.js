// The site's day/night look at runtime (OpenSpec day-night, decisions 1, 2 and 9). The boot
// script applies the same stored-choice rule before paint. This module keeps the root, theme-color
// metas and switch in sync with the device, other tabs and pages restored from the back/forward cache.
// setChoice owns aria-checked and stores a choice when a gesture commits. setLook holds CSS
// transitions off and publishes lookchange with { look, source }. The mounted toggle reports its
// position for the page fade and receives outside changes so it can go to rest in the new look.
// The drawing code is imported at idle after load. The switch mounts near the footer, uses a CSS
// still if loading fails or takes too long, and releases its WebGL context when it is far away.
// window.__look exposes the painted look, a non-storing setter and the slide state for tests.
import { groundHex } from '../../config/looks.ts';

export const KEY = 'look';
export const SOURCES = ['switch', 'terminal', 'device', 'storage', 'restore', 'test'];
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

/** Paint the look with CSS transitions held off, then notify its listeners. */
export function setLook(look, { source } = {}) {
  check(look);
  if (!SOURCES.includes(source)) throw new TypeError(`source must be one of ${SOURCES.join(', ')}, got ${JSON.stringify(source)}`);
  if (slide) endSlide(getLook());
  holdStill();
  paint(look);
  document.dispatchEvent(new CustomEvent('lookchange', { detail: { look, source } }));
}

export const HELD = 'look-held';
const REDUCED = '(prefers-reduced-motion: reduce)';
const reduced = () => {
  try { return matchMedia(REDUCED).matches; } catch { return false; }
};
const canFade = () => !reduced() && !document.hidden;
let held = 0; // the hold's pending frame

// When the knob leaves an end, a view transition captures the page in both looks. The paused
// animations blend the pictures at the knob's share of the track. The toggle is drawn live above
// the blend. Without view transitions, onTurn changes the look in a single step.
const SLIDING = 'look-sliding';
const SLIDE_MS = 1000; // the paused animations' length (stone.css); only the share matters
let slide = null; // { from, to, p, vt, anims, ready }
const canSlide = () => typeof document.startViewTransition === 'function' && canFade();
function showLook(look) {
  holdStill();
  paint(look);
  document.dispatchEvent(new CustomEvent('lookchange', { detail: { look, source: 'switch' } }));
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
    const s = slide = { from, to, p, vt: null, anims: null, ready: false };
    document.documentElement.classList.add(SLIDING);
    s.vt = document.startViewTransition(() => { if (slide === s) showLook(to); });
    s.vt.ready.then(() => {
      if (slide !== s) return;
      s.anims = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith('::view-transition'));
      for (const a of s.anims) a.pause();
      scrub();
      s.ready = s.anims.length > 0;
    }).catch(() => {});
    s.vt.finished.then(() => { if (slide === s) endSlide(getLook()); }).catch(() => {});
    return;
  }
  slide.p = slide.from === 'day' ? n : 1 - n;
  if (!inHand && (slide.p >= 1 || slide.p <= 0 || !moving)) { endSlide(slide.p >= 0.5 ? slide.to : slide.from); return; }
  scrub();
}

function holdStill() {
  const el = document.documentElement;
  el.classList.add(HELD);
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

/** Record the visitor's choice on the switch (`aria-checked`) and, with `store`, in the store. */
export function setChoice(look, { store = false } = {}) {
  check(look);
  for (const b of document.querySelectorAll('[data-day-night] [role="switch"]')) b.setAttribute('aria-checked', String(look === 'night'));
  if (store) {
    try { localStorage.setItem(KEY, look); } catch { /* a store that throws keeps nothing; the page still turns */ }
  }
}

/** Apply the rule as it stands now, from `source`; never stores. */
function follow(source, look = resolveLook(readChoice(), deviceDark())) {
  setChoice(look);
  setLook(look, { source });
}

function install() {
  if (window.__look) return;
  // boot.js ran in the head; should it not have, the rule is applied here, quietly
  if (!isLook(document.documentElement.getAttribute('data-look'))) paint(resolveLook(readChoice(), deviceDark()));
  setChoice(getLook());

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

  // A page restored from the back/forward cache missed the storage events of its time away.
  addEventListener('pageshow', (e) => { if (e.persisted) follow('restore'); });

  window.__look = {
    get: getLook,
    set(look) {
      check(look);
      setChoice(look);
      setLook(look, { source: 'test' });
    },
    get slide() {
      if (!slide) return null;
      const { from, to, p: share, ready } = slide;
      return { from, to, share, ready };
    },
  };

  // A change in another tab can land between the head script and the storage listener.
  const look = resolveLook(readChoice(), deviceDark());
  if (look !== getLook()) follow('storage', look);
}

// ---- the switch and the toggle ----

const SWITCH = '[data-day-night] [role="switch"]';

/** Before the toggle mounts: a click on the switch flips the look at once and stores it. */
function flipNow(e) {
  if (!e.target?.closest?.(SWITCH)) return;
  const look = getLook() === 'night' ? 'day' : 'night';
  setChoice(look, { store: true });
  setLook(look, { source: 'switch' });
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
        onTurn: (look) => { if (!canSlide()) setLook(look, { source: 'switch' }); },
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
