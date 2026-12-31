## MODIFIED Requirements

### Requirement: Inner-page glass is listed per route
Every glass moment on an inner page SHALL be listed in `innerGlass` in `src/config/glass.ts`, which maps each inner route to its moment ids top to bottom: `/projects` `anna`, `project-cards`; `/projects/AnnaAssistant` `anna`; `/projects/Henk` `henk`, `diagram`; `/projects/ClaudeSandbox` `sandbox`, `diagram`; `/projects/BibleTui` `bible`; `/projects/HomelabInfrastructure` `homelab`; `/projects/FinanceBot` `finance`; `/projects/Kudde` `herdr`; `/projects/PytaigaMcp` `pytaiga`, `diagram`; `/blog/henk-watchdog` `henk`, `code`; `/blog/henk-exactly-once` `post-drawing`, `diagram`; `/blog/bible-tui` `bible`; `/contact` `compose`; and no moment for `/projects/EncryptedChatTUI`, `/projects/VasteGrond`, `/projects/ResumePage`, `/blog`, `/blog/herdr-android`, `/blog/spec-factory`, `/blog/successor-scoreboard` and `/resume`. Every built inner route SHALL have an entry. Each moment's root carries `data-glass-moment`; every glass object `data-glass="ribbed"` or `"frosted"`; every `canvas` and every element with a `backdrop-filter` inside `main` sits inside a moment; every frosted window has a `[data-glow]` beneath it, except the diagram dialog's panel, whose "behind" is the blurred page (`stone-article-layout`). The page lights, the hover lights and the bar's glow are not glass.

#### Scenario: Every route has an entry
- **GIVEN** `innerGlass` in a unit test, and the routes the build produces from `src/pages/projects/*.mdx`, the published `src/pages/blog/*.mdx`, /projects, /blog, /resume and /contact
- **WHEN** they are compared
- **THEN** every route has an entry and every entry is a built route

#### Scenario: The pages match the list
- **GIVEN** each inner route loaded at 1440x900
- **WHEN** its `data-glass-moment` values are read in document order
- **THEN** they equal its `innerGlass` entry, and every `canvas` and every element with a computed `backdrop-filter` other than `none` inside `main` has an ancestor (or itself) with `data-glass-moment`

#### Scenario: The kinds
- **GIVEN** each inner route loaded
- **WHEN** the glass objects in each moment are read
- **THEN** `project-cards` holds only `data-glass="ribbed"` panes (`aria-hidden`), and every other moment holds exactly one `data-glass="frosted"` window
