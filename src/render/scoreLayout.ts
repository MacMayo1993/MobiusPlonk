/** All distances here are CSS pixels. The view owns the boxes and reuses them across frames. */
export type ScoreBox = {
  // Projected chip and preferred side
  x: number;
  y: number;
  gap: number;
  above: boolean;
  priority: number;
  totalWidth: number;
  totalHeight: number;
  formulaWidth: number;
  formulaHeight: number;
  // Last placement
  slot: number;
  left: number;
  top: number;
  width: number;
  height: number;
  compact: boolean;
};

export function scoreBox(): ScoreBox {
  return {
    x: 0,
    y: 0,
    gap: 0,
    above: true,
    priority: 0,
    totalWidth: 0,
    totalHeight: 0,
    formulaWidth: 0,
    formulaHeight: 0,
    slot: -1,
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    compact: false,
  };
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

/** Give the most recent score first choice and always keep its equation. Other totals
 * can shed their second line before moving a second row away from their PLONK. */
export function placeScores(scores: ScoreBox[], width: number, top: number, bottom: number): void {
  scores.sort((a, b) => b.priority - a.priority);
  for (let i = 0; i < scores.length; i++) {
    const s = scores[i]!;
    let best = Infinity;
    const previous = s.slot;
    const wasCompact = s.compact;
    const canFold = i > 0 && s.formulaHeight > 0;
    for (let pass = 0; pass < (canFold ? 2 : 1); pass++) {
      const fold = pass === 1;
      const w = fold ? s.totalWidth : Math.max(s.totalWidth, s.formulaWidth);
      const h = s.totalHeight + (fold ? 0 : s.formulaHeight);
      // Pairs above/below, first centred, then shifted toward either rail. Also
      // try the two sides, and finally a second row for coincident split chips.
      for (let slot = 0; slot < 14; slot++) {
        const side = slot === 6 || slot === 7;
        const sign = (slot % 2 === 0) === s.above ? -1 : 1;
        const col = Math.floor((slot % 8) / 2);
        const dx = side
          ? (slot === 6 ? -1 : 1) * (w / 2 + s.gap)
          : col === 0
            ? 0
            : (col === 1 ? -1 : 1) * (w / 2 + 2);
        const dy = side ? 0 : sign * (s.gap + h / 2 + (slot >= 8 ? h + 6 : 0));
        const x = clamp(s.x + dx - w / 2, 4, width - w - 4);
        const y = clamp(s.y + dy - h / 2, top + 4, bottom - h - 4);
        // Prefer a stable nearby anchor when two are equally clear.
        let cost =
          slot +
          (slot >= 8 ? 16 : 0) +
          (fold ? 12 : 0) +
          (previous === slot ? 0 : 3) +
          (wasCompact === fold ? 0 : 2);
        if (cost >= best) continue;
        for (let j = 0; j < scores.length; j++) {
          const other = scores[j]!;
          const rx = Math.max(0, x - other.x, other.x - x - w);
          const ry = Math.max(0, y - other.y, other.y - y - h);
          const r = other.gap * 0.8;
          if (rx * rx + ry * ry < r * r) cost += 1000;
          if (j >= i) continue;
          const ox = Math.min(x + w, other.left + other.width) - Math.max(x, other.left);
          const oy = Math.min(y + h, other.top + other.height) - Math.max(y, other.top);
          if (ox > -3 && oy > -3) cost += (ox + 3) * (oy + 3) * 4;
        }
        if (cost >= best) continue;
        best = cost;
        s.left = x;
        s.top = y;
        s.width = w;
        s.height = h;
        s.slot = slot;
        s.compact = fold;
      }
    }
  }
}
