## Where each group works

The integration branch is `feat/day-night`, in the main checkout `/home/wsl/Coding/resume-page`.
Its dev server is the only one on port 4321, and no other checkout ever uses 4321.

Groups that run side by side each get a git worktree, a branch and a port of their own, so no
builder sees another's half-written files, index or dev server:

| Wave | Group | Checkout | Branch | Port | Merged into `feat/day-night` |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | main checkout | `feat/day-night` | 4321 | (works on it) |
| 2 | 2 | worktree A | `day-night/2-look` | 4322 | first |
| 2 | 3 | worktree B | `day-night/3-toggle-modules` | 4323 | second |
| 3 | 4 | main checkout | `feat/day-night` | 4321 | (works on it) |
| 4 | 5 | worktree A | `day-night/5-lights` | 4322 | first |
| 4 | 6 | worktree B | `day-night/6-footer` | 4323 | second |
| 5 | 7 | worktree A | `day-night/7-name` | 4322 | first |
| 5 | 8 | worktree B | `day-night/8-turn` | 4323 | second |
| 5 | 6b | worktree C | `day-night/6b-arrival` | 4324 | third |
| 6 | 9 to 12 | main checkout | `feat/day-night` | 4321 | (works on it) |

- A wave starts only when the one before it is merged and green in the main checkout.
- A worktree is cut from `feat/day-night` at the start of its wave (`git worktree add`, or the
  Agent tool's worktree isolation), gets its own `npm ci`, and is removed after its merge.
- The merge order within a wave is fixed, as in the table. After each merge the full suite runs in
  the main checkout on 4321 before the next branch is merged. The second branch of a wave is
  rebased on the first's merge if they conflict; by the file lists below they should not.
- Every builder stops the dev server it started, and only that one, when its group is done.
- Gate before group 4: Ezra has said yes to the contrast order (design decision 13) from the
  coordinator's pictures. Given on 16 December 2026, with the night grain at half strength as
  its first step (picture `09`).
- The switch's name was needed before 6.3. Ezra decided on 17 December 2026 that the
  page follows the knob throughout the drag (design decision 9).

## Test commands (every group ends with all of them green, in its own checkout)

`PORT` is the group's port from the table.

- Unit: `npm test`
- Build: `npm run build`
- Browser: start `npx astro dev --host 127.0.0.1 --port $PORT` if the checkout has none running,
  then `BASE=http://127.0.0.1:$PORT npm run test:e2e`
- Day baseline (local only; it skips without the variable):
  `DAY_BASELINE=<dir outside the repo> BASE=http://127.0.0.1:$PORT node --test tests/day-night-baseline.e2e.mjs`.
  Only on an idle machine, never beside another browser job: under load Chromium draws the edge
  columns of the frosted windows one device pixel over (found on 16 December 2026; the site's code
  is not the cause). A group in a worktree therefore skips it, and the coordinator runs it in the
  main checkout after each merge; a group working alone in the main checkout runs it itself.
  Since group 4 a pixel counts as moved only when it is off in each of eight fresh shots: with
  every day value unchanged, the larger stylesheet alone made a second rendering of the cards'
  edge rows turn up on an idle machine in three runs of four.

## Rules for every group

- Tests first: write the group's tests from the scenarios it names, see them fail for the right
  reason, then build, then run every command above, then commit the group on its own branch through
  the git-commit-handler. Never push.
- A failing test is fixed in the implementation. A test is rewritten only where a task names it.
- A group touches only the files listed under it. If it needs a change elsewhere, it stops and
  says so.
- Browser tests wait on state (`__glassReady`, `__toggle.ready`, `__glass.look`,
  `document.fonts.ready`, frame counts), never on a fixed sleep. Light-sensitive checks hold the
  light with `?t=` or `__glass.at(t)`; the toggle's clock is driven by hand with
  `__toggle.manual()` and `__toggle.step()`.
- A test sets the look through `tests/lib/look.mjs` (`withLook(context, 'night')` stores it before
  the page loads; `turn(page, 'night')` switches in the open page through `window.__look.set`),
  never by writing `data-look` itself.
- One browser context per route per file, reused across widths and across looks: load by day,
  measure, switch to night in the same page, measure again.
- Text an outsider reads is shown to Ezra verbatim before it ships. In this change that is one
  string: the switch's name (`footer.switch`).

## 1. Baselines and fixtures (before any change to `src/`)

Owns: `tests/day-night-baseline.e2e.mjs`, `tests/lib/look.mjs`, `tests/lib/imports.mjs`,
`tests/fixtures/toggle/**`, `package.json`, and one empty test file per name in groups 2 to 11.

- [x] 1.1 `tests/day-night-baseline.e2e.mjs` (day-night "The day look did not move"): with `DAY_BASELINE_WRITE=1` it saves, and otherwise compares, full-page still screenshots of `/`, `/projects`, `/blog`, `/resume`, `/contact` (`?t=2.4`, reduced motion, 1440x900 and 390x844), tolerance 2 levels a channel; without `DAY_BASELINE` it skips. Each shot hides `[data-day-night]` (an injected style, so the toggle's light and shadow, which reach about 120 px above the footer, are not in it) and is cut off at the footer's top edge. Capture the baselines now, on `main`'s code, into a directory outside the repository, and note its path in the report
- [x] 1.2 `tests/fixtures/toggle/record.mjs`: a one-off script that serves the study (`TOGGLE_STUDY=/home/wsl/Coding/studies/02-toggle`; it stops unless that checkout is at commit `4f49c0a`) on a port of its own that is not 4321 to 4323, and records under the software GL of `tests/lib/browser.mjs`: (a) `motion.json` at device pixel ratio 2, from day and from night, for a click, a press held 300 ms and released, a slow drag across the middle and back to 40% released, a fast drag released at 60%, and a second click 150 ms in, each stepped to rest in 2 ms steps (`ang`, `k`, `gt`, `kl`, `kw`, `kh` per sample, with the pointer and key events that produced them); (b) the cells, rim and far-rim canvases as PNG at ratio 2 at rest by day and night and 135 ms and 250 ms into a switch each way with seed 1, and at ratios 1 and 3 at rest by day and night; (c) composite screenshots at ratio 2 of the box 120 px round the track, the page canvas hidden and the stage's background one flat colour: at rest by day over `#EEEAE3` and by night over `#1D1B19`, and at 135 ms and 250 ms each way over both; (d) the largest alpha on the outer ring of every rim and far-rim canvas, written into the manifest. Run it once; commit its output and the script. If (d) is above 1 level anywhere, stop and report (design decision 7)
- [x] 1.3 Copy `ref/drag.json` and `ref/drag_light.json` from the study into `tests/fixtures/toggle/` (numbers only; no image, no video of the original); `main-constants.json`: the source text of `INK`, `WELL`, `KNOB`, `PITCH`, `TRACK_W`, `TRACK_H`, `TRACK_R`, `INSET`, `TOP`, `X`, `GEO`, `R`, `RM`, `KNOB_DRAW` and `GLYPH_SHIFT` from the study's `main.js`
- [x] 1.4 `tests/lib/imports.mjs`: one function that removes every import statement from a module's text, also those in the middle of a file and those that span lines (the study's tests have both), used by the manifest and by the test that checks it. `tests/fixtures/toggle/manifest.json`: the study's commit, and per module and per test file the study's SHA-256 (for test files: of the text without its import statements)
- [x] 1.5 `tests/lib/look.mjs` (`withLook`, `turn`); create every new test file named in groups 2 to 11 as an empty file with a one-line header, and add them to the three lists in `package.json` (`test`: the `*.test.mjs` files; `test:e2e:still`: the `*.e2e.mjs` files; `test:e2e:live`: `tests/day-night-turn.live.e2e.mjs`), so no later group edits `package.json`
- [x] 1.6 Run all test commands

## 2. The look rule, the boot script, the runtime (worktree A, port 4322)

Owns: `src/config/looks.ts`, `src/scripts/day-night/boot.js`, `src/scripts/day-night/look.js`,
`src/layouts/OverzichtLayout.astro`, `src/components/Metadata.astro`,
`src/scripts/overzicht/chrome.js`, `src/pages/contact.astro`, `tests/day-night-look.test.mjs`,
`tests/day-night-look.e2e.mjs`, `tests/glass-chrome.e2e.mjs`.

- [x] 2.1 Unit tests (`tests/day-night-look.test.mjs`): day-night "The rule, as a function", "The boot function" (fake window and document; stored, device, throwing storage, missing `matchMedia`); `boot` and `resolveLook` agree over the whole table; `boot.toString()` is under 1024 bytes and names no outer variable
- [x] 2.2 Browser tests (`tests/day-night-look.e2e.mjs`): "A first visit follows the device", "A stored choice beats the device", "Storage that throws" (the load half; the flip half is 6.1), "The old site's key is ignored", "The first painted frame" (an init script sampling before every paint; also with the stylesheets held back 400 ms), "The script in the head" (served HTML fetched as text; the script run against a fake window), "Alone" (every script request aborted), "The device turns dark while the page is open", "A stored choice holds", "Two tabs" and "The choice removed elsewhere" (the look set through `window.__look` until the switch exists), "Back to a kept page" (a dispatched `pageshow` with `persisted`), "By look" and "In the HTML" (`color-scheme`, `theme-color`); stone-contact "Rendered in the look" and "The look changes with the form half filled" (Turnstile stubbed). The body-background assertions wait for group 4's tokens: until then they assert `data-look` and the metas, and carry a `todo` that 4.1 removes
- [x] 2.3 Rewrite in `tests/glass-chrome.e2e.mjs` the test "dark system theme on ${path}: the ground stays stone, no theme button" (decision 16 December 2026: the site has a night look) as stone-homepage "Dark device": nothing stored, and `localStorage.theme` = `light`, give `data-look` `night`; the bar holds no theme button
- [x] 2.4 `src/config/looks.ts` (`LOOKS`, `GROUND`); `boot.js` (no imports, one function); `look.js`: `resolveLook`, `getLook`, `setLook` (with `source`), `setChoice` (the one writer of `aria-checked`), the `storage`, device and `pageshow` listeners, the `lookchange` event, `window.__look`
- [x] 2.5 `OverzichtLayout.astro`: the inline boot script after the metas (`set:html` from `boot.toString()`), the comment "No ... dark theme" corrected; `Metadata.astro`: two `theme-color` metas from `GROUND`, the default `#c9942b` removed; `chrome.js` imports `look.js`, its comment "No theme" corrected
- [x] 2.6 `contact.astro`: Turnstile's `theme` from `data-look` at render (the comment at line 86 corrected); on `lookchange` the widget removed and rendered again, not while a message is being sent
- [x] 2.7 Run all test commands

## 3. The toggle's modules and tests come over (worktree B, port 4323)

Owns: `src/scripts/day-night/toggle/` (the twelve vendored files only), `tests/toggle-*.test.mjs`,
`tests/lib/expect.mjs`, `tests/day-night-toggle.test.mjs`.

- [x] 3.1 Unit tests (`tests/day-night-toggle.test.mjs`): day-night "The modules are the study's" (vendored hash; with the JSON attribute removed, the study's hash; twelve files; commit `4f49c0a`; `DRAG_AIM.knob` is 0.5), "The study's tests come along" (fourteen files; each one's text without import statements hashes to the manifest's; the run reports 309), "Nothing at the canvases' edges", and the source half of "The harness stayed behind"
- [x] 3.2 Copy the twelve files from the study at `4f49c0a`; add `with { type: 'json' }` to the JSON imports of `page.js` and `rimfield.js` (Vite here already takes it: `src/scripts/glass/model.js` line 5)
- [x] 3.3 `tests/lib/expect.mjs`: the fourteen matchers on `node:assert`, with a test of its own in `tests/day-night-toggle.test.mjs` for `toBeCloseTo`'s digits and `toMatchObject`
- [x] 3.4 Carry the fourteen test files over as `tests/toggle-<name>.test.mjs`, changing import statements only
- [x] 3.5 Run all test commands; the unit run reports the 309

## 4. Tokens and the window glows: every colour gets a night value (main checkout, port 4321)

Starts only after Ezra's yes to design decision 13 (given on 16 December 2026).

Owns: `src/styles/stone.css`, `src/styles/overzicht.css`, the `<style>` blocks of
`src/components/stone/{About,AnnaSection,AnnaWindow,DiagramView,DrawingPane,FinanceWindow,GlassCard,HerdrWindow,ProjectGlassCard,ProjectWindow}.astro`
and `src/components/diagrams/{HenkFlow,SandboxArchitecture}.astro` (style blocks only, no
frontmatter or markup), `src/components/stone/GlassWindow.astro` (whole),
`src/config/glass.ts` (`WindowGlow`, `windowGlows` and `glowBackground` only),
`tests/day-night-tokens.test.mjs`, `tests/day-night-tokens.e2e.mjs`,
`tests/day-night-look.e2e.mjs` (the `todo`s only), `tests/glass-chrome.e2e.mjs` (the `todo`s on
the night body ground in "Dark device" only), `tests/glass-ink.test.mjs`,
`tests/glass-home.test.mjs`, `tests/glass-home.e2e.mjs`, `tests/inner-site.e2e.mjs`,
`tests/inner-contact.e2e.mjs`.

- [x] 4.1 Unit tests (`tests/day-night-tokens.test.mjs`): day-night "The blocks agree", "No literal colours outside the tokens" (with its allow-list and a reason per entry), "The grounds agree with config", "The palette, as numbers"; glass-material "The tokens are opaque and defined once" (rewrite the existing test in `tests/glass-ink.test.mjs` to the new wording: four inks, once per look), "Night glows, in config", "The dials stay in their bounds"; the existing glow test in `tests/glass-home.test.mjs` keeps its day assertions. The list the literal scan prints is the group's worklist. Remove the `todo`s 2.2 left
- [x] 4.2 Browser tests (`tests/day-night-tokens.e2e.mjs`): day-night "Text on stone, measured in both looks", "Focus is visible in both looks" (the switch's stop is 6.1), "A page printed by night", "No JavaScript, dark device" (the token and glow half); glass-material "A dark body, still glass", "No day wash left inside", "The dialog by night", "The day's glass did not move"; stone-blog "Code by night"; stone-resume "Print by night"
- [x] 4.3 Give the existing measured tests a night pass in the same page: glass-material "Window text, measured" and "No colour panels" (`tests/glass-home.e2e.mjs`), stone-inner-pages "Every text on inner-page glass" (`tests/inner-site.e2e.mjs`), stone-contact "Measured" and "Focus" (`tests/inner-contact.e2e.mjs`)
- [x] 4.4 `stone.css`: the day block, the night block and its copy for pages without JavaScript, inside `@media screen`, with the names and starting values of design decision 3; `color-scheme` per look; the look-switch rules for `[data-looks]` (`--base`, `--fallback`), `.hue-ink` and `[data-glow]` (group 5 fills the cards' inline values); `--look-turn`. `overzicht.css`: its literal tokens move to `stone.css`, its two `color-scheme: light` lines go
- [x] 4.5 Replace every literal the scan lists with a token, file by file; day values unchanged. Run the day baseline after each file
- [x] 4.6 Night contrast, in the order of design decision 13 and no other: (0) `--grain` is `.08` by night (set in 4.4) and is not turned further; (1) `glass.ts`: `night` on every window glow, starting from the table's colours; `glowBackground(glow, look)`; `GlassWindow.astro` prints `--glow-day` and `--glow-night` in place of the inline `background`. Tune each glow until "Window text, measured" and "Every text on inner-page glass" pass by night with the glass at 46% and 38%. (2) Only for a window where a glow would have to go so deep that it stops reading as a lamp: raise that glass body, never past 60% (52% for the projects' windows). (3) Only then an ink. Put in the report, for Ezra: per glow the final night colours, each window's measured minimum for the main, the quiet and the red ink, any body that rose and why, and a still of each window at 1440 and 390 beside picture `02`
- [x] 4.7 Run all test commands and the day baseline

## 5. The lights by night (worktree A, port 4322)

Owns: `src/config/glass.ts` (everything but the window glows), `src/scripts/glass/panes.js`,
`src/components/stone/GlassCard.astro` and `ProjectGlassCard.astro` (frontmatter and markup),
`src/components/stone/Projects.astro`, `src/layouts/ProjectLayout.astro`,
`src/layouts/BlogLayout.astro`, `src/pages/projects/index.astro`,
`tests/day-night-glass.test.mjs`, `tests/day-night-glass.e2e.mjs`, `tests/glass-home.e2e.mjs`,
`tests/inner-projects.e2e.mjs`, `tests/day-night-tokens.e2e.mjs` (the `todo`s group 4 left for the
terminal's reflection and the hue inks only). Added while building: `src/components/stone/Article.astro`
(the `hue` prop and the index span only: its inline colour kept the night hue ink out) and
`tests/inner-projects.live.e2e.mjs` (the title and message of "One context, and only what shows"
only: 5.3's rewording lives there).

- [x] 5.1 Unit tests (`tests/day-night-glass.test.mjs`): glass-material "Every light has both sets" (the day values against a table recorded in the test from `main`), "The hue ink in both looks" (HSL hue); `fallbackFor(card, 'night')` builds from the night set
- [x] 5.2 Browser tests (`tests/day-night-glass.e2e.mjs`): glass-material "Both sets in the page" (the pair on every pane and on every `.pc`; no inline `--base` or `--fallback`), "Lamps by night", "The hue ink in the page", "Night at load", "The look changes while the loop is held", "Panes off screen" (the look set through `window.__look`), "Printing", "WebGL unavailable, by night" (the `.pc` ground included); day-night "No JavaScript, dark device" (the cards and the hue ink). The count of contexts is not asserted here: "exactly one context draws the panes" is, and "Never more than two" waits for 9.2
- [x] 5.3 A night pass for glass-material "Card text across the loop" (`tests/glass-home.e2e.mjs`) and for the cards' contrast on /projects (`tests/inner-projects.e2e.mjs`); stone-projects-index "One context, and only what shows" reworded to "exactly one context draws the panes"
- [x] 5.4 `glass.ts`: `night` on `GlassCard`, the starting values of design decision 4 for all ten lights and Finance Bot's phone band; `hueInk(card, look)`, `fallbackFor(card, look)`; `STONE_GROUND` from `looks.ts`. For the six lights without a mocked tune: start from the day tune, add a night tune only where "Lamps by night" or the contrast pass fails, and put a still of each (1440 and 390) in the report
- [x] 5.5 The components and layouts print `data-night`, `data-looks`, `--base-day`, `--base-night`, `--fallback-day`, `--fallback-night` (on every pane and on the `.pc` link, whose inline `--base` goes, as do the panes'), and `--hue-day`, `--hue-night` with the class `hue-ink`
- [x] 5.6 `panes.js`: both sets parsed at mount, the set by `data-look`, a full redraw on `lookchange` (also while held), print by day, `__glass.look`
- [x] 5.7 Remove the `todo`s group 4 left: "the terminal by night" (`tests/glass-home.e2e.mjs`), "the terminal's reflection by night" and "the hue inks by night" (`tests/day-night-tokens.e2e.mjs`); the terminal's dim text, commands and errors must then measure 4.5:1 by night (with the panes hidden they measured 4.66 and more). The cards' text on /projects (`.pc`), left out of "Text on stone" by group 4, is covered by 5.3
- [x] 5.8 Run all test commands and the day baseline

## 6. The footer and the toggle (worktree B, port 4323)

Owns: `src/components/overzicht/Foot.astro`, `src/config/home.ts`, `src/styles/day-night.css`,
`src/scripts/day-night/toggle/toggle.js`, `src/scripts/day-night/look.js`,
`src/layouts/OverzichtLayout.astro` (the stylesheet import only),
`tests/day-night-toggle.test.mjs`, `tests/day-night-footer.e2e.mjs`, `tests/glass-chrome.e2e.mjs`.
Added while building: `tests/glass-home.e2e.mjs` ("no glass anywhere else" leaves out what lies in
`footer [data-day-night]`: the toggle is the one agreed exception) and
`tests/fixtures/toggle/record.mjs` with the four 135 ms composites (each composite is now shot in a
browser launched for it: Chromium reuses a blurred outline mask within one browser, so those four
held the rest state's wall line; `--composites` records them alone). "The same toggle, whole"
likewise shoots each state in a fresh browser, with the page unscrolled and the track where the
study's stood in the document: the shadow under the track is drawn a few levels differently at
other places on the page, in the study as on the site.

- [x] 6.1 Browser tests (`tests/day-night-footer.e2e.mjs`). Placement and switch: day-night "Desktop", "Phone", "The light takes no clicks", "In the HTML" (the switch), "Keyboard and name", "Forced colours", "Before the drawing code arrives", "Mounting moves nothing". The same toggle: "The same motion" (all five gestures), "The same pixels", "The same toggle, whole", "Waking from rest", "Every density" (ratios 1, 1.5, 2, 2.625, 3; one context each). Its ground: "The ground at the stage's edge", "No edge", "No ground of its own". Still: "A still flip", "A drag does not move the knob", "Reduced motion switched on mid-flight". Loading: "Not at first load", "The context comes and goes", "Without an observer", "Nothing drawn at rest", "Without WebGL", the page half of "The harness stayed behind". Choice and look, on an instant turn: "The stored value after a flip", "Flipping back stores day", the flip half of "Storage that throws", "After a flip" (the metas), "A slow drag across the middle and back", "Released short of the middle", "Released past the middle", "Caught mid-flight", "A second click mid-flight", "A change from outside ends a drag". stone-homepage "Stone chrome everywhere" with the footer's switch (`tests/glass-chrome.e2e.mjs`)
- [x] 6.2 Unit tests (`tests/day-night-toggle.test.mjs`): day-night "The page light is the study's near glow" (against `pageColorWith`, 1e-6; the fade is 1 within 60 px of the track and 0 at the stage's edge), "The same constants", "One writer"; the module's first three lines equal the approved credit
- [x] 6.3 `home.ts`: `footer.switch`, the value Ezra picked (recommended "Dark mode"); `Foot.astro`: the markup of design decision 8, the line first, the switch last
- [x] 6.4 `day-night.css`: the footer's two layouts (one row above 760 px; at 760 px and below the toggle on the left gutter with the line under it, 40 px between), the stage 535 by 392 px and transparent, the well, knob and face from the study's `style.css` under the prefix `dn-` and reading no site token but the focus ring's ink, the CSS still for the time before mount, the ink focus ring, the forced-colours outline, hidden without the class `js`
- [x] 6.5 `toggle.js` from the study's `main.js`: the credit header verbatim; the constants unchanged; `mount(root, { look, onChoose, onTurn })`, `dispose`; the harness gone; `onChoose` where `main.js` set `aria-checked`; `onTurn` at 76 ms on a timed switch from rest and at each crossing of the colour's midpoint otherwise; rest for every `lookchange` whose source is not `switch`; the loop stopped at rest and woken without a skipped step; the draw key on the stage's place in the document; the three fields through one WebGL canvas with 2D copies; the page light over the site's ground (shader and per-pixel twin); the still state for reduced motion and no WebGL; a fresh size on a change of device pixel ratio; `window.__toggle`. Compare the CSS still with the first canvas frame; if they differ visibly, cross-fade the canvases in over 120 ms
- [x] 6.6 `look.js`: the answers to `onChoose` (`setChoice`, stored) and `onTurn` (`setLook`, source `switch`, instant for now); import `toggle.js` when the footer comes within one viewport height and not before `load`, by observer and by the scroll check; hand the switch over at mount; the context released beyond two viewport heights, by the same two means
- [x] 6.7 `npm run build`: report the toggle chunk's size, and confirm no page requests it at first load
- [x] 6.8 Run all test commands and the day baseline

## 6b. The toggle is never seen plain (worktree C, branch `day-night/6b-arrival`, port 4324; merged after group 8)

Added on 17 December 2026 from Ezra's look at the build (design decision 8, "Built and changed").
Owns: `src/scripts/day-night/look.js` (the loading part: `toggleWhenNear` and what it calls),
`src/scripts/day-night/toggle/toggle.js` (the arrival only: what `mount()` shows first and how it
fades in; no constant, field or motion changes), `src/styles/day-night.css`,
`src/components/overzicht/Foot.astro`, `tests/day-night-footer.e2e.mjs` (the scenarios named in
6b.1), `tests/day-night-toggle.test.mjs`, `tests/day-night-glass.e2e.mjs` only if "The context
comes and goes" or a context count there needs the earlier request.

- [x] 6b.1 Tests first (`tests/day-night-footer.e2e.mjs`): day-night "Hidden until live", "It arrives lit", "The fade leaves nothing behind", "Late, so the still", "Failed, so the still", "Still, it arrives at once"; the reworded "Not at first load" and "Mounting moves nothing"; "Before the drawing code arrives" unchanged in what it asserts
- [x] 6b.2 `look.js`: the code imported once after `load` at the next idle moment; mounted when the footer is within one viewport height; the 1.5 s wait from the footer coming near; the still shown on failure or when the wait runs out
- [x] 6b.3 `day-night.css`, `Foot.astro`, `toggle.js`: hidden with its space kept until the first frame is drawn; the 200 ms fade of the whole toggle with nothing left behind and the page light never above the page; at once under reduced motion; the 120 ms cross-fade kept for code that arrives over a shown still
- [x] 6b.4 `npm run build`: confirm no page's HTML names the toggle's chunk and report when it is requested
- [x] 6b.5 Run all test commands (the coordinator runs the day baseline after the merge). Run after the merge on 17 December 2026 with group 8's (see 8.5).

Built on 17 December 2026: tests by an Opus builder, implementation by Codex Sol 6.2, reviewed by
Codex Astra 6.3 (approved with five concerns: a click lost in the handover from the still, the fade's
frames running off screen, the toggle pressable while still transparent, a dead still after a failed
mount, a stale header comment), all five fixed by Sol 6.2. The build has 21 pages and none names the
toggle's chunk (26 kB compressed); it is asked for once, after `load`, at the next idle moment. The
footer's browser tests pass against a production build. Against a long-running dev server "Late, so
the still" can fail: a page script that hot reload re-stamped can run after the test has stopped its
clock, so the idle moment never comes. Run this file against a build.

## 7. The name by night (worktree A, port 4322)

Built on 17 December 2026 by an Opus builder; reviewed by Codex Astra 6.3 (seven findings), fixed
by Codex Sol 6.2. The night gain is 1.7 and the mouse's light by night 0.35 (design decision 6,
"Built").

Owns: `src/components/stone/Hero.astro`, `src/scripts/glass/arrival.js`,
`src/scripts/glass/arrival-model.js`, `tests/day-night-hero.e2e.mjs`, `tests/glass-hero.test.mjs`,
`tests/glass-hero.e2e.mjs`.

- [x] 7.1 Tests: stone-homepage "Stone-grey, not white", "Lit from below, more than by day", "Still, with reduced motion", "Lamps off", "The stone under the cards", "Never white" (`tests/day-night-hero.e2e.mjs`); `loopAmounts(card, 'night')` and the night gain of at least 1.25 (`tests/glass-hero.test.mjs`); a night pass for "The name stays readable" and the reworded "Motion off" (by day) in `tests/glass-hero.e2e.mjs`
- [x] 7.2 `arrival-model.js`: the night amounts and gain; `arrival.js`: the look read from `data-look` and on `lookchange`, the still light under reduced motion by night; the layers' night strengths set against "Never white" and 4.5:1, starting from the mock
- [x] 7.3 `Hero.astro`: `--name-ink`, `data-amount-night`, the `::after` kept under reduced motion by night, the cards' shadow in their own light's colour above 760 px
- [x] 7.4 Run all test commands and the day baseline

## 8. The fade follows the knob

The timed fade was built in `581e193`. The slide replaced it in `f5b4dfb`, and the timed path was
then removed, including the fallback.

Owns the fade and instant change paths in `src/scripts/day-night/look.js` and `src/styles/stone.css`,
the look redraw in `src/scripts/glass/panes.js`, and the page-fade comments in
`src/scripts/day-night/toggle/toggle.js`. Test files are
`tests/day-night-slide.test.mjs`, `tests/day-night-slide.live.e2e.mjs`, `tests/lib/day-night-footer.mjs`,
the related cases in `tests/day-night-footer.e2e.mjs`, `tests/day-night-glass.e2e.mjs`,
`tests/day-night-look.e2e.mjs` and `tests/day-night-tokens.test.mjs`, and their lists in `package.json`.

- [x] 8.1 Cover every scenario of “The site turns with the toggle” in the serial browser suite. Check the slide CSS and the removal of the timed fade in unit tests.
- [x] 8.2 In `look.js`, blend the page pictures to the knob's position, expose `__look.slide` and end the fade at rest or when the look changes from outside. Instant changes publish `lookchange` with `{ look, source }`.
- [x] 8.3 In `stone.css`, keep the toggle live above the blend; in `toggle.js`, take a press on the root at the knob's place as the knob's while the pictures are up, and report the knob's place after a still flip (no WebGL). In `panes.js`, redraw every sized pane once from the new set, including when off screen or held. Printing uses the day set.
- [x] 8.4 Hold CSS transitions off during every instant look change. Verify the one-step change under reduced motion and in a browser without view transitions.
- [x] 8.5 Run all test commands and the day baseline. Built 17 December 2026 on `454d0ab`: unit 631 of 631; browser still suite 491 pass and 2 fail (a page-load timeout under load that passes alone; a wrong setup in a kept test, fixed and passing), live 33 of 33. Day baseline: four routes unchanged; /projects at 1440x900 is off by up to 3 levels on 204 pixels along the cards' bottom edges since `7e6d37b` (it passes on `581e193`), not visible by eye, left for Ezra's eye in group 10.

## 9. The whole site, both looks (main checkout, port 4321)

Owns: `tests/day-night-glass.e2e.mjs`, `tests/day-night-look.e2e.mjs` (the two switches named in 9.1).

- [x] 9.1 Run the full unit and browser suites; every existing contrast scenario passes in both looks. Switch day-night "Two tabs" and glass-material "Panes off screen" from `window.__look` to a real flip of the switch Done 17 December 2026: the full run is 8.5's; both tests now flip the real switch and pass (`tests/day-night-look.e2e.mjs` 59 of 59, `tests/day-night-glass.e2e.mjs` 21 of 21).
- [x] 9.2 glass-material "Never more than two" in full (homepage and /projects, both widths, scrolling down and back) in `tests/day-night-glass.e2e.mjs` Done 17 December 2026: `/` and `/projects` at both widths, down and back in half-viewport steps; passes.
- [x] 9.3 On `/blog/henk-watchdog` and `/projects` at 390x844 with 4x CPU throttling, measure how long after the knob leaves its end both pictures exist and the frame rate during the blend. Report both measurements only. Measured 17 December 2026 on `454d0ab` in the test browser, which draws in software without a graphics card, so the figures are far below a real device and say nothing certain about one: on the post the blend ran at 9 to 14 frames a second (worst gap 0.2 s), the same at 4x; on /projects, whose panes are redrawn live under the blend, 1 to 2 frames a second during a drag (worst gap 9.5 s at 4x) and a click showed no blended frame at all. The probe could not time how long both pictures take to exist (no frame callback runs while the browser captures). For group 10: Ezra tries the toggle on /projects on his phone.
- [x] 9.4 `node scripts/generate-pdf.js` against the build: the same pages on a white ground as `main`'s PDF Done 17 December 2026 on `1b8da46` (the script pointed at the preview on 4321): 4 pages, as `main`'s build prints; the page ground is white (`1 1 1 rg`); printed from a dark device with `look` = `night` stored the file is byte for byte the same, dates aside; against `main`'s the only difference is two repeated ink-colour operators gone from page 1.
- [x] 9.5 Run all test commands and the day baseline Done 17 December 2026: unit 640 of 640; the full browser run and the day baseline are 8.5's, with the changed files run again after (glass 21 of 21, look 59 of 59, the footer's three context tests).

## 10. Ezra's eye (main checkout, port 4321)

Owns: nothing new; changes Ezra asks for go to the group that owns the file, tests first.

- [x] 10.1 `/verify-visual` by day and by night at 390x844 and 1440x900 on `/`, `/projects`, `/projects/Henk`, `/blog`, `/blog/henk-watchdog`, `/resume`, `/contact`: each still set beside its picture (`01`, `02`, `03`, `04`, `05`, `07`) Done 17 December 2026 on `d723afa`: 56 stills (top and footer of each page, both looks, both sizes), no page errors; night matches `02` and `03`, the footer placements `04` (2) and `07` (1). The strip of plain ground right of the toggle's light in headless shots is the reserved scrollbar gutter (`scrollbar-gutter: stable`, scrollbars hidden), not a clipped canvas on a real screen.
- [x] 10.2 The toggle at device pixel ratios 1, 1.5, 2, 2.625 and 3, at rest in both looks and mid-flip, beside the study at the same moments; once in forced-colours mode Done 17 December 2026: at rest in both looks and held at half way (share 0.5) at all five ratios, same drawing at each; forced colours by day and by night, boundary and focus ring in system colours. Seen and passed to Ezra: a 3-level darker seam in the night page light, straight above the knob's centre; removed on his word in `bba7b71` (18 December 2026), the row of pixels across it flat in a browser afterwards.
- [x] 10.3 Show Ezra: the window glows' night tunes and anything else that moved from the pictures for contrast (4.6); the six lights' night tunes (5.4); the toggle's day glow on stone; the switch's name in place Shown 17 and 18 December 2026 (the preview and the stills of 10.1 and 10.2). Ezra: "Looks good! Yeah get rid of the crease".
- [x] 10.4 Run all test commands On `bba7b71`, 18 December 2026: unit 652 of 652. Browser: 496 pass, 5 skipped (the day baselines, run apart), 1 fail under four at a time ("Late, so the still", the toggle's code not requested within 30 s; passes alone in 2 s, as before); live 33 of 33. Day baselines alone: 4 pass; `/projects` at 1440x900 still 204 pixels up to 3 levels off (tolerance 2), in every run alone, while it passed inside a full run under load where `/` then failed: the comparison depends on load, cause not found, reference left as it is.

## 11. Documents (main checkout, port 4321)

Owns: `README.md`, `design-brief.md`, `design-tokens.json`, `tests/day-night-docs.test.mjs`.

- [x] 11.1 Unit tests (`tests/day-night-docs.test.mjs`): day-night "Both credits, word for word" (the README half), "Tokens match the stylesheet", "The brief and the README"
- [x] 11.2 `design-tokens.json`: rewritten to the design-brief skill's schema, version 2 (`~/.claude-config/skills/design-brief/references/token-schema.json`; a guard hook blocks reading that file from the shell, so read it with the Read tool), every colour token of both blocks, values taken from `stone.css`
- [x] 11.3 `design-brief.md`: rewritten from the site as built (stone, ink, glass, two looks; `stone.css` as the source), ending with "Evidence manifest": the six chosen pictures and the excluded looks B ("Lit windows") and C ("Far lights")
- [x] 11.4 `README.md`: the approved line under "Features", verbatim; the "Stack" table's styling row (the three stylesheets, both looks); the project structure and the test section where they name files
- [x] 11.5 Run all test commands. Unit 637 of 637 on 17 December 2026; the documents change no page, so the browser run of 8.5 stands. The README's tagline and Fonts row were corrected in Ezra's chosen words the same day.

## 12. Archive and pull request (main checkout)

Owns: `openspec/` through the CLI only.

- [x] 12.1 `openspec validate day-night --strict`; then `openspec archive day-night --yes` on the branch (it merges the deltas into `openspec/specs/`; no hand edits, no second sync); commit Validated and archived on 18 December 2026.
- [x] 12.2 Before the pull request: `adversarial-review --base main` through the Codex companion, focus on the boot script, storage and the WebGL context's release; report what it found and what was done with it Done 17 December 2026 on `d723afa`: four medium findings, all fixed tests-first in `42707f6` (a look changed in another tab between the head script and the listeners; a lost context restored beside its replacement; a failed reacquisition retried every frame; a cancelled press or drag choosing a look). Ten unit tests (`tests/day-night-toggle-runtime.test.mjs`, two in `day-night-look.test.mjs`); cancel and context loss also checked in a browser on the built site.
- [ ] 12.3 Open the pull request only on Ezra's word; nothing is pushed or merged without it (every push to `main` deploys)
- [ ] 12.4 After it ships, in the reference library (another repository): `items/threads-02-Dfc8MwfgnRD/item.json` gets `"status": "used"`, this site in `used_by`, and a `status_evidence` line naming the merged pull request
