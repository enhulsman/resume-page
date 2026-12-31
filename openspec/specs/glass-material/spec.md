# glass-material Specification

## Purpose
TBD - created by archiving change stone-glass-homepage. Update Purpose after archive.
## Requirements
### Requirement: Glass only where something is behind it
The site SHALL use glass only on objects listed in config: on the homepage the moments in `glassMoments` in `src/config/glass.ts`, which on this change MUST be exactly `hero`, `anna`, `henk`, `sandbox`, `bible` and `terminal`, in that order (top to bottom in the page); on every inner page the moments its route lists in `innerGlass` in the same file (`stone-inner-pages`). Each moment's root element SHALL carry `data-glass-moment="<id>"` and every glass object SHALL carry `data-glass="ribbed"` (it holds a light) or `data-glass="frosted"` (it holds a window's content). Every canvas and every element with a `backdrop-filter` inside `main` MUST sit inside a `[data-glass-moment]` element. Each frosted window MUST have a glow element (`[data-glow]`, `aria-hidden="true"`) painted beneath it (the one exception is the "View larger" dialog's panel, whose "behind" is the blurred page), and each ribbed pane MUST have its light drawn in its canvas. Glass SHALL NOT be used to explain anything: no staging, diagram or level structure is drawn in glass, with three exceptions Ezra chose on 2026-11-10: pytaiga-mcp's Overzicht drawing and the henk-exactly-once post's drawing, each shown as an exhibit in a frosted pane (`pytaiga`, `post-drawing`), and a diagram, or one of those two drawings, shown enlarged in the "View larger" dialog's frosted panel (`diagram`). The diagrams in the prose and ANNA's levels stay type and line on stone.

#### Scenario: The list in config
- **GIVEN** `src/config/glass.ts`
- **WHEN** a unit test imports `glassMoments`
- **THEN** it equals `['hero', 'anna', 'henk', 'sandbox', 'bible', 'terminal']`

#### Scenario: The page matches the list
- **GIVEN** the homepage loaded at 1440x900
- **WHEN** the `data-glass-moment` values are read top to bottom
- **THEN** they equal `glassMoments`, and every `canvas` and every element whose computed `backdrop-filter` is not `none` inside `main` has an ancestor (or itself) with `data-glass-moment`

#### Scenario: The kinds
- **GIVEN** the homepage loaded
- **WHEN** the glass objects are read
- **THEN** the hero moment holds exactly four `data-glass="ribbed"` cards, the anna, henk, sandbox and bible moments exactly one `data-glass="frosted"` window each, and the terminal moment exactly one `data-glass="frosted"` window (its reflection minis are ribbed and `aria-hidden`)

#### Scenario: Something behind every window
- **GIVEN** the homepage loaded with `?t=2.4`
- **WHEN** each frosted window is hidden and the area it covered is captured
- **THEN** a `[data-glow]` element sits beneath it, and the captured pixels vary by more than 20 levels (the glow is there, not flat stone)

#### Scenario: No glass anywhere else
- **GIVEN** the homepage loaded
- **WHEN** the Projects section's rows (everything in Projects outside its three project moments), the Experience, Writing and Contact sections and the top bar are inspected
- **THEN** none contains a `canvas`, a `[data-glass]` element or an element with a `backdrop-filter`

#### Scenario: Only the three exceptions hold a drawing
- **GIVEN** every inner route loaded at 390x844, the diagram dialog opened through "View larger" where a page has one
- **WHEN** every `svg` inside a `[data-glass]` element is listed
- **THEN** each is pytaiga-mcp's drawing (moment `pytaiga`), the henk-exactly-once post's drawing (moment `post-drawing`) or a copy of a page's diagram or pane drawing inside its open dialog (moment `diagram`), apart from the window dots and icons; the diagrams in the prose and ANNA's levels have no `[data-glass]` ancestor

### Requirement: Glass wherever it holds something
Glass SHALL appear on any object that genuinely holds something: a light (ribbed) or a window's content (frosted) (Ezra, 2026-11-11). There is no limit on how many glass moments share a screen: when a section has something in glass that fits, it stays, even when two glass moments are on screen together. Glass SHALL NOT be faded, hidden or moved on scroll to keep moments apart, and nothing is made glass only to decorate.

#### Scenario: Every glass object holds something
- **GIVEN** the homepage loaded at 1440x900 with `?t=2.4`
- **WHEN** each glass object is inspected
- **THEN** every ribbed pane is lit (or, without WebGL, shows its light's gradient) and every frosted window holds text content and has a `[data-glow]` beneath it

#### Scenario: Two moments may share a screen
- **GIVEN** the homepage loaded at 1440x900, 1280x720 and 390x844
- **WHEN** it is scrolled from top to bottom in steps of a tenth of the viewport height, and at each step every glass object with any part on screen is read
- **THEN** each one's computed opacity is 1 and its visibility `visible` at every step, and at 1440x900 at least one step has two or more of the projects' windows wholly on screen together

### Requirement: Ribbed glass touches only the light
A ribbed pane SHALL render the [04] mirrored-strip refraction over its light, and SHALL leave the pane's own ground colour unshaded wherever no light falls, including at the rib seams.

#### Scenario: An unlit pane is its own colour
- **GIVEN** a pane with no light layers on any ground colour
- **WHEN** the model renders it
- **THEN** every pixel equals the ground colour, at rib centres and at seams alike

#### Scenario: A lit seam still reads
- **GIVEN** a light crossing a rib seam
- **WHEN** the model renders it
- **THEN** the seam pixel is darker than the rib centre beside it by more than 5 levels

### Requirement: Text is never drawn into the canvas
Every word and number on a glass object SHALL be real HTML over the glass, and every canvas SHALL carry `aria-hidden="true"`.

#### Scenario: Screen reader reads the card
- **GIVEN** the homepage loaded
- **WHEN** the accessible name of the hero's first card is computed
- **THEN** it contains "ANNA" and "In production", and every canvas on the page has `aria-hidden="true"`

### Requirement: Each pane has its own distance
Each ribbed pane SHALL carry a distance between 0 (the light pressed to the glass) and 1.5, and a layer MAY scale its card's distance (`dist`). The shipped distances SHALL be Ezra's picks: ANNA 0.35, Henk 0.8, Homelab 0.5 with its lamps and their halo at 0.45 of that, Claude Sandbox 0.45.

#### Scenario: Distance 1 is the study's softness
- **GIVEN** a retuned layer
- **WHEN** it is drawn at distance 1
- **THEN** its edge softness equals the study's fitted softness for that layer

#### Scenario: The shipped picks
- **GIVEN** `glassCards` in `src/config/glass.ts`
- **WHEN** their distances are read in card order
- **THEN** they are 0.35, 0.8, 0.5 and 0.45, and both of Homelab's layers have `dist` 0.45

### Requirement: Soft lights, no panels
The light behind any glass SHALL be soft: a ribbed pane's wash and a window's glow have no hard edge, and outside glass objects no element SHALL have a background colour other than the stone ground of the look in force (`#EEEAE3` by day, `#1D1B19` by night), transparent or that look's ink, unless it is smaller than 32 px in both dimensions. The day-night toggle in the footer (`[data-day-night]`, specified by `day-night`) is exempt: it is the one object outside glass that draws a well and a light of its own.

#### Scenario: A window's glow has no edge
- **GIVEN** the homepage loaded with both windows hidden, by day and by night
- **WHEN** a horizontal line of pixels through the vertical centre of each window's box, clipped to that box, is captured
- **THEN** no two neighbouring pixels on it differ by more than 6 levels in any channel

#### Scenario: No colour panels
- **GIVEN** the homepage loaded at 1440x900 by day, and again by night (`localStorage.look` = `night`)
- **WHEN** every element outside `[data-glass-moment]`, `[data-glow]` and `[data-day-night]` is inspected
- **THEN** each one's computed background colour is transparent, that look's ground (`#EEEAE3` by day, `#1D1B19` by night), or that look's ink colour, or the element is under 32 px wide or under 32 px tall

### Requirement: One shared loop, still on request
All ribbed panes on a page SHALL run on one shared 10 s loop drawn through one WebGL context. The day-night toggle (`day-night`) is the only other WebGL user on the site: it SHALL hold at most one context of its own, and only while its stage is within two viewport heights of the screen, so a page never holds more than two and the panes' context is never the one a phone drops. With reduced motion requested, every pane SHALL hold one still frame, also when reduced motion is switched on after load.

#### Scenario: The loop closes
- **GIVEN** a card's light
- **WHEN** the model evaluates it at time t and at t + 10 s
- **THEN** both frames are the same

#### Scenario: Reduced motion
- **GIVEN** the homepage loaded with `prefers-reduced-motion: reduce` and `__glassReady`
- **WHEN** a card's canvas is captured twice, the second capture after `requestAnimationFrame` has run at least 30 times
- **THEN** both captures are identical

#### Scenario: One context for every pane
- **GIVEN** the homepage loaded at 390x844 and left at the top
- **WHEN** the page's WebGL contexts are counted and every ribbed pane's canvas is sampled
- **THEN** there is exactly one WebGL context and every pane, reflection minis included, is lit (its pixels vary by more than 40 levels)

#### Scenario: Never more than two
- **GIVEN** the homepage and /projects loaded at 390x844 and at 1440x900, the live WebGL contexts counted (created and not lost)
- **WHEN** each page is scrolled from top to bottom in steps of half the viewport height and back, the count read at every step once the toggle has settled (`__toggle.ready`, or not yet loaded)
- **THEN** the count is never above 2, exactly one of them draws the panes at every step, and after the scroll back to the top it is 1 again

### Requirement: Light pauses when nobody can see it or the device struggles
A ribbed pane SHALL stop redrawing while it is off screen. The page SHALL switch every pane to its still frame for the rest of the visit when drawing is slow. The decision SHALL be a pure function, `slowFrom(samples)` in `src/scripts/glass/guard.js`, over per-frame samples `{ t, interval, draw }` (`t` seconds since `__glassReady`, `interval` the time since the previous frame, `draw` the time spent in the frame's draw calls, all in ms except `t`): it ignores samples with `t` below 1 s, returns false until the eligible samples span at least 2 s (so never before `t` = 3 s), and then returns true when the mean `draw` over the samples of the last 2 s exceeds 20 ms; `interval` never counts. `panes.js` only collects the samples and calls it, and does not sample a frame in which no pane was drawn (every pane off screen), so idle frames do not dilute the average. The guard SHALL have a test switch (`?guard=off` and `window.__glass.guard(false)`), and every e2e test that needs the loop running SHALL switch it off.

#### Scenario: A capped frame rate is not a slow device
- **GIVEN** `slowFrom` in a unit test
- **WHEN** it is given 3 s of samples with 33 ms intervals and 5 ms draws
- **THEN** it returns false

#### Scenario: Expensive drawing is a slow device
- **GIVEN** `slowFrom` in a unit test
- **WHEN** it is given 3 s of samples with 16 ms intervals and 30 ms draws
- **THEN** it returns true

#### Scenario: The first second and the window
- **GIVEN** `slowFrom` in a unit test
- **WHEN** it is given 40 ms draws only before `t` = 1 s followed by 2 s of 5 ms draws, and separately 30 ms draws only more than 2 s before the last sample followed by 2 s of 5 ms draws
- **THEN** it returns false in both cases

#### Scenario: No verdict before a full window
- **GIVEN** `slowFrom` in a unit test
- **WHEN** it is given samples from `t` = 1 s to `t` = 1.2 s with 60 ms draws
- **THEN** it returns false, and with the same draws continued to `t` = 3.1 s it returns true

#### Scenario: Off screen
- **GIVEN** the homepage loaded with `?guard=off` and the hero in view
- **WHEN** each card's draw count (`window.__glass.draws`) is read before and after 30 animation frames, then the hero is scrolled out of view and the counts are read again before and after 30 more frames
- **THEN** the counts rose while in view and did not change while out of view

#### Scenario: The guard is wired
- **GIVEN** the homepage loaded with the guard on and a test hook that adds 30 ms of busy work to every frame's draw
- **WHEN** the test waits until `window.__glass.slow` is true
- **THEN** every pane shows the still frame and two captures after 30 further frames are identical; and with `?guard=off` and the same hook, `__glass.slow` stays false after 4 s of frames and the cards keep changing

### Requirement: Without WebGL the page still works
Without WebGL a ribbed pane SHALL show its ground with a static soft CSS gradient of its light's colour, and all its text and its link SHALL work unchanged. By night the ground and the gradient SHALL be the night set's (`--base-night`, `--fallback-night`), chosen by CSS alone, so the cards also turn without WebGL and without JavaScript.

#### Scenario: WebGL unavailable
- **GIVEN** a browser where `getContext('webgl2')` and `getContext('webgl')` return null
- **WHEN** the homepage loads
- **THEN** no error is thrown, every card link has its `/projects/` href, every card's background varies by more than 10 levels, and every frosted window still shows its content

#### Scenario: WebGL unavailable, by night
- **GIVEN** a browser where `getContext('webgl2')` and `getContext('webgl')` return null, with `localStorage.look` = `night`
- **WHEN** the homepage and /projects load
- **THEN** no error is thrown, every card's computed background colour is its night ground (every channel under 70), on /projects the computed background of every `.pc` (the ground behind its text) as well, every card's background still varies by more than 10 levels, its title reads at 4.5:1 or more against the pixels behind it, and every frosted window still shows its content

### Requirement: Every text on glass reads at 4.5:1
Every text on a glass object SHALL have a contrast of at least 4.5:1 against the pixels behind it at every moment of the light's loop, in both looks. Every text that the lab coloured with an alpha-blended ink (the window titles `.glass-title`, the Replay button, the message names `.msg .who`) and the terminal's dim text (`.terminal-dim`) SHALL use one shared opaque colour, `--glass-ink-quiet`; so SHALL ANNA's work line once it has settled. Texts that need a stronger opaque ink SHALL keep one: ANNA's work line while she works and the quiet text in the projects' windows (the alert's source and the report's and reader's keys) use `--glass-ink-2` (`#4a453f` by day, because the projects' glows are brighter); the projects' artefacts, the terminal's output, blog code and the contact form's labels and status use `--glass-ink-text` (`#3a3632` by day); body text uses the ink. The terminal's red prompt and error text SHALL use one opaque `--glass-ink-red`. Each of these four inks SHALL be defined once per look in the token blocks of `src/styles/stone.css` (`day-night`, "Every colour has a night value"): by day `#5C5650`, `#4a453f`, `#3a3632` and `#8F3320`, unchanged; by night pale inks for dark glass, starting from the approved pictures' `#B8B0A4`, `#B8B0A4`, `#DDD7CD` and `#F2937C`. The two diagrams and the contact form's error use `--glass-ink-quiet` and `--glass-ink-red` on stone, so both SHALL reach 4.5:1 against the look's ground as well. When a measured test fails by night, the fix SHALL follow one order and never be a rule for one element: before anything else the night grain is at half the approved picture's strength (`--grain` 0.08 where the picture has 0.16; measured on 16 December 2026, the grain's pale speckles, not the glow, were the brightest pixels behind the text), and it is not turned further; then the night tune of that window's glow in `src/config/glass.ts` (deeper in colour, lower in luminance), with the night glass as see-through as in the approved picture; next, only when a glow tune cannot carry it, the night glass body's opacity, up to its ceiling (see "Frosted glass has a night body"); last, the inks themselves, each made lighter toward the main glass ink and never past it. (ANNA's steps list and record left the window on 2026-11-11, with their `.sources`, `.steps`, `.rec-head` and `.record` inks.) No text on glass SHALL use an alpha-blended colour.

#### Scenario: The tokens are opaque and defined once
- **GIVEN** `src/styles/stone.css` and every stylesheet and `<style>` block used by the homepage
- **WHEN** a unit test reads them
- **THEN** `--glass-ink-quiet`, `--glass-ink-2`, `--glass-ink-text` and `--glass-ink-red` are each defined exactly once per look (once in the day block, once in the night block, once in its copy for pages without JavaScript) as opaque colours; the day values are `#5C5650`, `#4a453f`, `#3a3632` and `#8F3320` and have at least 4.5:1 against `#FFFFFF` and `#EEEAE3`; the night values have at least 4.5:1 against `#1D1B19` and against the night glass body laid over `#1D1B19`; the listed alpha selectors and `.terminal-dim` use `--glass-ink-quiet`, the prompt and error use `--glass-ink-red`, and no colour with an alpha below 1 is set on any text selector inside a glass object

#### Scenario: Window text, measured
- **GIVEN** the homepage at 1440x900 with `?t=2.4`, ANNA's conversation at `done`, every project window's artefact landed and the terminal having answered `ls`, the frost's grain on, by day and then by night (the look switched in the same page)
- **WHEN** each text element inside every frosted window has its colour read, the text is made transparent, and the pixels behind each box are sampled from a screenshot
- **THEN** the lowest contrast for every element is at least 4.5:1 in both looks, the window titles, ANNA's work line, the projects' artefact texts, terminal prompt and terminal dim text included

#### Scenario: Card text across the loop
- **GIVEN** the homepage at 1440x900, by day and by night
- **WHEN** the light is drawn at 20 evenly spaced moments of the loop with `__glass.at(t)` and each card's title, index and readout boxes are sampled behind the text
- **THEN** the contrast is at least 4.5:1 at every moment for every card in both looks

### Requirement: The pointer is a light
On a desktop pointer (a mouse; `pointerType` `mouse`), the glass SHALL answer the pointer as a light, and add nothing new: each hero card's light leans a little toward the pointer when it is within about a card's reach (at most 52 study px sideways and 32 up or down, easing over about 0.35 s), and the card under the pointer brings its light nearer the glass (its distance scaled by 0.3), so it sharpens slightly; over every frosted window a soft sheen follows the pointer. The lean is a pure function, `leanToward(pointer, box)` in `src/scripts/glass/pointer.js`. Touch and pen input, a page with reduced motion, a light held still by the guard and a frozen light (`?t=`) SHALL ignore the pointer, and on a phone nothing changes. `window.__glass.lean` reports each pane's current lean for tests.

#### Scenario: The lean, as a function
- **GIVEN** `leanToward` in a unit test and a card box 300 x 360 at (100, 100)
- **WHEN** it is given no pointer, the pointer at the card's centre, the pointer 200 px right of the centre, and the pointer 2000 px away
- **THEN** it returns no lean and not near; no lean and near; a lean to the right (x > 0, at most 52, y within 32) and not near; and no lean

#### Scenario: A mouse over a card
- **GIVEN** the homepage at 1440x900 with `?guard=off`
- **WHEN** the mouse moves to the centre of Henk's card and the test waits on `__glass.lean`
- **THEN** Henk's pane is near (above 0.9), ANNA's card (left of Henk's) leans right (x > 5), and after the mouse leaves the page every lean returns to zero

#### Scenario: Phones and reduced motion are unaffected
- **GIVEN** the homepage at 390x844 as a touch phone, and separately at 1440x900 with reduced motion
- **WHEN** a card is tapped (the phone) or the mouse moves over a card (reduced motion)
- **THEN** every pane's lean stays zero, and with reduced motion two captures of the card 30 frames apart are identical

#### Scenario: The sheen follows the mouse
- **GIVEN** the homepage at 1440x900
- **WHEN** the mouse moves over ANNA's window, to 25% of its width and 60% of its height
- **THEN** the window's sheen sits there (`--sx` 25%, `--sy` 60%, within 2 points), and on a touch phone the sheen stays at its resting place

### Requirement: Grain in the frost
Every frosted window SHALL carry a fine two-layer noise grain inside its glass, under its text and above its glow, the frost's own tooth; the stone SHALL carry none.

#### Scenario: Grain in every frosted window, none on stone
- **GIVEN** the homepage loaded
- **WHEN** every frosted window's `::after` and every element outside the frosted windows are inspected
- **THEN** each window's `::after` has a noise background (`feTurbulence`), sits beneath the window's text (a lower `z-index`) and lets the pointer through, and no element outside a frosted window has a noise background

### Requirement: Every light has a night set
Every ribbed light in `src/config/glass.ts` (each of `glassCards`, each `projectLights` card, and each phone band that carries a tune of its own) SHALL carry, beside its day values, a night set (`night`): a dark ground, a wash, and, where the day's tune washes out on dark glass, a tune of its own; its shape (`light`) is shared with the day, and its distance unless the night set names one. A night set SHALL never change the day values. A night ground SHALL be dark (relative luminance under 0.05), never pure black, and lean toward its own light: its largest channel is its wash colour's largest channel, so the lights have grounds of their own and not one grey. The hero's four start from the approved pictures: ANNA (38, 28, 23), Henk (26, 30, 40), Homelab (38, 26, 30), Claude Sandbox (28, 34, 25). By night a light SHALL read as a lamp: at its brightest moment of the loop the brightest pixel of each lit pane is at least 90 levels above its ground in some channel. Each pane SHALL carry both sets in the page: the day set in `data-base`, `data-tune`, `data-wash` and `data-distance` as today, the night set in `data-night` (one JSON value with the same four fields), and both grounds and both no-WebGL gradients as custom properties (`--base-day`, `--base-night`, `--fallback-day`, `--fallback-night`). `hueInk`, `fallbackFor` and the arrival's `loopAmounts` SHALL take the look: by day as today; `hueInk` by night gives the same hue made lighter (every channel moved toward white alike) only as far as 4.5:1 on the night ground (`#1D1B19`) needs. Every element that shows a hue ink (the homepage's Projects rows, a project page's and a post's index, ANNA's index on /projects) SHALL carry both inks and show the look's. A card that paints its own ground behind its text (`.pc` on /projects) SHALL carry the pair and take the look's ground the same way; no pane and no card SHALL set `--base` or `--fallback` in its inline style, where a stylesheet could not change it.

#### Scenario: Every light has both sets
- **GIVEN** `glassCards`, `projectLights` and the phone bands in a unit test
- **WHEN** each light's day and night values are read
- **THEN** every card has a `night` set with a ground and a wash; each night ground's relative luminance is under 0.05, none is (0, 0, 0), each one's largest channel is its night wash's largest channel, and the eleven lights (ANNA, Henk, Homelab, Claude Sandbox, Finance Bot, bible-tui, pytaiga-mcp, Encrypted Chat TUI, kudde, Vaste Grond, This site) have at least eight different night grounds between them; every phone band with a day tune has a night tune; and each card's day `base`, `tune`, `wash` and `distance` equal the values recorded in `tests/day-night-glass.test.mjs` (ANNA's `base` is (230, 220, 208) and the distances are still 0.35, 0.8, 0.5 and 0.45)

#### Scenario: Both sets in the page
- **GIVEN** the homepage and /projects loaded
- **WHEN** every `[data-glass="ribbed"]` pane's attributes and inline custom properties are read
- **THEN** each has `data-base`, `data-wash` and `data-distance` as before this change, a `data-night` that parses to an object with `base`, `wash` and `distance`, and the four custom properties `--base-day`, `--base-night`, `--fallback-day` and `--fallback-night`; every `.pc` on /projects has `--base-day` and `--base-night`; and no element's inline style sets `--base` or `--fallback`

#### Scenario: Lamps by night
- **GIVEN** the homepage at 1440x900 and /projects at 1440x900 and 390x844 by night
- **WHEN** the light is drawn at 20 evenly spaced moments of the loop with `__glass.at(t)` and every lit pane's canvas is read
- **THEN** for every lit pane the brightest pixel over those moments is at least 90 levels above the pane's night ground in some channel, and at every moment a pixel in the pane's top-left corner region (where no light falls) has every channel under 110
- **AND** for every lit pane that sits in a card (the homepage's four and every /projects card; not the terminal's reflections) the brightest pixel is at least 90 levels above the ground at each of those moments and at the still moment (t = 2.4, what reduced motion and the slow-device guard show), so no card is dark for part of its loop

#### Scenario: The hue ink in both looks
- **GIVEN** `hueInk` and the four hero cards in a unit test
- **WHEN** it is called for each card with `day`, with `night`, and with no look
- **THEN** with no look and with `day` it returns the value it returned before this change, at 4.5:1 or more on (238, 234, 227); with `night` it returns a colour at 4.5:1 or more on (29, 27, 25), whose HSL hue is within 3 degrees of its source colour's and which is no lighter than that contrast needs (one step darker falls under 4.5:1, unless the source colour already passes)

#### Scenario: The hue ink in the page
- **GIVEN** the homepage, `/projects`, `/projects/Henk` and `/blog/henk-watchdog` loaded by day and by night
- **WHEN** each hue-ink index's computed colour is read ("02" for Henk)
- **THEN** by day it equals `hueInk(card, 'day')` and by night `hueInk(card, 'night')`

### Requirement: Panes follow the look
`panes.js` SHALL read both sets of every pane at mount and draw from the set of the look in force (`data-look` on the root). When the look changes (the `lookchange` event on `document`), every sized pane SHALL be drawn once from the new set, at once, on screen or off: one frame replaces the other and the panes have no cross-over of their own. The fade between the looks is the page's, which blends two pictures of the whole page, panes included (`day-night`, "The site turns with the toggle"). This SHALL also hold while the loop is held still (reduced motion, the slow-device guard, `?t=`). Without WebGL a pane's ground and gradient follow the look by CSS alone. While the page is printed the panes SHALL show their day set. `window.__glass.look` reports the set in use.

#### Scenario: Night at load
- **GIVEN** the homepage loaded at 1440x900 with `?t=2.4` and `localStorage.look` = `night`
- **WHEN** `__glassReady` is set and each hero card's canvas is read
- **THEN** `__glass.look` is `night`, and a pixel in each card's top-left corner region has every channel under 110 (by day every channel there is above 150)

#### Scenario: The look changes while the loop is held
- **GIVEN** the homepage at 1440x900 with `?t=2.4` by day, and separately with reduced motion, `__glassReady`
- **WHEN** the look is set to night (`window.__look.set('night')`) and the test waits on `__glass.look`
- **THEN** `__glass.look` becomes `night`, every sized pane's draw count (`__glass.draws`) has risen, each hero card's corner pixel has every channel under 110, and with reduced motion two captures of a card 30 frames apart are identical

#### Scenario: Panes off screen
- **GIVEN** the homepage at 1440x900 by day with `?guard=off`, scrolled to the bottom so the hero is off screen
- **WHEN** the switch is flipped to night and has come to rest, and the page is scrolled back to the top
- **THEN** every hero pane's draw count rose while it was off screen, and in the first screenshot after the scroll each hero card's corner pixel has every channel under 110

#### Scenario: Printing
- **GIVEN** the homepage at 1440x900 with `?t=2.4` and `look` = `night`
- **WHEN** the page is emulated for print, and then for screen again
- **THEN** in print `__glass.look` is `day` and each hero card's corner pixel has every channel above 150; back on screen it is `night` again

### Requirement: Frosted glass has a night body
By night every frosted window (the windows on the homepage, the project pages, the posts and /contact, the drawing panes, the code windows and the diagram dialog's panel) SHALL be dark translucent glass: a body that starts from the approved pictures' `rgb(46 42 38)` at 46% (the projects' windows a little thinner, the dialog's panel nearly opaque, as by day), still blurring what is behind it, with a pale rim in place of the day's white one, the grain kept and fainter (0.08 by night), and every wash inside a window (ANNA's and Henk's bubbles, the form's fields, the summary's ground, a highlighted row, the dots, the scrollbar) a pale tint in place of the day's dark or white one. Every window glow in `windowGlows` SHALL carry a night tune (`night`: one colour per light, of the day colour's hue, deeper and lower in luminance, as the card lights have night sets; places and opacities shared with the day), printed beside the day's (`--glow-day`, `--glow-night`) and picked by the look in CSS, so it also holds without JavaScript. The page lights and the bar's hover glows keep their colours. The diagram dialog's backdrop SHALL be the look's ground at the day's 60%. Every body, rim and wash value SHALL come from the token blocks; the day values SHALL be today's, unchanged. The night body starts at the picture's 46% (38% for the projects' windows) and SHALL NOT rise above 60% (52% for the projects' windows): beyond that the glass hides the lamp, which is the look that was chosen. The order in which a failing contrast is repaired is given in "Every text on glass reads at 4.5:1".

#### Scenario: A dark body, still glass
- **GIVEN** the homepage and each inner route with a frosted window, at 1440x900 by night, every window finished (reduced motion, ANNA at `done`)
- **WHEN** every `[data-glass="frosted"]` element, its `::after` and the element beneath it are inspected
- **THEN** its computed background colour has every channel at or under 80 and an alpha between 0.3 and 0.6 (0.52 for a project window), its `backdrop-filter` still blurs, its grain's opacity is 0.08 (above 0 and below the day's 0.55), and a `[data-glow]` sits beneath it whose computed background holds that glow's night colours

#### Scenario: Night glows, in config
- **GIVEN** `windowGlows` in a unit test
- **WHEN** each glow's day lights and night tune are compared
- **THEN** every glow has a night colour for each of its lights; each night colour's relative luminance is below its day colour's and its HSL hue is within 6 degrees of it; and `glowBackground(glow, 'night')` holds the night colours at the day's places and opacities

#### Scenario: The dials stay in their bounds
- **GIVEN** the night token block in a unit test
- **WHEN** the night glass bodies and the glass inks are read
- **THEN** `--glass-body`'s alpha is between 0.46 and 0.6 and `--glass-body-thin`'s between 0.38 and 0.52; and `--glass-ink-quiet` and `--glass-ink-2` are no lighter (relative luminance) than `--glass-ink-text`

#### Scenario: No day wash left inside
- **GIVEN** the same pages by night
- **WHEN** every element inside a frosted window is inspected
- **THEN** none has a computed background colour with every channel at or above 200 and an alpha at or above 0.2 (the day's white washes), and none has a box shadow or border in the day's ink `rgb(17 17 16)`

#### Scenario: The dialog by night
- **GIVEN** `/projects/Henk` at 390x844 by night with the diagram dialog opened through "View larger"
- **WHEN** the dialog's backdrop and panel are inspected
- **THEN** the backdrop's background colour is `rgb(29 27 25)` at an alpha of 0.6, and the panel's has every channel at or under 80 and an alpha of at least 0.8

#### Scenario: The day's glass did not move
- **GIVEN** the homepage, `/projects/Henk` and `/projects/Henk` with its dialog open, by day
- **WHEN** a frosted window's, a project window's and the dialog panel's computed background colours are read
- **THEN** they are `rgb(250 248 244)` at 0.42, at 0.32 and at 0.82

### Requirement: Homelab's and Claude Sandbox's lights share their project's idea
Two of the hero's lights SHALL be shapes of their project's idea, never a picture of it (Ezra, 2026-12-29), wherever that light is drawn. Homelab SHALL be four lights of four different sizes, one per machine, that never touch, each joined to the next by a bridge thinner than the smallest light; the lights drift, so the gaps between them open and close over the loop. Claude Sandbox SHALL be a room with a light inside it: the room's walls and the light SHALL both show by day and by night, and the light leans on a wall, gives, and never passes it. In a phone's band under the text Homelab's lights SHALL stand side by side, still round, as a chain. What WebGL draws SHALL be what the model in `model.js` computes.

#### Scenario: Four machines, one network
- **GIVEN** Homelab's light on the hero, in a short hero pane and in the phone's band
- **WHEN** it is computed at 50 moments of the loop
- **THEN** it is one connected piece, it is four pieces without its bridges, and on the hero each bridge is thinner than the smallest light

#### Scenario: The bridges live
- **GIVEN** Homelab's light on the hero
- **WHEN** the gap under each bridge is measured over the loop
- **THEN** it is never under 12 px and changes by at least 5 px (in the 296 px wide drawing)

#### Scenario: The room shows
- **GIVEN** Claude Sandbox's light by day and by night
- **WHEN** the colours outside a wall, in the empty side of the room and in the light are compared at 20 moments of the loop
- **THEN** room and card are at least 34 levels apart, light and room at least 40, and nothing of the light passes a wall

#### Scenario: The drawing is the model
- **GIVEN** the hero and /projects, by day and by night
- **WHEN** the canvases of both lights are compared with the model at three moments of the loop
- **THEN** the median difference is at most 2 levels and the 95th percentile at most 10

