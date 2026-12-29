## ADDED Requirements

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
