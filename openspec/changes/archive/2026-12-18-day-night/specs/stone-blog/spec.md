## MODIFIED Requirements

### Requirement: Fenced code sits in a frosted window
Every fenced code block in a post SHALL be shown in a frosted window with three dots and no title, over a glow of the post's project's light (`windowGlows.henk` for a Henk post; `windowGlows.cards` for a post without a project), its text in monospace in the opaque artefact ink (`--glass-ink-text`: `#3a3632` by day, its night value by night), wrapping rather than scrolling the page sideways. Inline code SHALL stay on stone.

#### Scenario: henk-watchdog's log line
- **GIVEN** `/blog/henk-watchdog` loaded at 1440x900
- **WHEN** its fenced code is inspected
- **THEN** each `pre` sits inside a `data-glass="frosted"` window with three dots and an empty title, inside a moment `data-glass-moment="code"`, its glow uses Henk's tide colours, its text equals the MDX block's text, and no inline `code` outside a `pre` has an ancestor with `data-glass`

#### Scenario: Code on a phone
- **GIVEN** `/blog/henk-watchdog` at 390x844
- **WHEN** the code windows are measured
- **THEN** each lies within 0..390 px and the page has no sideways scroll

#### Scenario: Code by night
- **GIVEN** `/blog/henk-watchdog` loaded at 1440x900 and at 390x844 by night
- **WHEN** each code window's `pre` and its text spans have their colour read, the text is made transparent and the pixels behind it are sampled
- **THEN** every span's colour is the night `--glass-ink-text` (the highlighter's own colours never show), its contrast is at least 4.5:1, and inline `code` on stone has the night ink's colour
