// Two of the hero's lights, each a shape that shares its project's idea, never a picture of it.
// They follow the study's five in model.js (lights 5 and 6) and use the same layers and units: a
// 296 px wide card. Their colours and edges are glass.ts' tunes; here are the places and the motion.
//
// A moving value is { keys: [[t, v], ...] }: the moments it passes through on the 10 s loop. Two
// equal keys in a row hold it still. `sigma` is the edge seen from far behind the glass; the tune's
// sigma is the edge at the glass, and the card's distance mixes the two.
// `at` marks a layer as part of a whole: moving, scaling and fitting it to a short pane act on the
// composition about that point (cardState), so the parts keep their places.

/** The frame shown when the light is still (reduced motion, a slow device), and about when the
 *  cards arrive: every shape below shows its idea here. */
export const STILL_T = 2.4;
/** The pane height (study px) the shapes are drawn for; panes.js fits them to others. */
export const DRAWN_H = 324;

const AT = [148, 200];
const k = (...keys) => ({ keys });

// Homelab, four machines on one private network: four lights of four sizes, each in its own place,
// joined in a ring by thin bridges (Ezra, 2026-12-29: melted into one they did not read as four, apart
// they had nothing to do with each other). They drift in their own time, so a bridge draws thin as two
// part and thickens as they near. The first layer is the faint halo round them.
// `link` is half a bridge's width, `ring` closes the chain 1-2-3-4. `rowx`, `rowy`: their places in a
// phone's low band (cardState), side by side in a chain and still round.
const lamps = (more) => ({
  kind: 'pool', cx: 148, cy: 180, flat: 1, melt: 5, link: 7 + more / 3, ring: 1, g0: 105, g1: 265,
  x1: k([2, -76], [7, -66]), y1: k([3, 40], [8, 30]), r1: 54 + more,
  x2: k([1, -34], [6, -48]), y2: k([2.4, -74], [7.4, -64]), r2: 28 + more,
  x3: k([2.8, 74], [7.8, 60]), y3: k([4, -46], [9, -36]), r3: 45 + more,
  x4: k([3.4, 54], [8.4, 70]), y4: k([1.6, 58], [6.6, 68]), r4: 34 + more,
  rowx: [k([2, -102], [7, -98]), k([1, -31], [6, -36]), k([3.4, 29], [8.4, 34]), k([2.8, 100], [7.8, 95])],
  rowy: [k([3, 4], [8, 0]), k([2.4, -14], [7.4, -9]), k([1.6, 4], [6.6, 9]), k([4, -10], [9, -5])],
});
const homelab = [
  { ...lamps(6), sigma: 26, opacity: 0.35 },
  { ...lamps(0), sigma: 9 },
];

// Claude Sandbox keeps an agent inside walls (`wl`, `wr`; `ws` their softness): a curious light
// leans into one, gives (narrower, taller, flatter: `pn`) and tries again lower at the other, for
// less long. The room's own faint light ends at the same walls.
const WALLS = { wl: 34, wr: 262, ws: 7 };
const sandbox = [
  { kind: 'ellipse', cx: 148, cy: 195, sx: 190, sy: 165, sigma: 1, shear: 0, ...WALLS },
  { kind: 'ellipse', ...WALLS,
    cx: k([0.2, 150], [1.7, 208], [3.9, 210], [5.6, 142], [7.1, 100], [7.7, 100]),
    cy: k([1.7, 172], [3.9, 176], [7.4, 196]),
    sx: k([0.2, 86], [1.7, 66], [3.9, 64], [5.6, 88], [7.1, 72], [7.7, 72]),
    sy: k([0.2, 70], [1.7, 92], [3.9, 95], [5.6, 68], [7.1, 78], [7.9, 78]),
    pn: k([0.2, 2], [1.7, 2.7], [3.9, 2.8], [5.6, 2], [7.1, 2.4], [7.9, 2.4]),
    shear: k([0.6, -0.16], [2.6, 0.04], [5.2, 0.2], [7.5, 0]),
    sigma: 0.4,
    g0: k([0.2, 125], [2.8, 92], [5.6, 125], [7.5, 118]), g1: k([0.2, 272], [2.8, 256], [5.6, 272], [7.5, 266]) },
];

const whole = (layers) => ({ layers: layers.map((L) => ({ ...L, at: AT })) });
/** Lights 5 and 6: Homelab, Claude Sandbox. */
export const SHAPES = [homelab, sandbox].map(whole);
