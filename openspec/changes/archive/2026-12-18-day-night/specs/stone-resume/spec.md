## MODIFIED Requirements

### Requirement: It still prints on white
Printed, /resume SHALL be black type on white: no bar, footer, skip link, actions or page light, and no colour ground. This SHALL hold whatever look is in force or stored: print always uses the day tokens (`day-night`, "Print is always day").

#### Scenario: Print
- **GIVEN** /resume emulated for print (`page.emulateMedia({ media: 'print' })`)
- **WHEN** the page is read
- **THEN** the body's background is white, the bar, footer, actions and `[data-page-light]` have `display: none`, and every role and every certification is present

#### Scenario: Print by night
- **GIVEN** /resume loaded with `localStorage.look` = `night` on a dark device, emulated for print (`page.emulateMedia({ media: 'print' })`)
- **WHEN** the page is read
- **THEN** the body's background is white, the `h1`, every role's heading and every paragraph have the colour `rgb(0, 0, 0)`, the bar, footer (with its toggle), actions and `[data-page-light]` have `display: none`, and every role and every certification is present
