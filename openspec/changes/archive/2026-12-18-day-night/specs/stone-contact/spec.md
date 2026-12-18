## MODIFIED Requirements

### Requirement: The form on glass reads clearly
Every text inside the window (title, labels, typed text, button, status line, success and error) SHALL reach 4.5:1 against the pixels behind it in both looks; the inputs' outlines SHALL reach 3:1 against what is around them in both looks; the labels use the opaque artefact ink `--glass-ink-text` (`#3a3632` by day, its night value by night) and the error the opaque `--glass-ink-red`. A focused input SHALL show a 2 px ink ring.

#### Scenario: Measured
- **GIVEN** /contact at 1440x900 and at 390x844 (one page, resized), Turnstile's script stubbed, the fields filled and, separately, the status line showing the success and the error text, by day and then by night (the look switched in the same page)
- **WHEN** each text's colour is read, all the window's text is made transparent at once, and the pixels behind each box are sampled from one screenshot per state and width; and each input's outline colour is compared with the pixels just outside it
- **THEN** every text reaches 4.5:1 and every outline 3:1 in both looks

#### Scenario: Focus
- **GIVEN** /contact loaded by day, and again by night
- **WHEN** the Name input is focused with Tab
- **THEN** its computed `box-shadow` or `outline` draws a 2 px ring in the ink colour of the look in force

## ADDED Requirements

### Requirement: The verification widget follows the look
Turnstile's widget on /contact SHALL be rendered in the look in force: `theme: 'light'` by day, `theme: 'dark'` by night, read from the root's `data-look` when the widget is rendered. When the look changes while the page is open, the widget SHALL be removed and rendered again in the new theme, unless a message is being sent; the fields' contents SHALL NOT be touched.

#### Scenario: Rendered in the look
- **GIVEN** /contact loaded with Turnstile's script replaced by a stub that records every `render` and `remove` call, once with `localStorage.look` = `night` and once by day
- **WHEN** the stub's calls are read after load
- **THEN** there is one `render` call, with `theme` `dark` by night and `light` by day

#### Scenario: The look changes with the form half filled
- **GIVEN** /contact by day with the stub, "Ada" typed into Name and "hello" into Message
- **WHEN** the look is switched to night
- **THEN** the stub records one `remove` and then a second `render` with `theme` `dark`, and the two fields still hold "Ada" and "hello"
