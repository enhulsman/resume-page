## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Every light has a night set
Every ribbed light in `src/config/glass.ts` (each of `glassCards`, each `projectLights` card, and each phone band that carries a tune of its own) SHALL carry, beside its day values, a night set (`night`): a dark ground, a wash, and, where the day's tune washes out on dark glass, a tune of its own; its shape (`light`) is shared with the day, and its distance unless the night set names one. The day values SHALL be today's, unchanged. A night ground SHALL be dark (relative luminance under 0.05), never pure black, and lean toward its own light: its largest channel is its wash colour's largest channel, so the lights have grounds of their own and not one grey. The hero's four start from the approved pictures: ANNA (38, 28, 23), Henk (26, 30, 40), Homelab (38, 26, 30), Claude Sandbox (28, 34, 25). By night a light SHALL read as a lamp: at its brightest moment of the loop the brightest pixel of each lit pane is at least 90 levels above its ground in some channel. Each pane SHALL carry both sets in the page: the day set in `data-base`, `data-tune`, `data-wash` and `data-distance` as today, the night set in `data-night` (one JSON value with the same four fields), and both grounds and both no-WebGL gradients as custom properties (`--base-day`, `--base-night`, `--fallback-day`, `--fallback-night`). `hueInk`, `fallbackFor` and the arrival's `loopAmounts` SHALL take the look: by day as today; `hueInk` by night gives the same hue made lighter (every channel moved toward white alike) only as far as 4.5:1 on the night ground (`#1D1B19`) needs. Every element that shows a hue ink (the homepage's Projects rows, a project page's and a post's index, ANNA's index on /projects) SHALL carry both inks and show the look's. A card that paints its own ground behind its text (`.pc` on /projects) SHALL carry the pair and take the look's ground the same way; no pane and no card SHALL set `--base` or `--fallback` in its inline style, where a stylesheet could not change it.

#### Scenario: Every light has both sets
- **GIVEN** `glassCards`, `projectLights` and the phone bands in a unit test
- **WHEN** each light's day and night values are read
- **THEN** every card has a `night` set with a ground and a wash; each night ground's relative luminance is under 0.05, none is (0, 0, 0), each one's largest channel is its night wash's largest channel, and the ten lights (ANNA, Henk, Homelab, Claude Sandbox, Finance Bot, bible-tui, pytaiga-mcp, Encrypted Chat TUI, herdr-android, This site) have at least eight different night grounds between them; every phone band with a day tune has a night tune; and each card's day `base`, `tune`, `wash` and `distance` equal the values recorded from before this change (ANNA's `base` is (230, 220, 208) and the distances are still 0.35, 0.8, 0.5 and 0.45)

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
