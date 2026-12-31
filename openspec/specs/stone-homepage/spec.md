# stone-homepage Specification

## Purpose
TBD - created by archiving change stone-glass-homepage. Update Purpose after archive.
## Requirements
### Requirement: Sections in order
The homepage SHALL show, top to bottom: the hero, then the sections ANNA, Projects, Experience, Writing, About and Contact, each with an `h2` whose text comes from config.

#### Scenario: Section order
- **GIVEN** the homepage loaded
- **WHEN** the `h2` headings in `main` are read top to bottom
- **THEN** they are "ANNA", "Projects", "Experience", "Writing", "About", "Contact"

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

### Requirement: Projects: three in their own windows, the rest as rows
The Projects section SHALL show every project in `details` and `register` except ANNA and those marked `hideOnHome`, each once. Three of them, Henk, Claude Sandbox and bible-tui (`projectWindows` in `src/config/home.ts`, in that order), SHALL each be a chapter: its card index if it has one (02 Henk, 04 Claude Sandbox), its title linking to its project page, its `what` line, its homepage number set large in tabular figures with that dimension's label, its status, and a frosted window holding a real artefact of the project (Ezra, 2026-11-11, sketch A2 tight): Henk's Signal chat (an alert carrying an injection, Henk refusing it), the sandbox's session report, and bible-tui's reader on Genesis 1 (KJV). Every word and number in the artefacts SHALL come from `projectWindows`. The others SHALL be rows of type on stone with no glass: first the remaining hero-card project with its index (03 Homelab), then the rest in `home.ts` order (Finance Bot, kudde, Vaste Grond, pytaiga-mcp, Encrypted Chat TUI); a row shows the title, `what`, status and number (a register entry has none), and links to its page. The homepage number is `dims[homeDim]`, where `homeDim` is an optional index on a `DetailListing` in `home.ts` (default 0); pytaiga-mcp sets `homeDim: 2` so its row shows "50 → 5", and the order of `dims` (which /projects reads) does not change. Wider than 760 px the chapters SHALL stand in two offset columns: Henk then bible-tui on the left, Claude Sandbox on the right starting lower, the rows under it; at 760 px and below one column: Henk, Claude Sandbox, bible-tui, then the rows. The page order of the chapters and rows SHALL be the same at every width (Henk, Claude Sandbox, bible-tui, rows). Each artefact lands once, line by line, when it is well in view; with reduced motion, or without JavaScript, it shows finished. The section SHALL end with a link to /projects.

#### Scenario: The projects, in order
- **GIVEN** the homepage loaded
- **WHEN** the Projects section's chapters and rows are read in page order
- **THEN** their titles are Henk's, Claude Sandbox's and bible-tui's listing titles (chapters), then Homelab's, Finance Bot, kudde, Vaste Grond, pytaiga-mcp and Encrypted Chat TUI (rows); Henk carries 02, Claude Sandbox 04 and Homelab 03; "This site" and ANNA are absent; each links to its page with its line and status

#### Scenario: The number is the project's
- **GIVEN** the homepage loaded
- **WHEN** each chapter's and row's large number is read
- **THEN** it equals that project's `dims[homeDim ?? 0].value` in `home.ts` (Henk "4", Claude Sandbox "3,700", bible-tui "102", Homelab "4", Finance Bot "0.75", kudde "14 ms", Vaste Grond "7", pytaiga-mcp "50 → 5"), and its label equals that dimension's label; Encrypted Chat TUI has none

#### Scenario: /projects keeps its numbers
- **GIVEN** `home.ts` with `homeDim` added
- **WHEN** a unit test reads pytaiga-mcp's `dims`
- **THEN** their order is unchanged ("11", "3", "50 → 5"), so /projects still leads with the first two

#### Scenario: A number changes at its source
- **GIVEN** the row builder in a unit test with a project whose `dims[homeDim]` is changed
- **WHEN** the rows are built
- **THEN** the row shows the new value with no other edit

#### Scenario: Each chapter holds its artefact
- **GIVEN** the homepage loaded with every artefact landed
- **WHEN** each chapter's window is read
- **THEN** it is one frosted window titled from `projectWindows`, Henk's holds the alert and his messages, the sandbox's the report's command, lines and risk, bible-tui's the book, translation, five verses and its keys, all as in `projectWindows`

#### Scenario: Two offset columns on a desktop
- **GIVEN** the homepage at 1440x900 and 1280x720
- **WHEN** the chapters and rows are measured
- **THEN** Henk and bible-tui share the left column (bible-tui under Henk), Claude Sandbox stands in the right column starting at least 120 px lower than Henk, the rows stand under it in the right column, and the stone between two chapters in a column is at most 120 px

#### Scenario: Tight chapters on a phone
- **GIVEN** the homepage at 390x844
- **WHEN** the chapters and rows are measured
- **THEN** they stand in one column in page order, the stone between two chapters is at most 96 px, every box lies within 0..390 px and the page has no sideways scroll

#### Scenario: The artefacts land once
- **GIVEN** the homepage loaded
- **WHEN** a project window is out of view, then scrolled well into view
- **THEN** its lines are hidden until then and all shown after; with reduced motion, or with JavaScript off, every line shows at once

### Requirement: Experience, Writing, About and Contact keep their sources
Experience SHALL list every entry in `resume.ts` `experience` newest first (entries without an `endDate` first, then by `endDate`, then by `startDate`, each descending; a full tie keeps the résumé's order), as years (`startDate`–`endDate`, or `startDate`– and the word for now from config), `role` and the company (`client`), divided by hairline rules, ending with a link to /resume. The order SHALL be computed in code (`byRecency` in `src/lib/experience.ts`), not by reordering `resume.ts`, whose order /resume keeps. Writing SHALL list the first five of `diaryEntries` from `src/lib/frontmatter.ts` (published posts, newest first), each with its `title`, date `label` and one-line `line` (the post's `diary` line, or its description when it has none), ending with a link to /blog. About SHALL show `notes` from `home.ts`, the site photo as a plain image with its alt text from config, and the terminal in a frosted window. Contact SHALL show `site.social.email` set large as a `mailto:` link, then links to /contact, LinkedIn and GitHub from `site.ts`, as type with no glass.

#### Scenario: Experience
- **GIVEN** the homepage loaded
- **WHEN** the Experience rows are read
- **THEN** there is one row per `experience` entry, newest first (every job running to now above every job that ended, end years descending), each showing its `role`, its `client` and the years starting with `startDate`; "Pega DevOps Engineer" (2023 to now) sits above "DevOps Engineer" (2023 to 2024)

#### Scenario: Newest first, in code
- **GIVEN** `byRecency` called in a unit test on entries with and without an `endDate`, and on the real `experience`
- **WHEN** the result is read
- **THEN** current entries come first, then by `endDate`, then by `startDate`, each descending, a full tie keeps the input order, the input is left unchanged, and /resume does not use it

#### Scenario: A new post
- **GIVEN** the Writing list built from `diaryEntries(...).slice(0, 5)` in a unit test, with one more published post dated after all others added to the sources
- **WHEN** the list is built
- **THEN** that post is first, the list has at most five entries, each entry shows its `line`, and a post whose file starts with `_` never appears

#### Scenario: About
- **GIVEN** the homepage loaded
- **WHEN** the About section is read
- **THEN** it contains every `notes` string, one `img` whose `alt` comes from config, and one frosted window holding the terminal

#### Scenario: The terminal still runs
- **GIVEN** the homepage loaded and the terminal's intro finished (waited on its first input line)
- **WHEN** a visitor clicks into the terminal, types `ls` and presses Enter
- **THEN** it lists the project directories as it does today, and `whoami` answers "ezra"

#### Scenario: The terminal window
- **GIVEN** the homepage loaded
- **WHEN** the terminal window is inspected
- **THEN** its computed `backdrop-filter` contains `blur(`, its background alpha is below 0.8, its title bar reads "ezra@hulsman: ~", and none of the drawing-sheet terminal styling (its own head bar) shows

#### Scenario: Contact
- **GIVEN** the homepage loaded
- **WHEN** the Contact section is read
- **THEN** its largest text is `site.social.email` in a link to `mailto:` + that address, and it links to /contact, `site.social.LinkedIn` and `site.social.GitHub`

### Requirement: Copy comes only from config
Every word and number on the homepage SHALL come from config or content files: string values exported by `src/config/*.ts`, project and blog frontmatter, and what `diaryEntries` (`src/lib/frontmatter.ts`), `buildProjects` and `pageFacts` (`src/lib/projects.ts`) derive from them (date labels, statuses). The check is a covering check: for every text node under `main` and the footer, and every `alt`, `title` and `aria-label` value there, every corpus value of three letters or more that occurs in the text as whole words (at word boundaries) is removed, longest first, and no letters SHALL remain (so markup may join config values with punctuation, as in the footer line or `annaLead.text` followed by a full stop); the terminal's own output (`.term-body`) is excluded, because its text is checked by the existing terminal test in `tests/single-source.test.ts`. Words that markup used to hold get config homes: the terminal title "ezra@hulsman: ~", the section headings, link labels and the photo's alt in `homeSections`; the `h1` from `site.name`; the message names from `annaLead.title` and `annaDemo.who`. The existing single-source tests for project facts SHALL keep passing.

#### Scenario: The rendered page is all config
- **GIVEN** the homepage loaded at 1440x900 with ANNA's conversation at `done`
- **WHEN** every text node and every `alt`, `title` and `aria-label` under `main` and the footer, outside `.term-body`, is checked against the corpus
- **THEN** after removing every corpus value it contains, longest first, no letters remain in any of them

#### Scenario: The check catches a typed-in word
- **GIVEN** the checker function in a unit test and four fixtures: `<h2>Projects</h2>` where "Projects" is not in the corpus; a link "See all" rendered inside a list of rows; the footer line "Made in Utrecht by Ezra Hulsman." with "Made in Utrecht by" and "Ezra Hulsman" in the corpus; and `annaLead.text` followed by "."; and a typed "Blogs about" with "Blog" in the corpus
- **WHEN** the checker runs over each fixture
- **THEN** it reports "Projects", "See all" and "Blogs about" (a corpus value inside a longer word is not removed), and passes the footer line and the lead

#### Scenario: Headings and labels live in config
- **GIVEN** `homeSections` in `src/config/home.ts`
- **WHEN** a unit test reads it
- **THEN** it holds the headings "Projects", "Experience", "Writing", "About", "Contact", the link labels, the word for now, the terminal title "ezra@hulsman: ~" and the photo's alt text

### Requirement: The whole page is still on request
With `prefers-reduced-motion: reduce`, nothing on the homepage SHALL move on its own: the lights hold their still frame, ANNA's conversation shows finished, the terminal prints its intro at once with a steady caret, and no CSS transition or animation runs. Switching reduced motion on after load SHALL have the same effect at once.

#### Scenario: Reduced motion from the start
- **GIVEN** the homepage loaded with `prefers-reduced-motion: reduce` and `__glassReady`
- **WHEN** the page is screenshotted at the hero, at ANNA's window and at the terminal, and again after `requestAnimationFrame` has run 30 more times at each
- **THEN** each pair of screenshots is identical, ANNA's window shows every beat, and the terminal shows its whole intro and an input line

#### Scenario: Reduced motion switched on after load
- **GIVEN** the homepage loaded without reduced motion, `?guard=off`, with the terminal in view and its intro still typing
- **WHEN** reduced motion is switched on (`page.emulateMedia({ reducedMotion: 'reduce' })`)
- **THEN** within the next animation frames the cards hold the still frame, the terminal shows its whole intro and an input line, its caret does not blink, and two screenshots 30 frames apart are identical

#### Scenario: No running animations
- **GIVEN** the homepage loaded with reduced motion
- **WHEN** `document.getAnimations()` is read after load
- **THEN** no animation is running

### Requirement: Phone width with no sideways scroll
At 390x844 the homepage SHALL never scroll sideways; content that is wider (the hero card row) scrolls in its own container.

#### Scenario: The whole page
- **GIVEN** the homepage loaded at 390x844
- **WHEN** it is scrolled from top to bottom in steps of half the viewport height, and again after ANNA's conversation and the terminal's intro have finished
- **THEN** at every step `document.documentElement.scrollWidth` is at most `innerWidth`, and every section's box lies within 0..390 px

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

### Requirement: Phones reach every page from the bar
At 860 px wide and below, the bar SHALL fold the four page links into a menu button (the existing menu behaviour, restyled in stone, without the theme button); "Get in touch" and the "EH." mark stay visible. Opening the menu SHALL show the four links next in keyboard order.

#### Scenario: Every page from every page
- **GIVEN** each of `/`, `/projects`, `/projects/Henk`, `/blog`, `/blog/bible-tui`, `/resume`, `/contact` loaded at 390x844
- **WHEN** the menu button is pressed and each of Projects, Blog, Résumé and Contact is followed in turn
- **THEN** each lands on `/projects`, `/blog`, `/resume` and `/contact` respectively, and the page has no sideways scroll with the menu open

#### Scenario: Keyboard order
- **GIVEN** `/projects` loaded at 390x844
- **WHEN** the menu button is focused and activated with Enter, then Tab is pressed
- **THEN** focus moves to the first of the four links

### Requirement: The drawing-sheet homepage retires
The homepage SHALL NOT play an arrival animation (the layout's head block that sets `html.intro`, the `html.intro` CSS, `intro.js` and the terminal's wait for `ovz:arrived` all go) and SHALL NOT render the title block, the revision letters, the stamp, the drawings, the ANNA 3D scene or ANNA's section with its levels. The retired homepage code (`intro.js`, the homepage `main.js`, `YouSheet`, `AnnaSection`, `DetailsSheet`, `RegisterSheet`, `RevisionsSheet`, `NotesSheet`, `ContactSheet`) SHALL be deleted. `AnnaPlate`, `plate.js`, `scene.js` and `depth.js`, kept by this requirement for /projects until the inner pages changed, SHALL now be deleted too (`stone-inner-pages`: /projects shows ANNA's window and her levels as rows instead).

#### Scenario: Arrival
- **GIVEN** a new browser session
- **WHEN** the homepage loads
- **THEN** the hero is fully visible in the first painted frame, the document never gets an `intro` class, and the body is not clipped to one screen

#### Scenario: Retired files are gone
- **GIVEN** the repository
- **WHEN** a unit test checks the retired files
- **THEN** none of them exists, and neither do `AnnaPlate.astro`, `plate.js`, `scene.js` or `depth.js`

### Requirement: The lab and the rejected stagings are gone
After the homepage carries the hero, ANNA's window and the terminal window, `/hero-lab` SHALL be removed with everything only it used: the H2 variant, the lab bar, the name glare, the turn, journey and stack stagings and the words staging (`glare.js`, `anna.js`, `anna-model.js`, `anna-scene.js`, `anna-turn.js`, `anna-journey.js`, `words.js`, `words-model.js`, `hero.js` once `panes.js` replaces it), the lab-only exports of `glass.ts` (`h2Card`, `annaExploded`, `AnnaPane`, `AnnaVariant`, the `before` look), and their tests. This SHALL be the last change of the build.

#### Scenario: No lab page
- **GIVEN** the site built with `npm run build`
- **WHEN** `/hero-lab` is requested from the running site
- **THEN** the response is 404 and `dist/` has no `hero-lab` page

#### Scenario: No staging code
- **GIVEN** the repository
- **WHEN** a unit test checks `src/scripts/glass/` and `src/config/glass.ts`
- **THEN** none of the staging files exists, `glass.ts` exports none of `h2Card`, `annaExploded` or the `before` look, and no file under `src/` contains `anna-turn`, `anna-journey`, `anna-x`, `data-glare` or `?lab=`

#### Scenario: No contact strip
- **GIVEN** the homepage loaded
- **WHEN** the Contact section is inspected
- **THEN** it holds no `canvas`, no `[data-glass]` and no element with a `backdrop-filter`

### Requirement: The current page is set in weight, and a link glows under the pointer
In the bar, the link of the page you are on SHALL be set in the name's heavy weight (`font-weight` 700 or more) with no underline, keeping `aria-current="page"`; the other links stay in their regular weight (500 or less). Hovering any of the four page links SHALL light a small soft glow behind the word (a radial gradient that fades to nothing, no hard edge), which is gone when the pointer leaves. Each link's glow SHALL be its own page's light from `pageLights` in `src/config/glass.ts`, the hero's four lights in card order (Ezra, 2026-11-10): Projects the flame, Blog the tide, Résumé the sunset, Contact the moss. The glow is for a desktop only: at 860 px and below it is not drawn, as now. On the homepage no link is current. (Ezra, 2026-11-11, sketch B3 b with c on hover; B3 a, the travelling full stop, is parked.)

#### Scenario: The current page in weight
- **GIVEN** `/projects`, `/blog`, `/resume` and `/contact` loaded at 1440x900
- **WHEN** the bar's four links are read
- **THEN** exactly one has `aria-current="page"`, the one for that page; its computed weight is at least 700 and it has no underline; the others weigh 500 or less

#### Scenario: A glow under the pointer
- **GIVEN** `/projects` loaded at 1440x900
- **WHEN** the mouse rests on the "Blog" link, then moves away
- **THEN** while it rests there the link's `::before` shows a radial-gradient glow (opacity above 0.5) and no other link's does; after it moves away the glow is gone (opacity 0)

#### Scenario: Each link its own light
- **GIVEN** `/resume` loaded at 1440x900
- **WHEN** the mouse rests on Projects, Blog, Résumé and Contact in turn and each link's `::before` background is read
- **THEN** each holds its own page's near colour from `pageLights` (Projects the flame, Blog the tide, Résumé the sunset, Contact the moss), and no two links share a colour

#### Scenario: Not on a phone
- **GIVEN** `/blog` loaded at 860x900 and at 390x844 with the menu open
- **WHEN** a link's `::before` is read
- **THEN** its computed `display` is `none`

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

### Requirement: A homepage project opens into its page
Between the homepage and a project page, in a browser with cross-document view transitions, the words the pressed title shares with the page's title SHALL travel from the one to the other. A hero card's glass, or a project chapter's window, SHALL travel to the page's window where both are in view, each also when the other is scrolled away; with neither in view the two pages SHALL melt into each other. The glass and the window SHALL be one shape on the way: both pictures fill the same box at every moment, and the card's readout, index and arrow fade on their own. Going back to the homepage SHALL run the same move the other way. Coming from a project page the hero's cards SHALL be shown at once, without their arrival, and on a phone the row SHALL be at that project's card. Afterwards both pages SHALL be as they were. With reduced motion, on a direct visit, and on any other link, there SHALL be no such transition.

#### Scenario: There and back
- **GIVEN** the homepage loaded at 1440x900 or 390x900
- **WHEN** Henk's hero card is pressed, and then the browser's Back
- **THEN** the word "Henk" and the card's glass travel both ways, and no transition name or split word is left on either page

#### Scenario: The pressed link
- **GIVEN** a project whose hero card and chapter are both on screen
- **WHEN** the chapter's title is pressed
- **THEN** the chapter's window travels, not the hero card

#### Scenario: A fresh load home
- **GIVEN** a project page opened directly
- **WHEN** the bar's home link is pressed
- **THEN** all four cards are shown from the first frame, and on a phone the row is at that project's card

#### Scenario: The title scrolled away
- **GIVEN** a project page scrolled 400 px, its title gone and its window still in view
- **WHEN** Back is pressed
- **THEN** the window travels to its card

#### Scenario: One shape
- **GIVEN** Homelab's or Claude Sandbox's hero card, tall, and its window, wide
- **WHEN** the move is held at 0, 180, 360 and 540 ms
- **THEN** both pictures have the width and height of the box that carries them

#### Scenario: Left alone
- **GIVEN** a direct visit, a link to the blog or /projects, or a visitor with reduced motion
- **WHEN** the page opens
- **THEN** no part travels

