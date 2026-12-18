## MODIFIED Requirements

### Requirement: The hero is the name and four ribbed cards
The hero SHALL show the name (`site.name`) as a real `h1` in plain type, set on two lines (no glare; the only light on it is the cards' own, see "The hero arrives and the cards' light reaches the name"), in the ink by day and in the stone-grey `--name-ink` by night (see "By night the name is stone-grey and lit by the lamps"), the role and the intro line ("I build ANNA, an AI assistant in Microsoft Teams that does the admin no one should spend their day on."), and four ribbed glass cards in this order: ANNA, Henk, Homelab, Claude Sandbox, each a link to its project page, each with its index `01` to `04`. Each card's readout SHALL come from config: ANNA's is "In production", the others one of that project's dimensions in `home.ts`.

#### Scenario: Hero content
- **GIVEN** the homepage loaded at 1440x900
- **WHEN** the hero is read
- **THEN** the `h1`'s text with whitespace collapsed to single spaces reads "Ezra Hulsman", the intro line is present verbatim, the four card titles are ANNA, Henk, Homelab, Claude Sandbox in order, and every card's `href` starts with `/projects/`

#### Scenario: The name is plain
- **GIVEN** the homepage loaded
- **WHEN** the `h1` and its pseudo-elements are inspected
- **THEN** it has no `data-glare` attribute, no CSS animation runs on it, its accessible name is `site.name` once (its `::after` copy of the name has empty alternative text), and with reduced motion by day its `::after` is not displayed

#### Scenario: The name's size
- **GIVEN** the homepage loaded at 1440x900, 1280x800, 1000x800 and 390x844, fonts ready
- **WHEN** the `h1`'s font size is read
- **THEN** it is 233 px, 207 px, 150 px and 88 px (each within 1 px), the name does not overlap the intro, the intro does not overlap the cards, and at 390 the page has no sideways scroll

#### Scenario: Readouts from the project data
- **GIVEN** `glassCards` and `details` in config
- **WHEN** a unit test compares them
- **THEN** ANNA's readout is "In production" and each other card's readout contains one of its project's `dims` values verbatim

#### Scenario: Hero fits the first screen
- **GIVEN** the homepage loaded at 1280x720, 1440x900 and 1920x1080
- **WHEN** the card row is measured after fonts are ready
- **THEN** the bottom of the card row is inside the viewport at 1440x900 and 1920x1080; at 1280x720 (the larger name, sketch round 3) the row starts on the first screen and at least 90% of its height is inside

#### Scenario: Phone
- **GIVEN** the homepage loaded at 390x844
- **WHEN** the hero is laid out
- **THEN** the cards scroll sideways in their own row and the page itself has no sideways scroll

### Requirement: Shared chrome on every page
Every page SHALL use the stone ground of the look in force (`#EEEAE3` by day, `#1D1B19` by night; `day-night` says which look is in force), the Archivo type, the top bar (the "EH." mark linking home, Projects, Blog, Résumé, Contact, and "Get in touch") and the stone footer. The footer SHALL hold its line and, after it, the day-night toggle (`day-night`). The footer's words SHALL come from config (`footer` in `src/config/home.ts`): the line "Made in Utrecht by" followed by `site.name`, the link "Proverbs 3:5-7" to `site.quoteUrl`, and the toggle's name for screen readers (`footer.switch`); the drawing-sheet line ("Every dimension on this sheet is a real number. Nothing is drawn in perspective.") goes. The bar keeps the "EH." signature with the full name `site.name` beside it on one line, as today. The drawing-sheet frame (`.frame` with its A–F reference letters in `OverzichtLayout.astro`, and its border rules in `overzicht.css`) and the green table around it SHALL leave every page. The bar SHALL hold no theme button: the footer's toggle is the one control that changes the look.

#### Scenario: No sheet frame
- **GIVEN** each of `/`, `/projects`, `/projects/Henk`, `/blog`, `/blog/bible-tui`, `/resume`, `/contact` loaded
- **WHEN** the page is inspected
- **THEN** it has no `.frame` element, and the page ground at the viewport edges is `#EEEAE3` by day and `#1D1B19` by night

#### Scenario: Inner pages carry the chrome
- **GIVEN** `/projects`, `/projects/Henk`, `/blog`, `/blog/bible-tui`, `/resume` and `/contact` each loaded
- **WHEN** the body background, the top bar and the footer are read
- **THEN** the background is `#EEEAE3` (a light device, nothing stored), the bar shows the "EH." mark with "Ezra Hulsman" beside it, the four page links and "Get in touch", and the footer reads "Made in Utrecht by Ezra Hulsman." with a "Proverbs 3:5-7" link and holds exactly one `button[role="switch"]`

#### Scenario: Dark device
- **GIVEN** any of `/`, `/projects`, `/projects/Henk`, `/blog`, `/blog/bible-tui`, `/resume`, `/contact` loaded with `prefers-color-scheme: dark` and nothing stored under `look`, and again with the old site's leftover `localStorage.theme` = `light`
- **WHEN** the body background and the bar are read
- **THEN** the background is `#1D1B19` both times, and the bar holds no theme button

### Requirement: The hero arrives and the cards' light reaches the name
Without reduced motion and without `?t=`, the hero's four cards SHALL arrive one after another, 160 ms apart (ANNA first), each fading in while its light comes up from dim and far behind the glass; the name and the intro are there from the first frame. Once the cards have landed (from 1.5 s), each card's light colour (`spill` in `glassCards`) SHALL rise faintly in the name's ink from below, at that card's horizontal position, hold until 3.7 s, and ease by 5 s to a resting tint of 46% of that peak at the card's brightest moment of the 10 s loop, which keeps following that card's light over the loop (lower when the light is dim). On a phone (760 px and below), where the cards are a sideways row, each card's hue SHALL sit on the name at that card's live position, so a swipe of the row moves it, stronger than on a desktop. A mouse over or near the name SHALL add a soft light at the pointer, in the colour of the card under or nearest it, fading when the mouse leaves; touch and pen add none. With reduced motion there is no arrival and no pointer light; by day there is no tint either and the name is plain ink, by night the name keeps a still light (see "By night the name is stone-grey and lit by the lamps"). With `?t=` there is no arrival and no pointer light; the resting tint at that moment may show. Without WebGL the cards keep their CSS fallback, the name stays plain (the ink by day, one flat stone-grey by night) and nothing errors; if the arrival's script never runs, the cards still show. Every pixel of the name SHALL read at 4.5:1 or more against the ground of the look in force at every moment. Test hook: `?at=<0..1>` holds the arrival at that share of its 5 s.

#### Scenario: The timeline, as functions
- **GIVEN** the arrival model (`src/scripts/glass/arrival-model.js`)
- **WHEN** a unit test reads each card's opacity, glow and spill over time
- **THEN** card `i` starts at `0.12 + 0.16 i` s and is fully in 0.72 s later, its glow is 0 before its start and 1 within 1.01 s of it, the spill is 0 before 1.5 s, 1 from 2.2 s to 3.7 s, and from 5 s on `0.46 × (0.5 + 0.5 × amount)`, where `amount` is the card's light from 0 at its dimmest to 1 at its brightest; it is never above the peak

#### Scenario: The cards arrive in order
- **GIVEN** the homepage at 1440x900 with `?at=0.1`, `?at=0.2` and `?at=0.5`
- **WHEN** the cards' opacity and glow are read
- **THEN** at each moment the cards' opacity never rises from ANNA to Claude Sandbox, at 0.1 ANNA is partly in and Claude Sandbox not yet, at 0.5 all four are fully in at full glow, and the name is visible throughout

#### Scenario: The resting tint follows the loop
- **GIVEN** the homepage at 1440x900 after the arrival (`?at=1`)
- **WHEN** the name's light layers are read at two moments of the loop where a card's light differs
- **THEN** the name carries one tint layer per card, each centred at its card's horizontal centre, below the middle of the name, and its strength follows that card's light amount; each is at most 46% of the peak

#### Scenario: Phone, the tint follows the row
- **GIVEN** the homepage at 390x844 after the arrival
- **WHEN** the card row is scrolled from ANNA to Henk
- **THEN** ANNA's tint moves left with her card and Henk's appears at his card's new position, and the tint is stronger than at 1440 for the same moment

#### Scenario: A mouse over the name
- **GIVEN** the homepage at 1440x900 after the arrival
- **WHEN** a mouse moves over the name above Henk's card, then leaves the page
- **THEN** a soft light layer appears on the name at the pointer, nearest Henk's hue, and it fades to none after the mouse leaves; a touch tap on the name adds no light

#### Scenario: Reduced motion, frozen, no WebGL
- **GIVEN** the homepage by day with reduced motion, then with `?t=2.4`, then without WebGL
- **WHEN** the hero is read in the first frame and after load
- **THEN** with reduced motion the cards are all in from the first frame and the name's `::after` is not displayed; with `?t=` the cards are all in from the first frame and a mouse adds no light; without WebGL every card shows its fallback, the name has no tint and no error is logged

#### Scenario: The name reads at 4.5:1 at every moment
- **GIVEN** the homepage at 1440x900 and 390x844 with the name's ink and its light painted as solid blocks, by day and by night
- **WHEN** the name's box is screenshotted at the spill's peak, at rest across the loop, and at rest with the mouse on the name
- **THEN** every pixel reads at 4.5:1 or more against that look's ground (`#EEEAE3` by day, `#1D1B19` by night)

## ADDED Requirements

### Requirement: By night the name is stone-grey and lit by the lamps
By night the hero's name SHALL be set in `--name-ink` (`#C9C2B6`), a stone-grey that is not the page's ink, and SHALL be lit from below by the four lamps: the cards' own light on the name ("The hero arrives and the cards' light reaches the name"), stronger than by day (the night gain: at equal light a card's layer is at least 1.25 times as strong as by day, and never above full strength; the light itself follows the night lamps, so at a given moment of the loop a card may be dimmer by night than by day; a phone keeps its extra gain). That light SHALL be the only colour on the stone above the cards. With reduced motion the light SHALL stay, still: one layer per card at the still frame's strength, at each card's live position, painted again only when the layout changes or a phone's row is swiped, never on a clock; there is no arrival and no pointer light. With the lamps off (no WebGL, or no JavaScript) the name SHALL be one flat stone-grey. Wider than 760 px each hero card SHALL also throw a soft shadow in its own light's colour (`spill`) on the stone beneath it; on a phone it does not. No pixel of the name SHALL be white (all three channels at or above 238), and every pixel SHALL read at 4.5:1 or more against `#1D1B19`.

#### Scenario: Stone-grey, not white
- **GIVEN** the homepage at 1440x900 and 390x844 by night
- **WHEN** the `h1`'s computed colour and the page ink (`--stone-ink`) are read
- **THEN** the `h1` is `rgb(201, 194, 182)` and the ink is `rgb(238, 234, 227)`

#### Scenario: Lit from below, more than by day
- **GIVEN** the homepage at 1440x900 with `?t=2.4`, by day and by night
- **WHEN** the name's light layers (`__hero.layers`) are read in each look, and by night the name's box is screenshotted
- **THEN** in each look the name carries one layer per card, centred at its card's horizontal centre and below the middle of the name; each night layer's strength is at least 1.25 times that card's day strength; and in the screenshot the name's pixels in its lower third above ANNA's card are warmer than the flat grey (their mean red minus blue is at least 10 levels above the grey's 19), while its pixels in the top tenth stay within 6 levels of `rgb(201, 194, 182)`

#### Scenario: Still, with reduced motion
- **GIVEN** the homepage at 1440x900 and 390x844 by night with reduced motion
- **WHEN** the hero is read in the first frame and after load, the name's box is captured twice 30 frames apart, and a mouse moves over the name
- **THEN** the cards are all in from the first frame, the name's `::after` is displayed and carries one layer per card in view, the two captures are identical, and the mouse adds no layer

#### Scenario: Lamps off
- **GIVEN** the homepage by night without WebGL, and again with JavaScript disabled on a dark device
- **WHEN** the name's `::after` is inspected and the name's ink is painted as solid blocks and screenshotted
- **THEN** the `::after` paints nothing (no background image, or not displayed) and every pixel of the name's blocks is `rgb(201, 194, 182)`

#### Scenario: The stone under the cards
- **GIVEN** the homepage by night at 1440x900 and at 390x844
- **WHEN** each hero card's computed `box-shadow` is read
- **THEN** at 1440 it holds a shadow in that card's `spill` colour; at 390 it holds none in that colour; and by day it is today's shadow at both widths

#### Scenario: Never white
- **GIVEN** the homepage by night at 1440x900 and 390x844 with the name's ink and its light painted as solid blocks
- **WHEN** the name's box is screenshotted at the spill's peak (`?at=0.6`) and at rest across the loop
- **THEN** no pixel of the name has all three channels at or above 238
