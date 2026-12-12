import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  STARTER_CABINET as cabinet,
  chuteX,
  simulateDrop,
  hazardCount,
  plantHazards,
  startContract,
  step,
  encodeRun,
  decodeRun,
  EMPTY_BOARD,
  DISC_START,
  type HazardId,
  type RelicId,
} from '../index.ts';
import { createHouse, houseLayout } from './house.ts';
const pegs = buildPegs(cabinet);
const run = (
  hazards: Map<number, HazardId>,
  seed: number,
  other: Partial<Parameters<typeof simulateDrop>[0]> = {},
) =>
  simulateDrop({ cabinet, placements: new Map(), x: chuteX(cabinet, 2), seed, hazards, ...other });
describe('stacking house hazards', () => {
  it('plants a paired scale and exactly one taxed rail for Customs House', () => {
    for (let seed = 0; seed < 24; seed++) {
      const initial = startContract(seed);
      const hazards = plantHazards(seed, 5, cabinet, initial.placements, 'customsHouse');
      const layout = houseLayout(cabinet, pegs, new Map(hazards.map((h) => [h.pegId, h.hazard])));
      expect(layout.rails.size).toBe(1);
      expect(layout.pans.size).toBe(2);
      const [a, b] = [...layout.pans.keys()].map((i) => pegs[i]!);
      expect(a!.x + b!.x).toBe(cabinet.width);
      // The boss pair, plus the rest of the round's draw.
      expect(hazards).toHaveLength(hazardCount(5));
    }
  });
  it('allows a free crossing and two loads, then charges only the taxed rail', () => {
    const l = houseLayout(cabinet, pegs, new Map([[0, 'toll']]));
    const h = createHouse(l, undefined, () => {});
    expect(Array.from({ length: 3 }, () => h.cross('left', 0))).toEqual([false, false, false]);
    expect(h.cross('right', 1)).toBe(false);
    const next = createHouse(l, h.stacks, () => {});
    expect(next.cross('left', 2)).toBe(true);
    expect(next.cross('left', 0)).toBe(false);
    const d = run(new Map([[0, 'toll']]), 3, {
      x: cabinet.railLeft + 1,
      dive: true,
      relics: ['savantMagritte', 'savantMobius', 'savantEuclid', 'apertureShift'],
      memory: { ...EMPTY_BOARD, hazardStacks: { 0: 4 } },
    });
    const cross = d.ledger.find((e) => e.kind === 'cross')!;
    expect(cross).toMatchObject({
      kind: 'cross',
      face: 1,
      from: 'left',
      tolled: true,
      ops: [{ kind: 'addMult', milli: -150 }],
      cash: 0,
    });
    expect(
      d.ledger.some((e) => e.kind === 'house' && e.action === 'block' && e.tick === cross.tick),
    ).toBe(true);
    expect(d.ledger.filter((e) => e.kind === 'relic' && e.tick === cross.tick)).toHaveLength(0);
  });
  it('dries each marked peg separately after one activation, and refills on the next drop', () => {
    const hazards = new Map<number, HazardId>([[0, 'wetInk']]);
    const l = houseLayout(cabinet, pegs, hazards);
    const [a, b] = [...l.ink.keys()];
    expect(l.ink.size).toBe(3);
    const h = createHouse(l, undefined, () => {});
    expect([h.wet(a!, 0), h.wet(a!, 1), h.wet(a!, 2), h.wet(b!, 2)]).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(createHouse(l, h.stacks, () => {}).wet(a!, 0)).toBe(false);
    const hits =
      Array.from({ length: 16 }, (_, seed) =>
        run(hazards, seed, { x: pegs[a!]!.x, discs: 5, launchSpacing: 0 }).ledger.filter(
          (e) => e.kind === 'contact' && e.pegId === a!,
        ),
      ).find((h) => h.length > 2) ?? [];
    expect(hits.length).toBeGreaterThan(2);
    expect(hits.slice(1).every((e) => 'ops' in e && !e.ops.length)).toBe(true);
  });
  it('holds the third distinct visitor and actually releases that chip one second later', () => {
    const d = run(new Map([[2, 'crowdGate']]), 367, { x: pegs[2]!.x, discs: 5, launchSpacing: 0 });
    const events = d.ledger.filter((e) => e.kind === 'house');
    const hold = events.find((e) => e.action === 'hold')!,
      release = events.find((e) => e.action === 'release')!;
    expect(hold).toBeDefined();
    let before = DISC_START;
    let charges = 0;
    for (const e of d.ledger) {
      if (!('ops' in e)) continue;
      if (e.kind === 'contact' && e.hazard === 'crowdGate') {
        if (e.discId === hold.discId && e.tick === hold.tick) {
          expect(e.ops).toEqual([{ kind: 'addMult', milli: -Math.round(before.multMilli * 0.15) }]);
          charges++;
        } else expect(e.ops).toEqual([]);
      }
      if (e.discId === hold.discId) before = e.after;
    }
    expect(charges).toBe(1);
    expect(release.discId).toBe(hold.discId);
    expect(release.tick - hold.tick).toBe(120);
    const track = d.tracks.find((t) => t.discId === hold.discId)!;
    expect(
      new Set(track.xs.slice(hold.tick - track.startTick + 1, release.tick - track.startTick - 1))
        .size,
    ).toBe(1);
  });
  it('blocks only extra activations until a physical landing opens the same catcher', () => {
    const id = pegs.at(-1)!.id;
    const hazards = new Map<number, HazardId>([[id, 'shutter']]);
    const l = houseLayout(cabinet, pegs, hazards);
    const [slab] = l.shutters.keys();
    const h = createHouse(l, undefined, () => {});
    expect([h.extra(slab!, 0), h.extra(slab!, 0), h.extra(slab!, 1)]).toEqual([true, true, false]);
    h.land(slab! - 1, 1);
    expect(h.extra(slab!, 1)).toBe(false);
    h.land(slab!, 1);
    expect(h.extra(slab!, 1)).toBe(true);
    let blocked = false,
      reopened = false;
    for (let seed = 0; seed < 40 && !(blocked && reopened); seed++) {
      const options = {
        x: chuteX(cabinet, 4),
        relics: ['savantDali'] as RelicId[],
        memory: { ...EMPTY_BOARD, hazardStacks: { [id]: 2 } },
      };
      const d = run(hazards, seed, options),
        baseline = run(new Map(), seed, options);
      for (const e of d.ledger) {
        if (e.kind !== 'house' || e.hazard !== 'shutter') continue;
        if (e.action === 'block') {
          blocked = true;
          const splash = (r: typeof d) =>
            r.ledger
              .filter((v) => v.kind === 'relic' && v.relic === 'savantDali' && v.tick === e.tick)
              .flatMap((v) => ('ops' in v ? v.ops : []));
          expect(splash(d)).not.toEqual(splash(baseline));
        }
        if (e.action === 'release') {
          reopened = true;
          expect(d.ledger.find((v) => v.kind === 'bin' && v.tick === e.tick)).toMatchObject({
            row: 'bottom',
            bin: slab,
          });
        }
      }
    }
    expect([blocked, reopened]).toEqual([true, true]);
  });
  it('balances opposing pan hits, then kicks across the board on the third net weight', () => {
    const l = houseLayout(cabinet, pegs, new Map([[1, 'counterweight']]));
    const h = createHouse(l, undefined, () => {}),
      [a, b] = [...l.pans.keys()].map((id) => pegs[id]!);
    const hit = (p: typeof a) => h.pan(p!, cabinet.width / 2, 0);
    expect([hit(a), hit(b), hit(a), hit(a), hit(a)]).toEqual([0, 0, 0, 0, 520]);
    expect([hit(b), hit(b), hit(b)]).toEqual([0, 0, -520]);
    const d = run(new Map([[1, 'counterweight']]), 2, {
      x: a!.x,
      memory: { ...EMPTY_BOARD, hazardStacks: { 1: -2 } },
    });
    expect(d.ledger.some((e) => e.kind === 'house' && e.action === 'tip')).toBe(true);
  });
  it('saves round charges and clears them when the next level starts', () => {
    const s = startContract(7);
    const save = decodeRun(
      encodeRun({ ...s, boardMemory: { ...EMPTY_BOARD, hazardStacks: { 6: 4 } } }),
    )!;
    expect(save.boardMemory?.hazardStacks).toEqual({ 6: 4 });
    const next = step(
      {
        ...save,
        phase: 'workshop',
        workshop: {
          nextRound: 2,
          pay: 0,
          draft: [],
          draftTaken: true,
          shopRelics: [],
          shopPart: null,
          rerolls: 0,
          pending: null,
          undo: [],
        },
      },
      { type: 'leaveWorkshop' },
    );
    expect(next.state.boardMemory?.hazardStacks).toEqual({});
  });
});
