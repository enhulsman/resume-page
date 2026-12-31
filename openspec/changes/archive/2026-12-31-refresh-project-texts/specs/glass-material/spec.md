## MODIFIED Requirements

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
