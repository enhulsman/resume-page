// The site's two looks (openspec day-night, design decision 3): `day`, the stone site as it was, and
// `night`, direction A ("Lamps"). The grounds live here once more in code for what cannot read a CSS
// custom property: the glass shader, the theme-color metas and the toggle's page light. They equal
// `--stone` in the day block and the night block of src/styles/stone.css (a unit test holds them).

export const LOOKS = ['day', 'night'] as const;
export type Look = (typeof LOOKS)[number];
export type RGB = [number, number, number];

/** Each look's ground, `--stone`, as 0..255 channels. */
export const GROUND: Record<Look, RGB> = {
  day: [238, 234, 227],
  night: [29, 27, 25],
};

/** A look's ground as an upper-case hex colour, as the theme-color metas carry it. */
export const groundHex = (look: Look): string =>
  '#' + GROUND[look].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
