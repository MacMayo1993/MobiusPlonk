import { describe, it, expect } from 'vitest';
import {
  EXHIBITS,
  buildPegs,
  STARTER_CABINET as cabinet,
  traceDrop,
  rememberPath,
  rotatedBins,
  refundFor,
  encounter,
  startContract,
  simulateDrop,
  ScoreReplay,
  type Exhibit,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type PartId,
} from '../index.ts';
import { bounceBand } from './band.ts';
const pegs = buildPegs(cabinet);
const heavy = new Map<number, PartId>(pegs.map((p) => [p.id, p.row % 2 ? 'furnace' : 'ballast']));
const base: DropInput = { seed: 1, discs: 2, x: pegs[2]!.x + 2, cabinet, placements: new Map() };
const run = (id: Exhibit, opts: Partial<DropInput> = {}) =>
  simulateDrop({ ...base, relics: [id], ...opts });
const events = (d: DropResult, id: Exhibit) =>
  d.ledger.filter(
    (e): e is Extract<LedgerEvent, { kind: 'relic' }> => e.kind === 'relic' && e.relic === id,
  );
describe('gallery exhibits', () => {
  it('replays every payment, transfer and stake identically at every rank with tracks on and off', () => {
    const previous = simulateDrop({ ...base, placements: heavy });
    const trace = rememberPath(previous);
    for (const id of Object.keys(EXHIBITS) as Exhibit[]) {
      for (let rank = 0; rank < 4; rank++) {
        const spec: Partial<DropInput> = {
          wallet: 10,
          seed: rank + 1,
          relicRanks: { [id]: rank },
          placements: rank % 2 ? heavy : new Map(),
          exhibits: {
            trace,
            choices: { rubberBand: [2, 3], allIn: [8], vanishingPoint: [2], carousel: [1] },
          },
        };
        const d = run(id, spec);
        const replay = new ScoreReplay();
        for (const event of d.ledger) {
          replay.begin(event);
          if ('ops' in event) {
            const actual = replay.apply(event.ops);
            if (actual.chips !== event.after.chips || actual.multMilli !== event.after.multMilli)
              throw Error(id + ' mismatched ledger at ' + event.tick);
          }
        }
        expect(traceDrop(d).cash).toBe(d.cashEarned);
        const fast = run(id, { ...spec, recordTracks: false });
        expect(fast.ledger, id).toEqual(d.ledger);
        expect(fast.settlement).toEqual(d.settlement);
      }
    }
  }, 30000);
  it('leaves the physical column and centre intact when rotating awards and skips the first catcher entirely', () => {
    const bins = cabinet.bins;
    const rotated = rotatedBins(bins, 1);
    expect(rotated[1]!.effect).toEqual(bins[0]!.effect);
    expect(rotated.map((b) => b.centre)).toEqual(bins.map((b) => b.centre));
    expect(rotatedBins(rotated, -1)).toEqual(bins);
    const d = run('trapdoor');
    const ret = events(d, 'trapdoor');
    expect(ret).toHaveLength(1);
    expect(ret[0]!.ops).toHaveLength(0);
    expect(
      d.ledger.some(
        (e) => e.kind === 'bin' && e.tick === ret[0]!.tick && e.discId === ret[0]!.discId,
      ),
    ).toBe(false);
    expect(d.ledger.filter((e) => e.kind === 'bin')).toHaveLength(2);
    const landed = d.ledger.find((e) => e.kind === 'bin')!;
    const called = run('calledShot', {
      relics: ['trapdoor', 'calledShot'],
      exhibits: { choices: { calledShot: [landed.bin] } },
    });
    expect(events(called, 'calledShot').map((e) => e.ops)).toEqual([
      [{ kind: 'addChips', chips: 40 }],
    ]);
  });
  it('debits only the opening Glass Cannon bonus on each chip and gives no bonus to a split child', () => {
    const d = run('glassCannon');
    for (const id of [0, 1]) {
      const bonuses = events(d, 'glassCannon').filter((e) => e.discId === id);
      expect(bonuses).toHaveLength(9);
      expect(bonuses.flatMap((e) => e.ops.map((op) => op.kind === 'addMult' && op.milli))).toEqual([
        2000,
        ...Array<number>(8).fill(-250),
      ]);
    }
    const cut = run('mobiusScissors', { relics: ['glassCannon', 'mobiusScissors'], discs: 1 });
    expect(events(cut, 'glassCannon').every((e) => !e.discId)).toBe(true);
    const moves = traceDrop(cut).events.filter(
      ({ event: e }) => e.kind === 'relic' && e.relic === 'mobiusScissors',
    );
    expect(moves).toHaveLength(2);
    const [a, b] = [moves[0]!, moves[1]!];
    expect(a.after.chips + b.after.chips).toBe(a.before.chips);
    expect(b.after.chips).toBe(Math.floor(a.before.chips / 2));
    expect(a.after.multMilli).toBe(a.before.multMilli);
    expect(b.after.multMilli).toBe(1000);
  });
  it('exchanges mult once while leaving each chip its base, and respects a disabled frame', () => {
    const d = run('tradingPlaces', { placements: heavy, seed: 4 });
    const swaps = traceDrop(d).events.filter(
      ({ event: e }) => e.kind === 'relic' && e.relic === 'tradingPlaces',
    );
    expect(swaps).toHaveLength(2);
    expect(swaps[0]!.before.multMilli).not.toBe(swaps[1]!.before.multMilli);
    swaps.forEach((a, i) => {
      expect(a.before.chips).toBe(a.after.chips);
      expect(a.after.multMilli).toBe(swaps[1 - i]!.before.multMilli);
    });
    const off = run('tradingPlaces', {
      placements: heavy,
      seed: 4,
      exhibits: { choices: { tradingPlaces: [0] } },
    });
    expect(events(off, 'tradingPlaces')).toHaveLength(0);
  });
  it('limits sharing on both recipients, passes only one token and pulls only once', () => {
    const shared = events(run('quantumEntanglement'), 'quantumEntanglement');
    expect(shared.length).toBeGreaterThan(1);
    for (const id of [0, 1]) {
      const credits = shared.filter((e) => e.discId === id);
      expect(credits.every((e) => e.partnerId === 1 - id)).toBe(true);
      expect(
        credits
          .flatMap((e) => e.ops)
          .reduce((s, o) => s + (o.kind === 'addChips' ? o.chips : 0), 0),
      ).toBeLessThanOrEqual(60);
    }
    const potato = events(run('hotPotato', { seed: 2 }), 'hotPotato');
    expect(potato.filter((e) => e.ops.length)).toHaveLength(1);
    expect(potato[0]!.note).toBe('Token');
    expect(events(run('binaryStar'), 'binaryStar')).toHaveLength(1);
  });
  it('never issues another token after the first holder has cashed out', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const d = run('hotPotato', { seed, discs: 5 });
      expect(events(d, 'hotPotato').filter((e) => e.ops.length).length).toBeLessThanOrEqual(1);
    }
  });
  it('limits pulse relics to two real specials without adding a physical chip', () => {
    for (const id of ['antipodalTwins', 'supernova'] as const) {
      const d = run(id, { placements: heavy });
      const pulses = d.ledger.filter((e) => e.kind === 'pulse' && e.pulseRelic === id);
      expect(pulses).toHaveLength(2);
      expect(d.tracks).toHaveLength(2);
      expect(rememberPath(d).prints.every((h) => d.ledger[h.event]!.kind === 'contact')).toBe(true);
    }
  });
  it('only counts real wraps, gives each chip at most one reflection and ignores Dead Seam', () => {
    const d = run('windingNumber', { seed: 2 });
    expect(events(d, 'windingNumber')[0]!.ops).toEqual([{ kind: 'addMult', milli: 200 }]);
    expect(
      events(run('windingNumber', { seed: 2, boss: 'seamstress' }), 'windingNumber'),
    ).toHaveLength(0);
    const reflected = events(run('kleinBottle'), 'kleinBottle');
    expect(reflected.length).toBeGreaterThan(0);
    expect(new Set(reflected.map((e) => e.discId)).size).toBe(reflected.length);
  });
  it('keeps trace rewards separate from the new route and consumes a marked peg only once', () => {
    const trace = rememberPath(run('wetPaint', { discs: 1 }));
    const hit = trace.paint[0]!;
    const marked = {
      ...hit,
      base: 999,
      loss: 999,
      drain: 5000,
      face: hit.face === 0 ? (1 as const) : (0 as const),
    };
    expect(refundFor(marked)).toEqual({ base: 60, mult: 600 });
    const d = run('wetPaint', {
      discs: 1,
      relics: ['wetPaint', 'stencil', 'badPress', 'afterimage'],
      exhibits: {
        trace: { ...trace, paint: [marked], prints: [marked], refunds: [marked] },
        choices: { stencil: [hit.event, hit.peg], badPress: [hit.event, hit.peg] },
      },
    });
    expect(events(d, 'wetPaint')).toHaveLength(1);
    expect(events(d, 'badPress')).toHaveLength(1);
    expect(events(d, 'stencil').map((e) => e.ops)).toEqual([[{ kind: 'addChips', chips: 35 }]]);
    const tiers = events(d, 'afterimage');
    expect(tiers).toHaveLength(3);
    expect(new Set(tiers.map((e) => pegs[e.targetPeg!]!.row)).size).toBe(3);
    expect(rememberPath(d).trail.length).toBeLessThanOrEqual(12);
    expect(
      events(
        run('bookmark', { dive: true, exhibits: { trace, choices: { bookmark: [hit.event] } } }),
        'bookmark',
      ),
    ).toHaveLength(0);
  });
  it('keeps protection ahead of Fruit, gives no refund on a reversal and suppresses covered cards', () => {
    const hazards = new Map([[2, 'rustPeg' as const]]);
    const opts = { hazards, discs: 1, exhibits: { choices: { forbiddenFruit: [2] } } };
    const d = run('forbiddenFruit', opts);
    expect(events(d, 'forbiddenFruit')).toHaveLength(1);
    const first = d.ledger.findIndex((e) => e.kind === 'contact' && e.pegId === 2);
    expect(rememberPath(d).refunds.some((h) => h.event === first)).toBe(false);
    const protectedDrop = run('forbiddenFruit', {
      ...opts,
      placements: new Map([[3, 'quotientPeg']]),
    });
    expect(events(protectedDrop, 'forbiddenFruit')).toHaveLength(0);
    const covered = run('glassCannon', {
      encounter: { ...encounter(startContract(1), cabinet), covered: [0] },
    });
    expect(covered.ledger).toEqual(simulateDrop(base).ledger);
  });
  it('sweeps a fast chip against the finite band and leaves a departing chip alone', () => {
    const a = pegs[2]!,
      b = pegs[3]!;
    const x = (a.x + b.x) / 2;
    const body = { x, y: a.y + 30, vx: 0, vy: 4000 };
    expect(bounceBand(body, x, a.y - 20, a, b, 10)).toBe(true);
    expect(body.vy).toBeLessThan(0);
    expect(bounceBand(body, x, body.y, a, b, 10)).toBe(false);
    expect(
      bounceBand({ ...body, x: b.x + 10, vy: 2000, y: a.y + 30 }, b.x + 10, a.y - 20, a, b, 10),
    ).toBe(false);
  });
});
