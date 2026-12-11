import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cab } from '../cabinet.ts';
import {
  MACHINE_IDS,
  PLAN_IDS,
  VISITOR_IDS,
  VISITORS,
  type Visitor,
} from '../content/expansion.ts';
import { PHYSICS } from '../content/physics.ts';
import type { LedgerEvent } from '../events.ts';
import { encodeRun, decodeRun } from '../save/save.ts';
import { traceDrop } from '../scoreTrace.ts';
import { settle } from '../scoring.ts';
import { createGeometry, machinePoint } from '../sim/geometry.ts';
import { meterFor, zoneAt } from './aim.ts';
import { startContract, type RunState } from './state.ts';
import { step } from './step.ts';
import { encounter, rememberDrop, verdict, visitorFor } from './visitors.ts';

const pegs = buildPegs(cab);
function guest(visitor: Visitor): RunState {
  for (let seed = 1; seed < 500; seed++)
    if (visitorFor(seed, 4) === visitor)
      return {
        ...startContract(seed),
        cash: 20,
        round: 4,
        roundsCleared: 3,
        stage: 2,
        dropsLeft: 3,
      };
  throw Error('Missing visitor');
}
function play(run: RunState) {
  const meter = meterFor(run);
  let at = 500;
  while (zoneAt(meter, at)) at--;
  return step(run, { type: 'launch', at });
}
describe('Euclid’s Constructions', () => {
  const shop = play({ ...startContract(15), cash: 30, stage: 3, roundScore: 3000 }).state;
  const ramp = { type: 'construct', kind: 'incline', from: 2, to: 22 } as const;
  it('charges once, respects shared anchors, reach and slots, and undoes after a reload', () => {
    for (const bad of [{ from: 22, to: 2 }, { from: -1 }, { to: 2 }, { to: 70 }])
      expect(step(shop, { ...ramp, ...bad }).state).toBe(shop);
    expect(step({ ...shop, cash: 2 }, ramp).rejected).toBeTruthy();
    const first = step(shop, ramp).state;
    expect(first.cash).toBe(shop.cash - 3);
    expect(first.workshop?.draft).toEqual(shop.workshop?.draft);
    expect(step(first, { ...ramp, from: 1 }).state).toBe(first);
    const second = step(first, { ...ramp, kind: 'strip', from: 34, to: 55 }).state;
    expect(second.drawings).toHaveLength(2);
    expect(step(second, { ...ramp, from: 3, to: 16 }).state).toBe(second);
    const undone = step(decodeRun(encodeRun(second))!, { type: 'undo' }).state;
    expect(undone.drawings).toEqual(first.drawings);
    expect(undone.cash).toBe(first.cash);
    expect(
      decodeRun(encodeRun({ ...first, drawings: [{ ...first.drawings![0]!, left: 0 }] })),
    ).toBeNull();
  });
  it('expires on the third launch, even across stage changes', () => {
    let run = step(step(shop, ramp).state, { type: 'leaveWorkshop' }).state;
    expect(step(run, ramp).state).toBe(run);
    for (const n of [2, 1, 0]) {
      run = play({ ...run, roundScore: 9999 }).state;
      expect(run.drawings?.[0]?.left ?? 0).toBe(n);
      expect(decodeRun(encodeRun(run))?.drawings).toEqual(run.drawings);
    }
  });
  it.each(PLAN_IDS)('applies %s and cannot trap a chip in a route loop', (kind) => {
    const g = createGeometry(cab, pegs, [{ kind, from: 2, to: 3, left: 3 }], undefined);
    const a = pegs[2]!,
      b = pegs[3]!;
    const d = { id: 1, x: a.x, y: a.y, vx: 0, vy: 0 };
    let flips = 0;
    const advance = (t: number) => g.advance(d, t, () => flips++);
    if (kind === 'vesica') {
      expect(advance(0)).toBe(false);
      expect(d.vx).toBeGreaterThan(0);
      for (let t = 1; t < PHYSICS.tickHz; t++) advance(t);
      d.vx = 0;
      advance(PHYSICS.tickHz);
      expect(d.vx).toBe(0);
      d.id++;
      advance(PHYSICS.tickHz);
      expect(d.vx).toBeGreaterThan(0);
      return;
    }
    expect(advance(0)).toBe(true);
    for (let t = 1; t <= 250 && g.riding(d.id); t++) advance(t);
    expect(g.riding(d.id)).toBe(false);
    expect(flips).toBe(kind === 'strip' ? 1 : 0);
    expect(Math.abs(d.x - b.x)).toBeLessThan(42);
    Object.assign(d, { x: a.x, y: a.y });
    expect(advance(251)).toBe(false);
  });
  it('records a strip inversion as a gate flip, without awarding a crossing', () => {
    const result = step(
      { ...startContract(8), drawings: [{ kind: 'strip', from: 3, to: 22, left: 3 }] },
      { type: 'launch', at: 500 },
    );
    expect(result.aim?.zone).toBe('crit');
    expect(result.drop!.ledger.filter((e) => e.kind === 'gateFlip')).toMatchObject([
      { pegId: 22, discId: 0 },
      { pegId: 22, discId: 1 },
    ]);
    expect(result.drop!.stats.gateFlips).toBe(2);
    expect(result.drop!.stats.physicalCrossings).toBe(0);
  });
});
describe('Curator gallery frames', () => {
  const run: RunState = {
    ...startContract(1),
    round: 4,
    roundsCleared: 3,
    relics: ['steadyHand', 'frontispiece', 'dittoMark', 'heavyCoin'],
  };
  const launch = { type: 'launch', at: 400 } as const;
  it('leaves Frontispiece inside the gallery on seed 1 and keeps its physical slot for editions', () => {
    expect(encounter(run, cab).covered).toEqual([3, 0]);
    const result = step(run, launch);
    expect(result.state.relics).toEqual(run.relics);
    expect(result.drop!.ledger.filter((e) => e.kind === 'relic')).toEqual([]);
    expect(result.drop!.settlement.payout).toBe(328);
    const stamped = step(
      {
        ...run,
        cardStamps: { steadyHand: 'renaissance', frontispiece: 'euclidean', heavyCoin: 'abstract' },
      },
      launch,
    );
    expect(stamped.drop!.ledger.filter((e) => e.kind === 'relic')).toMatchObject([
      { relic: 'frontispiece', cardStamp: 'euclidean', slot: 1, read: 1 },
      { relic: 'dittoMark', slot: 2, read: 1 },
    ]);
  });
  it('does not promote Colophon when the last frame is covered', () => {
    const result = step(
      { ...run, relics: ['steadyHand', 'dittoMark', 'colophon', 'heavyCoin'] },
      launch,
    );
    expect(result.drop!.ledger.filter((e) => e.kind === 'relic')).toEqual([]);
  });
  it.each([
    { at: 400, read: 1, slot: 0, relics: ['frontispiece', 'heavyCoin', 'steadyHand', 'dittoMark'] },
    {
      at: 650,
      read: -1,
      slot: 3,
      relics: ['dittoMark', 'heavyCoin', 'steadyHand', 'frontispiece'],
    },
  ] as const)(
    'stops Ditto at a covered neighbor when reading in direction $read',
    ({ at, read, slot, relics }) => {
      const state = { ...run, dropIndex: 2, relics };
      expect(encounter(state, cab).covered).toEqual([1, 2]);
      const result = step(state, { type: 'launch', at });
      expect(result.drop!.ledger.filter((e) => e.kind === 'relic')).toMatchObject([
        { relic: 'frontispiece', slot, read },
      ]);
    },
  );
  it('keeps covered passives, upgrades and listeners silent', () => {
    const state: RunState = {
      ...run,
      relics: ['antipodeLauncher', 'frontispiece', 'colophon', 'heavyCoin'],
      relicRanks: { heavyCoin: 3, antipodeLauncher: 3 },
    };
    const plain = step({ ...run, relics: [] }, launch);
    const result = step(state, launch);
    expect(result.drop).toEqual(plain.drop);
    const hiddenDitto = step(
      { ...run, relics: ['steadyHand', 'savantDali', 'dittoMark', 'heavyCoin'], dropIndex: 3 },
      launch,
    );
    expect(hiddenDitto.drop!.ledger.filter((e) => e.kind === 'relic')).toMatchObject([
      { relic: 'savantDali', slot: 1, read: 1 },
    ]);
  });
});

describe('The House Always Wins', () => {
  it('schedules each visitor once per cycle and keeps boss rounds and Preview clear of the new overlaps', () => {
    expect(new Set([4, 8, 13, 18, 23, 28, 33, 38].map((r) => visitorFor(6, r)))).toEqual(
      new Set(VISITOR_IDS),
    );
    for (const round of [1, 2, 3, 5, 10, 15]) expect(visitorFor(6, round)).toBeNull();
    const run = startContract(6);
    expect(encounter({ ...run, round: 8 }, cab).machine).toBeNull();
    expect(encounter({ ...run, round: 2, stage: 3 }, cab).machine).toBeNull();
    expect(
      new Set(
        [3, 4, 5, 6, 7, 8].map((round) => encounter({ ...run, round, stage: 2 }, cab).machine),
      ),
    ).toEqual(new Set(MACHINE_IDS));
  });
  it.each(VISITOR_IDS)('replays %s exactly after reload and reconciles the ledger', (id) => {
    const run = guest(id);
    const result = play(run);
    expect(result).toEqual(play(decodeRun(encodeRun(run))!));
    const drop = result.drop!,
      trace = traceDrop(drop);
    expect(trace.cash).toBe(drop.cashEarned);
    expect(settle(trace.tally, drop.settlement.taxMilli)).toEqual(drop.settlement);
    expect(result.state.house).toEqual(rememberDrop(encounter(run, cab), drop.ledger));
  });
  it('prices and consumes a pass once, saving it before launch', () => {
    const run = guest('auctioneer');
    const bid = { type: 'bid', offer: 'premium' } as const;
    const paid = step(run, bid).state;
    expect(paid.cash).toBe(run.cash - 7);
    expect(step(paid, bid).state).toBe(paid);
    expect(step(startContract(15), bid).rejected).toBeTruthy();
    expect(step({ ...run, cash: 0 }, bid).rejected).toBeTruthy();
    const next = play(decodeRun(encodeRun(paid))!);
    expect(next.state.bid).toBeUndefined();
    expect(next.drop!.ledger.filter((e) => e.kind === 'verdict')).toMatchObject([
      { label: VISITORS.auctioneer.name, ops: [{ factorMilli: 1250 }] },
    ]);
  });
  it('counts only ordered landings and bounds deductions', () => {
    const bin = (bin: number): LedgerEvent => ({
      kind: 'bin',
      tick: 1,
      discId: 1,
      bin,
      face: 0,
      row: 'top',
      binOps: 0,
      ops: [],
      cash: 0,
      after: { chips: 20, multMilli: 1000 },
    });
    const plan = { ...encounter(guest('cartographer'), cab), route: [3, 1], column: 1 };
    const tally = { chips: 12, multMilli: 1000 };
    expect(rememberDrop(plan, [bin(1), bin(3)]).progress).toBe(1);
    expect(rememberDrop({ ...plan, progress: 1 }, [bin(1)]).progress).toBe(2);
    expect(verdict(plan, [bin(1)], tally).factor).toBe(800);
    expect(verdict({ ...plan, visitor: 'bookmaker' }, [bin(1)], tally).factor).toBe(700);
    expect(verdict({ ...plan, visitor: 'bookmaker' }, [bin(2)], tally).cash).toBe(2);
    expect(verdict({ ...plan, visitor: 'mimic', gain: 900 }, [], tally).factor).toBe(650);
    expect(verdict({ ...plan, visitor: 'mathematician' }, [], tally).factor).toBe(1000);
  });
  it('rotates covers, swaps prizes and returns both sockets after a loan', () => {
    const curator: RunState = {
      ...guest('curator'),
      relics: ['steadyHand', 'extraToken', 'twinHopper'],
    };
    const first = encounter(curator, cab).covered;
    expect(encounter({ ...curator, dropIndex: 1 }, cab).covered[0]).toBe(first[1]);
    expect(encounter({ ...guest('illusionist'), dropIndex: 1 }, cab).swapped).toBe(true);
    const collector: RunState = {
      ...guest('collector'),
      placements: [
        { pegId: 0, part: 'wormholePair' },
        { pegId: 6, part: 'wormholePair' },
      ],
    };
    expect(encounter(collector, cab).taken).toEqual([0, 6]);
    expect(play(collector).state.placements).toEqual(collector.placements);
  });
  it.each(MACHINE_IDS)('runs %s at the simulated position', (machine) => {
    const plan = { ...encounter(guest('curator'), cab), machine, center: 29, phase: 0 };
    const g = createGeometry(cab, pegs, [], plan);
    const p = machinePoint(plan, pegs, 0);
    const d = { id: 0, x: p.x - 10, y: p.y - 10, vx: 0, vy: 10 };
    g.advance(d, 0, () => {});
    switch (machine) {
      case 'horizon':
      case 'compass':
        expect(d.vx).toBeGreaterThan(0);
        break;
      case 'pendulum':
        expect(d.vx).toBeLessThan(0);
        break;
      case 'guillotine':
        expect(d.vy).toBeLessThan(0);
        break;
      case 'eclipse':
        expect(pegs.some((peg) => g.eclipsed(peg.id))).toBe(true);
        break;
      case 'entropy':
        g.update(900);
        expect(g.corroded(28)).toBe(true);
        expect(g.corroded(29)).toBe(false);
        expect(g.corroded(28)).toBe(false);
    }
  });
});
