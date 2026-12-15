import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  STARTER_CABINET as cabinet,
  EMPTY_BOARD,
  simulateDrop,
  chuteX,
  HAZARD_COUNTER,
  HAZARD_IDS,
  hazardGuards,
  turnaboutRate,
  startContract,
  encodeRun,
  decodeRun,
  draftOffers,
  packCards,
  shopOffers,
  encounter,
  isGuardPeg,
  type DropInput,
  type HazardId,
  type PartId,
  type RelicId,
  type RunState,
} from '../index.ts';
import { hazardDrain } from '../rules/hazards.ts';

const pegs = buildPegs(cabinet);
const x = pegs[2]!.x + 4;
const cases: Record<
  HazardId,
  { peg: number; source: number; seed: number; discs?: number; stack?: number; x?: number }
> = {
  rustPeg: { peg: 9, source: 2, seed: 1 },
  leechPeg: { peg: 10, source: 2, seed: 2 },
  rift: { peg: 2, source: 1, seed: 1 },
  crowdGate: { peg: 2, source: 1, seed: 367, discs: 5, x: pegs[2]!.x },
  toll: { peg: 0, source: 1, seed: 6, stack: 3, x: chuteX(cabinet, 0) },
  wetInk: { peg: 3, source: 2, seed: 1, discs: 5 },
  counterweight: { peg: 2, source: 1, seed: 1, stack: -2 },
  shutter: { peg: 71, source: 70, seed: 3, stack: 2, x: chuteX(cabinet, 4) },
};

function play(
  hazard: HazardId,
  mode: 'peg' | 'relic' | 'both' | 'neither',
  extra: Partial<DropInput> = {},
) {
  const f = cases[hazard];
  const relics: RelicId[] = mode === 'relic' || mode === 'both' ? ['turnabout'] : [];
  if (hazard === 'shutter') relics.push('savantDali');
  return simulateDrop({
    cabinet,
    seed: f.seed,
    x: f.x ?? x,
    discs: f.discs ?? 1,
    launchSpacing: 0,
    roundsCleared: 9,
    memory: { ...EMPTY_BOARD, hazardStacks: { [f.peg]: f.stack ?? 0 } },
    placements: new Map([
      [f.source, mode === 'peg' || mode === 'both' ? HAZARD_COUNTER[hazard] : 'mint'],
    ]),
    hazards: new Map([[f.peg, hazard]]),
    relics,
    ...extra,
  });
}
describe('hazard counters', () => {
  it.each(HAZARD_IDS)('guards %s on its real trigger and pays both sources once', (hazard) => {
    const { source, peg } = cases[hazard];
    for (const mode of ['peg', 'relic', 'both'] as const) {
      const d = play(hazard, mode);
      const saves = d.ledger.filter((e) => e.kind === 'guard');
      const pegPay = d.ledger.filter((e) => e.kind === 'transfer' && e.landingBonus);
      const relicPay = d.ledger.filter((e) => e.kind === 'relic' && e.landingBonus);
      if (mode !== 'relic') {
        expect(saves[0]).toMatchObject({
          part: HAZARD_COUNTER[hazard],
          pegId: source,
          hazardId: peg,
          hazard,
          bonusMilli: 500,
        });
        expect(pegPay).toHaveLength(1);
        expect(pegPay[0]).toMatchObject({
          part: HAZARD_COUNTER[hazard],
          pegId: source,
          discId: saves[0]!.discId,
          landingBonus: 500,
        });
      } else expect(saves).toHaveLength(0);
      if (mode !== 'peg') {
        expect(relicPay).toHaveLength(1);
        expect(relicPay[0]).toMatchObject({ relic: 'turnabout', landingBonus: 250 });
        expect(
          d.ledger.some(
            (e) => e.kind === 'relic' && e.relic === 'turnabout' && e.targetPeg === peg,
          ),
        ).toBe(true);
      } else expect(relicPay).toHaveLength(0);
      expect(
        d.ledger.some((e) => e.kind === 'house' && ['hold', 'block', 'tip'].includes(e.action)),
      ).toBe(false);
      expect(d.ledger.some((e) => e.kind === 'cross' && e.tolled)).toBe(false);
    }
  });
  it('refreshes a single portable shield and leaves the next exposed hit vulnerable', () => {
    const d = play('rustPeg', 'peg', {
      hazards: new Map([
        [9, 'rustPeg'],
        [16, 'leechPeg'],
      ]),
      roundsCleared: 0,
    });
    const hazards = d.ledger.filter((e) => e.kind === 'contact' && e.hazard);
    expect(
      d.ledger.filter((e) => e.kind === 'contact' && e.part === 'aegisPeg').length,
    ).toBeGreaterThan(1);
    expect(hazards[0]).toMatchObject({ pegId: 9, ops: [] });
    expect(hazards[1]).toMatchObject({ pegId: 16, lostMult: 300 });
  });
  it('preserves the shield behind Quotient and never banks an imaginary loss', () => {
    const d = play('rustPeg', 'peg', {
      seed: 26,
      placements: new Map([
        [2, 'aegisPeg'],
        [8, 'quotientPeg'],
        [55, 'badPressPeg'],
        [58, 'debtCollector'],
      ]),
      hazards: new Map([
        [9, 'rustPeg'],
        [16, 'leechPeg'],
      ]),
    });
    const saved = d.ledger.find((e) => e.kind === 'guard');
    expect(d.ledger.some((e) => e.kind === 'contact' && e.quotientLinks?.length)).toBe(true);
    expect(saved).toMatchObject({ hazard: 'leechPeg' });
    expect(d.memory.pressBank).toBeUndefined();
    expect(d.memory.pegs[58] ?? 0).toBe(0);
  });
  it('guards only adjacent posts and lets the highest rank claim each post once', () => {
    const sources = new Map<number, PartId>([
      [3, 'gyroscopePeg'],
      [1, 'gyroscopePeg'],
      [65, 'gyroscopePeg'],
    ]);
    const hazards = new Map<number, HazardId>([
      [2, 'rift'],
      [26, 'counterweight'],
    ]);
    expect([...hazardGuards(cabinet, sources, hazards)]).toEqual([[2, 1]]);
    const d = play('rift', 'peg', { placements: sources, ranks: [{ pegId: 3, rank: 3 }] });
    expect(d.ledger.find((e) => e.kind === 'guard')).toMatchObject({ pegId: 3, bonusMilli: 1000 });
    expect(d.ledger.some((e) => e.kind === 'eject')).toBe(false);
    expect(
      play('rift', 'peg', { placements: new Map([[65, 'gyroscopePeg']]) }).tracks[0]?.negadisc,
    ).toBeDefined();
  });
  it('removes the Rift field and dive only for Gyroscope, preserving a clean Turnabout crossing', () => {
    const gyro = play('rift', 'peg');
    const plain = play('rift', 'peg', { hazards: new Map() });
    expect(gyro.tracks).toEqual(plain.tracks);
    const d = play('rift', 'relic', { relics: ['turnabout', 'groundingStrap'] });
    expect(d.ledger.find((e) => e.kind === 'eject')).toMatchObject({ protectedByTurnabout: true });
    expect(d.tracks[0]?.negadisc).toBeUndefined();
    expect(d.memory.grounded).toBeFalsy();
  });
  it('restores repeat contacts that Wet Ink would have dried', () => {
    const d = play('wetInk', 'peg');
    const repeats = d.ledger.filter((e) => e.kind === 'contact' && e.pegId === 2);
    expect(repeats.length).toBeGreaterThan(1);
    expect(repeats.every((e) => 'ops' in e && e.ops.length > 0)).toBe(true);
    expect(d.ledger.filter((e) => e.kind === 'guard' && e.bonusMilli)).toHaveLength(1);
  });
  it.each(['crowdGate', 'toll'] as const)(
    'pays back the actual %s fee and does not bypass ordinary triggers',
    (hazard) => {
      const control = play(hazard, 'neither');
      expect(
        control.ledger.some(
          (e) => e.kind === 'house' && (e.action === 'hold' || e.action === 'block'),
        ),
      ).toBe(true);
      const reversed = play(hazard, 'relic');
      const refund = reversed.ledger.find(
        (e) => e.kind === 'relic' && e.relic === 'turnabout' && e.targetPeg !== undefined,
      );
      expect(refund).toMatchObject({ ops: [{ kind: 'addMult', milli: expect.any(Number) }] });
      if (refund?.kind !== 'relic') throw Error('No refund');
      const prior = reversed.ledger
        .slice(0, reversed.ledger.indexOf(refund))
        .findLast((e) => 'after' in e && e.discId === refund.discId);
      const mult = prior && 'after' in prior ? prior.after.multMilli : 1000;
      expect(refund.ops[0]).toEqual({ kind: 'addMult', milli: Math.round(mult * 0.15) });
    },
  );
  it('reverses both Double Drain portions without the Quotient cap and pays once per distinct type', () => {
    const d = play('rustPeg', 'relic', {
      seed: 2,
      boss: 'leechKing',
      hazards: new Map([
        [9, 'rustPeg'],
        [10, 'leechPeg'],
        [15, 'rustPeg'],
        [8, 'rustPeg'],
        [16, 'leechPeg'],
      ]),
      placements: new Map([
        [2, 'mint'],
        [7, 'badPressPeg'],
        [55, 'debtCollector'],
      ]),
      relicRanks: { turnabout: 3 },
    });
    let base = 0,
      mult = 1000,
      hits = 0;
    for (const e of d.ledger) {
      if (!('after' in e)) continue;
      if (e.kind === 'contact' && e.hazard) {
        hits++;
        const gain =
          e.hazard === 'rustPeg'
            ? 2 * (20 + hazardDrain(base, 500, 10))
            : 2 * (300 + hazardDrain(mult, 10000, 10));
        expect(e.ops[0]).toEqual(
          e.hazard === 'rustPeg'
            ? { kind: 'addChips', chips: gain }
            : { kind: 'addMult', milli: gain },
        );
        expect(e.credits?.[0]?.relic).toBe('turnabout');
      }
      base = e.after.chips;
      mult = e.after.multMilli;
    }
    expect(hits).toBeGreaterThan(2);
    expect(d.ledger.find((e) => e.kind === 'relic' && e.landingBonus)).toMatchObject({
      landingBonus: 1500,
    });
    expect(d.memory.pressBank).toBeUndefined();
    expect(d.memory.pegs[55] ?? 0).toBe(0);
  });
  it('keeps the full reversal when Safety Pin is manually aimed at the same drain', () => {
    const d = play('rustPeg', 'relic', {
      relics: ['turnabout', 'safetyPin'],
      exhibits: { choices: { safetyPin: [0, 9] } },
    });
    const hit = d.ledger.find((e) => e.kind === 'contact' && e.hazard === 'rustPeg');
    const ordinary = play('rustPeg', 'neither').ledger.find(
      (e) => e.kind === 'contact' && e.hazard === 'rustPeg',
    );
    if (ordinary?.kind !== 'contact' || !ordinary.lostBase) throw Error('Expected a real drain');
    expect(hit).toMatchObject({
      reversed: true,
      ops: [{ kind: 'addChips', chips: ordinary.lostBase }],
    });
    expect(
      d.ledger.some((e) => e.kind === 'relic' && e.relic === 'safetyPin' && e.targetPeg === 9),
    ).toBe(true);
  });
  it('lets the Curator fully suppress Turnabout and leaves red launches alone', () => {
    for (const hazard of HAZARD_IDS) {
      const hidden = { ...encounter(startContract(9), cabinet), covered: [0] };
      for (const extra of [{ encounter: hidden }, { dive: true }]) {
        const off = play(
          hazard,
          'neither',
          'dive' in extra ? extra : { encounter: { ...hidden, covered: [] } },
        );
        const covered = play(hazard, 'relic', extra);
        expect(covered.settlement, hazard).toEqual(off.settlement);
        expect(covered.tracks, hazard).toEqual(off.tracks);
        expect(covered.ledger.some((e) => e.kind === 'relic' && e.relic === 'turnabout')).toBe(
          false,
        );
      }
    }
  });
  it('offers counters as their hazards arrive and keeps new ranks across saves', () => {
    const early = new Set<PartId>(),
      late = new Set<PartId>(),
      shelf = new Set<PartId>();
    let dealt = false;
    for (let seed = 0; seed < 200; seed++) {
      for (const p of draftOffers(seed, 2, [])) if (isGuardPeg(p)) early.add(p);
      for (const p of draftOffers(seed, 10, [])) if (isGuardPeg(p)) late.add(p);
      for (const o of shopOffers(seed, 10, 0, []))
        if (o.kind === 'part' && isGuardPeg(o.part)) shelf.add(o.part);
      if (packCards(seed, 'relic', 10, 0, []).includes('turnabout')) dealt = true;
    }
    expect(early).toEqual(new Set(['aegisPeg']));
    expect(late).toEqual(new Set(Object.values(HAZARD_COUNTER)));
    expect(shelf).toEqual(late);
    expect(dealt).toBe(true);
    const run: RunState = {
      ...startContract(5),
      relics: ['turnabout'],
      relicRanks: { turnabout: 3 },
      placements: [...late].map((part, pegId) => ({ pegId, part, rank: 3 })),
    };
    expect(decodeRun(encodeRun(run))).toEqual(run);
    expect([0, 1, 2, 3].map(turnaboutRate)).toEqual([250, 350, 500, 750]);
  });
});
