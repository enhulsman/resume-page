## MODIFIED Requirements

### Requirement: Every text on inner-page glass reads at 4.5:1
Every text inside a frosted window on an inner page (titles, artefact lines, the Homelab and Finance Bot lines, ANNA's conversation, code, the form, the drawing panes' labels, and the open diagram dialog's "Close" and labels) SHALL have at least 4.5:1 contrast against the pixels behind it in both looks, using only the opaque inks `--glass-ink-quiet`, `--glass-ink-red`, `--glass-ink-2` (`#4a453f` by day), `--glass-ink-text` (`#3a3632` by day) or the ink, each with the night value `glass-material` gives it, never an alpha-blended colour.

#### Scenario: Measured on every window
- **GIVEN** each inner route with a frosted window at 1440x900 and at 390x844, every window finished (reduced motion, ANNA at `done`), and at 390x844 the diagram dialog opened through "View larger" where the page has one; by day and then by night (the look switched in the same page)
- **WHEN** each text element inside each window (HTML text and SVG `text`) has its colour read, then all of the window's text is made transparent at once, one screenshot of the window is taken, and the pixels behind each element's box are sampled from it
- **THEN** the lowest contrast of every element is at least 4.5:1 in both looks

#### Scenario: Opaque inks only
- **GIVEN** the stylesheets and `<style>` blocks of the inner pages in a unit test
- **WHEN** every colour set on a text selector inside a glass object is read
- **THEN** none has an alpha below 1
