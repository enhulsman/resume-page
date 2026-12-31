# day-night Specification

## Purpose
TBD - created by archiving change day-night. Update Purpose after archive.
## Requirements
### Requirement: Two looks, and one rule for which is in force
The site SHALL have exactly two looks, `day` (today's site, unchanged) and `night` (direction A, "Lamps"). The look in force SHALL be, in this order: the visitor's stored choice when it is `day` or `night`; else the device setting (`prefers-color-scheme: dark` gives `night`, anything else `day`). With JavaScript the look in force SHALL be written on the root element as `data-look="day"` or `data-look="night"` on every page (`/`, `/projects`, every project page, `/blog`, every post, `/resume`, `/contact`), and that attribute SHALL be the one thing every script and style rule reads. The rule SHALL be one pure function, `resolveLook(stored, deviceDark)` in `src/scripts/day-night/look.js`.

#### Scenario: The rule, as a function
- **GIVEN** `resolveLook` in a unit test
- **WHEN** it is given (`night`, false), (`day`, true), (null, true), (null, false), (`dark`, false), (``, true) and (`NIGHT`, false)
- **THEN** it returns `night`, `day`, `night`, `day`, `day`, `night` and `day`: only the exact strings `day` and `night` count as a choice

#### Scenario: A first visit follows the device
- **GIVEN** each of `/`, `/projects`, `/projects/Henk`, `/blog`, `/blog/bible-tui`, `/resume`, `/contact` loaded at 1440x900 with empty storage, once with `prefers-color-scheme: dark` and once with `light`
- **WHEN** the root's `data-look` and the body's computed background colour are read after load
- **THEN** on the dark device they are `night` and `rgb(29, 27, 25)`; on the light device `day` and `rgb(238, 234, 227)`; and `localStorage.look` is still unset

#### Scenario: A stored choice beats the device
- **GIVEN** `/` and `/blog/bible-tui` loaded on a dark device with `localStorage.look` = `day`, and on a light device with `localStorage.look` = `night`
- **WHEN** `data-look` and the body background are read
- **THEN** they are `day` and `rgb(238, 234, 227)`, and `night` and `rgb(29, 27, 25)`

### Requirement: A flip is remembered
When the visitor flips the toggle, or asks the homepage's terminal for `theme dark` or `theme light`, the look it lands on SHALL be stored as `localStorage.look`, value `day` or `night`, and SHALL be in force on every page of the site and on every later visit until the visitor flips again. Every flip stores, also one that lands on the look the device asks for. A drag that is let go before the middle and falls back is not a flip and stores nothing. Nothing else writes the key: following the device, another tab's change and loading a page never store. Any other stored value, a missing key, or storage that throws (private modes) SHALL count as no choice, and the page SHALL still work. The old site's leftover key `localStorage.theme` SHALL be ignored and left untouched.

#### Scenario: The stored value after a flip
- **GIVEN** `/` loaded at 1440x900 on a light device with empty storage, scrolled to the footer, the toggle ready (`window.__toggle.ready`)
- **WHEN** the switch is clicked once and the toggle has come to rest, then `/projects/Henk` is opened in the same browser context, then the context's device setting is changed to light and `/resume` is opened
- **THEN** after the click `localStorage.look` is `night` and `data-look` is `night`; `/projects/Henk` and `/resume` load with `data-look` `night` and a body background of `rgb(29, 27, 25)`

#### Scenario: Flipping back stores day
- **GIVEN** a dark device, `/contact` loaded with empty storage (so night is in force)
- **WHEN** the switch is flipped to day and then to night again
- **THEN** `localStorage.look` is `day` after the first flip and `night` after the second

#### Scenario: Storage that throws
- **GIVEN** `/` loaded with `localStorage.getItem` and `setItem` replaced by functions that throw, on a dark device
- **WHEN** the page loads and the switch is flipped
- **THEN** no error reaches the console, the page loads as night, and the flip turns this page to day

#### Scenario: The old site's key is ignored
- **GIVEN** `/` loaded on a light device with `localStorage.theme` = `dark` and no `look`
- **WHEN** the page has loaded
- **THEN** `data-look` is `day`, and `localStorage.theme` is still `dark`

### Requirement: No flash of the wrong look
The look in force SHALL be applied before the first paint by one small inline script in the `<head>` of every page: synchronous, not a module, not deferred, with no `src`, placed before the `<body>`, at most 1 kB, and independent of the toggle's code and of every other script (it SHALL work when every other script fails to load). It SHALL read `localStorage.look`, apply `resolveLook`, set `data-look` on the root and the `theme-color` metas, and nothing else. It SHALL be generated from the same function the unit tests call (`boot` in `src/scripts/day-night/boot.js`), so the inline copy and the tested code cannot differ.

#### Scenario: The first painted frame
- **GIVEN** a light device with `localStorage.look` = `night`, and an init script that records, from the document's start and before every paint (in every animation frame until 30 frames after `load`), the root's `data-look` and, once there is a body, the body's computed background colour
- **WHEN** `/` loads, and `/blog/bible-tui`, each once as served and once with the stylesheets' responses held back 400 ms; and the same with a dark device and `look` = `day`
- **THEN** every recorded frame has `data-look` equal to the stored look; every frame with a styled body has the stored look's ground (`rgb(29, 27, 25)`, respectively `rgb(238, 234, 227)`) and none has the other ground; and a screenshot taken in the first frame with a styled body shows that ground at (8, 300), within 2 levels a channel

#### Scenario: The script in the head
- **GIVEN** the served HTML of `/`, `/projects/Henk`, `/blog/bible-tui`, `/resume` and `/contact` (fetched from the test server as text, no browser)
- **WHEN** the `<head>` is read
- **THEN** it holds exactly one inline script containing the string `look`, with no `src`, `type="module"`, `defer` or `async` attribute, at most 1024 bytes, placed after the `theme-color` metas; and that script's text, run against a fake window and document for each case of "The boot function", leaves the same `data-look` and the same metas as `boot` does

#### Scenario: Alone
- **GIVEN** `/` loaded on a light device with `look` = `night` and every request for a script file aborted
- **WHEN** the page has painted
- **THEN** `data-look` is `night` and the body background is `rgb(29, 27, 25)`

#### Scenario: The boot function
- **GIVEN** `boot` in a unit test with a fake window and document
- **WHEN** it runs with stored `night` on a light device, with nothing stored on a dark device, with `getItem` throwing on a light device, and with `matchMedia` missing
- **THEN** it sets `data-look` to `night`, `night`, `day` and `day`, sets both `theme-color` metas to that look's ground, and never throws

### Requirement: The page follows the device while nothing is stored
While no choice is stored, a change of the device setting with the page open SHALL change the look at once, without a reload and without storing anything; the toggle SHALL show the new look at rest. Once a choice is stored, a change of the device setting SHALL change nothing.

#### Scenario: The device turns dark while the page is open
- **GIVEN** `/projects` loaded on a light device with empty storage
- **WHEN** the device setting is changed to dark (`page.emulateMedia({ colorScheme: 'dark' })`), then back to light
- **THEN** `data-look` becomes `night`, then `day`; the switch's `aria-checked` is `true`, then `false`; and `localStorage.look` stays unset

#### Scenario: A stored choice holds
- **GIVEN** `/projects` loaded on a light device with `look` = `day`
- **WHEN** the device setting is changed to dark
- **THEN** `data-look` stays `day`

### Requirement: Other open tabs follow
When the stored choice changes in another tab of the site (a `storage` event for the key `look`, or for the whole store being cleared), every open page SHALL take the look the rule now gives, without storing anything itself and without playing the toggle: its toggle SHALL stand at rest in the new look. A page brought back by the browser's back or forward button from its kept copy (`pageshow` with `persisted`) SHALL apply the rule again when it is shown, the same way. Every change of look SHALL say where it came from (`lookchange`'s `detail.source`: `switch`, `terminal`, `device`, `storage`, `restore` or `test`), so the toggle goes to rest for every source but its own.

#### Scenario: Two tabs
- **GIVEN** `/` and `/blog` open in two pages of one browser context, light device, empty storage
- **WHEN** the switch is flipped to night on `/`
- **THEN** `/blog`'s `data-look` becomes `night` and its switch reads `aria-checked="true"`, without a reload

#### Scenario: The choice removed elsewhere
- **GIVEN** `/` and `/blog` open in one context on a light device with `look` = `night`
- **WHEN** `localStorage.removeItem('look')` runs in `/`
- **THEN** `/blog`'s `data-look` becomes `day`

#### Scenario: Back to a kept page
- **GIVEN** `/blog` loaded by day on a light device, a listener recording every `lookchange`
- **WHEN** `localStorage.look` is set to `night` directly (no `storage` event reaches the page that wrote it) and a `pageshow` event with `persisted: true` is dispatched on the window
- **THEN** `data-look` becomes `night`, the switch reads `aria-checked="true"`, the recorded event's `detail.source` is `restore`, and nothing new is stored

#### Scenario: A change from outside ends a drag
- **GIVEN** `/` by day at 1440x900, the toggle ready with its clock driven by hand, the knob pressed and dragged a third of the way
- **WHEN** the device setting changes to dark while the knob is held (nothing stored)
- **THEN** the toggle reports rest in night (`__toggle.state().mode` is `rest`), `data-look` is `night`, and releasing the pointer changes nothing and stores nothing

### Requirement: Without JavaScript the device decides and the toggle is not shown
Without JavaScript every page SHALL follow the device setting through a CSS media query (`prefers-color-scheme: dark` gives the night look, complete: tokens, the ribbed cards' grounds and gradients, the hue inks), and the toggle SHALL NOT be shown or announced: a switch that cannot switch is not offered. The footer SHALL keep its line.

#### Scenario: No JavaScript, dark device
- **GIVEN** `/`, `/projects` and `/blog/bible-tui` loaded with JavaScript disabled on a dark device, and again on a light device
- **WHEN** the body background, the hero's first card's background, the first hue-ink index and the footer are read
- **THEN** on the dark device the background is `rgb(29, 27, 25)`, the card's ground is its night base and the index has its night colour; on the light device everything has its day value; both times the switch has `display: none` and the footer reads "Made in Utrecht by Ezra Hulsman." with its "Proverbs 3:5-7" link

### Requirement: Every colour has a night value
Every colour on the site SHALL come from a custom property defined in the token blocks of `src/styles/stone.css`: one day block (`:root`) and one night block (`:root[data-look="night"]`), the night block repeated once for pages without JavaScript (`@media (prefers-color-scheme: dark)` on `:root:not([data-look])`), all night rules inside `@media screen`. The two night blocks SHALL declare the same properties with the same values. Every colour property in the day block SHALL have a declaration in the night block. The day values SHALL be today's, unchanged. The night values of the approved palette SHALL be: ground `--stone` `#1D1B19`, ink `--stone-ink` `#EEEAE3`, second ink `--stone-ink-2` and `--ink-2` `#C7C1B7`, hairline `--stone-hair` `#3A3631`, quiet text `--label` `#A69E93`, mark red `--red` `#E4573C`, and the name `--name-ink` `#C9C2B6`. Outside those blocks no stylesheet and no component `<style>` SHALL set a colour by literal (hex, `rgb()`, a named colour other than `transparent`, `currentColor`), except the entries of a short allow-list kept in the test with a reason each: the print block, `black` and `transparent` inside masks, the toggle's own stylesheet (`src/styles/day-night.css`, whose well, knob and face keep the study's measured inks in both looks), and the artefacts' fixed marks that are the same in both looks (white text on Signal's blue bubble, Discord's green bar, herdr-android's blue and red state dots). No opaque night value is pure black (`#000000`) or pure white (`#FFFFFF`).

#### Scenario: The blocks agree
- **GIVEN** `src/styles/stone.css` parsed in a unit test
- **WHEN** the day block, the night block and the no-JavaScript night block are compared
- **THEN** every colour property of the day block is declared in the night block; the two night blocks have identical declarations; the day block's `--stone`, `--stone-ink`, `--stone-ink-2`, `--stone-hair`, `--ink-2`, `--faint`, `--label`, `--red`, `--glass-ink-quiet` and `--glass-ink-red` are `#EEEAE3`, `#111110`, `#2a2826`, `#D3CCC1`, `#4A453F`, `#A39B90`, `#5C5650`, `#B8301A`, `#5C5650` and `#8F3320`; the night block's palette values are those listed in this requirement; and no opaque night value is `#000000` or `#FFFFFF`

#### Scenario: No literal colours outside the tokens
- **GIVEN** every stylesheet under `src/styles` and every `<style>` block under `src/components`, `src/layouts` and `src/pages` in a unit test
- **WHEN** every declaration outside the token blocks is scanned for a colour literal
- **THEN** each one found is on the allow-list, and the literals `#5C5650`, `#3a3632`, `#4a453f`, `#645c53`, `#6b645c` and `#4A453F` occur nowhere outside the day block

#### Scenario: The day look did not move
- **GIVEN** the still screenshots the existing browser tests take of `/`, `/projects`, `/blog`, `/resume` and `/contact` by day (`?t=2.4`, reduced motion, 1440x900 and 390x844), taken before this change and after it, with the footer cropped off
- **WHEN** each pair is compared
- **THEN** no pixel differs by more than 2 levels in any channel

#### Scenario: The grounds agree with config
- **GIVEN** `GROUND` in `src/config/looks.ts` and the token blocks in a unit test
- **WHEN** they are compared
- **THEN** `GROUND.day` is `[238, 234, 227]` and equals the day `--stone`; `GROUND.night` is `[29, 27, 25]` and equals the night `--stone`

### Requirement: Every text reads at 4.5:1 in both looks
In both looks every text on every page SHALL have a contrast of at least 4.5:1 against the pixels behind it: on stone, on ribbed glass at every moment of the light's loop, inside every frosted window, in the bar, the phone menu, the footer, the two diagrams and the two drawings, blog code, the contact form in every state, and the terminal. Every contrast scenario the specs `glass-material`, `stone-homepage`, `stone-inner-pages`, `stone-projects-index` and `stone-contact` already hold SHALL pass in both looks. Lines that carry meaning without text (the diagrams' and drawings' strokes, the inputs' outlines, focus rings, the menu button's ring) SHALL reach 3:1 against what is around them in both looks. Where a night value from the pictures and this requirement disagree, this requirement wins, and the value moves only as far as it must.

#### Scenario: Text on stone, measured in both looks
- **GIVEN** each of `/`, `/projects`, `/projects/Henk`, `/projects/ClaudeSandbox`, `/blog`, `/blog/henk-watchdog`, `/resume`, `/contact` at 1440x900 and at 390x844, reduced motion, by day and then by night (the look switched in the same page)
- **WHEN** every text element outside `[data-glass]` (headings, leads, rows, facts, labels, the bar's links, the open phone menu, the footer's line, diagram labels and captions, inline code) has its colour read, all text is made transparent, and the pixels behind each box are sampled from one screenshot per screen
- **THEN** the lowest contrast of every element is at least 4.5:1 in both looks

#### Scenario: The palette, as numbers
- **GIVEN** the night token block in a unit test
- **WHEN** each text ink (`--stone-ink`, `--stone-ink-2`, `--ink-2`, `--label`, `--red`, `--name-ink`, `--glass-ink-quiet`, `--glass-ink-red`, `--glass-ink-text`, `--glass-ink-2`) is compared with `--stone`
- **THEN** each reaches at least 4.5:1, and `--faint` and `--glass-line` reach at least 3:1

#### Scenario: Focus is visible in both looks
- **GIVEN** `/` and `/contact` at 1440x900 by day and by night
- **WHEN** Tab moves focus through the bar's links, a hero card, the Name input, the footer's verse link and the switch
- **THEN** each shows a focus ring at least 2 px wide whose colour reaches 3:1 against the pixels just outside it

### Requirement: The browser's own chrome follows the look
The root's `color-scheme` SHALL be `light` by day and `dark` by night, so form controls, scrollbars and the page canvas match. Every page SHALL carry `<meta name="color-scheme" content="light dark">` and two `theme-color` metas, `#EEEAE3` for `(prefers-color-scheme: light)` and `#1D1B19` for `(prefers-color-scheme: dark)`; with JavaScript both SHALL carry the ground of the look in force, from the first paint and after every change of look.

#### Scenario: By look
- **GIVEN** `/` on a light device with `look` = `night`, and on a dark device with `look` = `day`
- **WHEN** the root's computed `color-scheme` and the `theme-color` metas' `content` are read after load
- **THEN** they are `dark` and `#1D1B19` twice, respectively `light` and `#EEEAE3` twice

#### Scenario: After a flip
- **GIVEN** `/` by day with the toggle ready
- **WHEN** the switch is flipped and has come to rest
- **THEN** both `theme-color` metas read `#1D1B19` and the root's `color-scheme` is `dark`

#### Scenario: In the HTML
- **GIVEN** the served HTML of every route in `innerGlass` and of `/` (fetched from the test server as text, no browser)
- **WHEN** the head's metas are read
- **THEN** there is one `color-scheme` meta with content `light dark` and exactly two `theme-color` metas with the media and values above; the colour `#c9942b` occurs nowhere

### Requirement: Print is always day
Printed, every page SHALL use the day tokens, whatever look is in force or stored; the footer, and the toggle in it, are not printed; the résumé's own print rules (`stone-resume`) stay as they are.

#### Scenario: A page printed by night
- **GIVEN** `/blog/bible-tui` and `/resume` loaded with `look` = `night`
- **WHEN** the page is emulated for print (`page.emulateMedia({ media: 'print' })`) and the computed `--stone-ink` and the `h1`'s colour are read
- **THEN** `--stone-ink` is the day ink, the `h1` is dark on a light ground (contrast at least 4.5:1 against the body's background, which is white or `#EEEAE3`), and `[data-day-night]` is not displayed

### Requirement: The toggle stands in the footer of every page, full size
Every page's footer SHALL hold the toggle once, at its full size: a track 295 by 152 CSS px, never scaled. Wider than 760 px the footer SHALL be one row: its line at the left edge of the page's column, the toggle at the right edge, their bottoms level. At 760 px and below (layout 1 of `design/candidates/07-footer-phone.png`, Ezra's pick) the toggle SHALL stand on the left gutter, where every heading starts, with the line under it. The toggle's light MAY reach past the footer's top and the page's column, and SHALL NOT take clicks there, make the page scroll sideways or make the page longer. The footer's hairline and line SHALL stay. In the page's source the line comes first and the switch last, so the switch is the last control of every page.

#### Scenario: Desktop
- **GIVEN** each of `/`, `/projects/Henk`, `/blog`, `/resume`, `/contact` at 1440x900, scrolled to the bottom, fonts ready
- **WHEN** the track (`[data-day-night] .dn-track`) and the footer's line are measured
- **THEN** the track is 295 by 152 px (each within 0.5), its right edge is at most 8 px left of the footer's content edge, the line starts at the footer's left content edge, the line's bottom is within 8 px of the track's bottom, the footer is between 230 and 280 px tall, and there is exactly one `[data-day-night]` on the page

#### Scenario: Phone
- **GIVEN** `/`, `/projects/Henk` and `/blog/bible-tui` at 390x844 and at 320x800, scrolled to the bottom
- **WHEN** the track and the line are measured
- **THEN** the track is 295 by 152 px, its left edge is between 16 and 19 px from the screen's left edge, its right edge is inside the screen, the line's top is between 36 and 44 px under the track's bottom, `document.documentElement.scrollWidth` is at most `innerWidth`, and the document ends at the footer's bottom (its height is the footer's bottom edge, within 1 px)

#### Scenario: The light takes no clicks
- **GIVEN** `/` at 1440x900 by night, scrolled to the bottom, the toggle ready
- **WHEN** the element at a point 40 px above the track's top and the element at the footer's verse link are read with `elementFromPoint`
- **THEN** neither is part of `[data-day-night]` (the first is what lies above the footer, the second the link), and the link can be clicked

### Requirement: The toggle is a switch
The toggle SHALL be one real `<button type="button" role="switch">` in every page's HTML from the first paint (the knob is the button, as built), named from config (`footer.switch` in `src/config/home.ts`). Its `aria-checked` SHALL state the choice, `true` for night and `false` for day, and SHALL have one writer (`look.js`; the toggle's code asks for it, it never sets the attribute): it changes at the click or key, on release after a drag, and when the look changes from outside; whenever nothing is in flight it agrees with `data-look`. In forced-colours mode (Windows high contrast) the switch SHALL keep a visible boundary and its focus ring, in system colours. Enter and Space SHALL flip it. Its canvases SHALL be `aria-hidden="true"`. Focused from the keyboard it SHALL show a ring in the look's ink, 2 px, at the toggle's own 10 px offset. It SHALL work when its drawing code is late or never arrives (requirement "The toggle is never seen plain" says when the still is shown): a click, Enter or Space then flips the look at once and stores it, and the switch shows a still knob on the look's side, drawn in CSS at the same place and size.

#### Scenario: In the HTML
- **GIVEN** the served HTML of `/`, `/projects/Henk`, `/blog/bible-tui`, `/resume` and `/contact` (fetched from the test server as text, no browser)
- **WHEN** the footer is read
- **THEN** it holds exactly one `button[type="button"][role="switch"]` with an `aria-checked` attribute and an `aria-label` equal to `footer.switch`, inside `[data-day-night]`, and no canvas inside it lacks `aria-hidden="true"`

#### Scenario: Keyboard and name
- **GIVEN** `/contact` at 1440x900 by day, the toggle ready
- **WHEN** Tab is pressed until the switch has focus, its accessibility snapshot is read, Space is pressed, and after it comes to rest Enter is pressed
- **THEN** the switch is the last stop in tab order, its role is `switch` and its name `footer.switch`; after Space `aria-checked` is `true` and `data-look` is `night`; after Enter they are `false` and `day`; and while focused its ring is 2 px in the ink colour of the look in force

#### Scenario: One writer
- **GIVEN** the source of `src/scripts/day-night/` in a unit test
- **WHEN** it is searched for writes of `aria-checked`
- **THEN** only `look.js` sets it; `toggle.js` holds no `setAttribute('aria-checked'` and no `ariaChecked =`

#### Scenario: Forced colours
- **GIVEN** `/` at 1440x900 with forced colours emulated (`forcedColors: 'active'`), scrolled to the bottom, by day and by night
- **WHEN** the switch's computed style is read at rest and focused from the keyboard
- **THEN** it has an outline or border at least 1 px wide that is not `none` and not transparent at rest, and a focus ring at least 2 px wide; a click still flips the look

#### Scenario: Before the drawing code arrives
- **GIVEN** `/` at 1440x900 on a light device with the request for the toggle's code aborted, scrolled to the bottom
- **WHEN** the switch is clicked, and then focused and Space is pressed
- **THEN** after the click `data-look` is `night`, `aria-checked` is `true`, `localStorage.look` is `night` and the still knob stands on the left; after Space they are `day`, `false`, `day` and the knob stands on the right; no error reaches the console

#### Scenario: Mounting moves nothing
- **GIVEN** `/` at 1440x900 and 390x844, scrolled to the bottom with the toggle's code held back until the still is shown (the wait run out on the test's clock), by day and by night
- **WHEN** the knob's and the track's boxes and the footer's height are measured, the code is released, and they are measured again once `__toggle.ready`
- **THEN** each box moved and resized by less than 1 px and the footer's height is the same

### Requirement: The toggle is never seen plain
Decided by Ezra on 17 December 2026, after seeing the build: the CSS still has no glow and no rim light, and its sun and moon stand up to 1 px off the drawn ones (the drawing code sets every cell on the device's pixel grid; a stylesheet cannot), so the change at mount showed. With JavaScript on, the toggle SHALL therefore be invisible (`visibility: hidden`: no paint, no focus, no click) with its space in the footer reserved, until its drawing code has mounted and drawn its first frame. It SHALL then fade in whole over 200 ms, at once under reduced motion; during the fade nothing of it SHALL move, resize or change but its opacity, and after the fade it SHALL be pixel for pixel the toggle it would have been without one (no stacking context, opacity or filter left behind). The CSS still SHALL be shown only as the fallback, at once, when the code fails to load or to mount, or when it has not mounted 1.5 s after the footer first came within one viewport height of the screen; code that arrives after the still is shown mounts over it with the 120 ms cross-fade of its canvases. The footer's height and the line's place SHALL be the same in all three states (hidden, still, live).

#### Scenario: Hidden until live
- **GIVEN** `/` at 1440x900 and at 390x844, by day and by night, the toggle's code held back and the page's timers on the test's clock, scrolled to the bottom
- **WHEN** the toggle is read before the wait has run out, and Tab is pressed through the page
- **THEN** `[data-day-night]` has computed `visibility: hidden`, a screenshot of its stage equals the page's ground with nothing drawn, the switch never takes focus, and the footer's height equals its height with the toggle live

#### Scenario: It arrives lit
- **GIVEN** the same page with the code held back, then released within the wait
- **WHEN** the toggle is watched from the release until `__toggle.ready`, a screenshot taken at each frame the toggle is visible
- **THEN** it is never visible without its canvases in place (no frame shows the CSS still), the knob's, the track's and every canvas's box is the same in every visible frame, and the last frame equals the live toggle at rest in that look (the same pixels as a page that was never held back, within 1 level)

#### Scenario: The fade leaves nothing behind
- **GIVEN** `/` by day and by night with the toggle ready and faded in
- **WHEN** the computed style of `[data-day-night]` and of every element inside it is read
- **THEN** none has an opacity below 1, a transition or animation running, a filter, or `will-change`; and none but those that had one before this requirement is a stacking context

#### Scenario: Late, so the still
- **GIVEN** `/` at 1440x900 by day, the code held back, scrolled to the bottom, the test's clock run 1.5 s on
- **WHEN** the toggle is read, the switch is clicked, and then the code is released
- **THEN** the still is visible and the click turns the look to night at once and stores it; once `__toggle.ready` the canvases are in place, the look is still night, and `aria-checked` is `true`

#### Scenario: Failed, so the still
- **GIVEN** `/` at 1440x900 with the request for the toggle's code aborted, scrolled to the bottom
- **WHEN** the toggle is read without running the clock on
- **THEN** the still is visible (computed `visibility: visible`) as soon as the request has failed

#### Scenario: Still, it arrives at once
- **GIVEN** `/` with reduced motion, the code held back and then released
- **WHEN** the toggle becomes visible
- **THEN** it is at full opacity in the first frame it is visible, and no CSS transition or animation ran on it

### Requirement: The toggle is the study's toggle, unchanged
The toggle SHALL be the finished study (`studies/02-toggle`, commit `4f49c0a`), used as built: its motion, its cells, its light and its track are not redrawn, retimed or resized. Its modules `transition.js`, `rimfield.js`, `rim.js`, `glyphs.js`, `pixel.js`, `frame.js`, `color.js`, `glfield.js` and `page.js` and its data `rim.json`, `glyph.json` and `page.json` SHALL come along byte for byte under `src/scripts/day-night/toggle/`, the only edit allowed being the JSON import attribute Node needs; a manifest of their hashes, with the study's commit, SHALL fail a test when any of them changes. All 309 of the study's tests SHALL come along and pass under `node:test`, their bodies unchanged. In a slow drag the light SHALL arrive with the knob (`DRAG_AIM.knob` 0.5), Ezra's chosen departure from the original. The half that is rewritten for the site (`toggle.js` from the study's `main.js`, `day-night.css` from its `style.css`) SHALL draw and move the same toggle: the constants it takes from `main.js` (`INK` without its `page` entry, `WELL`, `KNOB`, `PITCH`, `TRACK_W`, `TRACK_H`, `TRACK_R`, `INSET`, `TOP`, `X`, `GEO`, `R`, `RM`, `KNOB_DRAW`, `GLYPH_SHIFT`) SHALL equal the study's; a click, a press held and released, a drag, a flick and a second click mid-flight SHALL give the study's motion; and the whole toggle as painted (well, knob, glass, shadows, cells and rim light together, over the same flat ground) SHALL match the study's. The toggle's frame loop SHALL stop at rest, and the first frame after a gesture wakes it SHALL advance its clock by one frame's time, never by the time it slept. The study's harness SHALL stay behind: no reference video, no speed, pause, step or auto-switch controls, no readout, no caption. Every one of the toggle's canvases SHALL show its bitmap 1:1 (its CSS size times the device pixel ratio is its bitmap size) at device pixel ratios 1, 1.5, 2, 2.625 and 3.

#### Scenario: The modules are the study's
- **GIVEN** `tests/fixtures/toggle/manifest.json` (the study's commit and one SHA-256 per file) and the files under `src/scripts/day-night/toggle/` in a unit test
- **WHEN** each listed file is hashed
- **THEN** every hash equals the manifest's, the manifest names commit `4f49c0a` and all twelve files, and `DRAG_AIM.knob` in `transition.js` is 0.5

#### Scenario: The study's tests come along
- **GIVEN** the fourteen test files carried over as `tests/toggle-*.test.mjs`
- **WHEN** `npm test` runs
- **THEN** they report 309 passing tests and none skipped

#### Scenario: The same motion
- **GIVEN** `tests/fixtures/toggle/motion.json`, recorded from the study at device pixel ratio 2 with its hand-driven clock, from day and from night, for five gestures: a click; a press held 300 ms and released without moving; a slow drag across the middle and back to 40% of the travel, released (it falls back); a fast drag released at 60% (it completes); a second click 150 ms into a switch; each stepped to rest in steps of 2 ms; and the site's toggle on `/` at 1440x900 at device pixel ratio 2
- **WHEN** the same pointer and key events are given to the site's toggle on its hand-driven clock (`__toggle.manual()`, `__toggle.step`)
- **THEN** every sample's light angle, colour progress, cell time and knob box (`ang`, `k`, `gt`, `kl`, `kw`, `kh`) equals the study's within 1e-6

#### Scenario: The same constants
- **GIVEN** `tests/fixtures/toggle/main-constants.json` (the source text of each named declaration in the study's `main.js` at `4f49c0a`) and `src/scripts/day-night/toggle/toggle.js` in a unit test
- **WHEN** each named declaration is read from `toggle.js` and compared, white space aside
- **THEN** `WELL`, `KNOB`, `PITCH`, `TRACK_W`, `TRACK_H`, `TRACK_R`, `INSET`, `TOP`, `X`, `GEO`, `R`, `RM`, `KNOB_DRAW` and `GLYPH_SHIFT` are the study's text, and every entry of `INK` but `page` is the study's

#### Scenario: The same toggle, whole
- **GIVEN** composite fixtures recorded from the study at device pixel ratio 2 under the browser tests' software GL: its page canvas hidden and its stage's background set to one flat colour, a screenshot of the box 120 px round the track, at rest by day (over `#EEEAE3`) and by night (over `#1D1B19`), and 135 ms and 250 ms into a click each way with seed 1 (each over both grounds)
- **WHEN** the site's toggle is put at the same moments on `/` at 1440x900 at ratio 2, its page-light canvas hidden and the footer's ground forced to the same flat colour, and its stage is screenshotted
- **THEN** at least 99.5% of the pixels are within 2 levels of the fixture in every channel, and none is further than 8

#### Scenario: Nothing at the canvases' edges
- **GIVEN** the rim and far-rim canvas fixtures in a unit test
- **WHEN** the outermost ring of pixels of each is read
- **THEN** every one has an alpha of at most 1 level on a rim canvas and of at most 3 levels on a far-rim canvas

#### Scenario: Waking from rest
- **GIVEN** `/` at 1440x900 by day, scrolled to the bottom, the toggle ready, at rest for at least 60 animation frames (no reduced motion)
- **WHEN** the animation frames requested by the toggle are counted over those 60 frames, then the switch is clicked and the toggle's clock is read in its first frame after the click
- **THEN** the toggle requested no frame while at rest, and its clock after the first frame is at most 34 ms (not the 100 ms the study's cap would give after a sleep)

#### Scenario: The same pixels
- **GIVEN** the study's cells, rim and far-rim canvases captured as fixtures under the same software GL the browser tests use: at device pixel ratio 2 at rest by day and by night and 135 ms and 250 ms into a switch each way (seed 1), and at ratios 1 and 3 at rest by day and by night
- **WHEN** the site's toggle is put at the same moments (`__toggle.at(from, ms, 1)`) at the same ratios and its three canvases are read
- **THEN** compared as painted (alpha, and each colour channel times its alpha), at least 99.9% of each canvas's pixels are within 1 level of the fixture in every channel, and none is further than 3

#### Scenario: Every density
- **GIVEN** `/` scrolled to the footer at device pixel ratios 1, 1.5, 2, 2.625 and 3 (one browser context each), the toggle ready, by day and by night
- **WHEN** each of the toggle's canvases is measured
- **THEN** its bitmap width and height equal its CSS width and height times the ratio (within 0.01 px), and the knob's box sits on whole device pixels (its left and top times the ratio are within 0.02 of a whole number)

#### Scenario: The harness stayed behind
- **GIVEN** the source tree in a unit test (`src/`, `public/`, `tests/fixtures/toggle/`), and `/` loaded in a browser and scrolled to the footer with the toggle ready
- **WHEN** the files and the page are searched
- **THEN** `src/` and `public/` hold no video file and no file named after the study's `ref/`, `shots/`, `review/` or `study/` folders; `src/scripts/day-night/` holds no occurrence of `ref.mp4`, `#speed`, `#pause`, `#step`, `#auto`, `#flip`, `#readout` or `__study`; `tests/fixtures/toggle/` holds only the two measurement tables the tests read (`drag.json`, `drag_light.json`), the manifest and the motion and canvas fixtures, and no image or video of the original; the page holds no `<video>` and no element with id `speed`, `pause`, `step`, `auto`, `flip` or `readout`

### Requirement: The toggle stands on the site's ground
Around the toggle the page SHALL be the site's own ground in both looks (`#EEEAE3` by day, `#1D1B19` by night), never the study's grey page (`#D8D8D8`, `#141416`). The toggle SHALL NOT paint a ground: its stage is transparent, and its light on the page (the study's near glow, which turns with the light round the knob) is drawn as light over whatever the site paints behind it. The study's fixed broad glow and its page gradient, which belong to the reference video's own lighting, SHALL NOT come along. The light on the page SHALL fade to nothing before the stage's edge, with no edge anywhere. Within 20 degrees of the direction straight opposite the light, where the study's fitted fall drops to nothing in a needle, the site's light SHALL carry the fall on along its own tangent, so there is no seam above the knob by night (decided by Ezra on 18 December 2026). The well, the knob, the cells and the rim light keep the study's measured inks.

#### Scenario: The ground at the stage's edge
- **GIVEN** `/` at 1440x900 scrolled to the bottom, the toggle ready, at rest by day and at rest by night, with the footer's line and hairline hidden
- **WHEN** the pixels on a ring 1 px inside the toggle's stage (`.dn-stage`) are sampled, where the stage lies inside the screen
- **THEN** every one equals the look's ground exactly (`rgb(238, 234, 227)`, respectively `rgb(29, 27, 25)`)

#### Scenario: No edge
- **GIVEN** the same page and states
- **WHEN** the four lines of pixels are captured that run from the middle of each edge of the stage straight toward the track and stop 40 px short of it (each as far as it lies inside the screen)
- **THEN** along each line no two neighbouring pixels differ by more than 4 levels in any channel

#### Scenario: No ground of its own
- **GIVEN** the toggle ready
- **WHEN** the stage's and the page canvas's computed styles and the page canvas's corner pixels are read
- **THEN** the stage's background colour is transparent and the canvas's four corner pixels have alpha 0; the colours `#D8D8D8` and `#141416` are not set anywhere in the toggle's styles

#### Scenario: The page light is the study's near glow
- **GIVEN** the site's page-light function and the study's `pageColorWith` in a unit test
- **WHEN** both are evaluated on a grid of points round the knob for both looks and several light angles, the study's with its base colour, its gradient and its second glow set to zero
- **THEN** the two agree within 1e-6 at every point more than 20 degrees from the direction straight opposite the light before the site's fade toward the stage's edge is applied, and the fade is 1 within 60 px of the track and 0 at the stage's edge

#### Scenario: No seam opposite the light
- **GIVEN** the site's page-light function by night at several light angles
- **WHEN** it is evaluated on rings of 60 to 320 video px round the knob's centre, every quarter degree from 3 degrees one side of the line straight opposite the light to 3 degrees the other
- **THEN** it is lit on the line (over 90 % of its value at 3 degrees) and no two neighbouring samples differ by more than 2 % of that value; at 20 degrees it meets the study's function in value and in slope

### Requirement: The site turns with the toggle
The site's fade SHALL follow the knob (decided by Ezra on 17 December 2026: "if the button is at 40%, the page fade animation is done 40%"). While the knob is anywhere between the ends of its track (in the slide of a click or a key, in a drag, after a release) the page SHALL show the look the knob left and the look it is heading for, blended by the knob's place: with the knob's centre a share `p` of the way from the end it left to the other end, the page outside the toggle is the old look's picture at `1 - p` and the new look's at `p`, linear in `p`, whichever way the knob moves and however fast or slowly. The whole page is blended as one picture, so the ground, the text, the frosted windows, the glows and the ribbed panes go together. With the knob back at the end it left the page is in the old look again; at the other end it is in the new one. While a fade runs, the root's `data-look` is the look the knob is heading for (the new look is the live page, under the old look's picture); when the knob comes back, `data-look` comes back with it. The choice SHALL be stored when the gesture settles: at once on a click or key; on release after a drag, and only when the toggle will land on the other look than the one chosen before (the toggle completes from the middle of its travel on, and falls back before it). After any gesture the site's look, the switch's `aria-checked` and the stored value SHALL agree, and nothing of the fade is left on the page. The fade SHALL NOT touch the toggle: the toggle is in neither picture, draws itself live above the blend, and a press on the knob or a key on the switch is taken throughout, so a second click or a grab mid-flight works. While a view transition runs the browser gives every press to the root and nothing under the pictures is hit, so the toggle takes a press on the root at the knob's place as its own; the rest of the page takes no pointer until the knob is at an end again. The fade SHALL run on every device that allows motion: there is no slow-device guard on it (decided by Ezra on 17 December 2026). Under reduced motion there is no fade ("Still on request"). In a browser without same-document view transitions (`document.startViewTransition`) there is no fade either (decided by Ezra on 17 December 2026): the page changes look in one step when the toggle says the page turns (76 ms into a timed switch, `TIMING.theme.start`; otherwise each time the toggle's colour passes its midpoint) and starts no transition for it. `window.__look.slide` reports the fade for tests: `null` while none runs, else `{ from, to, share, ready }`, with `share` the `p` above and `ready` true once both pictures exist and are set to `share`.

#### Scenario: The page is where the knob is
- **GIVEN** `/` at 1440x900 by day with nothing stored, scrolled to the bottom, the toggle ready and its clock driven by hand (`__toggle.manual()`)
- **WHEN** the knob is pressed and dragged toward night to 20%, 40%, 60% and 90% of its travel, the clock stepped at each stop until the knob stands still, and a screenshot is taken at each once `__look.slide.ready` is true
- **THEN** at each stop `__look.slide` is `{ from: 'day', to: 'night' }` with a `share` within 0.01 of the knob's own share (its box's centre between the two rest places), the four shares rise, and a pixel of the bare ground (away from the toggle, its light and every window) is the mix of the day ground `rgb(238, 234, 227)` and the night ground `rgb(29, 27, 25)` at that share, within 3 levels a channel; `data-look` is `night`, `aria-checked` is `false` and nothing is stored

#### Scenario: Text and glass go with the ground
- **GIVEN** `/projects` at 1440x900 with the lights held still, the last row of cards and the footer on screen, the clock driven by hand; one screenshot at rest by day and one at rest by night
- **WHEN** the page is by day again, the knob is dragged to 40% and held, and a screenshot is taken once the fade is ready
- **THEN** `__glass.look` is `night` and every sized pane was drawn once more, no more (no cross-over of the panes' own); and at a point inside a card's ribbed pane, a point on a card's text and a point of the bare ground the pixel is the mix of the day and the night screenshot's pixel at the knob's share, within 4 levels a channel

#### Scenario: Back before the middle
- **GIVEN** `/` at 1440x900 by day with nothing stored, scrolled to the bottom, the clock driven by hand
- **WHEN** the knob is dragged to 60%, back to 30%, released there, and the clock is stepped to rest
- **THEN** at 60% and at 30% `__look.slide.share` is the knob's share within 0.01 and nothing is stored; after the release the share falls with the knob, step by step, never rising by more than 0.005 (the knob's own wobble at a release); at rest `data-look` is `day`, `aria-checked` is `false`, `localStorage.look` is still unset, the ground is the day ground, and nothing of the fade is left: `__look.slide` is `null`, the root does not carry `look-sliding`, `document.getAnimations()` holds no view-transition animation. A drag that returns is not a choice

#### Scenario: Released past the middle
- **GIVEN** the same page by day with nothing stored, the clock driven by hand
- **WHEN** the knob is dragged to 60% and released there, and the clock is stepped to rest
- **THEN** at the release `aria-checked` becomes `true` and `localStorage.look` `night`; the share rises with the knob, never falling by more than 0.005; at rest `data-look`, `aria-checked` and `localStorage.look` agree on night, the ground is `rgb(29, 27, 25)` and nothing of the fade is left

#### Scenario: A click, on a hand-driven clock
- **GIVEN** the same page by day with nothing stored, the clock driven by hand
- **WHEN** the switch is clicked and the clock is stepped to rest in steps of 16 ms, with one screenshot taken mid-way once the fade is ready
- **THEN** `localStorage.look` is `night` and `aria-checked` is `true` from the click on; in every step in which the knob is between the ends `__look.slide.share` is the knob's share within 0.01; in the screenshot the bare ground is the mix of the two grounds at that step's share, within 3 levels a channel; at rest the ground is `rgb(29, 27, 25)` and nothing of the fade is left

#### Scenario: The toggle is left out of the fade
- **GIVEN** the same page by day, the clock driven by hand
- **WHEN** the switch is clicked, the clock is stepped to 150 ms, and the fade is ready
- **THEN** `[data-day-night]`'s computed `view-transition-name` is `day-night` (and `none` again at rest), no element inside it has a running animation or transition, the track's computed `box-shadow` equals the value the toggle wrote in that frame, and in a screenshot the knob stands where its box says, not where it stood when the fade began; that a press at the knob's place is taken mid-fade is shown by "Caught mid-flight" and "A second click mid-flight"

#### Scenario: Caught mid-flight
- **GIVEN** the same page by day, the clock driven by hand
- **WHEN** the switch is clicked, the clock stepped to 150 ms, the knob is grabbed there and released at once short of the middle, and the clock is stepped to rest
- **THEN** the share falls with the knob after the release, never rising by more than 0.005; at rest `data-look`, `aria-checked` and `localStorage.look` agree on day and nothing of the fade is left

#### Scenario: A second click mid-flight
- **GIVEN** the same page by day, the clock driven by hand
- **WHEN** the switch is clicked, the clock stepped to 150 ms, the switch clicked again and the clock stepped to rest
- **THEN** `data-look` ends as `day`, `aria-checked` as `false` and `localStorage.look` as `day`, and nothing of the fade is left

#### Scenario: A change from outside ends the fade
- **GIVEN** the same page by day on a light device with nothing stored, the knob dragged to 30% and held
- **WHEN** the device turns dark
- **THEN** the toggle reports rest in night, `data-look` is `night`, the ground is the night ground, nothing of the fade is left and nothing is stored; the release that follows changes nothing

#### Scenario: No guard on the fade
- **GIVEN** `/` at 1440x900 by day with the glass's slow-device guard tripped (`__glass.slow` is true), scrolled to the bottom, the clock driven by hand
- **WHEN** the switch is clicked and the clock stepped to 150 ms
- **THEN** `__look.slide` is not `null` and becomes ready: the page fades; and `window.__look` has no `slow`

#### Scenario: Without view transitions, a click
- **GIVEN** `/` at 1440x900 by day with nothing stored and `document.startViewTransition` removed before the page's scripts run, scrolled to the bottom, the clock driven by hand
- **WHEN** the switch is clicked and the clock is stepped to 70 ms, then to 80 ms, then to rest
- **THEN** at 70 ms `data-look` is still `day`; at 80 ms it is `night`, the body's background is `rgb(29, 27, 25)` at once and `document.getAnimations()` is empty; `__look.slide` is `null` throughout; `localStorage.look` is `night` and `aria-checked` is `true` from the click on

#### Scenario: Without view transitions, a drag across the middle and back
- **GIVEN** the same page by day, `document.startViewTransition` removed, the clock driven by hand
- **WHEN** the knob is pressed and dragged left in steps until the toggle's colour progress (`__toggle.probe().k`) passes 0.5, then dragged right until it is under 0.5 again, then released
- **THEN** `data-look` is `night` after the first crossing and `day` after the second; nothing is stored while the knob is held; after the release has come to rest `data-look` is `day`, `aria-checked` is `false`, and `localStorage.look` is what it was before the drag

### Requirement: Still on request
With `prefers-reduced-motion: reduce` the toggle SHALL be still: it is drawn at rest in the look in force, with its light at rest; a click, Enter, Space or a press that ends on the knob flips the look at once, with no slide, no cells in flight, no swing of the light and no fade of the site; the knob SHALL NOT follow a drag; no animation frame loop runs while it rests. Switching reduced motion on while the toggle is in flight SHALL put it at rest in its destination at once.

#### Scenario: A still flip
- **GIVEN** `/` at 1440x900 by day with reduced motion, scrolled to the bottom, the toggle ready
- **WHEN** the footer is screenshotted twice 30 frames apart, the switch is clicked, and the footer is screenshotted in the next frame and again 30 frames later
- **THEN** the first pair is identical; right after the click `data-look` is `night`, the body's background is `rgb(29, 27, 25)`, `__look.slide` is `null` and the toggle reports rest in night (`__toggle.state().mode` is `rest`); the second pair is identical; `document.getAnimations()` is empty throughout

#### Scenario: A drag does not move the knob
- **GIVEN** the same page with reduced motion, by day
- **WHEN** the knob is pressed, the pointer moved 100 px left and released
- **THEN** between press and release the knob's box does not change, and after the release the look is `night`

#### Scenario: Reduced motion switched on mid-flight
- **GIVEN** `/` by day without reduced motion, the toggle's clock driven by hand
- **WHEN** the switch is clicked, the clock stepped to 120 ms, and reduced motion is switched on
- **THEN** within the next frames the toggle reports rest in night, `data-look` is `night`, and two screenshots of the footer 30 frames apart are identical

### Requirement: The toggle arrives late and costs nothing while away
The toggle's drawing code SHALL NOT be part of any page's first load: it SHALL be requested once, after the page's `load` event and when the browser is next idle (decided by Ezra on 17 December 2026, so that the toggle is live before the footer is reached; until then it was requested only when the footer came near), and it SHALL be mounted (its canvases made, a WebGL context taken) only when the footer comes within one viewport height of the screen. It SHALL hold a WebGL context only while its stage is within two viewport heights of the screen, at most one, and give it up beyond that; while it rests it SHALL draw nothing, also while the page scrolls; while it is off screen it SHALL run no animation frame loop. Mounting and giving up the context SHALL NOT hang on an IntersectionObserver alone: a check on scroll does the same work, as the site's drawings already have. Without WebGL the toggle SHALL be still (as with reduced motion), drawn once per look by the study's own per-pixel fields. When the device pixel ratio changes (zoom, another screen) it SHALL be sized anew.

#### Scenario: Not at first load
- **GIVEN** the homepage loaded at 1440x900 and at 390x844, every request recorded with whether `load` had fired, left at the top until the toggle's code has arrived and 60 animation frames after
- **WHEN** the page's requests, the footer and the live WebGL contexts are read, then the page is scrolled until the footer is within one viewport height
- **THEN** no request names the toggle's code before `load`, and the served HTML names it nowhere (no `modulepreload`, no script); at the top the code has been requested exactly once, the footer holds no canvas, `__toggle.ready` is not true and the context count is 1; after the scroll `__toggle.ready` becomes true with no further request for the code

#### Scenario: The context comes and goes
- **GIVEN** the homepage at 390x844 with the page's WebGL contexts counted (live ones: created and not lost)
- **WHEN** the count is read at the top, after scrolling to the footer with the toggle ready, and after scrolling back to the top (waiting on `__toggle.gl` to become false)
- **THEN** it is 1, then 2, then 1; and every ribbed pane on screen at the top is still lit (its pixels vary by more than 40 levels)

#### Scenario: Without an observer
- **GIVEN** the homepage at 390x844 with `IntersectionObserver` replaced before load by one that never calls back
- **WHEN** the page is scrolled to the footer in steps, and then back to the top
- **THEN** the toggle's code is requested once and `__toggle.ready` becomes true at the footer; back at the top `__toggle.gl` becomes false

#### Scenario: Nothing drawn at rest
- **GIVEN** `/` at 1440x900 scrolled to the bottom, the toggle ready and at rest, without reduced motion
- **WHEN** the toggle's draw count (`__toggle.draws`) is read, the page is scrolled up 200 px and down again in ten steps over 30 frames, and the count is read again
- **THEN** it has not changed

#### Scenario: Without WebGL
- **GIVEN** a browser where `getContext('webgl2')` and `getContext('webgl')` return null, `/` scrolled to the bottom
- **WHEN** the toggle is ready and the switch is clicked
- **THEN** no error is thrown, `__toggle.renderer` is `cpu`, the look flips at once as with reduced motion, and the rim canvas is not empty (some pixel has alpha above 0)

### Requirement: Credit where it is due
The toggle's design is @kaolti's, and the site SHALL say so in two places, in the approved words. The toggle's own module (`src/scripts/day-night/toggle/toggle.js`) SHALL open with these three lines:

```
// Day/night toggle.
// Design: @kaolti, https://www.threads.com/@kaolti/post/Dfc8MwfgnRD
// Implementation: Ezra Hulsman, rebuilt from scratch; no code or assets from the original.
```

and the README's feature list SHALL hold this entry:

`**Day and night**: a pixel toggle in the footer switches the whole site. Toggle design by [@kaolti](https://www.threads.com/@kaolti/post/Dfc8MwfgnRD); rebuilt from scratch here.`

#### Scenario: Both credits, word for word
- **GIVEN** `src/scripts/day-night/toggle/toggle.js` and `README.md` in a unit test
- **WHEN** the module's first three lines and the README's "Features" list are read
- **THEN** the three lines equal the block above exactly, and one list item under "Features" equals the entry above exactly

### Requirement: The design documents describe the site as built
`README.md`, `design-brief.md` and `design-tokens.json` SHALL describe the site as it stands after this change: stone, ink and glass in two looks, with `src/styles/stone.css` as the source of every value. `design-tokens.json` SHALL follow the design-brief skill's token schema, version 2, and hold every colour token of the day and the night block with the stylesheet's value. `design-brief.md` SHALL end with an Evidence manifest that lists the chosen pictures (`01-night-first-screens.png`, `02-night-a-pages.png`, `03-night-phones.png`, `04-placement-desktop.png`, `05-placement-phone.png`, `07-footer-phone.png`) and names the excluded looks B ("Lit windows") and C ("Far lights"). Neither file SHALL describe the abandoned purple-and-gold design.

#### Scenario: Tokens match the stylesheet
- **GIVEN** `design-tokens.json` and the token blocks of `src/styles/stone.css` in a unit test
- **WHEN** they are compared
- **THEN** the file's schema version is 2, every colour token of both blocks is in it with the same value under its look, and it holds none of `#141018`, `#1e1b28`, `#d4a030`, `#2dd4a8`

#### Scenario: The brief and the README
- **GIVEN** `design-brief.md` and `README.md` in a unit test
- **WHEN** they are read
- **THEN** the brief's last section is headed "Evidence manifest", names the six pictures above and the excluded looks B and C, and holds none of "Neon Dashboard", "gold", "purple"; the README's stack table names both looks and its test section still gives the commands that run the suite

### Requirement: The terminal's theme command is a second switch
In the homepage's terminal, `theme` SHALL say which look is on and name the command for the other one; `theme dark` and `theme light` SHALL turn the page through `setChoice` (stored) and `setLook` with source `terminal`, so the footer's switch, its toggle (at rest) and other open tabs follow. Any other argument SHALL answer as plain `theme` and change and store nothing.

#### Scenario: Asking
- **GIVEN** the homepage by day with empty storage and the terminal ready
- **WHEN** `theme` and `theme toggle` are run
- **THEN** both answer "The site is in light mode. Try: theme dark", and nothing is stored

#### Scenario: Switching
- **GIVEN** the homepage by day and `/blog` open in a second tab
- **WHEN** `theme dark` and then `theme light` are run
- **THEN** they answer "Dark mode it is." and "Light mode it is."; after each, `data-look`, `localStorage.look` and the switch's `aria-checked` show that look in both tabs

#### Scenario: The toggle already drawn
- **GIVEN** the homepage by day with the footer's toggle ready
- **WHEN** `theme dark` is run
- **THEN** the toggle stands at rest in night

