import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  HAZARDS,
  type Cabinet,
  type Peg,
  type HazardId,
  type LedgerEvent,
} from '../../core/index.ts';
import { houseLayout } from '../../core/sim/house.ts';
import type { CabinetFrame } from '../coords.ts';

type Cue = Extract<LedgerEvent, { kind: 'house' }>;
const pips = (n: number, max: number) =>
  '●'.repeat(Math.min(max, Math.max(0, n))) + '○'.repeat(max - Math.min(max, Math.max(0, n)));
function caption(kind: HazardId, n: number, action?: Cue['action']) {
  switch (kind) {
    case 'toll':
      return 'TOLL ' + pips(n, HAZARDS.toll.params.notches);
    case 'wetInk':
      return n ? pips(n, HAZARDS.wetInk.params.uses) : 'DRY';
    case 'shutter':
      return n === HAZARDS.shutter.params.slats
        ? 'CLOSED'
        : '▤ ' + pips(n, HAZARDS.shutter.params.slats);
    case 'counterweight':
      return (
        (n < 0 ? '◂ ' : n > 0 ? '▸ ' : '⚖ ') +
        pips(Math.abs(n), HAZARDS.counterweight.params.weights)
      );
    case 'crowdGate':
      return action === 'hold' ? 'HOLD' : 'Ⅱ ' + pips(n, HAZARDS.crowdGate.params.visitors);
    default:
      return '';
  }
}
export function createHouseMarks(cab: Cabinet, pegs: readonly Peg[], frame: CabinetFrame) {
  const root = new THREE.Group();
  let guards: ReadonlyMap<number, number> = new Map();
  let calms: ReadonlyMap<number, number> = new Map();
  let reversed = false;
  const marks: { source: number; target: number; kind: HazardId; tag: CSS2DObject }[] = [];
  function mark(source: number, target: number, kind: HazardId, x: number, y: number) {
    const el = document.createElement('span');
    el.className = 'house-notch';
    el.dataset.kind = kind;
    el.setAttribute('aria-label', HAZARDS[kind].name);
    const tag = new CSS2DObject(el);
    tag.position.copy(frame.toWorld(x, y, 0.2));
    root.add(tag);
    marks.push({ source, target, kind, tag });
  }
  return {
    root,
    set(
      hazards: ReadonlyMap<number, HazardId>,
      sources: ReadonlyMap<number, number> = new Map(),
      turnabout = false,
      calmed: ReadonlyMap<number, number> = new Map(),
    ) {
      guards = sources;
      calms = calmed;
      reversed = turnabout;
      for (const m of marks) m.tag.removeFromParent();
      marks.length = 0;
      for (const [id, hazard] of hazards)
        if (calms.has(id) || (hazard === 'rift' && (guards.has(id) || reversed)))
          mark(id, id, hazard, pegs[id]!.x, pegs[id]!.y - 18);
      const l = houseLayout(cab, pegs, hazards);
      for (const [side, id] of l.rails)
        mark(
          id,
          id,
          'toll',
          side === 'left' ? cab.railLeft + 13 : cab.railRight - 13,
          pegs[id]!.y - 19,
        );
      for (const [id, source] of l.ink) mark(source, id, 'wetInk', pegs[id]!.x, pegs[id]!.y - 17);
      for (const [id, source] of l.pans)
        mark(source, id, 'counterweight', pegs[id]!.x, pegs[id]!.y - 19);
      for (const id of l.gates) mark(id, id, 'crowdGate', pegs[id]!.x, pegs[id]!.y - 18);
      for (const [slab, id] of l.shutters) {
        const x =
          cab.railLeft +
          (((slab % cab.bins.length) + 0.5) * (cab.railRight - cab.railLeft)) / cab.bins.length;
        mark(
          id,
          slab,
          'shutter',
          x,
          slab >= cab.bins.length ? cab.topBins!.bottom - 7 : cab.binTop + 7,
        );
      }
    },
    reset(stacks: Readonly<Record<number, number>> = {}) {
      for (const m of marks) {
        const calm = calms.has(m.source);
        if (guards.has(m.source) || calm || reversed) {
          // ↺ pays instead of costing. ✓ does nothing now.
          const pays = reversed || (calm && m.kind !== 'rift');
          m.tag.element.dataset.safe = 'true';
          m.tag.element.textContent = pays ? '↺' : '✓';
          m.tag.element.setAttribute(
            'aria-label',
            HAZARDS[m.kind].name + (pays ? ' reversed' : calm ? ' calmed' : ' guarded'),
          );
          continue;
        }
        const value = stacks[m.source] ?? 0;
        m.tag.element.textContent = caption(
          m.kind,
          m.kind === 'wetInk'
            ? HAZARDS.wetInk.params.uses
            : m.kind === 'toll'
              ? Math.max(0, value - 1)
              : value,
        );
      }
    },
    event(e: Cue) {
      if (reversed || guards.has(e.pegId)) return;
      for (const m of marks) {
        if (m.source !== e.pegId || (m.kind !== 'counterweight' && m.target !== e.targetId))
          continue;
        m.tag.element.textContent = caption(m.kind, e.value, e.action);
      }
    },
  };
}
