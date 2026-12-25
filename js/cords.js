// The cords in the tool: one for each sentence, tied to its line in the source. Tight when the source backs it,
// cut in two when the source says something else, a loose end when there is nothing to tie it to.
const N = 13;

export function createCords(canvas) {
  const g = canvas.getContext('2d');
  let cords = new Map(), w = 0, h = 0, raf = 0, still = 0, colors = {}, calm = false;
  const strand = (x, y) => Array.from({ length: N }, (_, i) => ({ x, y: y + i, px: x, py: y + i })); // already pointing down, or it would fold

  /** items: [{ id, kind: 'ok'|'clash'|'missing', from: [x, y], to: [x, y] | null, now, wait }] */
  function set(items) {
    const next = new Map();
    for (const it of items) {
      const old = cords.get(it.id), c = old || { a: strand(...it.from), b: strand(...(it.to || it.from)), born: performance.now() + (it.wait || 0), grow: 0 };
      if (old && old.kind !== it.kind) { c.grow = it.kind === 'ok' ? 0.55 : 1; for (const p of c.a) p.py += Math.random() * 12 - 6; } // tied again: it jumps
      next.set(it.id, Object.assign(c, it));
    }
    cords = next; wake();
  }

  function pull(p, from, to, len, out = 0) { // out: which way a loose end leaves its ring, -1 or 1
    for (const q of p) { const vx = (q.x - q.px) * 0.9, vy = (q.y - q.py) * 0.9; q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + 0.55; }
    const seg = len / (N - 1);
    for (let k = 0; k < 14; k++) {
      p[0].x = from[0]; p[0].y = from[1];
      if (to) { p[N - 1].x = to[0]; p[N - 1].y = to[1]; }
      for (let i = 1; i < N; i++) {
        const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3, f = (d - seg) / d / 2;
        if (d > seg || !to) { a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f; }
      }
    }
    p[0].x = from[0]; p[0].y = from[1];
    if (to) { p[N - 1].x = to[0]; p[N - 1].y = to[1]; }
    else for (let i = 1; i < 7; i++) { const k = 0.5 * (1 - i / 7), x = from[0] + out * seg * i, y = from[1] + seg * i * i * 0.05; p[i].x += (x - p[i].x) * k; p[i].y += (y - p[i].y) * k; }
  }

  const path = (p, dx = 0, dy = 0) => {
    g.beginPath(); g.moveTo(p[0].x + dx, p[0].y + dy);
    for (let i = 1; i < N - 1; i++) g.quadraticCurveTo(p[i].x + dx, p[i].y + dy, (p[i].x + p[i + 1].x) / 2 + dx, (p[i].y + p[i + 1].y) / 2 + dy);
    g.lineTo(p[N - 1].x + dx, p[N - 1].y + dy);
  };
  function rope(p, width, loose, shift) {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    path(p, 2, width * 0.9); g.strokeStyle = colors.shade; g.lineWidth = width + 1.5; g.stroke();
    path(p); g.strokeStyle = colors.deep; g.lineWidth = width; g.stroke();
    path(p, -0.3, -0.5); g.strokeStyle = colors.base; g.lineWidth = width * 0.72; g.stroke();
    g.lineCap = 'butt';
    path(p); g.setLineDash([width * 0.8, width * 5.4]); g.lineDashOffset = shift; g.strokeStyle = colors.fleck; g.lineWidth = width * 0.66; g.stroke();
    g.setLineDash([width * 0.45, width * 5.75]); g.lineDashOffset = shift + width * 2.7; g.strokeStyle = colors.light; g.stroke();
    g.setLineDash([]);
    if (loose) { // frayed end
      const e = p[N - 1], q = p[N - 3], a = Math.atan2(e.y - q.y, e.x - q.x);
      g.lineWidth = 1.1; g.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(e.x, e.y); g.quadraticCurveTo(e.x + Math.cos(a + i * 0.1) * width, e.y + Math.sin(a + i * 0.1) * width, e.x + Math.cos(a + i * 0.34) * width * 2.1, e.y + Math.sin(a + i * 0.34) * width * 2.1); g.strokeStyle = i % 2 ? colors.fleck : colors.base; g.stroke(); }
    }
  }
  const ring = (x, y, on) => { g.setLineDash([]); g.beginPath(); g.arc(x, y, on ? 7 : 5.5, 0, 7); g.fillStyle = colors.paper; g.fill(); g.lineWidth = on ? 4 : 3; g.strokeStyle = colors.ink; g.stroke(); };

  function frame(t) {
    raf = 0;
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0); g.clearRect(0, 0, w, h);
    const anyNow = [...cords.values()].some(c => c.now);
    let energy = 0;
    for (const c of [...cords.values()].sort((a, b) => !!a.now - !!b.now)) {
      if (t < c.born) { energy = 9; continue; }
      if (c.grow < 1) { c.grow = Math.min(1, c.grow + 0.045); energy += 2; }
      const e = 1 - (1 - c.grow) ** 3, size = c.now ? 10 : 6, [x, y] = c.from;
      g.globalAlpha = c.fade ?? (anyNow && !c.now ? 0.5 : 1);
      if (c.kind === 'ok' && c.to) {
        const at = [x + (c.to[0] - x) * e, y + (c.to[1] - y) * e];
        pull(c.a, c.from, at, Math.hypot(at[0] - x, at[1] - y) * (c.now ? 1.003 : 1.035)); rope(c.a, size, false, c.id * 7);
        ring(...c.to, c.now);
      } else {
        const reach = c.to ? Math.hypot(c.to[0] - x, c.to[1] - y) : 90;
        pull(c.a, c.from, null, (c.to ? Math.min(reach * 0.44, 74) : 70) * e, 1); rope(c.a, size, true, c.id * 7);
        if (c.to) { pull(c.b, c.to, null, Math.min(reach * 0.44, 74) * e, -1); rope(c.b, size, true, c.id * 3); ring(...c.to, c.now); }
      }
      ring(x, y, c.now);
      for (const p of c.a) energy += Math.abs(p.x - p.px) + Math.abs(p.y - p.py);
    }
    g.globalAlpha = 1;
    still = energy / (cords.size * N || 1) < 0.02 ? still + 1 : 0;
    if (calm) { if (still < 40 && cords.size) { for (let i = 0; i < 60; i++) for (const c of cords.values()) { c.born = 0; c.grow = 1; } still += 20; wake(); } return; }
    if (still < 12) wake();
  }
  const wake = () => { if (!raf && w) raf = requestAnimationFrame(frame); };

  return {
    set, wake,
    size(width, height, dpr) { if (width === w && height === h) return; w = width; h = height; canvas.width = w * dpr; canvas.height = h * dpr; wake(); },
    paint(c, still_) { colors = c; calm = still_; still = 0; wake(); },
    /** Give a cord a flick, as if plucked. */
    pluck(id) { const c = cords.get(id); if (c) { for (const [i, p] of c.a.entries()) p.py += Math.sin(i / (N - 1) * Math.PI) * 9; still = 0; wake(); } },
  };
}
