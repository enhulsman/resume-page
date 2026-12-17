## Context

The site (Astro 7, static, no client framework) has one look: stone `#EEEAE3`, ink `#111110`,
ribbed and frosted glass over soft lights. Colours live as custom properties in
`src/styles/stone.css` and `src/styles/overzicht.css`, plus literals in those two files, in
fourteen components and in the layout. The lights are data in `src/config/glass.ts`, drawn by one WebGL shader
(`src/scripts/glass/panes.js`) into per-pane 2D canvases. The specs forbid a dark theme today
(`stone-homepage`, "Shared chrome on every page") and count exactly one WebGL context a page
(`glass-material`, `stone-projects-index`).

The toggle is a finished study: `/home/wsl/Coding/studies/02-toggle`, branch `study/fourth-pass`,
commit `4f49c0a`, vanilla JS, 309 vitest tests (run on 16 December 2026: 14 files, 309 passed).
As built it is a harness page: a stage of 718 by 539 px that paints its own grey page (`#D8D8D8`
day, `#141416` night), a reference video and controls beside it, and three WebGL contexts (near
rim, far rim, page). It has no reduced-motion handling. The switch is the knob itself:
`<button id="knob" role="switch" aria-label="Dark mode">`; the track is not clickable.

The night look is direction A, "Lamps", mocked in `design/candidates/night.css` and `night.mjs`
(pictures `01`, `02`, `03`); the placement is pictures `04`, `05`, `07`. The mock tuned only the
hero's four lights and used a picture of the toggle.

Constraints: tests first; no new dependency (it would be Ezra's call); the day look does not move
by a pixel; every text reads at 4.5:1; the site has no View Transitions (checked: no
`ClientRouter`, `ViewTransitions`, `view-transition` or `astro:transitions` anywhere in `src` or
`astro.config.mjs`), so every navigation is a full page load.

## Goals / Non-Goals

**Goals**

- One rule for the look in force, applied before first paint, on every page.
- Every colour on the site has a day and a night value in one place.
- Every light has a night set, and the panes redraw when the look changes.
- The toggle arrives unchanged, on the site's ground, cheap while off screen.
- The site turns on the toggle's own clock.
- The three design documents describe the site as built.

**Non-Goals**

- No third state ("follow my device") on the toggle, no second control in the bar.
- No change to the day look, to copy, or to any page's layout except the footer.
- No change to the toggle's motion, cells, light, track or size.
- No new dependency; no server-side state (the choice stays in the browser).
- The email HTML in `src/worker.ts` keeps its own colours (it is not a page of the site).
- The two stale open changes (`hero-shimmer-during-entrance`, `lucide-animated-icons`) describe
  the abandoned site and are not touched here.

## Decisions

### 1. The look is `data-look` on the root; the choice is `localStorage.look`

`resolveLook(stored, deviceDark)`: `stored` if it is exactly `day` or `night`, else `night` when
the device is dark, else `day`. Key `look`, values `day` and `night`. A flip always stores.
Following the device never stores. The old site's key `theme` is not read and not removed.

- Rejected: reusing the key `theme`. Browsers that visited the purple site may hold `theme=dark`
  from a design that no longer exists; a first visit to the new site would then be night against
  the device's setting. An existing test (`tests/glass-chrome.e2e.mjs`, "dark system theme") sets
  exactly that value.
- Rejected: storing `auto` as a third value. The toggle has two positions; a state it cannot show
  cannot be chosen.
- Rejected: a cookie. Nothing on the server reads it; the site is static.

### 2. Three small scripts, each with one job

| File | Loaded | Job |
| --- | --- | --- |
| `src/scripts/day-night/boot.js` | inline in every `<head>`, synchronous | read the key, apply the rule, set `data-look` and both `theme-color` metas |
| `src/scripts/day-night/look.js` | eager, imported by `src/scripts/overzicht/chrome.js` | the rule (`resolveLook`), `getLook`, `setLook`, storing, the `storage` and device listeners, the `lookchange` event, the switch's `aria-checked`, clicks and keys on the switch until the toggle takes over |
| `src/scripts/day-night/toggle/toggle.js` | dynamic `import()` when the footer comes near | the toggle |

`boot` has no imports: Astro inlines it with `<script is:inline set:html={...}>` from
`boot.toString()`, and an imported name would be rewritten by the bundler. It therefore repeats
the rule in one expression; a unit test runs `boot` and `resolveLook` over the same table, and a
second test runs the script text taken from the served HTML against a fake window, so the shipped
copy is the tested one. `boot` wraps storage and `matchMedia` in `try`, so a throwing store or a
missing API gives `day` or the device's look, never an error.

`look.js` API (wording only code reads):

- `getLook()`: `'day' | 'night'`, from `data-look`.
- `setLook(look, { source, turn })`: what the page paints. Sets `data-look` and the metas;
  `turn: true` adds the class `look-turning` for the turn (decision 9), otherwise the change is
  instant. Dispatches `lookchange` on `document` with `detail: { look, turn, source }`, `source`
  one of `switch`, `device`, `storage`, `restore`, `test`.
- `setChoice(look, { store })`: what the visitor chose. Sets `aria-checked` (its only writer) and,
  with `store: true`, writes the key. For every source but `switch` it is called together with
  `setLook`. For the switch the two come apart for a moment: the choice at the click or the
  release, the painted look when the toggle's colour gets there.
- `window.__look = { get, set, slow }` for tests; `set(look)` applies both without storing, with
  the source `test`.

The toggle listens to `lookchange` and goes to rest in the new look for every source but
`switch`, ending a drag or a flight; it ignores its own. Without the `source` field it could not
tell: during a drag its own look has not changed yet, so a guard on "the same look" would kill
the drag at the first crossing.

Listeners: `matchMedia('(prefers-color-scheme: dark)')` `change` (acts only while nothing is
stored; source `device`); `storage` (key `look` or `null`: re-apply the rule; never stores;
source `storage`); `pageshow` with `persisted` (a page restored from the back/forward cache gets
no `storage` event for what happened while it was kept; re-apply the rule; source `restore`;
confidence that the cache withholds those events: moderate, and the handler is harmless if it
does not); `click` on `[data-day-night] button` while `window.__toggle` is not ready (flip at
once, store).

- Rejected: one script. The inline part must be tiny and synchronous; the rest must not block
  paint; the toggle must not load at all until it is near.
- Rejected: `<script is:inline>` with hand-written text. The test would then check a copy.

### 3. Night tokens: one block, written twice, inside `@media screen`

`src/styles/stone.css` gets the whole colour vocabulary: the day block (`:root`), the night block
(`:root[data-look="night"]`) and the same night block again for pages without JavaScript
(`@media (prefers-color-scheme: dark) { :root:not([data-look]) { ... } }`). Both night blocks sit
inside `@media screen`, so print resolves to the day block (and then to the existing print
blocks). A unit test parses the file and fails when the two night blocks differ or a day colour
has no night value. `color-scheme: light` moves from `overzicht.css` (lines 22 and 26) into the
day block; the night block sets `color-scheme: dark`. The literal-valued tokens of
`overzicht.css` (`--ink-2`, `--faint`, `--red`, `--label`) move to `stone.css`; its aliases
(`--sheet: var(--stone)` and so on) stay.

- Rejected: `light-dark()`. One declaration per token, but Safari before 17.5 drops the whole
  declaration, and the fallback is the duplication it was meant to save.
- Rejected: a separate night stylesheet switched by `media` or `disabled`. It depends on the
  order Astro emits stylesheets in (not determined; `npm run build` and a look at the emitted
  `<link>`s would settle it) and makes a second source of truth.
- Rejected: generating the no-JavaScript block at build. The tokens would leave `stone.css`,
  which every document names as the source.
- Rejected: dropping the no-JavaScript block and showing day. It breaks "a first-time visitor
  gets what their device is set to" for exactly the visitors who cannot flip.

The token names are a contract between task groups 4 to 8:

| Token | Day (unchanged) | Night (start) | Source of the night value |
| --- | --- | --- | --- |
| `--stone` | `#EEEAE3` | `#1D1B19` | DIRECTIONS.md |
| `--stone-ink` | `#111110` | `#EEEAE3` | DIRECTIONS.md |
| `--stone-ink-2` | `#2a2826` | `#C7C1B7` | DIRECTIONS.md |
| `--stone-hair` | `#D3CCC1` | `#3A3631` | DIRECTIONS.md |
| `--ink-2` | `#4A453F` | `#C7C1B7` | DIRECTIONS.md (second ink) |
| `--label` | `#5C5650` | `#A69E93` | DIRECTIONS.md (quiet text) |
| `--label-2` (was `#645c53`, `.aw-rules .how`) | `#645c53` | `#A69E93` | night.css |
| `--faint` | `#A39B90` | `#6F685F` | night.css (3.12:1, lines only) |
| `--red` | `#B8301A` | `#E4573C` | DIRECTIONS.md |
| `--name-ink` (new, the hero's name) | `#111110` | `#C9C2B6` | night.css |
| `--glass-ink-text` (was `#3a3632`) | `#3a3632` | `#DDD7CD` | night.css |
| `--glass-ink-2` (was `#4a453f`) | `#4a453f` | `#B8B0A4` | night.css |
| `--glass-ink-quiet` | `#5C5650` | `#B8B0A4` | night.css |
| `--glass-ink-red` | `#8F3320` | `#E8B5A5` | night.css's `#F2937C`, paled halfway to `#DDD7CD` (decision 13, built) |
| `--glass-line` (was `#6b645c`) | `#6b645c` | `#8A8278` | not in the mock; computed, 4.5:1 on the ground, 4.2:1 on night glass |
| `--glass-body` | `rgb(250 248 244 / .42)` | `rgb(46 42 38 / .46)` | night.css |
| `--glass-body-thin` (project windows) | `rgb(250 248 244 / .32)` | `rgb(46 42 38 / .38)` | night.css (alpha minus .08) |
| `--glass-body-solid` (dialog panel) | `rgb(250 248 244 / .82)` | `rgb(46 42 38 / .9)` | not in the mock; chosen |
| `--veil` (dialog backdrop) | `rgb(238 234 227 / .6)` | `rgb(29 27 25 / .6)` | the ground |
| `--grain` (grain opacity) | `.55` | `.08` | half of night.css's `.16` (decision 13, measured) |
| `--page-light-near`, `--page-light-deep` (the head light of /blog and /resume) | `.42`, `.3` | `.34`, `.24` | not in the mock; dimmed until `--stone-ink-2` holds 4.5:1 over it (decision 13, built) |
| `--look-turn` | `118ms` | same | the toggle's `TIMING.theme.dur` |

The remaining literals are alpha families (white rims and sheens, warm shadows
`rgb(70 50 30 / a)`, ink washes `rgb(17 17 16 / a)`, white washes, the field fill
`rgb(255 255 255 / .45)`). Each becomes a token named for its job; its night value is the mock's
where `night.css` has one (bubbles white at .07 and .11, fields white at .06 with a ring at .45,
sheen, rim, bar and dots), else the day value's counterpart: a dark wash becomes a pale wash of
the same strength, a white rim a pale rim at about a third of it. Their full list is not written
here because it is the output of the scan in task 4.1 (the failing "no literal colours" test is
the worklist). Marks that are the same in both looks stay literal and go on the test's allow-list
with a reason: white text on Signal's blue bubble, Discord's green, herdr-android's state dots,
`black`/`transparent` in masks, the print blocks.

The window glows are not tokens: their colours are data in `glass.ts` and get a night tune
there (decision 13).

The grounds exist once more in code, for the shader, the metas and the toggle:
`src/config/looks.ts` exports `GROUND = { day: [238, 234, 227], night: [29, 27, 25] }` and
`LOOKS`. `glass.ts`'s private `STONE_GROUND` becomes `GROUND.day`. A unit test ties `GROUND` to
`--stone` in both blocks.

### 4. Every light carries a night set; the panes hold both

`GlassCard` gains `night: { base: RGB; wash: { color: RGB; opacity: number }; tune?: LayerTune[];
distance?: number; spill?: RGB }`. `light` (the shape) is shared. Starting values:

| Light | Night ground | Night wash | Night tune |
| --- | --- | --- | --- |
| ANNA | 38 28 23 | 150 62 26 at .22 | layer 0: colour 222 104 44, opacity .5 |
| Henk | 26 30 40 | 44 70 130 at .22 | the day's |
| Homelab | 38 26 30 | 130 60 62 at .18 | layer 1: colour 104 74 120, colour2 46 32 52 |
| Claude Sandbox | 28 34 25 | 66 100 42 at .2 | layer 0: colour 112 150 70, opacity .45 |
| Finance Bot | 25 35 28 | 30 96 48 at .2 | not determined |
| bible-tui | 38 31 23 | 150 86 20 at .2 | not determined |
| pytaiga-mcp | 24 36 34 | 20 90 80 at .2 | not determined |
| Encrypted Chat TUI | 29 26 40 | 86 66 124 at .2 | not determined |
| herdr-android | 36 26 39 | 110 80 116 at .2 | not determined |
| This site | 38 28 23 | 150 62 26 at .22 | not determined |

The first four rows are the mock's (`night.mjs`). The other six are mine, made the way the mock's
four relate to their day values: the ground is 23 plus up to 15 per channel in the order of the
light's day wash, softened; the wash is the day wash less about 90 a channel. All ten have a
luminance under 0.05 and a largest channel that matches their wash. "Not determined" under tune
means: the mock tuned only the hero's four, and whether a day tune still reads as a lamp on a
dark ground can only be judged drawn. Task 5.4 settles it: each of the six starts with its day
tune on its night ground; it gets a night tune only where the lamp test (brightest pixel at
least 90 levels over the ground) or the contrast test fails, and each is looked at by eye.
Finance Bot's phone band has a tune of its own by day and gets a night one on the same terms.
The mock's rule of thumb for lights it did not tune (ground `44 40 36` plus 1.2 times the day
ground's offset from stone) is rejected: it gives Encrypted Chat TUI and herdr-android grounds
that lean red under violet lights.

**Built, 17 December 2026** (group 5; pictures `12-lamps-desktop.png`, `13-lamps-phone.png`):

- All six failed the /projects contrast pass with their day tune (pale text over a bright halo),
  so each got a night tune. Finance Bot: haze `50 120 74` at .45, crest `80 170 110`, jade
  `24 96 50`. bible-tui: halo `214 130 50` at .5. pytaiga-mcp: `90 170 155` over `26 90 90`.
  Encrypted Chat TUI: halo `130 110 180` at .45. herdr-android: `170 120 180` over `100 60 110`.
  This site: ANNA's mocked halo, `222 104 44` at .5. The grounds and washes are the table's.
- On a phone (/projects at 760 px and below) every band sits lower by night, in the space the
  text leaves under it: dark text read over the lit band by day, pale text does not. The drop is
  60 study px; Claude Sandbox (dy 130, k 1.25) and Homelab (dy 112) sit lower still. The day
  places did not move.
- Finance Bot's phone band by night keeps the common drop, and its gradient is turned over: dark
  at the top, under the text, lit from the card's foot up (`28 50 34` to `90 180 120`, g0 112,
  g1 172). With the band simply dropped (dy 152) the mist's rise and fall took the light out of
  the card for half the loop and at the still moment (rise 18). "Lamps by night" therefore also
  holds every card's pane at 90 levels at each of the 20 moments and at t = 2.4; the terminal's
  reflections stay on the brightest-over-the-loop rule (they dip to 56 at 1440).
- Lamp rise over the night ground, lowest over the loop: at 1440 never under 109 (pytaiga-mcp);
  at 390 never under 97 (pytaiga-mcp), Finance Bot 136. Lowest card text at 390 on Finance Bot:
  6.2:1. The terminal by night: main ink 7.82, commands 8.11, quiet ink 4.87, red 6.96.
- `night` is optional in the type because the `benched` lights, drawn nowhere, have none;
  `lightSet(card, 'night')` throws for a drawn light without one. A band's night drop also moves
  each layer's `g0` and `g1`, which `model.js` writes after the move.

In the page each pane keeps its day attributes (`data-base`, `data-tune`, `data-wash`,
`data-distance`), so every existing test still reads them, and gains `data-night` (one JSON
value) and the inline properties `--base-day`, `--base-night`, `--fallback-day`,
`--fallback-night`. Today both components set `--base` (and the panes `--fallback`) in the
inline style: `GlassCard.astro` line 20, `ProjectGlassCard.astro` line 56, and the `.pc` link
itself at line 59, which paints the ground behind the card's text (`.pc { background:
var(--base) }`). An inline value cannot be changed by a stylesheet, so the inline style now
carries only the pairs, on every pane and on `.pc`, each marked `data-looks`; the look picks in
the token area of `stone.css`: `[data-looks] { --base: var(--base-day); --fallback:
var(--fallback-day, none) }`, and in both night blocks the night pair. So without WebGL and
without JavaScript the cards, text half included, still turn. `fallbackFor(card, look)` builds
the night gradient from the night set.

`panes.js` parses both sets at mount into `c.sets = { day, night }`, reads `data-look` once, and
on `lookchange`: sets the current set, marks every pane stale, and draws every sized pane (the
existing `drawAll`), also while the loop is held (reduced motion, the slow-device guard, `?t=`).
With `detail.turn` and motion allowed, panes on screen cross over for `--look-turn`: per frame
the old set is drawn, then the new one is copied over it at the turn's progress
(`globalAlpha`); panes off screen are drawn once from the new set. `matchMedia('print')` and
`beforeprint`/`afterprint` switch the panes to the day set and back. `window.__glass.look`
reports the set in use.

- Rejected: a second canvas per pane, one per look, cross-faded in CSS. Twice the canvas memory
  on a page with up to forty panes, for a seven-frame fade.
- Rejected: reloading the page on a flip. It would cut the toggle's own animation off.
- Rejected: one generic day-to-night mapping in code and no data. The hero's four are tuned by
  hand in the approved pictures; a rule cannot reproduce them.

### 5. `hueInk(card, look)`

By day unchanged: the hard-edged layer's `color2`, darkened (all channels scaled alike) until it
reaches 4.5:1 on `GROUND.day`. By night the same source colour, moved toward white (each channel
`c + (255 - c) * k`, the smallest `k` in steps of .01) until it reaches 4.5:1 on `GROUND.night`.
Moving every channel toward white alike keeps the HSL hue; the spec's "within 3 degrees" is
measured as HSL hue and leaves room for rounding. Computed here for the hero's four: ANNA
`255 196 96` (k 0), Henk `98 131 192` (k .24), Homelab
`242 92 80` (k 0), Claude Sandbox `93 145 58` (k .04). Every caller (`Projects.astro`,
`ProjectLayout.astro`, `BlogLayout.astro`, `pages/projects/index.astro`) prints both as
`--hue-day` and `--hue-night` on an element with the class `hue-ink`; `stone.css` picks the
look's, in the same three places as the tokens.

- Rejected: `color-mix()` in CSS from one value. The amount differs per colour and must be
  tested as a number.

### 6. The name by night

`.hero-name { color: var(--name-ink) }`. The light on the name is the existing mechanism
(`arrival.js` paints one soft layer per card into `--spill` on `.hero-name::after`), with three
changes: the night amounts come from `loopAmounts(card, 'night')` (printed as
`data-amount-night` beside `data-amount`); a night gain of at least 1.25 on `SPILL_A` and
`REST` (`arrival-model.js`), which the spec measures against the day's strength; and under
reduced motion by night the `::after` stays displayed and `arrival.js` paints the layers once
at the still frame's amounts, again only on resize and on a swipe of the phone's row. By day
reduced motion keeps today's rule (`display: none`). Without WebGL `heroPanes` is empty,
`arrival.js` paints nothing, and the name is the flat `--name-ink`; without JavaScript the same.
The mechanism does not change: the `::after` is a transparent copy of the name whose background,
clipped to the letters, lies over the ink. By day that is colour over near-black; by night it is
colour over a pale grey, so a deep layer (Henk's blue at half strength over `#C9C2B6` computes to
about 4.6:1 on the ground) can pull a letter toward the limit. The layers' night strengths are
therefore not determined here; task 7.2 sets them against the spec's "Never white" and 4.5:1
scenarios, starting from the mock (`night.css` lines 60 to 97: warm layers at .5 from below).
Wider than 760 px each hero card gets `box-shadow: 0 26px 46px -22px rgb(spill / .5)` by night
(the mock's `--n-spill`), none on a phone.

**Built, 17 December 2026.** The night gain is 1.7. The scenario "Lit from below, more than by
day" compares the layers at the still moment (`?t=2.4`), where Henk needs 1.647 and the other
three 1.25 to 1.29. The first build read the requirement's "at the same moment" as every moment
of the loop; Henk's night light goes down to 0 where his day light is flat at its brightest, so
that reading needs 2.5, and at the 2.6 it chose the rest layers stood at .47 to .91 against the
approved picture's .5, the lower half of the name in saturated blue and red (review by Codex
Astra 6.3, which also showed that no gain can make a phone's peak 1.25 times a day peak that is
already at full strength). The requirement now says what the gain is: at equal light, 1.25 times
or more, never above full strength. The 46% of "The resting tint follows the loop" is the model's
share (`spillK`), before the gain and the cap, as it already was on a phone by day, where the
peak stands at full strength.

- Rejected: the page's ink for the name. The direction's signature is that the name is stone
  and the lamps colour it; in `#EEEAE3` the light has nothing to show on.
- Rejected: no light under reduced motion (as by day). Then night's one signature disappears for
  those visitors; a still light moves nothing.

### 7. The toggle comes over in three parts

**Vendored, byte for byte** into `src/scripts/day-night/toggle/`: `transition.js`,
`rimfield.js`, `rim.js`, `glyphs.js`, `pixel.js`, `frame.js`, `color.js`, `glfield.js`,
`page.js`, `rim.json`, `glyph.json`, `page.json`. One edit is allowed: `with { type: 'json' }`
on the two JSON imports (`page.js` line 4, `rimfield.js` line 3), because Node refuses a JSON
import without it. `tests/fixtures/toggle/manifest.json` records the study's commit and, per
file, the study's SHA-256 and the vendored one; a unit test checks the vendored hash and that the
file with the attribute removed hashes to the study's. Vite here already takes the attribute
(`src/scripts/glass/model.js` line 5 imports `params.json` that way).

**Rewritten**: the study's `main.js` (517 lines, half of it harness) becomes `toggle.js`. It
keeps the constants (`KNOB` 135, track 295 by 152, radius 54, inset 9, rim margin 60), the
`INK` table minus `page`, the render and tick, the pointer drag, the keyboard path, and the
hooks (as `window.__toggle`: `ready`, `at`, `rest`, `step`, `probe`, `state`, `renderer`, plus
`manual()`, `gl`, `draws`). It loses the reference video, the speed, pause, step, auto and flip
controls and the readout. It gains: `mount(root, { look, onChoose, onTurn })` and `dispose()`;
the credit header, verbatim; the still state (decision 10); one shared WebGL context
(decision 11); a fresh size on a change of device pixel ratio (the study reads it once). Its
three `knob.setAttribute('aria-checked', ...)` lines (`main.js` 108, 119, 159) become calls of
`onChoose`. `TRACK_SHIFT` and `PAGE_STEP` do not come along: they place the track in the video's
frame and sample the study's page, and the site has neither. The
study's `style.css` becomes `src/styles/day-night.css` under the prefix `dn-`, with the stage
transparent and 535 by 392 px (the track plus 120 px a side, as in the approved pictures;
the study's 718 by 539 is the video's frame).

**The page field** is the one thing refit. The study's `PAGE_FRAG` paints the whole stage:
base colour, a slight gradient, a near glow that turns with the light round the knob, and a
broad fixed glow. On the site the stage paints no ground. A new fragment shader in `toggle.js`
(with a per-pixel twin for the no-WebGL path) takes only the near glow from `page.js`
(`pageColorWith` with `c0`, `gx`, `gy` and the second glow zeroed; a unit test holds the two
equal to 1e-6), multiplies it by a fade that is 1 within 60 px of the track and 0 at the stage's
edge, adds it to the look's `GROUND` (mixed day to night by the toggle's own `themeK` with the
study's `pageMix`), and writes the pixel as the premultiplied colour with the least alpha that
gives that result over the ground. Where the glow is nothing the alpha is 0 and the site shows
through untouched; nowhere is there an edge. The page-light canvas sits under the footer's line
and hairline and takes no pointer events.

**The loop** changes too, and it is the easiest place to change the toggle by accident. The
study's `tick` never stops and caps a step at 100 ms (`main.js` 409 to 415); it can afford to,
because `drawKey` skips the drawing when nothing changed. Two things follow for the site. First,
the site stops the loop at rest (decision 11) and wakes it on a press, a key or a look change;
on waking it sets its `last` to the wake's own timestamp, so the first frame advances the clock
by one frame and not by the capped 100 ms, which would cut the start of the cells' dissolve.
Second, `drawKey` includes the stage's position in the viewport (`frame.js` 17 to 19), because
in the study that decides where the canvases land on the device pixel grid; left as is, a
running loop would redraw on every scroll. The site passes the stage's position in the
document, which scrolling does not change, and aligns again on resize, on a change of pixel
ratio and when the fonts are ready.

How "unchanged" is protected, in order of strength:

1. The manifest: the motion, the cells, the rim light and the colour maths cannot change without
   a failing test.
2. All 309 study tests, running under `node:test`. Their bodies are not touched: only the import
   lines change (`vitest` to `tests/lib/expect.mjs`, the module paths, the JSON attribute), and
   the manifest holds a hash of each test file without its import lines. `tests/lib/expect.mjs`
   implements the fourteen matchers the files use (`toBe`, `toEqual`, `toBeCloseTo`,
   `toBeLessThan`, `toBeGreaterThan`, `toBeLessThanOrEqual`, `toBeGreaterThanOrEqual`,
   `toContain`, `toHaveLength`, `toMatchObject`, `toBeDefined`, and `not` for `toBe`, `toEqual`,
   `toBeCloseTo`) on `node:assert`; the files use no mocks, hooks, `each` or DOM. Four files read
   the measurement tables `ref/drag.json` (15 kB) and `ref/drag_light.json` (106 kB): numbers
   measured from the reference, which come along as test fixtures. No image or video does.
3. The constants: `tests/fixtures/toggle/main-constants.json` holds the source text of each
   declaration `toggle.js` takes from `main.js`; a unit test compares them.
4. Motion fixtures: `tests/fixtures/toggle/motion.json`, recorded from the study at pixel ratio 2
   through its own hooks and real pointer events, from day and from night: a click; a press held
   and released; a slow drag across the middle and back, released short of it; a fast drag
   released past the middle; a second click 150 ms in. Replayed on the site and compared to 1e-6.
   This is what covers the rewritten wiring (`startSwitch`, `interrupt`, `grab`, `release`,
   `clickAfterWobble`, `main.js` 96 to 171).
5. Pixel fixtures: the study's cells, rim and far-rim canvases at six moments at density 2 and
   at rest at densities 1 and 3, compared as painted with the site's.
6. Composite fixtures: the study's whole stage with its page canvas hidden over one flat ground,
   at rest and 135 ms and 250 ms into a click each way, against the site's stage with its light
   canvas hidden over the same ground. This is what covers `day-night.css`: the well's gradient
   and shadows, the knob's `backdrop-filter`, the stacking order.
7. A live test that the loop sleeps at rest and wakes without skipping.
8. Ezra's eye, side by side, in task 10.

Measured in task 1.2 (the study never shows the canvases' own edge, 60 px beyond the track,
against a foreign ground): the rim canvases end at alpha 0. The far-rim canvases do not: 2 levels
by night at rest (at 1x, 2x and 3x), 3 in one frame of the flip (2x, day, 250 ms), 1 in two
others, 0 by day at rest. On the night ground that is a step of 1 to 3 levels of 255 at the
canvas edge, 120 device px from the track; on the day ground at most 1. Only a vendored file
could bring it to zero. Decided by Ezra, 17 December 2026: the toggle stays unchanged and
"Nothing at the canvases' edges" allows a far-rim canvas 3 levels (a rim canvas still 1). The
site's own "No edge" rule for the page lights allows 4. Whether it shows is looked at in group 10.

- Rejected: adding vitest. A new dependency is Ezra's call, and it would be a second test runner
  for one feature.
- Rejected: rewriting the 309 tests as `assert` calls by hand. 2,800 lines of retyping is where
  a test silently changes meaning.
- Rejected: embedding the study as an `<iframe>`. Its page would stay grey, it could not be the
  page's own switch for a screen reader, and it would ship the harness.
- Rejected: keeping the study's page field and matching the stone by retuning its colours. A
  canvas that paints "the ground" can never match the real ground exactly at every density and
  through a transition; a visible box round the toggle is the classic failure.

### 8. The switch is in the HTML; the toggle takes it over

`Foot.astro` renders, after the line:

```html
<div class="dn" data-day-night>
  <div class="dn-stage">
    <div class="dn-track">
      <button class="dn-knob" type="button" role="switch" aria-checked="false"
              aria-label={footer.switch}></button>
    </div>
  </div>
</div>
```

`aria-checked` is set by `look.js` at once (the static HTML cannot know the look), and by
nothing else afterwards (decision 2). Until the toggle mounts, CSS draws a still track and knob at the toggle's exact boxes
(the knob left for night, right for day, from `data-look`), so mounting moves nothing; the sun
and moon in the still are the build's rendering of `sunCells()` and `moonCells()` as an inline
SVG. Whether the CSS still is close enough to the canvas frame that the swap is invisible is
not determined; task 6.5 compares them and falls back to a short cross-fade of the canvases'
opacity if not.

**Built and changed, 17 December 2026.** The still is not close enough, and cannot be: it has no
glow and no rim light, and the drawn sun and moon stand on the device's pixel grid (`cellSpan`),
which a stylesheet cannot do. Measured at mount: the cells 1 px lower in the still at ratio 1,
0.33 to 0.67 px at ratio 3, 0.38 px at 2.625, none at 2; the track's far end does not move. Ezra
saw the 120 ms cross-fade as a jump on his phone and, slightly, on desktop. Decided by him: the
toggle is never shown plain. With JavaScript on it is `visibility: hidden`, its space kept, until
`mount()` has drawn its first frame, and then fades in whole over 200 ms; the still is the
fallback only (the code failed, or has not mounted 1.5 s after the footer came near). So that the
wait is rare the code is requested after `load` at the next idle moment instead of when the footer
comes near (decision 11); mounting still waits for the footer. On no page is the toggle on the
first screen at 1440x900 or 390x844 (nearest: `/contact`, 38 px below the fold at 1440x900). The
fade must not put the page light above the page: `.dn-light` has `z-index: -1` and lies under
everything only while no ancestor is a stacking context, which an opacity below 1 on `.dn` or
`.dn-stage` would make it. `mount()` keeps the same button element (focus is not lost), adds the canvases
(`aria-hidden="true"`), and takes over the click and key handling from `look.js`.

Without JavaScript `[data-day-night]` is `display: none` (the layout already sets the class
`js` on the root from an inline script; the rule is `html:not(.js) [data-day-night]`).

The accessible name comes from `footer.switch` in `src/config/home.ts`, because `stone-homepage`
requires every footer word, `aria-label`s included, to come from config. Its value is Ezra's
open decision 2.

The focus ring is `outline: 2px solid var(--stone-ink); outline-offset: 10px` (the study's
offset). The study's `#8c9aff` is 2.14:1 on the day stone. The knob is `background: none;
border: 0` (`style.css` 86 to 99) and the well is all gradient and shadow, which forced-colours
mode drops; there the button gets `outline: 2px solid ButtonText` at rest and `Highlight` when
focused (`@media (forced-colors: active)`).

Source order is line, then switch; on a phone the switch is shown above the line
(`flex-direction: column-reverse`), so focus order and visual order differ there by one step.
Accepted: either order is reversed at one width, and "last control of the page" is the stabler
rule.

- Rejected: an inert toggle picture without JavaScript. A control that looks alive and does
  nothing is a broken promise; the site still follows the device.
- Rejected: `<input type="checkbox">`. The study's control is a button with `role="switch"`, and
  its drag handling is built on it.

### 9. The site turns on the toggle's clock

The toggle already has a clock for its own page colour: `TIMING.theme = { start: 76, dur: 118 }`
and `themeK(t) = 0.5 * (1 - cos(pi * phase))`. The site uses the same two numbers.

The toggle tells the site two things, through the two callbacks of `mount`:

- `onChoose(look)`: the visitor's choice changed. At a click or key: at once. After a drag: on
  release, and only when the toggle will land on the other look. `look.js` answers with
  `setChoice(look, { store: true })`.
- `onTurn(look)`: the page should now show this look. `look.js` answers with
  `setLook(look, { source: 'switch', turn: true })`.

When `onTurn` fires:

- **A timed switch from rest** (click, Enter, Space): when the toggle's clock passes 76 ms, so
  the site's fade and the toggle's own `themeK` run side by side.
- **Everything else** (a drag, a release, a second click mid-flight, a knob caught mid-flight):
  each time the toggle's colour progress `V.k` crosses 0.5, in either direction (for the drag,
  Ezra's open decision 1, pick a).

What the study's release rule means for this: `releaseWillComplete = (q) => q >= 0.5`
(`transition.js` 254) and in a drag `k = smooth(0.2, 0.8, q)` (line 252), so the colour is at
its midpoint exactly when the knob is. A knob let go before the middle falls back and its colour
never crosses; one let go past the middle completes and its colour has crossed already. There is
no flick that completes from short of the middle. A crossing during a release can only happen
when the knob was caught mid-flight and let go inside the 150 ms in which the caught colour
fades into the drag's (`GRAB_FADE`); the crossing rule covers it without a special case.

The fade itself: the class `look-turning` on the root for `--look-turn` (118 ms), and one rule,
`:where(html.look-turning) *:not([data-day-night], [data-day-night] *)` with its `::before` and
`::after`, giving `transition: color, background-color, border-color, outline-color, box-shadow,
fill, stroke` over `--look-turn` with `cubic-bezier(0.37, 0, 0.63, 1)`, the sine ease in and
out. Two properties of that rule matter:

- **The toggle is left out.** Its well and knob are CSS (`style.css` 78 to 83 and 115:
  gradients and box-shadows on custom properties that `render()` writes every frame, `main.js`
  245 to 259). Under the fade those would lag the toggle's own motion by up to 118 ms on every
  flip. Nothing inside `[data-day-night]` takes the rule, and `day-night.css` reads no site
  token but the focus ring's ink.
- **It has no specificity** (`:where`). An element with a transition of its own (a card's
  `transform`, the bar's glow, a drawing's stroke) keeps it; its inherited colours still fade
  with its parent. With `!important` or a real specificity the rule would replace those
  transitions for 118 ms and cut a hover in mid-move.

`opacity` is not in the list: the grain's strength changes by look, but it is small and under a
blur, and a blanket opacity transition would catch the windows' own plays.

- **Reduced motion**: no class, no transition; `data-look` changes in the click's own task.
- **Too slow**: `look.js` counts the frames of each turn; a turn that drops more than two (a
  gap over 34 ms), or a tripped glass guard (`__glass.slow`, where the page has panes), sets
  `__look.slow`, and later turns on that page are instant. Pages without panes had no such
  signal.
- The glass crosses over in the same 118 ms (decision 4).

Who builds what: group 6 builds the toggle with both callbacks and `look.js`'s answers without
the fade (`turn` is accepted and ignored), so every flip test of group 6 passes on an instant
turn. Group 8 adds the class, the rule, the panes' cross-over and the slow fallback, and touches
neither `toggle.js` nor the callbacks.

`--look-turn` is the one place the number lives in CSS; a unit test holds it equal to
`TIMING.theme.dur`.

- Rejected: the View Transitions API (`document.startViewTransition`). It would cross-fade a
  snapshot of the page, toggle included, and the toggle is mid-animation; it swallows clicks for
  its duration (the second click mid-flight); support is uneven.
- Rejected: driving every colour from JavaScript per frame with the toggle's `themeK`. Exact, but
  it means a style recalculation of the whole page per frame from script; the CSS transition
  with the same start, duration and curve gives the same picture.
- Rejected: a slower site fade (300 ms or so). The toggle's own page would have turned before
  the site around it; the two would visibly disagree.

### 10. Still on request

`prefers-reduced-motion: reduce` (and no WebGL): the toggle draws only rest frames. A press
that ends on the knob, Enter or Space flips at once: `onChoose` and `onTurn` in the same task,
then one draw of the new rest frame. The knob does not follow the pointer. No frame loop runs. A change
of the setting mid-flight jumps to the destination's rest frame. The study has no such path;
it is new code in `toggle.js`, built on the study's own `__study.rest` rendering.

- Rejected: playing the animation faster. Reduced motion means none.

### 11. One WebGL context, only near the footer

As built the toggle makes three contexts. Phones keep few alive and drop the oldest
(`panes.js`, header comment); the oldest would be the panes'. The toggle therefore draws its
three fields (near rim, far rim, page light) through one hidden WebGL canvas and copies each
into its own 2D canvas, the pattern `panes.js` already uses. It needs its own small wrapper in
`toggle.js` (three programs in one context, using `RIM_FRAG`, `rimUniforms`, `scissorOf` and
`packVec4` from the vendored `glfield.js`), because the study's `glField()` makes a context per
canvas.

- The module is imported after `load`, at the next idle moment (`requestIdleCallback` with a
  timeout, a timer where there is none); 26 kB compressed, on every page. Until 17 December 2026
  it was imported when the footer came within one viewport height; see decision 8. It is mounted
  when the footer comes within one viewport height (`IntersectionObserver` with
  `rootMargin: 100% 0px`). A check on scroll, throttled to one a frame, does the same work for
  mounting and for releasing the context, as `chrome.js` lines 57 to 65 already do for the drawings: an observer that never
  fires must not leave the toggle unloaded or its context alive.
- The context is made at mount and released (`WEBGL_lose_context`) when the stage is more than
  two viewport heights away; the 2D canvases keep their last frame; it is made again on the way
  back. A page so short that the footer is always near keeps it.
- At rest nothing is drawn; scrolling draws nothing.
- Total: at most two contexts a page, and the panes' is never the newest to go.

- Rejected: sharing the panes' context. The homepage has it; `/contact` and `/blog` may not.
  Two shader systems in one context would tie the toggle to the glass's lifecycle.
- Rejected: keeping three contexts. Four on a phone, where the first to be dropped is the one
  that lights the page.
- Rejected: a context only for the duration of a flip. Compiling three programs on the click
  would delay the first frame of the toggle's own motion.

### 12. The browser, print, and what does not change

- `<meta name="color-scheme" content="light dark">` stays. `Metadata.astro` prints two
  `theme-color` metas (`#EEEAE3` for light, `#1D1B19` for dark) from `GROUND`, and its stale
  default `themeColor = "#c9942b"` goes; `boot` and `setLook` set both to the look's ground.
- Print: the night blocks are screen-only, the panes redraw by day, and
  `scripts/generate-pdf.js` runs in a fresh browser context (nothing stored, light device), so
  the PDF is unchanged.
- The footer is already hidden in print (`overzicht.css`, the print block hides `.foot`), and
  the toggle with it; the spec now says so.
- Turnstile on `/contact` is rendered with `theme: 'light'` and a comment that the site is light
  in every theme (`src/pages/contact.astro` lines 86 and 87). It becomes the look's theme at
  render, and on `lookchange` the widget is removed and rendered again, except while a message
  is being sent. Group 2 owns that file.
- Blog code keeps one ink: `stone.css` already forces the code colour; it becomes
  `--glass-ink-text`. Shiki's dual themes stay unused.
- The terminal's "matrix" easter egg (`#0f0` in `interactive-terminal.ts`) is drawn on a canvas,
  not in a stylesheet; it stays, and is noted on the allow-list.

### 13. Night contrast on glass: the grain first, then one order of three dials

The mock's night glass is `46 42 38` at 46% (38% for the projects' windows), over glows that
keep their day colours. Pale text over the bright middle of such a glow does not reach 4.5:1.
The glows are data (`windowGlows` in `glass.ts`), so the worst case can be computed. The table
below is computed, not measured: it takes each glow's CSS gradients at full strength over the
night ground, applies the window's `saturate(1.5)`, lays the glass body over it and takes the
worst pixel anywhere under the window. It ignores the 26 to 32 px blur (which lowers the peaks,
so the truth is a little better), the sheen and the grain (which raise them a little), and
where the text actually sits. It must be measured in a browser at build (task 4.6).

Main ink is `--glass-ink-text` `#DDD7CD`; quiet ink is `--glass-ink-quiet` and `--glass-ink-2`
`#B8B0A4`. On the glass with no glow behind it they reach 11.1:1 and 7.4:1.

| Glow | Under | Thinnest night glass | Main ink, worst | Quiet ink, worst | Glow brightness that passes (quiet ink) | Night colours at that brightness | Glass needed if the glow stays (quiet / main) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `flame` | ANNA's window | 46% | 4.6:1 | 3.1:1 | 63% | 135 37 21; 161 123 60; 151 101 74 | 73% / 46% |
| `cards` | the terminal, pytaiga-mcp's drawing | 46% | 6.2:1 | 4.1:1 | 88% | 208 132 84; 106 137 185 | 55% / 46% |
| `moss` | the contact form | 46% | 2.8:1 | 1.9:1 | 45% | 88 96 72; 67 85 49 | 84% / 67% |
| `henk` | Henk's window, his posts' code | 38% | 3.2:1 | 2.2:1 | 52% | 67 88 118; 25 48 89 | 78% / 57% |
| `sandbox` | the sandbox's report | 38% | 2.2:1 | 1.5:1 | 40% | 78 90 56; 34 56 20 | 84% / 69% |
| `bible` | bible-tui's reader | 38% | 2.4:1 | 1.6:1 | 42% | 102 82 46; 82 46 22 | 84% / 67% |
| `dusk` | Homelab's window | 38% | 2.8:1 | 1.8:1 | 45% | 115 81 47; 79 54 67 | 81% / 63% |
| `finance` | Finance Bot's reply | 38% | 2.5:1 | 1.7:1 | 43% | 64 92 71; 22 64 34 | 83% / 66% |
| `herdr` | herdr-android's window | 38% | 2.6:1 | 1.7:1 | 44% | 96 83 99; 61 40 65 | 83% / 65% |

Read across: with the mock's values the main ink passes only on ANNA's window and the terminal;
the quiet ink passes nowhere. "Glow brightness that passes" is the day colour of every light of
that glow scaled toward black (same hue and saturation, places and opacities kept) until the
quiet ink reaches 4.5:1 at that glass. The red glass ink (`#F2937C`) is the faintest of the
three: under the terminal it needs the `cards` glow at 81%, under the contact form's status
line `moss` at 41%. A glow used under both kinds of window (a project's glow also sits under
its posts' code windows at 46%) has one night tune, set by its thinnest use.

**Measured, 16 December 2026** (`design/candidates/glass-measure.mjs`, picture
`09-night-glass-measured.png`: the night mock in a browser at 1440 and 390 px, each text in its
night ink against the brightest pixel behind it, grain and sheen on, as the day's tests measure).
The table above left out the grain, and the grain decides: its pale speckles at the mock's `.16`
are the brightest pixels behind the text, and they lie on top of the glass, so neither a deeper
glow nor a more solid body removes them.

| State | Quiet ink, lowest per glow | Main ink, lowest per glow |
| --- | --- | --- |
| Picture 02 (day glows, grain `.16`) | 2.1 to 4.7 | 2.8 to 5.5 |
| Glows at the table's brightness, grain `.16` | 3.9 to 5.0 (fails under `flame`, `henk`, `sandbox`, `finance`, `herdr`) | 4.3 to 6.9 (fails under `henk`) |
| No glow at all, grain `.16` | 4.6 to 5.3 | 5.6 to 8.9 |
| Glows at the table's brightness, grain `.08` | 4.6 to 5.9 | 4.9 to 8.2 |
| Grain `.16`, glows deepened until the quiet ink passes | 4.6 to 5.0, with five glows at 10 to 24% of day | 4.6 to 8.6 |

With the grain as mocked the glows would have to go nearly out, which is not the look that was
chosen. Ezra's decision (16 December 2026, from picture 09): the night grain is `.08`, and that
comes before the order below. Three glows pass by a hair at the table's brightness (`flame` 4.6,
`herdr` 4.6, `sandbox` 4.7), so task 4.6 may take them a few points deeper. The red glass ink
measured 3.2 to 3.6 under the terminal and bible-tui's reader in every state: it is step 3's
to fix. The numbers are the mock's, not the build's; confidence that `.08` with the table's glows
holds in the build: moderate.

The order, which the specs fix (`glass-material`, "Every text on glass reads at 4.5:1" and
"Frosted glass has a night body"), with the grain at `.08` before it and not turned further:

1. **The glow's night tune.** `WindowGlow` gains `night: RGB[]`, one colour per light; the
   starting values are the table's. `glowBackground(glow, look)` builds either;
   `GlassWindow.astro` prints both as `--glow-day` and `--glow-night` in place of today's inline
   `background`, and `stone.css` picks by look, in the same three places as the tokens. The
   glass stays at the picture's 46% and 38%. This is the same idea as the card lights' night
   sets: by night a lamp is deeper, not paler.
2. **The glass body's opacity**, only where a glow tune cannot carry it (a glow so dim it stops
   reading as a lamp). Ceiling 60%, and 52% for the projects' windows. The table's last column
   says why there is a ceiling: without step 1 the quiet ink would need 73% to 84%, and at that
   level the glass hides the lamp that picture `02` shows.
3. **The inks**, last: `--glass-ink-quiet`, `--glass-ink-2` and `--glass-ink-red` may be made
   lighter toward the main glass ink, never past it.

Ezra confirmed this order from picture 08 and, with the grain's step before it, from picture 09
(16 December 2026).

**Built, 16 December 2026** (group 4; picture `11-night-windows-built.png`; every number measured
in the build at 1440 and 390 by the browser tests):

- Step 1 carried every window but the terminal. Two glows went deeper than the table: `flame`
  to 92% of its start (`124 34 20`, `148 114 56`, `139 93 68`: ANNA's bubble rim measured 4.49)
  and `herdr` to `74 64 76`, `47 31 50`. Lowest quiet ink per glow: flame 4.74, henk 4.75,
  sandbox 4.79, bible 6.01, dusk 5.90, finance 4.94, herdr 4.57, moss 5.35.
- Step 2 was not needed: no glass body rose.
- Step 3, one ink: `--glass-ink-red` is `#E8B5A5`. The pictures' `#F2937C` measured 3.68 on
  bible-tui's highlighted verse; a fainter highlight (white at .04 in place of .09) still left it
  at 4.1, and a deeper glow moved it by 0.13. `#E8B5A5` measures 4.61 there, 7.0 in the terminal
  and 7.6 on the contact form's error.
- The terminal by night is not settled here: its reflection panes still draw the day's lit
  grounds until group 5 gives the cards their night sets. Its night measurements sit in `todo`
  subtests that group 5 removes (`tests/glass-home.e2e.mjs`, `tests/day-night-tokens.e2e.mjs`),
  as do the hue inks'.
- Not on glass, but the same rule (lights first, inks last): over the head light of /resume the
  approved second ink `#C7C1B7` measured 4.22 (390) and 4.41 (1440). The light is dimmer by night
  (`--page-light-near` .34, `--page-light-deep` .24, from .42 and .3) and the ink stays the
  approved one.
- Night values the pictures do not cover, chosen in the build: the pointer's glint white at .05
  (at .14 ANNA's text fell under 4.5 beneath a resting pointer), the settled dot and the home bar
  `184 176 164` at .5 and .45, a raised row white at .04.

- Rejected: one global strength for all glows (the mock's `--n-glow`). The terminal's glow needs
  12% off, the sandbox's 60%; one number would dim the terminal for the sandbox's sake.
- Rejected: opacity first. It is the cheapest change and the one that undoes the chosen look.
- Rejected: an opaque plate behind each text block. It is direction B's "lit windows" by the
  back door.

## Risks / Trade-offs

1. **Night text on glass does not reach 4.5:1 with the pictures' values** (decision 13: main ink
   2.2:1 to 6.2:1, quiet ink 1.5:1 to 4.1:1, computed; measured on the mock 2.8 to 5.5 and 2.1 to
   4.7). → Mitigation: the night grain at half strength and then the ordered plan of decision 13,
   both confirmed by Ezra from pictures; the measured tests are the judge. What remains uncertain is how deep a glow can go before it stops reading as a lamp
   behind the glass; that is judged by eye in task 4.6 and shown in 10.3. On ribbed cards the
   day's safe case inverts as well (pale text over a bright lamp); the pane's quiet band and
   the night tunes carry it, and "Card text across the loop" runs in both looks. Confidence
   that the computed order of magnitude is right: moderate.
2. **"Unchanged" while the plumbing changes.** One context in place of three, 2D copies, a new
   page shader, a new still path, a rewritten entry file. → Mitigation: the four layers of
   protection in decision 7, of which the motion and composite fixtures cover the rewritten
   half; all fixtures are taken from the study before any site code is written (task 1). Copying a WebGL canvas with alpha into a 2D canvas can round differently per
   browser at low alpha; the fixture compares premultiplied values with a tolerance of 1 level.
3. **A day pixel moves while literals become tokens.** → Mitigation: day baselines are captured
   first (task 1.1) and compared after every group.
4. **The page-wide transition for the turn is heavy** on a long post with frosted windows. →
   Mitigation: it lasts 118 ms; `look.js` measures each turn and makes later ones instant on a
   page that dropped more than two frames (decision 9). Measured in task 9.
5. **The toggle's light on warm stone** may read differently than on the study's grey (the day
   glow adds red and takes blue; on `#EEEAE3` the red clips at white sooner). → Mitigation:
   Ezra's eye in task 10; the only dial offered is the day glow's colour in `toggle.js`, not the
   vendored `page.json`.
6. **The two night blocks drift apart.** → Mitigation: the unit test.
7. **Fonts or late CSS repaint the ground.** `boot` sets the attribute before the stylesheet
   applies, so the first style resolution is already the right look; the frame recording in
   "The first painted frame" is the check.
8. **`storage` events do not fire in the tab that wrote.** That tab is handled by `setLook`
   itself; the test uses two pages in one context.
9. **The footer grows from one line to about 250 px** on every page. Accepted with the
   placement (pictures `04`, `05`, `07`).
10. **Parallel builders step on each other.** Side-by-side groups in one working tree would
    share a dev server, an index and each other's half-written files. → Mitigation: a worktree,
    a branch and a port per parallel group, merged in a fixed order, the full suite run in the
    main checkout after each merge (`tasks.md`).
11. **At 320 px the 295 px track is wider than the 288 px text column.** It starts on the gutter
    and ends 7 px short of the screen's edge; its light is clipped by the body's existing
    `overflow-x: clip`. Accepted; checked in "Phone".

## Migration Plan

No data migration. Visitors with nothing stored get the device's look from the first deploy;
those with the old `theme` key are treated as new. Rollback is a revert of the merge: the key
`look` is then simply unread. Nothing deploys until Ezra says so; every push to `main` deploys.

## Open Questions

For Ezra (worded in `proposal.md`):

1. What the page does during a slow drag: (a) turns as the knob passes the middle [picked in the
   spec], (b) fades with the knob, (c) waits for release. If he picks (b) or (c), the drag
   clause and the scenario "A slow drag across the middle and back" of `day-night` "The site
   turns with the toggle" change, and decision 9 with them.
2. The switch's name for screen readers: "Dark mode" or "Night".
3. Answered, 16 December 2026: yes to the order of decision 13 (glow tunes first, glass opacity
   second up to 60%, inks last), and to the night grain at half strength before it.

Not determined, each with what settles it:

- Night tunes for the six lights the mock did not tune: task 5.4 (drawn, tested, looked at).
- The final night tune of each window glow and whether any glass body must rise: measured in
  task 4.6, starting from decision 13's table.
- The toggle's shipped size: the study has no build output; `npm run build` in task 6.7 reports
  the chunk. (The brief's "59 kB" could not be checked.)
- The strength of each layer of the name's light by night: task 7.2.
- The order Astro emits the two stylesheets in: not needed by this design.

## Files expected to change

New:

- `src/config/looks.ts`
- `src/scripts/day-night/boot.js`, `src/scripts/day-night/look.js`
- `src/scripts/day-night/toggle/toggle.js`
- `src/scripts/day-night/toggle/` vendored: `transition.js`, `rimfield.js`, `rim.js`,
  `glyphs.js`, `pixel.js`, `frame.js`, `color.js`, `glfield.js`, `page.js`, `rim.json`,
  `glyph.json`, `page.json`
- `src/styles/day-night.css`
- `tests/lib/expect.mjs`, `tests/lib/look.mjs`, `tests/lib/imports.mjs`
- `tests/toggle-cells.test.mjs`, `-drag`, `-dragaim`, `-draglag`, `-frame`, `-glfield`,
  `-glyphs`, `-objects`, `-page`, `-reclick`, `-release`, `-rim`, `-rimfield`, `-transition`
  (fourteen files)
- `tests/fixtures/toggle/manifest.json`, `main-constants.json`, `motion.json`, `drag.json`,
  `drag_light.json`, the canvas and composite fixtures (PNG) and `record.mjs`, the one-off
  script that recorded them from the study
- `tests/day-night-look.test.mjs`, `tests/day-night-tokens.test.mjs`,
  `tests/day-night-glass.test.mjs`, `tests/day-night-toggle.test.mjs`,
  `tests/day-night-turn.test.mjs`, `tests/day-night-docs.test.mjs`
- `tests/day-night-baseline.e2e.mjs` (the day baselines themselves stay outside the repository:
  screenshots differ between machines, so the comparison runs locally during the build and is
  skipped in CI; the standing protection of the day look is the token tests),
  `tests/day-night-look.e2e.mjs`, `tests/day-night-tokens.e2e.mjs`,
  `tests/day-night-glass.e2e.mjs`, `tests/day-night-hero.e2e.mjs`,
  `tests/day-night-footer.e2e.mjs`, `tests/day-night-turn.live.e2e.mjs`

Changed:

- `src/styles/stone.css`, `src/styles/overzicht.css`
- `src/layouts/OverzichtLayout.astro`, `src/layouts/ProjectLayout.astro`,
  `src/layouts/BlogLayout.astro`
- `src/components/Metadata.astro`
- `src/components/overzicht/Foot.astro`
- `src/components/stone/`: `About.astro`, `AnnaSection.astro`, `AnnaWindow.astro`,
  `DiagramView.astro`, `DrawingPane.astro`, `FinanceWindow.astro`, `GlassCard.astro`,
  `GlassWindow.astro`, `HerdrWindow.astro`, `Hero.astro`, `ProjectGlassCard.astro`,
  `ProjectWindow.astro`, `Projects.astro`
- `src/components/diagrams/HenkFlow.astro`, `SandboxArchitecture.astro`
- `src/pages/projects/index.astro`, `src/pages/contact.astro` (Turnstile's theme)
- `src/config/glass.ts`, `src/config/home.ts`
- `src/scripts/glass/panes.js`, `arrival.js`, `arrival-model.js`
- `src/scripts/overzicht/chrome.js`
- `tests/glass-chrome.e2e.mjs` (the "dark system theme" test), and the existing contrast tests
  that gain a night pass (`tests/glass-home.e2e.mjs`, `tests/inner-site.e2e.mjs`,
  `tests/inner-contact.e2e.mjs`, `tests/inner-projects.e2e.mjs`, `tests/glass-ink.test.mjs`,
  `tests/glass-home.test.mjs`, `tests/glass-hero.test.mjs`, `tests/glass-hero.e2e.mjs`);
  `tests/lib/glass-page.mjs`, `tests/lib/contrast.mjs` if a helper needs a look argument
- `package.json` (the three test lists)
- `README.md`, `design-brief.md`, `design-tokens.json`
- `openspec/specs/**` only through `openspec archive` (never by hand)
- Outside this repository: `/home/wsl/Coding/reference-library/items/threads-02-Dfc8MwfgnRD/item.json`

Read, not changed: `scripts/generate-pdf.js`, `astro.config.mjs`, `src/worker.ts`,
`src/scripts/interactive-terminal.ts`, `.github/workflows/test.yml` (it runs the `package.json`
lists).
