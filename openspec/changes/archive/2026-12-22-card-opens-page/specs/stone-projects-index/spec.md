## ADDED Requirements

### Requirement: A project opens into its page
Between /projects and a project page, in a browser with cross-document view transitions, the words the two titles share SHALL travel from the one title to the other, and the light of the card (for ANNA, her window) SHALL travel to the page's window where both are in view (Ezra, 2026-12-22). Going back SHALL run the same move the other way. Words that change line SHALL not run into each other by more than 6 px on the way. Afterwards both pages SHALL be as they were, with no leftover names or split words. With reduced motion, on a direct visit, and on any other link, there SHALL be no such transition.

#### Scenario: There and back
- **GIVEN** /projects loaded at 1440x900 or 390x900
- **WHEN** Henk's card is pressed, and then the browser's Back
- **THEN** the words "Henk", "homelab" and "agent" travel both ways, each title keeps its own spelling, and no transition name or split word is left on either page

#### Scenario: Every project
- **GIVEN** /projects loaded
- **WHEN** each project card is pressed in turn
- **THEN** every word its title shares with its page's title travels, and at 1440x900 the light travels where the page has a window

#### Scenario: Words stay clear
- **GIVEN** Henk's title, which breaks onto two lines on its page
- **WHEN** its words are measured along the move, both ways, at 1440 and 390 px wide
- **THEN** no two overlap by more than 6 px

#### Scenario: Left alone
- **GIVEN** a direct visit, a link to the blog, or a visitor with reduced motion
- **WHEN** the page opens
- **THEN** no transition runs
