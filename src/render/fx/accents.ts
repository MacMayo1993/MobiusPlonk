import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';
import { hazardApplied, type LedgerEvent } from '../../core/index.ts';
import { createLinework } from './linework.ts';
import { savantPrint, type Print } from './savantPrints.ts';

const gold = 0xffcf62,
  ivory = 0xfff1c5,
  jade = 0x6dffce,
  rust = 0xf44e41;
const tau = Math.PI * 2;
type Kind = Print | 'warn' | 'crown' | 'fork' | 'repair' | 'debit' | 'nova' | 'redeem';
interface Stroke {
  kind: Kind;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  life: number;
  ink: number;
  id: number;
  other: number;
  priority: number;
}
const LIMIT = 12;
const unit = (t: number) => Math.max(0, Math.min(1, t));

// One bounded batch, independent of draw count, ledger length and number of relics.
export function createAccents(
  prefs: Prefs,
  peg: (id: number) => THREE.Vector3,
  chip: (id: number) => THREE.Vector3 | null,
  radius: number,
) {
  const pen = createLinework(),
    { line, arc, star } = pen;
  const pool: Stroke[] = Array.from({ length: LIMIT }, () => ({
    kind: 'crown',
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    age: 1,
    life: 1,
    ink: gold,
    id: 0,
    other: 0,
    priority: 0,
  }));
  const charges = new Map<number, number>();
  const enabled = () => prefs.flashes && !prefs.reducedMotion;
  let clock = 0;
  function add(
    kind: Kind,
    from: THREE.Vector3,
    to = from,
    life = 0.63,
    ink = gold,
    id = -1,
    other = -1,
    priority = 2,
  ) {
    if (!enabled()) return;
    let slot = pool.find((s) => s.age >= s.life);
    if (!slot) {
      slot = pool.reduce((a, b) =>
        a.priority - a.age / a.life <= b.priority - b.age / b.life ? a : b,
      );
      if (slot.priority > priority) return;
    }
    slot.from.copy(from);
    slot.to.copy(to);
    slot.kind = kind;
    slot.age = 0;
    slot.life = life;
    slot.ink = ink;
    slot.id = id;
    slot.other = other;
    slot.priority = priority;
  }
  function clear() {
    charges.clear();
    clock = 0;
    for (const s of pool) s.age = s.life;
    pen.begin();
    pen.end();
  }
  function hit(e: LedgerEvent) {
    if (!enabled()) return;
    if (e.kind === 'contact') {
      const at = peg(e.pegId);
      if (e.novaBursts?.length) {
        for (const b of e.novaBursts) {
          const origin = peg(b.pegId);
          add('nova', origin, origin, 0.56, gold, e.discId, -1, 3);
        }
        charges.set(e.discId, (charges.get(e.discId) ?? 0) + e.novaBursts.length);
      }
      if (hazardApplied(e)) {
        const atChip = chip(e.discId);
        if (atChip)
          add(
            'debit',
            atChip,
            at,
            0.39,
            e.hazard === 'leechPeg' ? 0xe686ff : rust,
            e.discId,
            -1,
            4,
          );
      }
    }
    if (e.kind === 'relic' && e.fusion) {
      const other = e.fusion.otherId;
      const amount = charges.get(other);
      if (amount) {
        charges.set(e.discId, (charges.get(e.discId) ?? 0) + amount);
        charges.delete(other);
      }
    }
    if (e.kind === 'bin') {
      charges.delete(e.discId);
    }

    if (e.kind === 'cross' || e.kind === 'warp' || e.kind === 'bin') {
      for (const s of pool)
        if (s.kind === 'fork' && (s.id === e.discId || s.other === e.discId)) s.age = s.life;
    }
    if (e.kind === 'settle') charges.clear();
  }
  function draw(s: Stroke, small: boolean) {
    const t = s.age / s.life,
      fade = Math.sin(t * Math.PI);
    const { from, to, ink } = s;
    const { x, y } = from;
    switch (s.kind) {
      case 'fork': {
        const p = chip(s.id),
          q = chip(s.other);
        if (!p || !q) return;
        const dx = q.x - p.x,
          dy = q.y - p.y,
          d = Math.hypot(dx, dy);
        if (d > radius * 6) {
          s.age = s.life;
          return;
        }
        if (d < 0.01) return;
        const nx = -dy / d,
          ny = dx / d;
        const width = radius * (1 - t) ** 2;
        const midX = (p.x + q.x) * 0.5,
          midY = (p.y + q.y) * 0.5;
        for (const side of [-1, 1]) {
          const u = midX + nx * width * side,
            v = midY + ny * width * side;
          line(
            p.x + nx * radius * 0.73 * side,
            p.y + ny * radius * 0.73 * side,
            u,
            v,
            0.07,
            0x7edfff,
            1 - t,
            0.018,
          );
          line(
            q.x + nx * radius * 0.73 * side,
            q.y + ny * radius * 0.73 * side,
            u,
            v,
            0.07,
            0xff985c,
            1 - t,
            0.018,
          );
        }
        star(midX, midY, 0.1 * fade, ivory, fade, t * 2);
        break;
      }
      case 'debit':
      case 'repair': {
        const heal = s.kind === 'repair';
        const move = heal ? null : chip(s.id);
        const origin = move && move.distanceToSquared(from) < 1.9 ? move : from;
        const dx = to.x - origin.x,
          dy = to.y - origin.y;
        const direction = Math.atan2(dy, dx);
        for (let i = 0; i < 3; i++) {
          const f = unit((t - i * 0.092) * 1.7),
            bow = Math.sin(f * Math.PI) * (i - 1) * 0.105;
          if (f <= 0 || f >= 1) continue;
          star(
            origin.x + dx * f - Math.sin(direction) * bow,
            origin.y + dy * f + Math.cos(direction) * bow,
            0.075,
            i === 1 ? ivory : ink,
            fade,
            direction,
          );
        }
        const end = unit((t - 0.34) / 0.66);
        if (heal) {
          // Two halves of the broken seal meet at the protected peg.
          for (const sign of [-1, 1]) {
            arc(
              to.x + sign * (1 - end) * 0.086,
              to.y,
              0.215,
              (sign * Math.PI) / 2,
              Math.PI * end,
              jade,
              fade,
              0.032,
              9,
            );
            line(to.x, to.y, to.x + 0.12 * sign * end, to.y, 0.035, ivory, fade);
            line(to.x, to.y, to.x, to.y + 0.12 * sign * end, 0.035, ivory, fade);
          }
        } else arc(to.x, to.y, 0.28 - 0.19 * end, t * tau, 5.4, ink, fade, 0.041);
        break;
      }
      case 'warn': {
        const r = 0.18 + 0.32 * (1 - t) ** 2;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          arc(x, y, r, a + 0.14, 1.28, ink, 0.5 + 0.38 * t, 0.026, 5);
          line(
            x + Math.cos(a) * r,
            y + Math.sin(a) * r,
            x + Math.cos(a) * (r + 0.12),
            y + Math.sin(a) * (r + 0.12),
            0.041,
            ivory,
            t,
            0.008,
          );
        }
        break;
      }
      case 'crown':
      case 'nova':
      case 'redeem': {
        const blast = s.kind === 'nova',
          crown = s.kind === 'crown';
        const r = blast
          ? t < 0.22
            ? 0.39 - (0.3 * t) / 0.22
            : 0.09 + 0.55 * (1 - (1 - (t - 0.22) / 0.78) ** 3)
          : crown
            ? 0.19 + 0.086 * fade
            : 0.47 - 0.32 * t;
        const n = crown ? 3 : small ? 6 : 10;
        for (let i = 0; i < n; i++) {
          const a = (i * tau) / n + t * (crown ? 1.6 : 0.38);
          star(
            x + r * Math.cos(a),
            y + r * Math.sin(a),
            crown ? 0.058 : 0.085 * fade,
            i % 2 ? ink : ivory,
            fade,
            a,
          );
        }
        if (!crown) arc(x, y, r, 0, tau, ink, 0.65 * fade, 0.029, small ? 12 : 22);
        break;
      }
      default:
        savantPrint(pen, s.kind, from, to, t, small);
    }
  }
  function update(dt: number, crowded: boolean) {
    if (!enabled()) {
      if (pen.mesh.visible || charges.size || pool.some((s) => s.age < s.life)) clear();
      return;
    }
    clock += dt;
    pen.begin();
    for (const [id, count] of charges) {
      const at = chip(id);
      if (!at) continue;
      const n = Math.min(count + 1, 4);
      for (let i = 0; i < n; i++) {
        const a = clock * 5 + (tau * i) / n,
          r = radius * 1.52;
        arc(at.x, at.y, r, a - 0.89, 0.9, gold, 0.87, 0.026, 5, 0.82);
        star(at.x + r * Math.cos(a), at.y + r * 0.82 * Math.sin(a), 0.061, ivory, 1, a);
      }
    }
    let budget = crowded ? 6 : LIMIT;
    for (let priority = 4; priority > 0; priority--)
      for (const s of pool) {
        if (s.priority !== priority || s.age >= s.life) continue;
        s.age += dt;
        if (s.age < s.life && budget > 0) {
          draw(s, crowded);
          budget--;
        }
      }
    pen.end();
  }
  return {
    mesh: pen.mesh,
    hit,
    clear,
    update,
    redeem(at: THREE.Vector3) {
      add('redeem', at, at, 0.42, gold);
    },
    print(kind: Print, at: THREE.Vector3, to = at) {
      add(kind, at, to, 0.84, gold, -1, -1, 2);
    },
    warn(id: number, ink: number, life: number) {
      add('warn', peg(id), peg(id), life, ink, -1, -1, 4);
    },
    crown(id: number) {
      add('crown', peg(id), peg(id), 0.44, gold, -1, -1, 1);
    },
    fork(id: number, other: number, at: THREE.Vector3) {
      add('fork', at, at, 0.31, ivory, id, other, 3);
    },
    repair(source: number, target: number) {
      add('repair', peg(source), peg(target), 0.5, jade, -1, -1, 4);
    },
    stopWarnings() {
      for (const s of pool) if (s.kind === 'warn') s.age = s.life;
    },
  };
}
