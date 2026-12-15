import { binIndexAt, type Cabinet, type Peg, type Side } from '../cabinet.ts';
import { HAZARDS, type HazardId } from '../content/hazards.ts';
import type { LedgerEvent } from '../events.ts';

type Cue = Extract<LedgerEvent, { kind: 'house' }>;
/** Targets are derived once from the installed hazards, identically for aiming and simulation. */
export function houseLayout(
  cab: Cabinet,
  pegs: readonly Peg[],
  hazards: ReadonlyMap<number, HazardId>,
) {
  const ink = new Map<number, number>();
  const pans = new Map<number, number>();
  const rails = new Map<Side, number>();
  const shutters = new Map<number, number>();
  const gates = new Set<number>();
  for (const [id, kind] of [...hazards].sort((a, b) => a[0] - b[0])) {
    const peg = pegs[id];
    if (!peg) continue;
    if (kind === 'toll') rails.set(peg.x < cab.width / 2 ? 'left' : 'right', id);
    if (kind === 'shutter') {
      const top = cab.topBins && peg.y - cab.topBins.bottom < cab.binTop - peg.y;
      shutters.set(binIndexAt(cab, peg.x) + (top ? cab.bins.length : 0), id);
    }
    if (kind === 'wetInk') {
      const distance = (p: Peg) => {
        const dx = p.x - peg.x;
        const dy = p.y - peg.y;
        return dx * dx + dy * dy;
      };
      const near = pegs
        .filter((p) => !hazards.has(p.id) && !ink.has(p.id))
        .sort((a, b) => distance(a) - distance(b) || a.id - b.id);
      for (const p of near.slice(0, HAZARDS.wetInk.params.targets)) ink.set(p.id, id);
    }
    if (kind === 'counterweight') {
      const other = pegs.find(
        (p) => p.row === peg.row && p.col === cab.rows[p.row]!.count - 1 - peg.col,
      );
      if (other && other.id !== id) {
        pans.set(id, id);
        pans.set(other.id, id);
      }
    }
    if (kind === 'crowdGate') gates.add(id);
  }
  return { ink, pans, rails, shutters, gates };
}

export function createHouse(
  layout: ReturnType<typeof houseLayout>,
  previous: Readonly<Record<number, number>> | undefined,
  emit: (
    disc: number,
    id: number,
    target: number,
    kind: HazardId,
    value: number,
    action: Cue['action'],
  ) => void,
  protection?: {
    covers(id: number): boolean;
    save(disc: number, id: number): void;
  },
) {
  function saved(disc: number, id: number) {
    if (!protection?.covers(id)) return false;
    protection.save(disc, id);
    return true;
  }
  const stacks = { ...previous };
  const uses = new Map<number, number>();
  const visitors = new Map<number, Set<number>>();
  return {
    stacks,
    cross(side: Side, disc: number) {
      const id = layout.rails.get(side);
      if (id === undefined) return false;
      const before = stacks[id] ?? 0;
      const blocked = before > HAZARDS.toll.params.notches;
      stacks[id] = blocked ? 1 : before + 1;
      if (blocked && saved(disc, id)) {
        emit(disc, id, id, 'toll', 0, 'release');
        return false;
      }
      emit(disc, id, id, 'toll', stacks[id] - 1, blocked ? 'block' : 'load');
      return blocked;
    },
    // Inspect pulse candidates without spending their first Wet Ink activation.
    spentInk(peg: number) {
      return uses.get(peg) === 0 && !protection?.covers(layout.ink.get(peg)!);
    },
    wet(peg: number, disc: number) {
      const id = layout.ink.get(peg);
      if (id === undefined) return false;
      const left = uses.get(peg) ?? HAZARDS.wetInk.params.uses;
      if (left === 0) return !saved(disc, id);
      uses.set(peg, left - 1);
      emit(disc, id, peg, 'wetInk', left - 1, 'load');
      return false;
    },
    extra(slab: number, disc: number) {
      const id = layout.shutters.get(slab);
      if (id === undefined) return true;
      const before = stacks[id] ?? 0;
      if (before >= HAZARDS.shutter.params.slats) {
        if (saved(disc, id)) return true;
        emit(disc, id, slab, 'shutter', before, 'block');
        return false;
      }
      stacks[id] = before + 1;
      emit(disc, id, slab, 'shutter', before + 1, 'load');
      return true;
    },
    land(slab: number, disc: number) {
      const id = layout.shutters.get(slab);
      if (id === undefined || !stacks[id]) return;
      stacks[id] = 0;
      emit(disc, id, slab, 'shutter', 0, 'release');
    },
    pan(peg: Peg, mid: number, disc: number) {
      const id = layout.pans.get(peg.id);
      if (id === undefined) return 0;
      const side = peg.x < mid ? -1 : 1;
      const next = (stacks[id] ?? 0) + side;
      const tip = Math.abs(next) >= HAZARDS.counterweight.params.weights;
      stacks[id] = tip ? 0 : next;
      if (tip && saved(disc, id)) {
        emit(disc, id, peg.id, 'counterweight', 0, 'release');
        return 0;
      }
      emit(disc, id, peg.id, 'counterweight', stacks[id], tip ? 'tip' : 'load');
      return tip ? -side * HAZARDS.counterweight.params.kickSpeed : 0;
    },
    gate(peg: number, disc: number) {
      let seen = visitors.get(peg);
      if (!seen) {
        seen = new Set();
        visitors.set(peg, seen);
      }
      if (seen.has(disc)) return false;
      seen.add(disc);
      const count = seen.size % HAZARDS.crowdGate.params.visitors;
      if (count === 0 && saved(disc, peg)) {
        emit(disc, peg, peg, 'crowdGate', 0, 'load');
        return false;
      }
      emit(disc, peg, peg, 'crowdGate', count, count ? 'load' : 'hold');
      return count === 0;
    },
  };
}
