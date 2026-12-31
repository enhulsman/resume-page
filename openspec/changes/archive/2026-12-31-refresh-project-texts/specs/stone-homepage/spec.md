## MODIFIED Requirements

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
