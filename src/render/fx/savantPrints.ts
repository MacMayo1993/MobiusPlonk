import type { Vector3 } from 'three';
import type { Linework } from './linework.ts';

export type Print = 'mirror' | 'twin' | 'melt' | 'stair' | 'proof' | 'bell' | 'loop' | 'web';
const ivory = 0xffedbd,
  gold = 0xffbd58,
  blue = 0x64cfff,
  mauve = 0xd2a0ff,
  tau = Math.PI * 2;

// Draw from the actual twin, payout slabs or proof endpoints. Never move collision geometry.
export function savantPrint(
  pen: Linework,
  kind: Print,
  at: Vector3,
  to: Vector3,
  t: number,
  small: boolean,
) {
  const { line, arc, star } = pen;
  const { x, y } = at;
  const a = Math.sin(Math.PI * Math.min(1, t * 1.16)) * 0.85;
  const open = 1 - (1 - Math.min(1, t * 1.6)) ** 3;
  const fade = (1 - t) * open;
  switch (kind) {
    case 'proof': {
      const dx = to.x - x,
        dy = to.y - y;
      const r = Math.min(0.58, Math.hypot(dx, dy) * 0.5 + 0.15);
      const angle = Math.atan2(dy, dx);
      arc(x, y, r, angle - 0.95, 1.9 * open, gold, a, 0.021, 12);
      arc(to.x, to.y, r, angle + 2.19, 1.9 * open, gold, a, 0.021, 12);
      const cx = x + dx * 0.5 - Math.sin(angle) * r,
        cy = y + dy * 0.5 + Math.cos(angle) * r;
      line(x, y, cx, cy, 0.018, ivory, fade);
      line(to.x, to.y, cx, cy, 0.018, ivory, fade);
      star(cx, cy, 0.082, ivory, a, angle);
      break;
    }
    case 'melt': {
      const sign = y < 0 ? 1 : -1;
      const n = small ? 3 : 7;
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2,
          u = x + k * 0.097;
        const d = (0.32 + 0.29 * Math.cos(2.5 * k) + 0.35) * open;
        const v = y + sign * d,
          tip = u + 0.086 * Math.sin(t * 5 + i);
        line(u, y, tip, v, 0.083, i % 2 ? gold : ivory, fade, 0.018);
        arc(tip, v, 0.037, 0, tau, gold, a, 0.03, 7, 1.7);
      }
      break;
    }
    case 'stair': {
      // Three runs fold back over one another in an impossible flight.
      const h = (y < 0 ? 1 : -1) * 0.085;
      const count = small ? 8 : 16;
      for (let i = 0; i < count; i++) {
        const j = i % 4,
          k = Math.floor(i / 4);
        const u = x + (k % 2 ? 2 - j : j - 2) * 0.115,
          v = y + h * (i + 1);
        const s = Math.min(1, Math.max(0, open * count - i));
        line(u - 0.095 * s, v, u + 0.095 * s, v, 0.046, ivory, a);
        line(u + 0.095 * s, v, u + 0.095 * s, v + h, 0.027, mauve, a);
        line(u - 0.095 * s, v, u - 0.15 * s, v + h * 0.52, 0.026, blue, a);
      }
      break;
    }
    case 'twin': {
      // Window, blue sky, then an offset second coin emerging from the sill.
      const w = 0.32 * open,
        h = 0.39 * open;
      for (const sign of [-1, 1]) {
        line(x - w, y + h * sign, x + w, y + h * sign, 0.035, ivory, a);
        line(x + w * sign, y - h, x + w * sign, y + h, 0.035, blue, a);
        arc(x + sign * t * 0.33, y + t * 0.22, 0.17, 0, tau, sign > 0 ? ivory : blue, a, 0.037, 16);
      }
      break;
    }
    case 'mirror': {
      for (const p of [at, to]) {
        const w = 0.22 * open;
        arc(p.x, p.y, w, 0, Math.PI, ivory, a, 0.036, 12);
        for (const sign of [-1, 1])
          line(p.x + sign * w, p.y, p.x + sign * w, p.y - 0.26, 0.044, gold, a);
        line(p.x - w, p.y - 0.26, p.x - w - 0.42 * open, p.y - 0.48, 0.11, 0x1c2146, a, 0.026);
      }
      break;
    }
    case 'bell': {
      const n = small ? 5 : 10;
      const width = small ? 0.65 : 1.48;
      let u = x - width,
        v = y;
      for (let i = -n; i <= n; i++) {
        const dx = i / n;
        const top = y + (y > 0 ? -1 : 1) * open * 0.68 * Math.exp(-5 * dx * dx);
        const px = x + dx * width;
        line(px, y, px, top, 0.073, blue, a * 0.51);
        line(u, v, px, top, 0.027, ivory, a);
        u = px;
        v = top;
      }
      break;
    }
    case 'loop': {
      const r = to.x * open;
      let px = x,
        py = y;
      const count = small ? 34 : 66;
      for (let i = 1; i <= count; i++) {
        const u = (tau * i) / count;
        const dx = r * Math.sin(u),
          dy = r * 0.31 * Math.sin(2 * u);
        const twist = Math.cos(u * 0.5 + t * tau);
        line(
          px,
          py,
          x + dx,
          y + dy,
          0.014 + 0.054 * Math.abs(twist),
          twist < 0 ? blue : gold,
          a * 0.82,
        );
        px = x + dx;
        py = y + dy;
      }
      break;
    }
    case 'web': {
      for (let i = 0; i < 5; i++) {
        const theta = t * 0.58 + (i * tau) / 5,
          r = open * (0.28 + 0.14 * (i % 2));
        const u = x + r * Math.cos(theta),
          v = y + r * Math.sin(theta);
        line(x, y, u, v, 0.017, 0x171d39, a);
        star(u, v, 0.095, i === 1 ? 0xff4d39 : i === 2 ? blue : gold, a, theta);
      }
    }
  }
}
