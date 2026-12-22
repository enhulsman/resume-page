## Decisions

1. **The browser moves the parts.** Cross-document view transitions; carry.js only names what belongs together, on `pageswap` and `pagereveal`, and takes the names off afterwards. No client-side router.
2. **Inlined in the head.** `pagereveal` fires before any module runs, so carry.js is one self-contained function printed with `toString()`, as boot.js is.
3. **Words are matched by their letters.** A card and its page may spell a title differently ("Henk, homelab agent", "Henk — Homelab Agent"). Shared words travel; the others fade.
4. **The front line leads.** Where the title breaks onto two lines, the line at the front of the move leaves first, so the words do not run into each other.
5. **Page changes only.** The transition types `carry-out` and `carry-home` keep it apart from the day/night slide, which uses view transitions inside one page.
