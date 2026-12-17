# Design brief for hulsman.dev

The portfolio, writing and résumé share one design of stone, ink and glass. Day uses pale warm stone (`#EEEAE3`) with dark ink (`#111110`). Night is look A, “Lamps.” The stone turns warm near-black (`#1D1B19`), the ink turns pale (`#EEEAE3`), and the lights read as lamps behind dark glass. The type and page composition carry across both looks.

## Material and type

- **Light.** Ribbed glass holds the project lights. Frosted glass holds conversations, the terminal and project artefacts. Each light has its own night settings. The frosted windows use deeper glows and quieter grain by night so the text stays legible. On the Projects index, the phone bands sit lower by night, below the text.
- **Edges.** The bar and footer use 1 px rules. Glass has soft rims and shadows. Keyboard focus on the footer switch uses a 2 px outline in the current stone ink.
- **Text.** Archivo carries the name, headings and reading text. The display cut uses tight tracking and extra word spacing. The terminal and diagram labels use B612 Mono, and article code starts with the system monospace stack. The page column caps at 1760 px including gutters, which scale from 16 to 32 px.
- **Motion.** The four homepage lights share a 10 s loop and cast their colours onto the name. The night name starts at stone-grey `#C9C2B6`. Its light comes from below and holds still with reduced motion. Without JavaScript or WebGL, the night name is flat stone-grey.

## Where values live

`src/styles/stone.css` is the source for the shared look values. It holds the day `:root` palette, the screen-only `:root[data-look="night"]` palette and an identical night copy for `prefers-color-scheme: dark` when `data-look` is absent. It also holds the shared type scale, gutter and column cap. `design-tokens.json` records those values under schema version 2.

`src/styles/overzicht.css` maps the bar, phone menu, footer and terminal onto the stone palette and supplies its own layout and print rules. `src/styles/day-night.css` owns the switch layout, rest shapes and inks. `src/config/glass.ts` holds the pane grounds, washes, light settings, fallback gradients, project hue inks and window glows for both looks. `src/config/looks.ts` mirrors the two stone grounds for the renderer and browser chrome.

## The footer switch

Every page has the full-size 295 × 152 px pixel toggle in the footer. Above 760 px it sits at the right of the footer line with both bottoms level. At 760 px and below it sits on the left gutter with the line underneath. The design is by [@kaolti](https://www.threads.com/@kaolti/post/Dfc8MwfgnRD) and was rebuilt from scratch.

The first visit follows the device. A synchronous script applies the look before first paint. The switch saves an explicit choice in `localStorage.look` for later visits and other tabs. The knob is a button with the accessible name “Dark mode.” Enter and Space work before the drawing code arrives. Without JavaScript, the device selects the look through CSS and the switch is hidden. Print uses the day palette and hides the footer.

The toggle is never seen plain. Until its drawing code has mounted and drawn a first frame it is invisible, with its space in the footer kept, and then fades in whole over 200 ms (at once under reduced motion). The code is fetched at idle after the page has loaded and mounts when the footer comes within one viewport height. A plain still, drawn by the stylesheet and an inline SVG, is shown only as the fallback: when the code fails, or has not mounted 1.5 s after the footer came near. Code that arrives after that takes over from the still with a 120 ms crossfade. The stage is transparent. The knob casts its near glow over the site's stone, at full strength within 60 px of the track and fading to zero at 116 px. Near the footer the toggle uses at most one WebGL context, and lets it go again when the footer is far away. A CPU renderer draws the resting switch when WebGL is unavailable.

## Rules that bind

- Text must reach 4.5:1 against the pixels behind it in both looks, including on lit glass. Focus rings, input outlines and other lines that carry meaning must reach 3:1. Night glass uses dimmer grain and deeper window glows to meet those floors.
- The night name is never white. No pixel may have all three RGB channels at or above 238. The lit name must also meet the 4.5:1 text floor. At equal lamp light, the night spill is at least 1.25 times as strong as by day, capped at full strength.
- The page fades with the knob: with the knob 40% of its way along the track, the page is 40% turned, in a click, a key press, a drag or a release, and back again when the knob goes back. The whole page is blended as one picture (ground, text, frosted windows, glows and ribbed panes together), linear in the knob's place. The toggle is in neither picture: it draws itself live above the blend and takes a press throughout, so a second click or a grab mid-flight works. There is no timed fade and no slow-device guard on the fade.
- With reduced motion or without WebGL the switch flips directly to its next rest frame and the page changes look in one step. Reduced motion also keeps the night name's light still. A browser without same-document view transitions has no fade either: the page changes in one step when the toggle's colour passes its midpoint (76 ms into a click).

## Evidence manifest

The candidate notes in `design/candidates/DIRECTIONS.md` describe these design references.

- `01-night-first-screens.png` compares the first screens of the three night candidates.
- `02-night-a-pages.png` shows Lamps across the homepage, project detail, Projects, About, a post and the résumé.
- `03-night-phones.png` compares the night candidates at phone widths.
- `04-placement-desktop.png` compares toggle placements on desktop by day and in Lamps.
- `05-placement-phone.png` compares toggle placements on a phone by day and in Lamps.
- `07-footer-phone.png` shows the phone footer layouts, including the chosen layout 1 with the toggle on the left gutter and the line below.
- Look B (“Lit windows”), excluded by the owner.
- Look C (“Far lights”), excluded by the owner.
