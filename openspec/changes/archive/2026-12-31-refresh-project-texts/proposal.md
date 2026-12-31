## Why

Several texts on the site were out of date: herdr-android has been called kudde since its 1.0, the terminal said there was one theme although the site has had two looks since 19 December, some numbers had moved, and Vaste Grond had no entry. The words were approved by Ezra on 30 December 2026.

## What Changes

- herdr-android becomes kudde: `/projects/Kudde`, its own texts and pictures; the old address forwards. The post keeps its address and words, with one note at the top.
- The terminal's `theme` says and switches the look; `uname -a` takes the Astro version from `package.json`.
- Vaste Grond joins the homepage's rows and /projects, with a light of its own (wheat, the study's dusk shape) and a page with its story, next to its post /blog/vaste-grond.
- The moved numbers of Henk, bible-tui and This site.

## Capabilities

### Modified Capabilities
- `stone-project-pages`: the forward, kudde's window, Vaste Grond's page, Henk's and This site's numbers
- `stone-projects-index`, `stone-homepage`, `stone-inner-pages`: the lists of projects
- `glass-material`: an eleventh light
- `day-night`: the terminal's `theme` as a second switch

## Impact

`src/config/home.ts`, `src/config/glass.ts`, the project pages, `src/worker.ts`, the terminal and `look.js`. The config id `herdr` stays. No new dependency.
