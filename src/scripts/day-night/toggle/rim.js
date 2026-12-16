// The light strip: a rounded-rect perimeter sampler and the brightness profile along the strip.

// Perimeter of a rounded rect, parameterised by arc length s from the left end of the top edge,
// running clockwise on screen (y down).
export function roundedRect(x, y, w, h, r) {
  const sw = w - 2 * r, sh = h - 2 * r, q = (Math.PI * r) / 2;
  const segs = [
    { len: sw, f: (u) => ({ x: x + r + u * sw, y }) },
    { len: q, f: (u) => corner(x + w - r, y + r, -90 + 90 * u) },
    { len: sh, f: (u) => ({ x: x + w, y: y + r + u * sh }) },
    { len: q, f: (u) => corner(x + w - r, y + h - r, 0 + 90 * u) },
    { len: sw, f: (u) => ({ x: x + w - r - u * sw, y: y + h }) },
    { len: q, f: (u) => corner(x + r, y + h - r, 90 + 90 * u) },
    { len: sh, f: (u) => ({ x, y: y + h - r - u * sh }) },
    { len: q, f: (u) => corner(x + r, y + r, 180 + 90 * u) },
  ];
  function corner(cx, cy, deg) {
    const a = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  }
  const P = segs.reduce((s, g) => s + g.len, 0);
  const at = (s) => {
    s = ((s % P) + P) % P;
    for (const g of segs) {
      if (s <= g.len) return g.f(g.len ? s / g.len : 0);
      s -= g.len;
    }
    return segs[0].f(0);
  };
  const cx = x + w / 2, cy = y + h / 2;
  // Light angle (degrees counter-clockwise from +x, screen up) -> s. Coarse scan, then refine.
  const sAtAngle = (deg) => {
    const target = ((deg % 360) + 360) % 360;
    const diff = (s) => {
      const p = at(s);
      const a = ((Math.atan2(-(p.y - cy), p.x - cx) * 180) / Math.PI + 360) % 360;
      return Math.abs(((a - target + 540) % 360) - 180);
    };
    let best = 0, bd = Infinity;
    const N = 144;
    for (let i = 0; i < N; i++) {
      const s = (i / N) * P, d = diff(s);
      if (d < bd) { bd = d; best = s; }
    }
    let step = P / N;
    for (let k = 0; k < 12; k++) {
      step /= 2;
      for (const s of [best - step, best + step]) {
        const d = diff(s);
        if (d < bd) { bd = d; best = s; }
      }
    }
    return ((best % P) + P) % P;
  };
  return { P, at, sAtAngle };
}

// Brightness along the strip, u in [0, 1], u = 0 at the head (the counter-clockwise end).
// `b` (0..1) is how fast the light is moving: the peak slides to the head and the tail fades.
export function arcProfile(u, b) {
  const v = 1 - u; // 0 at the tail, 1 at the head
  const skew = v ** (1 + b); // b = 1 puts the peak at v = 0.707, near the head
  const body = Math.sin(Math.PI * skew) ** 0.55;
  const tail = 1 - 0.45 * b * u;
  return Math.max(0, body * tail);
}
