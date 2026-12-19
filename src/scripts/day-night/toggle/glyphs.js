// Cell maps read off the reference stills (ref/sun_zoom.png, ref/moon_zoom.png).
// Coordinates are in cells, centred on the knob centre; y grows downward.

// Sun, 17 x 17, centre at (8, 8). C = core, R = ray.
const SUN = [
  '........R........',
  '........R........',
  '........R........',
  '...R.........R...',
  '....R.......R....',
  '......CCCCC......',
  '.....CCCCCCC.....',
  '.....CCCCCCC.....',
  'RRR..CCCCCCC..RRR',
  '.....CCCCCCC.....',
  '.....CCCCCCC.....',
  '......CCCCC......',
  '....R.......R....',
  '...R.........R...',
  '........R........',
  '........R........',
  '........R........',
];

// Moon, rows -2..12 and cols 0..14; the disc centre (6, 6) is the knob centre.
// L = lit, p = lit with a pink tint (fourth pass), d = dither (checkerboard shadow), s = sparkle cell, * = sparkle core.
const MOON = [
  '.........s...s.', // -2
  '............s*s', // -1
  '....LLd.d....s.', //  0
  '..LLLd.d.d.....', //  1
  '.LLLL.d.d.d....', //  2
  '.LLL.d.d.d.d..s', //  3
  'LLLLd.d.d.d.d..', //  4
  'LLLLLd.d.d.d...', //  5
  'LLLLL.d.d.d.d..', //  6
  'LpLLLL.d.d.d...', //  7
  'LLLLLLL.d.d.d..', //  8
  '.LLLLLLLLLLL...', //  9
  '.LpLpLLLLLLL...', // 10
  '..LLLLLLLLL....', // 11
  '....LLLLL......', // 12
];

function parse(rows, ox, oy, kinds) {
  const cells = [];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const k = kinds[ch];
      if (!k) return;
      cells.push({ x: c - ox, y: r - oy, ...k });
    });
  });
  return cells;
}

export function sunCells() {
  return parse(SUN, 8, 8, { C: { kind: 'core' }, R: { kind: 'ray' } });
}

export function moonCells() {
  // Row index 0 in MOON is grid row -2, so the disc centre row 6 is index 8.
  return parse(MOON, 6, 8, {
    L: { kind: 'lit' },
    p: { kind: 'lit', tint: true },
    d: { kind: 'dither' },
    s: { kind: 'star' },
    '*': { kind: 'star', bright: true },
  });
}

// Thirteenth pass: a cell's ink, lit by the light. By day the reference's rays are warm tan near the light and cool
// slate away from it (study/fit_objects.py notes; NOTES.md thirteenth pass): ink = base + lift exp(-t / lift_l), t the
// distance in cells from the glyph's edge nearest the light (lift_t0 cells from the centre) along the light direction
// (lx, ly; ly up). g: one theme's glyph parameters (src/glyph.json); without lift_l the ink is the plain base.
//
// Fifteenth pass (study/cells_fit.py): a kind may carry its own lift, <kind>_lift [r, g, b], falling smoothly from full
// at t = <kind>_lift_t[0] to none at t = <kind>_lift_t[1] (the reference's sun body turns from lit to dark within two
// rows, its rays over the whole glyph), and a lift away from the glyph centre, <kind>_q [r, g, b] times x2 + y2 held at
// <kind>_q_max (the reference's body is darkest at its centre: 50 against 63 at the sides on row 1).
export function cellInk(g, kind, x, y, lx, ly) {
  const base = [g[kind + '_r'], g[kind + '_g'], g[kind + '_b']];
  const own = g[kind + '_lift'];
  if (g.lift_l === undefined && !own) return base;
  const t = Math.max(0, g.lift_t0 - (x * lx - y * ly));
  let lift, k;
  if (own) {
    const [a, b] = g[kind + '_lift_t'];
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    lift = own; k = 1 - u * u * (3 - 2 * u);
  } else {
    lift = [g.lift_r, g.lift_g, g.lift_b]; k = Math.exp(-t / g.lift_l);
  }
  const q = g[kind + '_q'], r2 = q ? Math.min(x * x + y * y, g[kind + '_q_max'] ?? Infinity) : 0;
  return base.map((v, i) => v + lift[i] * k + (q ? q[i] * r2 : 0));
}

// Round two: the crisp cell's size (video px). The blurred fit's s (study/fit_glyph.py) reads heavy once the cells are
// whole device px; sc is set from the reference's ink share instead (NOTES.md, thirteenth pass, round two).
export const PITCH_VIDEO = 8.33;
export const cellSize = (g) => g.sc ?? g.s;
// Fifteenth pass: the ink's size per axis (video px), measured by area on the reference (study/cells_measure.py): by day
// 7.0 wide and 6.5 tall, at night 7 both ways. Without scw / sch a theme keeps one size.
export const cellDims = (g) => ({ w: g.scw ?? cellSize(g), h: g.sch ?? cellSize(g) });
