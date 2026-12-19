# Night look and toggle placement: candidates, 16 Dec 2026

Pictures only. Nothing in `src/` changed: `shoot.mjs` loads the running site, `night.mjs` rewrites
the served HTML and `night.css` restyles it. The toggle in the placement pictures is a still of the
finished [02] toggle, cut out of its own page (`toggle-sprite.mjs`, `sprite-*.png`).

The day look stays as it is. All three night looks keep the concept (stone, ink and glass), the
layout, Archivo and every project's own light.

## Night looks

Pictures: `01-night-first-screens.png` (all three), `02-night-{a,b,c}-pages.png` (home, ANNA,
Projects, About, a post, the resume), `03-night-phones.png`.

### Direction A: Lamps

**Picture:** `02-night-a-pages.png`
**Concept:** By night the stone is dark and the lights behind the glass are the only lamps on the page.
**Mood:** Basalt after sunset; four lit lanterns in a row; warm, close, a little theatrical.
**Hero thesis:** The four cards glow as emitters on dark ribbed glass, and their light reaches the name above them.
**Signature element:** The name is stone-grey, not white, and is lit from below by the four lamps (the site's existing tint on the name, stronger by night). Check: with the lights off (no WebGL), the name is one flat grey.
**Boldness budget:** Everything else is quiet: hairlines, type and windows take one warm pale ink; no other glow on the stone.
**Palette:** ground #1D1B19, ink #EEEAE3 (the day's stone), second ink #C7C1B7, hairline #3A3631, quiet text #A69E93, mark red #E4573C; dark glass 46 42 38 at 46 %.
**Type:** unchanged.
**Layout concept:** unchanged.
**Motion:** unchanged (the cards' arrival; the lights reach the name).
**Borrowing:** from the [02] toggle: one light, traced (the lamp is the source, the name and the stone under the cards answer it). Replace nothing of the toggle. Keep glass edges soft.
**Deliberately avoids:** pure black and pure white; a glow on anything that is not behind glass.

### Direction B: Lit windows

**Picture:** `02-night-b-pages.png`
**Concept:** Dusk outside, lights on inside: the ground darkens, the glass keeps its daylight body.
**Mood:** A street at blue hour, seen from the pavement; bright panes in a slate wall.
**Hero thesis:** Four pale, bright panes on a dusk-blue ground, exactly as by day.
**Signature element:** Everything on glass stays in the day's inks; only the stone changes. Check: a glass pane's pixels are the same by day and by night.
**Boldness budget:** The ground and type are plain; the panes carry all the brightness.
**Palette:** ground #25292F, ink #ECE8E1, second ink #C3C6CA, hairline #3D444E, quiet text #A3A9B0; glass as by day, windows more opaque (84 %).
**Type / Layout / Motion:** unchanged.
**Borrowing:** none from the toggle.
**Deliberately avoids:** re-inking anything on glass. Cheapest to build. Cost: the brightest night look; four pale cards on a dark page glare in a dark room.

### Direction C: Far lights

**Picture:** `02-night-c-pages.png`
**Concept:** The site takes the toggle's own night: neutral near-black, and the lights sit far behind the glass.
**Mood:** A dark room with the lights of a city behind ribbed glass; cool, calm, low.
**Hero thesis:** White type is the brightest thing; the four lights are soft and low behind dark glass.
**Signature element:** The toggle sits flush: its night ground (#141416) is the page's. Check: no visible edge round the toggle at night.
**Boldness budget:** No light leaves the glass; nothing tints the name.
**Palette:** ground #141416, ink #ECECEE, second ink #BDBDC4, hairline #2B2B31, quiet text #9A9AA3; dark glass 30 30 35 at 55 %.
**Type / Layout / Motion:** unchanged.
**Borrowing:** the toggle's night page colour.
**Deliberately avoids:** warmth. Cost: the day look is warm stone, so day and night feel like two different sites; close to the common near-black dark mode.

## Toggle placement

Pictures: `04-placement-desktop.png`, `05-placement-phone.png`, `06-bar-detail.png`. Shown by day
and in night look A.

1. **Top bar, every page.** At 30 % (track 89 by 46 px) it fits the 64 px bar. The sun and moon stay
   readable, but their cells blur on an ordinary (1x) screen: at this size it is no longer the
   toggle as it is; a small version needs its own glyphs. On a phone the bar has no room: it sits in
   the opened menu at half size.
2. **Footer, every page.** Full size, unchanged, right of the footer line. On a phone: left, on
   the gutter, the footer line under it (layout 1 of `07-footer-phone.png`, Ezra's pick, 16 Dec).
   The footer grows from one line to about 250 px. **Chosen**, with night look A.
3. **Home page's first screen** beside the introduction (under it on a phone), footer on the other
   pages. Full size. On a phone it pushes the cards down the first screen.

## Found while mocking (each changes the build)

- The hero's four lights were tuned for pale cards. On dark glass they wash out; A and C need a
  night tune per light (the mock has one for the hero's four only).
- The toggle draws its own grey page round itself (#D8D8D8 by day, #141416 by night). On the site its
  surroundings must become the stone ground; the mock shifts the colours, the build has to refit them.
- Each project's index colour on stone (the "02", "04" marks) is a dark ink; it needs a night value.
- The name's tint is off under reduced motion today; A's lit name needs a still version.

## Night glass, measured (16 Dec, after the choice)

Picture: `09-night-glass-measured.png` (`glass-measure.mjs` with `glass-recipes.json`; the pictures
themselves are not in git). Look A as mocked, in a browser at 1440 and 390 px: every text in a
frosted window, in its night ink, against the brightest pixel behind it, grain and sheen on.

- As in picture 02 the quiet text reaches 2.1 to 4.7 and the main text 2.8 to 5.5 (4.5 is needed).
- The brightest pixels behind the text are the grain's pale speckles, not the glow. With the grain
  as mocked (0.16) the glows would have to drop to 10 to 24 % of their day brightness.
- **Chosen (Ezra, 16 Dec):** the night grain at half strength (0.08), then each glow deepened to 40
  to 88 % of day. Measured so: quiet 4.6 to 5.9, main 4.9 to 8.2.
- Still open in the build: red text on glass (3.2 to 3.6 in every state) needs a paler red.
