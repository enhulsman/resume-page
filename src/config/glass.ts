// The glass: the hero's cards (one [04] light per project), what may be glass, and the frosted windows' glows.
// Titles and links come from home.ts; each readout's number is one of the project's own
// dimensions there, so a number changed on the homepage changes here too.
import { details, annaLead, register, type DetailListing, type CardListing } from './home.ts';
import { GROUND, type Look } from './looks.ts';

type RGB = [number, number, number];
export interface LayerTune {
  scale?: number; stretch?: [number, number]; ground?: number; dx?: number; dy?: number;
  /** This layer's distance as a share of the card's (below 1: nearer the glass). */
  dist?: number;
  /** Added to the layer's shear: the shape leans, its sway kept. */
  lean?: number;
  /** A shape (scripts/glass/shapes.js) fitted to this share of its pane, at the bottom. */
  foot?: number;
  set?: { color?: RGB; color2?: RGB; g0?: number; g1?: number; sx?: number; sigma?: number; opacity?: number; h?: number };
}

export interface GlassCard {
  id: 'anna' | DetailListing['id'] | CardListing['id'];
  title: string;
  href: string;
  /** The number the readout leads with ('' for ANNA, whose fact is a phrase). */
  value: string;
  readout: string;
  /**
   * Which light: the study's fitted 0 flame, 1 tide, 2 mist, 3 dusk, 4 moss, or a shape drawn for its
   * project (scripts/glass/shapes.js): 5 Homelab, 6 Claude Sandbox.
   */
  light: number;
  /** The card's own colour, 0..255; the glass never shades it, only the light. */
  base: [number, number, number];
  /** Text colour on the card. */
  ink: 'dark' | 'light';
  /** Per layer of the light, how a pale card reshapes it (see cardState in scripts/glass/model.js); null keeps the study's. */
  tune?: (LayerTune | null)[];
  /** How far behind the glass the light sits: 0 hard edges, 1 the study's softness (Ezra's picks, 2026-11-09). */
  distance: number;
  /** One faint broad light under the rest, in the card's hue, so the ribs show across the whole card. */
  wash: { color: RGB; opacity: number };
  /** The colour this card's light throws on the hero's name (its light's own hue, not its stone; sketch round 3, 2026-11-11). */
  spill?: RGB;
  /**
   * The light by night (openspec day-night, design decision 4): a dark ground that leans toward the
   * light, a deeper wash, and a tune only where the day's would not read as a lamp on dark glass. The
   * shape (`light`) is the day's, and so is the distance unless named. Every drawn light has one;
   * only `benched` lights, drawn nowhere, may lack it.
   */
  night?: NightSet;
}
export interface NightSet { base: RGB; wash: { color: RGB; opacity: number }; tune?: (LayerTune | null)[]; distance?: number; spill?: RGB }
/** What panes.js draws a light from in one look: its ground, its tune, its wash and its distance. */
export interface LightSet { base: RGB; tune?: (LayerTune | null)[]; wash: { color: RGB; opacity: number }; distance: number }

/** A card's light in a look: by day its own values, by night its night set over them. */
export function lightSet(c: GlassCard, look: Look = 'day'): LightSet {
  if (look === 'day') return { base: c.base, tune: c.tune, wash: c.wash, distance: c.distance };
  if (!c.night) throw new Error(`glass.ts: ${c.id} has no night set`);
  return { base: c.night.base, tune: c.night.tune ?? c.tune, wash: c.night.wash, distance: c.night.distance ?? c.distance };
}
/** A tune with some layers' `set` values replaced (by layer index), every other value the day's. */
const retune = (tune: (LayerTune | null)[], sets: Record<number, NonNullable<LayerTune['set']>>): (LayerTune | null)[] =>
  tune.map((t, i) => (sets[i] ? { ...(t ?? {}), set: { ...(t?.set ?? {}), ...sets[i] } } : t));

const dim = (id: DetailListing['id'], i: number) => {
  const d = details.find(x => x.id === id);
  if (!d || !d.dims[i]) throw new Error(`home.ts has no dimension ${i} for ${id}`);
  return { d, value: d.dims[i].value };
};

const card = (id: DetailListing['id'], title: string, i: number, words: (v: string) => string,
  light: number, base: GlassCard['base'], ink: GlassCard['ink'], distance: number, wash: GlassCard['wash'], spill: RGB | undefined, tune?: GlassCard['tune'], night?: NightSet): GlassCard => {
  const { d, value } = dim(id, i);
  return { id, title, href: d.href, value, readout: words(value), light, base, ink, distance, wash, spill, tune, night };
};

// warm stone glass, a shade under the page (#EEEAE3) so the card edge reads. One stone for all
// five, tinted a few levels toward each light: the light carries the colour, not the card.
const STONE: GlassCard['base'] = [226, 221, 213];
const tint = (d: RGB): GlassCard['base'] => STONE.map((v, j) => v + d[j]) as RGB;

// Study units: the card is 296 x 360; the title sits above y 80, the readout below y 300.
// ANNA's and Henk's lights are the study's, each with one hard contour (sigma ~0.05-0.12: a few px) for
// the ribs to break. Homelab's and Claude Sandbox's shapes (places and motion) are scripts/glass/shapes.js;
// here are their colours and edges.
// The first layer's colour is its page's near light, the first two-colour layer the card's own hue
// (pageLights, fallbackFor, hueInk), so a shape can change without changing any of those.
const ANNA_TUNE: GlassCard['tune'] = [
  { scale: 1.9, dy: 10, set: { color: [242, 168, 112], sigma: 1.0, opacity: 0.75 } },
  { set: { opacity: 0 } },
  { scale: 1.78, stretch: [0.76, 1.13], lean: 0.15, dy: -16, set: { color: [214, 58, 34], color2: [255, 196, 96], g0: 150, g1: 300, sigma: 0.07 } },
];
const HOMELAB_TUNE: GlassCard['tune'] = [
  { dist: 0.45, set: { color: [255, 180, 104], sigma: 30 } },
  { dist: 0.45, set: { color: [255, 180, 104], color2: [242, 92, 80], sigma: 6 } },
];
const SANDBOX_TUNE: GlassCard['tune'] = [
  { set: { color: [196, 214, 160], color2: [164, 192, 112], g0: 40, g1: 330, sigma: 0.35, opacity: 1 } },
  { set: { color: [148, 190, 82], color2: [86, 140, 50], sigma: 0.07 } },
];
export const glassCards: GlassCard[] = [
  // the flame: a soft halo, then one hard-edged tongue, yellow at its root, red at the tip
  { id: 'anna', title: 'ANNA', href: annaLead.href, value: '', readout: 'In production', light: 0, base: tint([4, -1, -5]), ink: 'dark', distance: 0.35, wash: { color: [236, 150, 96], opacity: 0.2 }, spill: [238, 92, 30],
    tune: ANNA_TUNE,
    // by night (the approved pictures' night.mjs): the halo deeper and fainter, the tongue as by day
    night: { base: [38, 28, 23], wash: { color: [150, 62, 26], opacity: 0.22 }, tune: retune(ANNA_TUNE!, { 0: { color: [222, 104, 44], opacity: 0.5 } }) } },
  // the tide: a deep sea band with crisp edges, paler at its crest
  card('henk', 'Henk', 0, v => `${v} ports · 0 inbound`, 1, tint([-3, -1, 3]), 'dark', 0.8, { color: [120, 156, 210], opacity: 0.18 }, [40, 110, 235], [
    { scale: 0.95, set: { color: [128, 170, 226], color2: [48, 92, 172], g0: 130, g1: 260, sigma: 0.1 } },
  ], { base: [26, 30, 40], wash: { color: [44, 70, 130], opacity: 0.22 } }),
  // the four machines: four lights of four sizes, joined by thin bridges, over their faint halo
  card('homelab', 'Homelab', 0, v => `${v} machines`, 5, tint([5, -5, -6]), 'dark', 0.5, { color: [236, 160, 132], opacity: 0.18 }, [240, 78, 70], HOMELAB_TUNE,
    { base: [38, 26, 30], wash: { color: [130, 60, 62], opacity: 0.18 }, tune: retune(HOMELAB_TUNE!, { 0: { color: [206, 92, 58], opacity: 0.75 }, 1: { sigma: 9 } }) }),
  // the room: its faint light, and a curious one inside that leans on the walls and never passes them
  // by night the pale light deeper and fainter (night.mjs); by day the room is full and its light darker
  // than it, or neither shows on the pale card
  card('sandbox', 'Claude Sandbox', 1, v => `${v} risk`, 6, tint([-2, 1, -3]), 'dark', 0.45, { color: [150, 188, 110], opacity: 0.18 }, [100, 170, 30], SANDBOX_TUNE,
    { base: [28, 34, 25], wash: { color: [66, 100, 42], opacity: 0.2 }, tune: retune(SANDBOX_TUNE!, { 0: { color: [112, 150, 70], color2: [112, 150, 70], opacity: 0.45 }, 1: { color: [214, 234, 150] } }) }),
];

// What may be glass (Ezra, 2026-11-10, changed 2026-11-11): any object that genuinely holds
// something, a light or a window's content, never to explain anything; two may share a screen.
// Each id is a `data-glass-moment` on the page, top to bottom; a new glass object is one line here
// and passes the same tests (tests/glass-home.*). henk, sandbox and bible are the Projects windows.
export const glassMoments = ['hero', 'anna', 'henk', 'sandbox', 'bible', 'terminal'] as const;
export type GlassMoment = (typeof glassMoments)[number];

const rgba = (c: RGB, a: number) => `rgb(${c.join(' ')} / ${a})`;

/**
 * A card without WebGL: its ground (--base) under a soft radial gradient of its own light, the
 * layer with the hard contour (the flame's tongue, the tide, the lamps, the light in the room) over its wash.
 * Computed at build time; every gradient fades to nothing, so there is no edge.
 */
export function fallbackFor(c: GlassCard, look: Look = 'day'): string {
  const set = lightSet(c, look);
  const tune = set.tune ?? [];
  const layer = tune.findLast((t) => t?.set?.color2) ?? tune.find((t) => t?.set?.color);
  const col = (layer?.set?.color ?? set.wash.color) as RGB;
  return [
    `radial-gradient(ellipse 52% 44% at 50% 58%, ${rgba(col, 0.62)} 0%, ${rgba(col, 0)} 100%)`,
    `radial-gradient(ellipse 80% 75% at 50% 52%, ${rgba(set.wash.color, 0.5)} 0%, ${rgba(set.wash.color, 0)} 100%)`,
  ].join(', ');
}

const STONE_GROUND: RGB = GROUND.day; // #EEEAE3
const lum = (c: RGB) => {
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
};
/**
 * A card's hue as an ink on stone, for its index in the homepage's Projects rows (the only colour
 * mark there): the deep end of its light's hard-edged layer. By day darkened (every channel scaled
 * alike, so the hue stays) only as far as 4.5:1 on the stone ground needs; by night (design decision
 * 5) the same colour moved toward white (every channel alike, `c + (255 - c) * k`) only as far as
 * 4.5:1 on the night ground needs.
 */
export function hueInk(c: GlassCard, look: Look = 'day'): string {
  const layer = (c.tune ?? []).findLast((t) => t?.set?.color2);
  const from = (layer?.set?.color2 ?? c.wash.color) as RGB;
  if (look === 'night') {
    const ground = lum(GROUND.night);
    for (let i = 0; i <= 100; i++) {
      const k = i / 100;
      const rgb = from.map((v) => Math.round(v + (255 - v) * k)) as RGB;
      if ((lum(rgb) + 0.05) / (ground + 0.05) >= 4.5) return `rgb(${rgb.join(' ')})`;
    }
    return 'rgb(255 255 255)';
  }
  const ground = lum(STONE_GROUND);
  for (let k = 1; k > 0; k -= 0.01) {
    const rgb = from.map((v) => Math.round(v * k)) as RGB;
    if ((ground + 0.05) / (lum(rgb) + 0.05) >= 4.5) return `rgb(${rgb.join(' ')})`;
  }
  return 'rgb(0 0 0)';
}

/** A frosted window's glow: soft radial lights beneath it, blurred, for the window to frost. */
export interface WindowGlow {
  /** Where the glow sits around its window, as CSS `inset`. */
  inset: string;
  blur: number;
  lights: { at: [number, number]; color: RGB; opacity: number }[];
  /**
   * By night (openspec day-night, design decision 13): one colour per light, at the light's place and
   * opacity, deeper and of the same hue, so the window's pale inks hold 4.5:1 over it. Every glow in
   * windowGlows has one (tests/day-night-tokens.test.mjs).
   */
  night?: RGB[];
}
/** A card's faint broad light (its wash), by id: the hue a window's glow borrows from the hero. */
const washOf = (id: GlassCard['id']): RGB => {
  const c = glassCards.find((x) => x.id === id);
  if (!c) throw new Error(`glass.ts has no card ${id}`);
  return c.wash.color;
};

/** One of the hero's lights reflected in the terminal's glass. */
export interface ReflectionPane {
  card: GlassCard['id'];
  /** Where it shows on the window, upright, in % of the window: left, top, width, height. */
  box: [number, number, number, number];
}
/**
 * The terminal's reflection of the hero (Ezra, 2026-11-10: "just one or two colors in a different
 * configuration, so it's less busy and feels more premium"): two of the cards' lights, one warm and
 * one cool, far behind the glass. Each pane is an oval that fades to nothing under a wide blur, the
 * warm one large near the top left, the cool one smaller and lower on the right, never a row. The
 * terminal's glow beneath the window holds the same two hues (windowGlows.cards).
 */
export const terminalReflection: { blur: number; opacity: number; panes: ReflectionPane[] } = {
  blur: 10,
  opacity: 0.34,
  panes: [
    { card: 'anna', box: [2, 0, 60, 36] },
    { card: 'henk', box: [62, 10, 34, 24] },
  ],
};

// Every project's own light (openspec stone-inner-pages, Ezra 2026-11-10): a near and a deep colour
// for its windows' glows and /blog's hover lights, and a ribbed light (`card`) for its card on
// /projects. The hero's three projects keep their card's light; bible-tui (amber), pytaiga-mcp (teal),
// Encrypted Chat TUI (violet) and This site (warm, ANNA's flame without its tongue) are tuned as in
// the inner-page sketches; kudde's muted orchid came later (2026-11-13), without a sketch; Finance Bot has a light of its own (Ezra's fix), a jade green, no longer the
// benched mist: its deep colour at least 30 degrees of hue from every other project's and the mist's.
export type ProjectLightId = DetailListing['id'] | CardListing['id'];
export interface ProjectLight { near: RGB; deep: RGB; card: GlassCard }
const heroCard = (id: GlassCard['id']) => {
  const c = glassCards.find((x) => x.id === id);
  if (!c) throw new Error(`glass.ts has no hero card ${id}`);
  return c;
};
const listingOf = (id: ProjectLightId) => {
  const l = [...details, ...register].find((x) => x.id === id);
  if (!l) throw new Error(`home.ts has no project ${id}`);
  return l;
};
/** A project light of its own: one of the study's fitted shapes (`light`), recoloured. */
const ownLight = (id: ProjectLightId, light: number, base: GlassCard['base'], wash: RGB, distance: number, tune: GlassCard['tune'], night: NightSet): GlassCard =>
  ({ id, title: listingOf(id).title, href: listingOf(id).href, value: '', readout: '', light, base, ink: 'dark', distance, wash: { color: wash, opacity: 0.2 }, tune, night });
// By night (design decision 4): the six lights the approved pictures did not tune start with their
// day tune on a night ground of their own, made the way the mock's four relate to their days (the
// ground 23 plus up to 15 per channel in the order of the day wash, softened; the wash the day's less
// about 90 a channel). A night tune only where the lamp or contrast tests fail (task 5.4).

const VASTE_TUNE: Tune = [
  { scale: 1.5, dy: -3, dist: 0.45, set: { color: [246, 226, 150], color2: [206, 176, 76], g0: 115, g1: 255, sigma: 0.05 } },
  { ground: 150, dy: -55, set: { sx: 900, color: [160, 146, 84], color2: [222, 216, 192], g0: 222, g1: 292, sigma: 0.018 } },
  { set: { opacity: 0 } },
];
export const projectLights: Record<ProjectLightId, ProjectLight> = {
  henk: { near: [128, 170, 226], deep: [48, 92, 172], card: heroCard('henk') },
  // the lamps, and the dusk around them
  homelab: { near: [255, 180, 104], deep: [176, 120, 150], card: heroCard('homelab') },
  sandbox: { near: [196, 224, 140], deep: [86, 140, 50], card: heroCard('sandbox') },
  // the mist's shape (a deep haze, one tilted pale band), in jade: Finance Bot's own
  finance: { near: [150, 214, 164], deep: [52, 150, 78], card: ownLight('finance', 2, tint([-3, 1, -2]), [120, 186, 138], 0.5, [
    { scale: 2.6, dy: -30, set: { color: [150, 214, 164], sigma: 1.0 } },
    { scale: 1.25, dy: -24, lean: 0.15, set: { color: [228, 244, 232], color2: [52, 150, 78], g0: 190, g1: 260, sigma: 0.08 } },
  ], { base: [25, 35, 28], wash: { color: [30, 96, 48], opacity: 0.2 }, tune: [
    { scale: 2.6, dy: -30, set: { color: [50, 120, 74], sigma: 1.0, opacity: 0.45 } },
    { scale: 1.25, dy: -24, lean: 0.15, set: { color: [80, 170, 110], color2: [24, 96, 50], g0: 190, g1: 260, sigma: 0.08 } },
  ] }) },
  // amber: a flame's halo and a short tongue, deep orange at its tip
  bible: { near: [244, 196, 110], deep: [196, 110, 52], card: ownLight('bible', 0, tint([5, 0, -7]), [240, 176, 100], 0.45, [
    { scale: 1.9, dy: 10, set: { color: [246, 200, 130], sigma: 1.0, opacity: 0.7 } },
    { set: { opacity: 0 } },
    { scale: 1.3, stretch: [0.9, 1.05], dy: -16, set: { color: [196, 104, 40], color2: [255, 214, 120], g0: 150, g1: 300, sigma: 0.08 } },
  ], { base: [38, 31, 23], wash: { color: [150, 86, 20], opacity: 0.2 }, tune: [
    { scale: 1.9, dy: 10, set: { color: [214, 130, 50], sigma: 1.0, opacity: 0.5 } },
    { set: { opacity: 0 } },
    { scale: 1.3, stretch: [0.9, 1.05], dy: -16, set: { color: [196, 104, 40], color2: [255, 214, 120], g0: 150, g1: 300, sigma: 0.08 } },
  ] }) },
  // teal: the tide's band, greener
  pytaiga: { near: [132, 204, 190], deep: [40, 120, 120], card: ownLight('pytaiga', 1, tint([-3, 1, 0]), [110, 180, 170], 0.6, [
    { scale: 0.95, set: { color: [132, 204, 190], color2: [36, 112, 112], g0: 130, g1: 260, sigma: 0.1 } },
  ], { base: [24, 36, 34], wash: { color: [20, 90, 80], opacity: 0.2 }, tune: [
    { scale: 0.95, set: { color: [90, 170, 155], color2: [26, 90, 90], g0: 130, g1: 260, sigma: 0.1 } },
  ] }) },
  // violet: a pale halo and a hard-rimmed pod
  chat: { near: [196, 172, 226], deep: [104, 78, 168], card: ownLight('chat', 4, tint([-1, -2, 2]), [176, 156, 214], 0.45, [
    { scale: 2.2, set: { color: [206, 194, 230], sigma: 1.0, opacity: 0.6 } },
    { scale: 1.1, dy: 10, set: { color: [210, 190, 244], color2: [96, 70, 160], g0: 140, g1: 290, sigma: 0.07, opacity: 1 } },
  ], { base: [29, 26, 40], wash: { color: [86, 66, 124], opacity: 0.2 }, tune: [
    { scale: 2.2, set: { color: [130, 110, 180], sigma: 1.0, opacity: 0.45 } },
    { scale: 1.1, dy: 10, set: { color: [210, 190, 244], color2: [96, 70, 160], g0: 140, g1: 290, sigma: 0.07, opacity: 1 } },
  ] }) },
  // a muted orchid: the tide's band again, between the chat's violet and the homelab's plum
  herdr: { near: [218, 188, 224], deep: [138, 92, 148], card: ownLight('herdr', 1, tint([1, -2, 2]), [200, 170, 206], 0.6, [
    { scale: 0.95, set: { color: [218, 188, 224], color2: [138, 92, 148], g0: 130, g1: 260, sigma: 0.1 } },
  ], { base: [36, 26, 39], wash: { color: [110, 80, 116], opacity: 0.2 }, tune: [
    { scale: 0.95, set: { color: [170, 120, 180], color2: [100, 60, 110], g0: 130, g1: 260, sigma: 0.1 } },
  ] }) },
  // wheat: the study's dusk, a pale sun low over firm ground (the name's own words)
  vastegrond: { near: [232, 212, 144], deep: [146, 130, 52], card: ownLight('vastegrond', 3, tint([2, 1, -6]), [206, 190, 122], 0.5, VASTE_TUNE,
    { base: [37, 34, 23], wash: { color: [116, 100, 40], opacity: 0.2 }, tune: retune(VASTE_TUNE, { 0: { color: [240, 218, 140], color2: [196, 164, 66] }, 1: { color: [98, 88, 46], color2: [44, 40, 25] } }) }) },
  // warm: the bar's hover light, ANNA's flame without its tongue
  site: { near: [242, 168, 112], deep: [214, 58, 34], card: ownLight('site', 0, tint([4, -1, -5]), [236, 150, 96], 0.5, [
    { scale: 1.9, dy: 10, set: { color: [242, 168, 112], sigma: 1.0, opacity: 0.75 } },
    { set: { opacity: 0 } },
    { scale: 1.2, dy: -10, set: { color: [214, 90, 50], color2: [255, 196, 96], g0: 150, g1: 300, sigma: 0.09 } },
  ], { base: [38, 28, 23], wash: { color: [150, 62, 26], opacity: 0.22 }, tune: [
    { scale: 1.9, dy: 10, set: { color: [222, 104, 44], sigma: 1.0, opacity: 0.5 } },
    { set: { opacity: 0 } },
    { scale: 1.2, dy: -10, set: { color: [214, 90, 50], color2: [255, 196, 96], g0: 150, g1: 300, sigma: 0.09 } },
  ] }) },
};

/**
 * A card's light on a phone (/projects at 760 px and below), where it sits in a band along the
 * card's bottom, under the text: moved by (dx, dy) study px and scaled by k. The bands
 * fill it as they are; the narrow lights (a flame, a pod) are drawn larger there and the mist
 * higher, or they read as a tinted box (Ezra, 2026-11-14).
 */
export interface PhoneBand {
  dx: number; dy: number; k: number;
  /** A shape's band: the whole composition fitted to this share of the band, at its foot, in both looks. */
  foot?: number;
  /** The light's own layers on a phone, where the card's would not carry. */
  tune?: GlassCard['tune'];
  /** By night, for a band with a tune of its own: its night layers, on the same terms as a card's (design decision 4). */
  night?: { tune: NonNullable<GlassCard['tune']> };
}
const BAND: PhoneBand = { dx: 74, dy: 22, k: 1.05 };
/** Homelab's and Claude Sandbox's shapes keep their whole width on a phone, under the text. */
const FOOT: PhoneBand = { dx: 0, dy: 0, k: 1, foot: 0.56 };
const FINANCE_BAND: NonNullable<GlassCard['tune']> = [
  { scale: 2.6, dy: -30, set: { color: [150, 214, 164], sigma: 1.0 } },
  { scale: 1.25, stretch: [1, 2.4], dy: -24, lean: 0.15, set: { color: [214, 240, 220], color2: [52, 150, 78], g0: 150, g1: 230, sigma: 0.08 } },
];
const phoneBands: Partial<Record<ProjectLightId, Partial<PhoneBand>>> = {
  // the mist's pale band is a hairline on a phone: there it stands taller and runs down into its jade;
  // by night its haze goes deep, and the band's gradient turns over: dark at its top, under the text,
  // and lit from the card's foot up, so the mist's rise and fall keeps a lamp in the band at every
  // moment (g0 and g1 hold the band, not the mist: 150 and 210 study px down it at its night place)
  finance: { dy: 22, k: 1.05, tune: FINANCE_BAND, night: { tune: [
    { scale: 2.6, dy: -30, set: { color: [50, 120, 74], sigma: 1.0, opacity: 0.45 } },
    { scale: 1.25, stretch: [1, 1.5], dy: -24, lean: 0.15, set: { color: [28, 50, 34], color2: [90, 180, 120], g0: 112, g1: 172, sigma: 0.08 } },
  ] } },
  site: { dx: 50, dy: 52, k: 1.7 },
  bible: { dx: 50, dy: 86, k: 1.6 },
  chat: { dx: 46, dy: 16, k: 1.6 },
  homelab: FOOT, sandbox: { ...FOOT, foot: 0.46 },
};
export const phoneBand = (id: string): PhoneBand => ({ ...BAND, ...(phoneBands[id as ProjectLightId] ?? {}) });
/**
 * Where a band's light sits by night (task 5.4): pale text over a lit band fails where dark text over
 * it read by day, so by night every light sits lower, in the 116 px the text leaves free under it
 * (NIGHT_DROP study px further down), and these lower or smaller still, as measured.
 */
const NIGHT_DROP = 60;
const nightPlaces: Partial<Record<ProjectLightId, Partial<Pick<PhoneBand, 'dx' | 'dy' | 'k'>>>> = {
  vastegrond: { dy: 98 },
  finance: { dy: 60 },
};
type Tune = NonNullable<GlassCard['tune']>;
/** A light moved by (dx, dy) study px and scaled by k, every layer alike. */
export const shiftTune = (tune: Tune, dx: number, dy = 0, k = 1): Tune =>
  tune.map((t) => (t ? { ...t, dx: (t.dx ?? 0) + dx, dy: (t.dy ?? 0) + dy, scale: (t.scale ?? 1) * k } : t));
/**
 * The light of a project's phone band in a look (/projects at 760 px and below): by day the band as
 * it is (phoneBand: its place, and its own layers or the card's); by night the night set's layers (or
 * the band's own night layers) at the band's night place. A night drop moves each layer's colour
 * gradient (`set.g0`, `set.g1`, which cardState writes after the move) down with it, so the light
 * keeps its colours. A shape's band (`foot`) is placed alike in both looks.
 */
export function bandTune(c: GlassCard, id: string, look: Look = 'day'): Tune {
  const b = phoneBand(id);
  if (b.foot) return shiftTune(lightSet(c, look).tune ?? [], b.dx, b.dy, b.k).map((t) => (t ? { ...t, foot: b.foot } : t));
  if (look === 'day') return shiftTune(b.tune ?? c.tune ?? [], b.dx, b.dy, b.k);
  const at = nightPlaces[id as ProjectLightId] ?? {};
  const dy = at.dy ?? b.dy + NIGHT_DROP, by = dy - b.dy;
  return shiftTune(b.night?.tune ?? lightSet(c, 'night').tune ?? [], at.dx ?? b.dx, dy, at.k ?? b.k).map((t) => {
    if (!t?.set || (t.set.g0 == null && t.set.g1 == null)) return t;
    return { ...t, set: { ...t.set, ...(t.set.g0 != null ? { g0: t.set.g0 + by } : {}), ...(t.set.g1 != null ? { g1: t.set.g1 + by } : {}) } };
  });
}

/**
 * Each page's light (openspec stone-inner-pages, Ezra 2026-11-10: "the hero's four lights, card
 * order"): the bar's hover glow per link, and the head light far behind /blog's and /resume's
 * heading. The near colour is its hero card's first light; the deep one as tuned in the sketches.
 */
export type PageLightId = 'projects' | 'blog' | 'resume' | 'contact';
const firstLight = (id: GlassCard['id']) => heroCard(id).tune![0]!.set!.color as RGB;
export const pageLights: Record<PageLightId, { near: RGB; deep: RGB }> = {
  projects: { near: firstLight('anna'), deep: [255, 196, 96] }, // the flame
  blog: { near: firstLight('henk'), deep: [96, 132, 200] }, // the tide
  resume: { near: firstLight('homelab'), deep: [214, 120, 140] }, // the sunset
  contact: { near: firstLight('sandbox'), deep: [150, 188, 110] }, // the moss
};

/**
 * Every inner page's glass, by route, top to bottom (openspec stone-inner-pages): each id is a
 * `data-glass-moment` on that page. A route without glass lists none; every built inner route has
 * an entry, so a new post or project page cannot gain or lose glass by accident.
 */
export type InnerMoment = 'anna' | 'project-cards' | 'henk' | 'sandbox' | 'bible' | 'homelab' | 'finance'
  | 'pytaiga' | 'herdr' | 'diagram' | 'code' | 'post-drawing' | 'compose';
export const innerGlass: Record<string, InnerMoment[]> = {
  '/projects': ['anna', 'project-cards'],
  '/projects/AnnaAssistant': ['anna'],
  '/projects/Henk': ['henk', 'diagram'],
  '/projects/ClaudeSandbox': ['sandbox', 'diagram'],
  '/projects/BibleTui': ['bible'],
  '/projects/HomelabInfrastructure': ['homelab'],
  '/projects/FinanceBot': ['finance'],
  '/projects/PytaigaMcp': ['pytaiga', 'diagram'],
  '/projects/EncryptedChatTUI': [],
  '/projects/Kudde': ['herdr'],
  '/projects/VasteGrond': [],
  '/projects/ResumePage': [],
  '/blog': [],
  '/blog/henk-watchdog': ['henk', 'code'],
  '/blog/henk-exactly-once': ['post-drawing', 'diagram'],
  '/blog/bible-tui': ['bible'],
  '/blog/spec-factory': [],
  '/blog/successor-scoreboard': [],
  '/blog/herdr-android': [],
  '/blog/vaste-grond': [],
  '/resume': [],
  '/contact': ['compose'],
};

// As tuned in the glass lab (2026-11-09): ANNA's flame, red at its foot, yellow at its heart, amber
// around. The terminal's: the two reflected cards' hues, warm high on the left, cool low on the right.
// The projects' windows (sketch A2, 2026-11-11): each project's own light, near high on the left,
// deep low on the right: Henk's tide and the sandbox's moss from their cards, a new amber for bible-tui.
// Inner pages (2026-11-10): Homelab's window glows in its card's sun and plum (dusk), Finance Bot's
// in its own light, and /contact's "New message" in the moss, its page's light (the bar's Contact link).
const projectGlow = ({ near, deep }: { near: RGB; deep: RGB }): WindowGlow => ({ inset: '4% -7% 2%', blur: 26, lights: [
  { at: [30, 38], color: near, opacity: 0.95 },
  { at: [70, 66], color: deep, opacity: 0.62 },
] });
// By night each light keeps its place and opacity and takes a deeper colour of its hue: the day's
// scaled down per glow (design/candidates/glass-recipes.json, "grain08"), then tuned by measurement
// until every window's text holds 4.5:1 at 1440 and 390 (openspec day-night, design decision 13).
export const windowGlows: Record<'flame' | 'cards' | 'henk' | 'sandbox' | 'bible' | 'dusk' | 'finance' | 'herdr' | 'moss', WindowGlow> = {
  henk: { ...projectGlow(projectLights.henk), night: [[67, 88, 118], [25, 48, 89]] },
  sandbox: { ...projectGlow(projectLights.sandbox), night: [[78, 90, 56], [34, 56, 20]] },
  bible: { ...projectGlow(projectLights.bible), night: [[102, 82, 46], [82, 46, 22]] },
  flame: { inset: '14% -7% 10%', blur: 28, lights: [
    { at: [28, 66], color: [214, 58, 34], opacity: 0.5 },
    { at: [52, 42], color: [255, 196, 96], opacity: 0.6 },
    { at: [78, 58], color: [240, 160, 118], opacity: 0.55 },
  ], night: [[124, 34, 20], [148, 114, 56], [139, 93, 68]] },
  cards: { inset: '6% -8% 10%', blur: 32, lights: [
    { at: [30, 34], color: washOf('anna'), opacity: 0.5 },
    { at: [76, 70], color: washOf('henk'), opacity: 0.42 },
  ], night: [[208, 132, 84], [106, 137, 185]] },
  dusk: { inset: '4% -7% 2%', blur: 26, lights: [
    { at: [32, 36], color: projectLights.homelab.near, opacity: 0.9 },
    { at: [68, 66], color: projectLights.homelab.deep, opacity: 0.6 },
  ], night: [[115, 81, 47], [79, 54, 67]] },
  finance: { ...projectGlow(projectLights.finance), night: [[64, 92, 71], [22, 64, 34]] },
  herdr: { ...projectGlow(projectLights.herdr), night: [[74, 64, 76], [47, 31, 50]] },
  moss: { ...projectGlow(pageLights.contact), night: [[88, 96, 72], [67, 85, 49]] },
};
/** The glow's CSS background in a look: one soft radial gradient per light, each fading to nothing. */
export const glowBackground = (g: WindowGlow, look: 'day' | 'night' = 'day') => {
  if (look === 'night' && g.night?.length !== g.lights.length) throw new Error('glass.ts: a window glow without a night colour per light');
  return g.lights.map((l, i) => {
    const color = look === 'night' ? g.night![i]! : l.color;
    return `radial-gradient(closest-side at ${l.at[0]}% ${l.at[1]}%, ${rgba(color, l.opacity)}, ${rgba(color, 0)})`;
  }).join(', ');
};

// Off the hero for now (Ezra, 2026-11-09: he barely uses it); it can come back as 05.
export const benched: GlassCard[] = [
  // the mist: a deep haze, and over it one tilted pale band
  card('finance', 'Finance Bot', 1, v => `${v} rules`, 2, tint([-2, 0, 3]), 'dark', 0.5, { color: [170, 180, 198], opacity: 0.18 }, undefined, [
    { scale: 2.6, dy: -30, set: { color: [146, 156, 176], sigma: 1.0 } },
    { scale: 1.25, dy: -24, lean: 0.15, set: { color: [250, 251, 253], color2: [186, 196, 216], g0: 190, g1: 260, sigma: 0.08 } },
  ]),
];
