import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet } from '../cabinet.ts';
import { AIM } from '../content/aim.ts';
import { BOSS_IDS, BOSS_PLAN, BOSSES, type BossId } from '../content/bosses.ts';
import { ECONOMY, ROUNDS } from '../content/contract.ts';
import type { PartId } from '../content/parts.ts';
import { deriveSeed } from '../rng.ts';
import { simulateDrop, type DropInput } from '../sim/simulateDrop.ts';
import { meterFor } from './aim.ts';
import { plantHazards } from './hazards.ts';
import { bossFor, isBossRound, roundInfo, startContract, type RunState } from './state.ts';
import { step } from './step.ts';

const pegs = buildPegs(cabinet);

/** The first seed whose round-5 boss is `boss`. */
const seedWith = (boss: BossId): number => {
  for (let seed = 1; ; seed++) if (bossFor(seed, 5) === boss) return seed;
};

describe('boss rounds', () => {
  it('come at rounds 5 and 10, then every fifth Endless round', () => {
    const bosses = Array.from({ length: 30 }, (_, i) => i + 1).filter(isBossRound);
    expect(bosses).toEqual([5, 10, 15, 20, 25, 30]);
    expect(ROUNDS.length).toBe(10);
  });

  it('draw every boss across runs, never the same boss twice running', () => {
    const seen = new Set<BossId>();
    for (let seed = 0; seed < 400; seed++) {
      const order = [5, 10, 15, 20].map((r) => bossFor(seed, r)!);
      order.forEach((boss, i) => {
        seen.add(boss);
        if (i > 0) expect(boss).not.toBe(order[i - 1]);
      });
      expect(bossFor(seed, 4)).toBeNull();
    }
    expect([...seen].sort()).toEqual([...BOSS_IDS].sort());
  });

  it('name the round and brief it from the boss', () => {
    const seed = seedWith('seamstress');
    expect(roundInfo(5, seed)).toMatchObject({
      name: 'Dead Seam',
      boss: 'seamstress',
      rule: null,
    });
    expect(roundInfo(5, seed).brief).toContain(BOSSES.seamstress.summary);
    expect(roundInfo(5, seedWith('auditor')).rule).toBe('parityAudit');
    expect(roundInfo(4, seed).boss).toBeNull();
  });

  it('pay a bounty on top of the clear', () => {
    const seed = seedWith('blank');
    const before = { ...startContract(seed), round: 5, stage: 3 as const, roundScore: 999_999 };
    const after = { ...startContract(seed), round: 4, stage: 3 as const, roundScore: 999_999 };
    const meterSafe = (s: RunState) => {
      const zones = meterFor(s).zones;
      for (let at = 0; at <= AIM.span; at++)
        if (!zones.some((z) => at >= z.from && at < z.to)) return at;
      throw new Error('no safe stop');
    };
    const boss = step(before, { type: 'launch', at: meterSafe(before) }).state;
    const plain = step(after, { type: 'launch', at: meterSafe(after) }).state;
    expect(boss.workshop!.pay - plain.workshop!.pay).toBe(BOSS_PLAN.bounty);
    expect(plain.workshop!.pay).toBe(ECONOMY.clearCash + (plain.dropsLeft ?? 0));
  });
});

describe('boss rules', () => {
  const base: DropInput = {
    cabinet,
    placements: new Map<number, PartId>(),
    x: cabinet.railLeft + 8,
    seed: deriveSeed(3, 'drop', 5, 0),
  };
  const crossing = (() => {
    for (let s = 0; s < 200; s++) {
      const input = { ...base, seed: deriveSeed(s, 'drop', 5, 0) };
      if (simulateDrop(input).stats.physicalCrossings > 0) return input;
    }
    throw new Error('no crossing drop');
  })();

  it('the Seamstress: crossings score nothing', () => {
    const drop = simulateDrop({ ...crossing, boss: 'seamstress' });
    const crosses = drop.ledger.filter((e) => e.kind === 'cross');
    expect(crosses.length).toBeGreaterThan(0);
    for (const e of crosses) expect(e.ops).toEqual([]);
  });

  it('the Blank: plain pegs score half', () => {
    const plain = simulateDrop(base);
    const blank = simulateDrop({ ...base, boss: 'blank' });
    const first = (d: typeof plain) =>
      d.ledger.find((e) => e.kind === 'contact' && !e.part && !e.hazard)!;
    const one = first(plain);
    const half = first(blank);
    expect('ops' in one && 'ops' in half).toBe(true);
    if ('ops' in one && 'ops' in half) {
      const amount = (op: (typeof one.ops)[number]) =>
        op.kind === 'addChips' ? op.chips : op.kind === 'addMult' ? op.milli : op.factorMilli;
      expect(half.ops.map(amount)).toEqual(one.ops.map((op) => Math.floor((amount(op) + 1) / 2)));
    }
  });

  it('the Leech King: every hazard takes twice as much', () => {
    // A board of Leech Pegs: each touch takes 0.30 multiplier, twice over under the King.
    const hazards = new Map(pegs.map((p) => [p.id, 'leechPeg' as const]));
    const plain = simulateDrop({ ...base, hazards });
    const king = simulateDrop({ ...base, hazards, boss: 'leechKing' });
    const ops = (d: typeof plain) =>
      d.ledger.find((e) => e.kind === 'contact' && e.hazard === 'leechPeg');
    const one = ops(plain)!;
    const two = ops(king)!;
    expect('ops' in one && 'ops' in two).toBe(true);
    if ('ops' in one && 'ops' in two) expect(two.ops).toEqual([...one.ops, ...one.ops]);
  });

  it('the Leech King: plants two extra Leech Pegs', () => {
    const plain = plantHazards(7, 5, cabinet, []);
    const king = plantHazards(7, 5, cabinet, [], 'leechKing');
    expect(king).toHaveLength(plain.length + BOSSES.leechKing.params.extraLeeches);
    for (const h of plain) expect(king).toContainEqual(h);
    expect(new Set(king.map((h) => h.pegId)).size).toBe(king.length);
  });

  it('the Tyrant: a faster meter with two extra red zones', () => {
    const seed = seedWith('tyrant');
    const tyrant: RunState = { ...startContract(seed), round: 5 };
    const calm: RunState = { ...startContract(seedWith('blank')), round: 5 };
    const red = (s: RunState) => meterFor(s).zones.filter((z) => z.kind === 'red').length;
    expect(red(tyrant)).toBe(red(calm) + BOSSES.tyrant.params.extraRedZones);
    expect(meterFor(tyrant).sweepMs).toBeLessThan(meterFor(calm).sweepMs);
  });

  it('the Pendulum: leans discs left, then right', () => {
    const centre = { ...base, x: cabinet.width / 2, seed: deriveSeed(9, 'drop', 5, 0) };
    // Leaning left, a disc launched from the centre goes out through the left rail first.
    const firstRail = (lean: -1 | 1) => {
      let left = 0;
      for (let s = 0; s < 40; s++) {
        const drop = simulateDrop({
          ...centre,
          seed: deriveSeed(s, 'drop', 5, 0),
          boss: 'pendulum',
          lean,
        });
        const cross = drop.ledger.find((e) => e.kind === 'cross');
        if (cross && 'from' in cross && cross.from === 'left') left++;
      }
      return left;
    };
    expect(firstRail(-1)).toBeGreaterThan(firstRail(1) + 10);
  });
});

describe('bosses on a board with every socket occupied', () => {
  const placements = new Map(pegs.map((p) => [p.id, 'mint' as const]));
  const landing = (boss: BossId | null, seed: number) => {
    const result = simulateDrop({ cabinet, placements, x: 100, seed, boss });
    expect(result.spent).toEqual([]);
    return result.ledger.find((e) => e.kind === 'bin')!;
  };
  it('charges outer slots at Customs and drains each landing under Double Drain', () => {
    const outer = landing(null, 2);
    const inside = landing(null, 7);
    expect(outer.bin).toBe(0);
    expect(inside.bin).toBe(2);
    expect(landing('customsHouse', 2).ops).toEqual([
      ...outer.ops,
      { kind: 'mulMult', factorMilli: 500 },
    ]);
    expect(landing('customsHouse', 7).ops).toEqual(inside.ops);
    expect(landing('leechKing', 7).ops).toEqual([
      ...inside.ops,
      { kind: 'mulMult', factorMilli: 800 },
    ]);
    expect(placements.size).toBe(pegs.length);
  });
  it('halves only the multiplier bonus on direct Dull Steel landings', () => {
    expect(landing(null, 2).ops[0]).toEqual({ kind: 'mulMult', factorMilli: 1500 });
    expect(landing('blank', 2).ops[0]).toEqual({ kind: 'mulMult', factorMilli: 1250 });
    expect(landing('blank', 7).ops).toEqual(landing(null, 7).ops);
  });
});
