## Why

A project card on /projects opens into its page, and Back brings it home. The homepage, where most visits start, still dropped everything and drew a new page (Ezra, 2026-12-29: "that's the main entry point").

## What Changes

- The homepage's hero cards and the project titles further down open into their pages, and Back or the bar's home link brings them home.
- Coming home from a project page the cards do not wait for their arrival, and a phone's swiped row returns to that project's card.

## Capabilities

### Modified Capabilities
- `stone-homepage`: a project opens into its page

## Impact

`src/scripts/stone/carry.js`, now inlined on the homepage too, and Hero.astro's inline script. No new dependency.
