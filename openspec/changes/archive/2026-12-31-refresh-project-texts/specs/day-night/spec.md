## ADDED Requirements

### Requirement: The terminal's theme command is a second switch
In the homepage's terminal, `theme` SHALL say which look is on and name the command for the other one; `theme dark` and `theme light` SHALL turn the page through `setChoice` (stored) and `setLook` with source `terminal`, so the footer's switch, its toggle (at rest) and other open tabs follow. Any other argument SHALL answer as plain `theme` and change and store nothing.

#### Scenario: Asking
- **GIVEN** the homepage by day with empty storage and the terminal ready
- **WHEN** `theme` and `theme toggle` are run
- **THEN** both answer "The site is in light mode. Try: theme dark", and nothing is stored

#### Scenario: Switching
- **GIVEN** the homepage by day and `/blog` open in a second tab
- **WHEN** `theme dark` and then `theme light` are run
- **THEN** they answer "Dark mode it is." and "Light mode it is."; after each, `data-look`, `localStorage.look` and the switch's `aria-checked` show that look in both tabs

#### Scenario: The toggle already drawn
- **GIVEN** the homepage by day with the footer's toggle ready
- **WHEN** `theme dark` is run
- **THEN** the toggle stands at rest in night

## MODIFIED Requirements

### Requirement: A flip is remembered
When the visitor flips the toggle, or asks the homepage's terminal for `theme dark` or `theme light`, the look it lands on SHALL be stored as `localStorage.look`, value `day` or `night`, and SHALL be in force on every page of the site and on every later visit until the visitor flips again. Every flip stores, also one that lands on the look the device asks for. A drag that is let go before the middle and falls back is not a flip and stores nothing. Nothing else writes the key: following the device, another tab's change and loading a page never store. Any other stored value, a missing key, or storage that throws (private modes) SHALL count as no choice, and the page SHALL still work. The old site's leftover key `localStorage.theme` SHALL be ignored and left untouched.

#### Scenario: The stored value after a flip
- **GIVEN** `/` loaded at 1440x900 on a light device with empty storage, scrolled to the footer, the toggle ready (`window.__toggle.ready`)
- **WHEN** the switch is clicked once and the toggle has come to rest, then `/projects/Henk` is opened in the same browser context, then the context's device setting is changed to light and `/resume` is opened
- **THEN** after the click `localStorage.look` is `night` and `data-look` is `night`; `/projects/Henk` and `/resume` load with `data-look` `night` and a body background of `rgb(29, 27, 25)`

#### Scenario: Flipping back stores day
- **GIVEN** a dark device, `/contact` loaded with empty storage (so night is in force)
- **WHEN** the switch is flipped to day and then to night again
- **THEN** `localStorage.look` is `day` after the first flip and `night` after the second

#### Scenario: Storage that throws
- **GIVEN** `/` loaded with `localStorage.getItem` and `setItem` replaced by functions that throw, on a dark device
- **WHEN** the page loads and the switch is flipped
- **THEN** no error reaches the console, the page loads as night, and the flip turns this page to day

#### Scenario: The old site's key is ignored
- **GIVEN** `/` loaded on a light device with `localStorage.theme` = `dark` and no `look`
- **WHEN** the page has loaded
- **THEN** `data-look` is `day`, and `localStorage.theme` is still `dark`

### Requirement: Other open tabs follow
When the stored choice changes in another tab of the site (a `storage` event for the key `look`, or for the whole store being cleared), every open page SHALL take the look the rule now gives, without storing anything itself and without playing the toggle: its toggle SHALL stand at rest in the new look. A page brought back by the browser's back or forward button from its kept copy (`pageshow` with `persisted`) SHALL apply the rule again when it is shown, the same way. Every change of look SHALL say where it came from (`lookchange`'s `detail.source`: `switch`, `terminal`, `device`, `storage`, `restore` or `test`), so the toggle goes to rest for every source but its own.

#### Scenario: Two tabs
- **GIVEN** `/` and `/blog` open in two pages of one browser context, light device, empty storage
- **WHEN** the switch is flipped to night on `/`
- **THEN** `/blog`'s `data-look` becomes `night` and its switch reads `aria-checked="true"`, without a reload

#### Scenario: The choice removed elsewhere
- **GIVEN** `/` and `/blog` open in one context on a light device with `look` = `night`
- **WHEN** `localStorage.removeItem('look')` runs in `/`
- **THEN** `/blog`'s `data-look` becomes `day`

#### Scenario: Back to a kept page
- **GIVEN** `/blog` loaded by day on a light device, a listener recording every `lookchange`
- **WHEN** `localStorage.look` is set to `night` directly (no `storage` event reaches the page that wrote it) and a `pageshow` event with `persisted: true` is dispatched on the window
- **THEN** `data-look` becomes `night`, the switch reads `aria-checked="true"`, the recorded event's `detail.source` is `restore`, and nothing new is stored

#### Scenario: A change from outside ends a drag
- **GIVEN** `/` by day at 1440x900, the toggle ready with its clock driven by hand, the knob pressed and dragged a third of the way
- **WHEN** the device setting changes to dark while the knob is held (nothing stored)
- **THEN** the toggle reports rest in night (`__toggle.state().mode` is `rest`), `data-look` is `night`, and releasing the pointer changes nothing and stores nothing
