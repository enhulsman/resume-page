## ADDED Requirements

### Requirement: A renamed project's old address forwards
herdr-android is called kudde since its 1.0. Its page SHALL be `/projects/Kudde`, and `/projects/HerdrAndroid`, with and without a trailing slash, SHALL answer with a permanent redirect (301) to it, given by `src/worker.ts`. The post `/blog/herdr-android` SHALL keep its address, title and text, open with one note naming kudde, and name `/projects/Kudde` as its project.

#### Scenario: The old address
- **GIVEN** the worker in a unit test
- **WHEN** `/projects/HerdrAndroid` and `/projects/HerdrAndroid/` are requested
- **THEN** both answer 301 with `Location` `/projects/Kudde` on the same host, and `/blog/herdr-android` is not redirected

### Requirement: Vaste Grond's page tells its story without private details
`/projects/VasteGrond` SHALL hold its title, hook, status, link and three numbers, and its story under "What I Built", "Key Decisions" and "Outcome", ending with a link to the post `/blog/vaste-grond`. It SHALL have no window and no code link, and SHALL name no prices, plans or testers. The post `/blog/vaste-grond` SHALL name `/projects/VasteGrond` as its project.

#### Scenario: The page
- **GIVEN** `VasteGrond.mdx` in a unit test
- **WHEN** it is read
- **THEN** its status is "In alpha since Dec 2026", its preview `https://vastegrond.app`, it has no `github`, its `stats` are 7, 365 and 0, its headings are "What I Built", "Key Decisions" and "Outcome", it links `/blog/vaste-grond`, and it names no price, plan, tester or code link

#### Scenario: The post in the lists
- **GIVEN** the built routes and the posts in a unit test
- **WHEN** `innerGlass` and "Other writing" for `/blog/spec-factory` are read
- **THEN** `/blog/vaste-grond` has an entry without a window, and it is the newest of the three other posts

## MODIFIED Requirements

### Requirement: The numbers are the page's own
A project page's numbers SHALL be its `stats` frontmatter (moved verbatim from the `StatStrip` that Henk.mdx and BibleTui.mdx carried in their text), or else its listing's first three `dims` in `home.ts`, or none (ANNA, Encrypted Chat TUI, This site). They SHALL be set as the homepage's figures (a large tabular number with its label), never as dimension lines with ticks. `StatStrip` SHALL no longer appear in any MDX body.

#### Scenario: Henk's numbers
- **GIVEN** `/projects/Henk` loaded
- **WHEN** the numbers are read
- **THEN** they are, as value and label pairs in this order: ("5,573", "tests, SDK mocked out"), ("1", "owner; everyone else is dropped"), ("4", "egress ports, zero inbound"), ("exactly once", "event replay across restarts"); and no prose `dl.dims` remains

#### Scenario: Numbers from the listing
- **GIVEN** `/projects/HomelabInfrastructure` loaded
- **WHEN** the numbers are read
- **THEN** they are "4" machines, one mesh; "7" scrape targets; "19" alert rules, in Grafana

#### Scenario: No ticks, no numbers where there are none
- **GIVEN** every project page loaded
- **WHEN** each number's `::before` and `::after` are inspected, and `/projects/AnnaAssistant`, `/projects/EncryptedChatTUI` and `/projects/ResumePage` are read
- **THEN** no number has a pseudo-element with content (no dimension ticks), the three pages show no numbers list, and no file under `src/pages/` contains `<StatStrip`

### Requirement: Each project page holds its own window
Each project page SHALL show the window `innerGlass` names for its route, at the top of the article's right column (Ezra, 2026-11-10, "glass holds something real"): Henk the Signal chat (`projectWindows.henk`), Claude Sandbox the session report (`projectWindows.sandbox`), bible-tui the reader (`projectWindows.bible`), Homelab the `homelab-health` terminal (`projectWindows.homelab`), Finance Bot the Discord `/upload` reply (`projectWindows.finance`), kudde the app's agent list on a phone (`projectWindows.herdr`), pytaiga-mcp its Overzicht drawing in a frosted pane, ANNA her Teams window. Encrypted Chat TUI, Vaste Grond and This site SHALL have no window. Each window SHALL be a `GlassWindow` (frosted, with its glow beneath and the frost's grain), and its lines SHALL land once, when it is half in view, through `artefacts.js` (`?speed=` applies); with reduced motion, or without JavaScript, they show finished.

#### Scenario: The window per page
- **GIVEN** each project page loaded at 1440x900
- **WHEN** the article's right column is read
- **THEN** Henk's holds one frosted window titled `projectWindows.henk.title`, Claude Sandbox's `projectWindows.sandbox.title`, bible-tui's `projectWindows.bible.title`, Homelab's "ezra@workstation: ~", Finance Bot's "Discord · #finance", kudde's "Agents", pytaiga-mcp's a frosted pane holding a `.dwg` drawing, ANNA's `annaCalls.window`; Encrypted Chat TUI's, Vaste Grond's and This site's hold no `[data-glass]`

#### Scenario: The lines land once
- **GIVEN** `/projects/FinanceBot` loaded at 390x844 with the window out of view
- **WHEN** the window's lines are read, then the window is scrolled half into view and the test waits until every line is shown
- **THEN** before, the lines are hidden; after, every line is shown, and scrolling away and back hides none of them

#### Scenario: Still and without JavaScript
- **GIVEN** `/projects/HomelabInfrastructure` loaded with reduced motion, and again with JavaScript off
- **WHEN** the window is read on arrival
- **THEN** every line shows at once

#### Scenario: Henk's chat, as on the homepage
- **GIVEN** `/projects/Henk` loaded with `?speed=10` and the window landed
- **WHEN** its text is read
- **THEN** it holds `projectWindows.henk`'s alert and messages verbatim, the same text as the homepage's Henk window

### Requirement: This site's page speaks stone
`ResumePage.mdx` SHALL carry these approved texts verbatim (Ezra, 2026-11-10, "use them as written, add the git history line"):

- `hook`: "A static-first portfolio at hulsman.dev, built with Astro: plain stone, glass only where something sits behind it, and a fully interactive terminal on the homepage."
- "The Idea": "Most résumé sites look like résumé sites: a photo, a headline, a grid of skills. I wanted this one to stray from that and still hold everything a résumé should. The page is stone: warm grey, heavy type, nothing decorative. Glass only appears where something is really behind it: ANNA's conversation in Teams, Henk's chat in Signal, the homelab's own health check. Each project shows its own output instead of a screenshot, with a few soft lights far behind the glass. It started as a set of technical drawings; that version lives on in the git history."
- "Built Like It Matters" opens with: "A site like this only works if it's exact, so it's tested like something in production. Hundreds of browser tests check what a visitor would notice: that nothing scrolls sideways on a phone, that every window stays readable at every width, that the motion stops when your system asks for less of it."

"Stack Choices", "The Terminal" and "Three Things You Might Have Missed", the `description` and the `tech` list SHALL be rewritten at build with measured numbers and SHALL ship only in the wording Ezra approves. Apart from the git-history line of "The Idea", the page SHALL hold no drawing-sheet wording, and SHALL still leave Claude out.

#### Scenario: The approved texts
- **GIVEN** `/projects/ResumePage` loaded
- **WHEN** the lead and the prose are read
- **THEN** the lead equals the approved hook, the paragraph under "The Idea" equals the approved text, and the first paragraph under "Built Like It Matters" equals the approved opening

#### Scenario: No drawing sheet left
- **GIVEN** `/projects/ResumePage` loaded, and `ResumePage.mdx`'s frontmatter
- **WHEN** the description, `tech` and the prose without the sentence "It started as a set of technical drawings; that version lives on in the git history." are matched against `/\b(drawn|drawing|drawings|sheet|sheets|title block|revision table|schedule|perspective|Canvas 2D)\b/i`
- **THEN** nothing matches, and the prose does not match `/Claude|prompt/i`

#### Scenario: The claim holds
- **GIVEN** the repository at build, in a unit test
- **WHEN** the `test(` calls written in `tests/*.e2e.mjs` are counted in the source (a call inside a loop counts once)
- **THEN** there are at least two hundred, as "Built Like It Matters" says
