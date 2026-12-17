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
//   every change but its own. `turn` is passed on; the fade it asks for is not built here (group 8).
// - `setChoice(look, { store })`: what the visitor chose: the switch's `aria-checked` (its one
//   writer) and, with `store`, the key `look`. Every source but the switch calls it with setLook.
// - Listeners: the device setting (only while nothing is stored), `storage` from other tabs (the key
//   or the whole store; never stores), and `pageshow` from the back/forward cache (re-applies the
//   rule).
// - The switch (group 6, design decisions 8 and 11): until the toggle's code arrives, a click on the
//   footer's switch (Space and Enter included) flips the look at once and stores it. The code
//   (toggle/toggle.js) is imported once the footer comes within one viewport height, not before
//   `load`, by an IntersectionObserver and by a scroll check (either is enough); mounted, it takes the
//   switch over and answers through onChoose (the visitor's choice: setChoice, stored) and onTurn (the
//   page shows the look: setLook, source `switch`, instant until group 8). Beyond two viewport heights
//   its WebGL context is released, and made again on the way back, by the same two means.
// - `window.__look = { get, set, slow }` for tests: `set(look)` applies both without storing, with
//   the source `test`; `slow` is the turn's slow-device flag (group 8).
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

/** Paint `look` and say so: `lookchange` with `{ look, turn, source }`. */
export function setLook(look, { source, turn = false } = {}) {
  check(look);
  if (!SOURCES.includes(source)) throw new TypeError(`source must be one of ${SOURCES.join(', ')}, got ${JSON.stringify(source)}`);
  paint(look);
  document.dispatchEvent(new CustomEvent('lookchange', { detail: { look, turn: Boolean(turn), source } }));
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
  document.addEventListener('click', flipNow);
  let state = 'idle'; // idle, loading, mounted, failed
  let handle = null, away = false, queued = 0;
  // within k viewport heights of the screen, above or below
  const near = (k) => {
    const r = el.getBoundingClientRect(), h = innerHeight;
    return r.bottom > -k * h && r.top < h + k * h && (r.width > 0 || r.height > 0);
  };
  async function load() {
    state = 'loading';
    try {
      const { mount } = await import('./toggle/toggle.js');
      handle = mount(el, {
        look: getLook(),
        onChoose: (look) => setChoice(look, { store: true }),
        onTurn: (look) => setLook(look, { source: 'switch', turn: true }),
      });
      document.removeEventListener('click', flipNow);
      state = 'mounted';
      check();
    } catch {
      state = 'failed'; // the switch keeps flipping the look at once
    }
  }
  function check() {
    queued = 0;
    if (state === 'idle' && near(1)) load();
    else if (state === 'mounted') {
      const far = !near(2);
      if (far !== away) {
        away = far;
        if (far) handle.release(); else handle.restore();
      }
    }
  }
  const soon = () => { if (!queued) queued = requestAnimationFrame(check); };
  function start() {
    if (typeof IntersectionObserver === 'function') {
      for (const margin of ['100% 0px', '200% 0px']) new IntersectionObserver(soon, { rootMargin: margin }).observe(el);
    }
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon, { passive: true });
    check();
  }
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  install();
  toggleWhenNear();
}
