## For Ezra

The goal: your pixel toggle becomes the switch between today's light site and a night look for
the whole site. Done means: you open the site on your phone or desktop, flip the toggle, the whole
site turns to night, and it is still night on your next visit. A first-time visitor gets what
their device is set to. The README, `design-brief.md` and `design-tokens.json` are current.

Already decided by you (16 December 2026) and binding here: the night look is direction A,
"Lamps"; every page turns in one go; the toggle stands in the footer of every page at full size
(right of the footer line on desktop; on a phone layout 1: left, on the gutter, the line under
it); the toggle is used exactly as you built it, the light arriving with the knob in a slow drag
included; the credit to @kaolti in your approved words; the first visit follows the device, a
flip is remembered, no flash of the wrong look; tests first, Opus builders on the branch, nothing
pushed or merged without your word.

### Your decisions

Two things are still open and yours. Neither blocks the start of the build: the first is needed
before task 6.5, the second before task 6.3. Until you answer, the build follows my pick. One
more thing needs your yes before the colour work starts: call 1 below, which comes with a
picture.

1. **What the page does while you drag the knob slowly.** A click is simple: the page turns with
   the toggle. A slow drag is not: the knob can hang in the middle, or go back.
   - (a) **The page turns as the knob passes the middle**, in the same short fade as on a click,
     and turns back if you drag back. *My pick.* The page answers your hand, and it never sits in
     a half-way colour.
   - (b) The page fades in step with the knob, so half-way is a half-dark page. Truest to the
     toggle, but the whole site in a mud colour under your finger looks broken, and it is the
     heaviest to draw on a phone.
   - (c) The page waits until you let go. Safest, but the toggle moves and the page ignores it.
2. **What a screen reader calls the switch.** It is the only new text a visitor meets. Verbatim:
   - (a) **"Dark mode"**, as in your study. *My pick.* It is the name people know for this
     control; a screen reader then says "Dark mode, switch, on" or "off".
   - (b) "Night", closer to the toggle's own sun and moon.

### What changes for visitors

- Every page has a night look: a warm near-black ground, pale stone text, and the glass turned
  dark so each light reads as a lamp. Home, projects, blog, résumé and contact all turn together.
- On the homepage at night the name is stone-grey, not white, and is lit from below by the four
  cards. With motion switched off the name keeps that light, held still.
- The footer of every page holds the toggle, full size. Flip it and the whole site turns with
  it, in about a tenth of a second, in step with the toggle's own change of colour.
- The choice is remembered on that device, for every page and every later visit. Other open tabs
  of the site turn too.
- On a first visit the site follows the device: a phone in dark mode gets night. It keeps
  following the device until the visitor flips the toggle once.
- The page never loads in the wrong look first and then jumps.
- The toggle works with a keyboard (Tab to it, then Enter or Space) and with a screen reader.
- The spam check on the contact form turns dark with the site.
- With motion switched off, the toggle and the page change at once, with no animation.
- The résumé still prints on white, also when the site is on night. So does every other page.
- The footer is taller than today: about 250 px, where it was one line.
- By day nothing else changes. The day look is checked against today's site, pixel for pixel.

### Calls I made that you may want to reverse

1. **Text on the dark glass is too faint with the mock's colours, and the fix is not small.**
   This one I ask you to confirm, from the picture that comes with it. Your rule is that every
   text reads at 4.5:1. My sums (worked out from the glow colours, not yet measured in a
   browser) for a window sitting over the bright middle of its glow:
   - The main text comes to between 2.2:1 and 6.2:1. It passes only on ANNA's window (4.6:1)
     and the terminal (6.2:1).
   - The quieter text comes to between 1.5:1 and 4.1:1. It passes nowhere.

   The plan, in this order (the first line added on 16 December 2026, after measuring the
   mock in a browser; picture `09`, your yes the same day):
   0. **The frost's grain is half as strong by night as in picture 02.** Its pale speckles
      turned out to be the brightest pixels behind the text; with the grain as mocked the lamps
      would have to go nearly out.
   1. **Each window's glow gets a night version: deeper and darker.** Roughly 40 to 60 per cent
      of its day brightness (ANNA's 63, the terminal's 88). The glass stays as see-through as in
      picture 02. This is the same idea as the cards: by night a lamp is deeper, not paler.
   2. **Only if that is not enough for a window, its glass becomes less see-through**, from 46
      per cent up to 60 at most (the projects' windows from 38 to 52). Without step 1 the glass
      would need 55 to 84 per cent, and that much glass hides the lamp, which is the look you
      chose.
   3. **Last, the quiet text gets a little lighter.**

   The full table is in `design.md`, decision 13. The real numbers are measured at build and
   shown to you next to picture 02.
2. **After one flip, the site no longer follows the device.** That is what "a flip is remembered"
   means, but there is no button to go back to "follow my device". Flipping to the look the
   device asks for looks the same; only clearing the site's data resets it. A third state on the
   toggle would change your toggle, so I left it out.
3. **Without JavaScript the toggle is not shown.** The site still follows the device. A switch
   that cannot switch is worse than none.
4. **The toggle's light on the page is kept, its grey page is not.** Your study draws its own
   grey page around the toggle. On the site the ground is the stone, and the toggle's glow is
   drawn as light on it. The broad fixed glow and the slight gradient of the reference video stay
   behind; they belong to that video's lighting. The glow round the knob keeps its fitted shape.
   It may look a touch different on warm stone than on grey; you see it before it ships.
5. **The focus ring is the site's ink ring**, not the study's pale blue. The blue is too faint
   on the day stone (about 2:1 where 3:1 is needed).
6. **On a browser without WebGL the toggle is still**: it flips at once, drawn in its rest state.
   The same holds with motion switched off.
7. **The old site's leftover setting is ignored.** Browsers that visited the purple site may
   still hold its `theme` value. It is not read and not removed.

## Why

The site has one look, a light stone. The pixel day/night toggle (study `02-toggle`, branch
`study/fourth-pass`) is finished and has no home, and the site has no night. This change gives
the toggle its job: it switches the whole site between the day look that exists and a night look
chosen from three mocked directions (A, "Lamps"; `design/candidates/DIRECTIONS.md`). It also
brings the three design documents back in line: `design-brief.md` and `design-tokens.json` still
describe the purple-and-gold design abandoned in May.

## What Changes

- **A night look for every page** (direction A): ground `#1D1B19`, ink `#EEEAE3`, second ink
  `#C7C1B7`, hairline `#3A3631`, quiet text `#A69E93`, mark red `#E4573C`; dark frosted glass;
  ribbed glass on dark grounds that lean toward each light. Home, /projects and every project
  page, /blog and every post, /resume and /contact.
- **One rule for the look in force**: the stored choice, else the device setting. It is applied
  before the first paint by a small inline script in the head, written as `data-look` on the root.
- **Every colour becomes a token with a day and a night value** in `src/styles/stone.css`. The
  literal colours scattered over the stylesheets and components move there. Day values do not
  change.
- **Every ribbed light gets a night set** in `src/config/glass.ts` (ground, wash, and a tune where
  the day's washes out), and `panes.js` draws from the set of the look in force and redraws when
  it changes. `hueInk` gets a night counterpart. **Every window glow gets a night tune** there
  too, deeper and darker, so text on the dark glass stays readable.
- **The name's night signature** on the homepage: stone-grey, lit from below by the cards, with a
  still version for reduced motion and a flat one without WebGL.
- **The toggle in every page's footer**, brought over from the study unchanged (its modules byte
  for byte, its 309 tests running under `node:test`), without the study's harness, standing on
  the site's ground, behind a real `<button role="switch">` that works before the drawing code
  arrives. Its code loads only when the footer comes near; it holds a WebGL context only then.
- **The site fades with the knob** (changed on 17 December 2026; first built as a timed 118 ms
  fade on the toggle's clock): the knob at 40% of its way, the page 40% turned.
- **The browser follows**: `color-scheme` and `theme-color` per look. Print is always day.
- **Credit to @kaolti** at the top of the toggle's module and in the README, in the approved words.
- **Documents**: `design-brief.md` and `design-tokens.json` (schema v2) rewritten from the site as
  built; README updated; reference-library item `threads-02-Dfc8MwfgnRD` set to `used`.
- **Removed**: the rule "no theme button and no dark theme" (it becomes: no theme button in the
  bar; the footer's toggle is the one control), and the stale default `themeColor` `#c9942b`.

## Capabilities

### New Capabilities

- `day-night`: the two looks and the rule for which is in force; storage; no flash; following the
  device; other tabs; no JavaScript; the token blocks and contrast in both looks; `color-scheme`,
  `theme-color` and print; the toggle's place in the footer, its switch semantics, its fidelity to
  the study, its ground, its timing with the site, its still state, its loading and WebGL cost;
  the credit; the design documents.

### Modified Capabilities

- `glass-material`: the ground may be either look's; the toggle is the one exempt object and the
  one other WebGL user (at most two contexts a page); every light carries a night set; panes
  follow the look; frosted glass has a night body; the glass inks have a value per look.
- `stone-homepage`: the chrome's ground follows the look and the footer holds the toggle (the "no
  dark theme" rule goes); the name's colour and light by night.
- `stone-inner-pages`: text on inner-page glass reads at 4.5:1 in both looks.
- `stone-resume`: print stays white whatever look is in force.
- `stone-contact`: the form reads clearly in both looks.
- `stone-blog`: code windows use the look's artefact ink.
- `stone-projects-index`: one context draws the panes; the footer toggle may hold a second.

## Impact

- **Styles**: `src/styles/stone.css`, `src/styles/overzicht.css`, and the `<style>` blocks of the
  components that hold literal colours (listed in `design.md`).
- **Config**: `src/config/glass.ts` (night sets, `hueInk`, `fallbackFor`), new
  `src/config/looks.ts`, `src/config/home.ts` (the switch's name).
- **Scripts**: new `src/scripts/day-night/` (boot, look, the toggle and its vendored modules);
  `src/scripts/glass/panes.js`, `arrival.js`, `arrival-model.js`; `src/scripts/overzicht/chrome.js`.
- **Markup**: `OverzichtLayout.astro`, `Metadata.astro`, `Foot.astro`, the glass card and
  window components, the pages that print a hue ink, `contact.astro` (the spam check's theme).
- **Tests**: new unit and browser test files; the 309 toggle tests and their two measurement
  tables; `tests/glass-chrome.e2e.mjs` "dark system theme" rewritten; `package.json` test lists.
  No new dependency: the toggle's tests run under `node:test` through a small `expect` helper.
- **Documents**: `README.md`, `design-brief.md`, `design-tokens.json`; outside this repository,
  `reference-library/items/threads-02-Dfc8MwfgnRD/item.json`.
- **Cost**: one inline script of under 1 kB on every page; the toggle's code (size not determined:
  the study has no build output; `npm run build` in task 6.7 settles it) loads only near the
  footer.
- **Deploy**: none in this change. Every push to `main` deploys, so nothing is pushed or merged
  without Ezra's word.
