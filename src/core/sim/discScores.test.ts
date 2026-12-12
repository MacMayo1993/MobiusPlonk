import { describe, expect, it } from 'vitest';
import {
  applyOps,
  buildPegs,
  DISC_START,
  DiscScores,
  mulMilli,
  PARTS,
  RELICS,
  ScoreReplay,
  settle,
  simulateDrop,
  STARTER_CABINET as cabinet,
  type DropInput,
  type PartId,
  type Tally,
} from '../index.ts';

const pegs = buildPegs(cabinet);
const play = (options: Partial<DropInput> = {}) =>
  simulateDrop({
    cabinet,
    seed: 1,
    x: pegs[2]!.x + 4,
    discs: 3,
    crit: true,
    launchSpacing: 5,
    placements: new Map(),
    ...options,
  });
const topRow = (part: PartId) => new Map(pegs.filter((p) => !p.row).map((p) => [p.id, part]));

describe('personal scoring', () => {
  it('carries red mult into every later blue hit and the final bin on the same PLONK', () => {
    const drop = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
    const crosses = drop.ledger.filter((e) => e.kind === 'cross');
    expect(crosses).toMatchObject([
      { face: 1, after: { chips: 127, multMilli: 1250 } },
      { face: 0, after: { chips: 142, multMilli: 1950 } },
    ]);
    // Three red hits earn +0.45, then the return rail adds +0.25.
    const contacts = drop.ledger.filter((e) => e.kind === 'contact');
    expect(contacts.findLast((e) => e.face === 1)?.after).toEqual({ chips: 127, multMilli: 1700 });
    const blue = contacts.filter((e) => e.tick > crosses[1]!.tick);
    expect(blue).toHaveLength(11);
    for (const hit of blue) expect(hit).toMatchObject({ face: 0, after: { multMilli: 1950 } });
    // 230 base × 1.95 carried mult × 4 catcher.
    expect(drop.discScores).toEqual([{ discId: 0, chips: 230, multMilli: 7800, points: 1794 }]);
    expect(drop.settlement.payout).toBe(1794);
  });

  it('only doubles the PLONK that hit a multiplier, including after a sibling has landed', () => {
    const book = new DiscScores();
    book.accounts.set(0, { chips: 200, multMilli: 2000 });
    book.accounts.set(1, { chips: 100, multMilli: 5000 });
    book.accounts.set(2, { chips: 300, multMilli: 3000 });
    expect(settle(book.total()).raw).toBe(1800);
    book.accounts.set(0, applyOps(book.get(0), [{ kind: 'mulMult', factorMilli: 2000 }]));
    expect(settle(book.total()).raw).toBe(2200);
    book.accounts.set(0, applyOps(book.get(0), [{ kind: 'addChips', chips: -999 }]));
    expect(settle(book.total()).raw).toBe(1400);
    book.open(3);
    expect(book.get(3)).toEqual({ chips: 8, multMilli: 1000 });
  });

  it('rounds each chip before summing and applies global factors and tax once', () => {
    const book = new DiscScores();
    for (const id of [0, 1]) book.accounts.set(id, { chips: 3, multMilli: 1500 });
    expect(settle({ ...book.total(), mirrorFactor: 1500 }, 500)).toEqual({
      raw: 15,
      taxMilli: 500,
      payout: 8,
    });
    const plain = play(),
      stamped = play({ cardStamps: { steadyHand: 'abstract' }, relics: ['steadyHand'] });
    expect(stamped.discScores).toEqual(plain.discScores);
    const edition = stamped.ledger.find((e) => e.kind === 'relic' && e.cardStamp === 'abstract');
    expect(edition).toMatchObject({ global: true });
    expect(stamped.settlement.raw).toBe(mulMilli(plain.settlement.raw, 1250));
  });

  it('tracks splits, rail flips, pulses, direct drains and catches by id, even without rendered tracks', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const result = play({
        seed,
        recordTracks: false,
        placements: new Map([
          [8, 'chainBell'],
          [14, 'splitterPrism'],
        ]),
        hazards: new Map([
          [2, 'rustPeg'],
          [9, 'leechPeg'],
        ]),
        relics: ['savantGalton', 'brassResonance'],
      });
      const states = new Map<number, Tally>();
      for (const e of result.ledger) {
        if (e.kind === 'launch') states.set(e.discId, DISC_START);
        if ('twinId' in e && e.twinId !== undefined) states.set(e.twinId, DISC_START);
        if (!('ops' in e) || e.global) continue;
        seen.add(e.kind === 'contact' && e.hazard ? e.hazard : e.kind);
        const state = states.get(e.discId)!;
        const next = applyOps(state, e.ops);
        expect(e.after).toEqual(next);
        states.set(e.discId, next);
        const total = [...states.values()].reduce((sum, t) => sum + settle(t).raw, 0);
        expect(settle(e.dropAfter ?? e.after).raw).toBe(total);
      }
      expect(result.discScores.length).toBe(states.size);
      expect(result.settlement.raw).toBe(
        [...states.values()].reduce((sum, t) => sum + settle(t).raw, 0),
      );
    }
    for (const kind of ['bin', 'pulse', 'rustPeg', 'leechPeg', 'cross', 'relic'])
      expect(seen.has(kind), kind).toBe(true);
  });

  it('folds each fusion partner into one fresh base before paying Violet Fusion', () => {
    const drop = play({ relics: ['violetFusion'] });
    const last = new Map<number, Tally>();
    let count = 0;
    for (const e of drop.ledger) {
      if (!('ops' in e)) continue;
      if (e.kind === 'relic' && e.fusion) {
        const base =
          settle(last.get(e.discId) ?? DISC_START).raw +
          settle(last.get(e.fusion.otherId) ?? DISC_START).raw;
        expect(e.after).toEqual({
          chips: base + RELICS.violetFusion.params.chips,
          multMilli: 1500,
        });
        expect(drop.discScores.some((s) => s.discId === e.fusion!.otherId)).toBe(false);
        count++;
      }
      last.set(e.discId, e.after);
    }
    expect(count).toBeGreaterThan(0);
    expect(drop.discScores).toHaveLength(drop.stats.discs - count);
  });

  it('crowns one winner, without multiplying the other payouts', () => {
    const before = play().discScores;
    const best = [...before].sort((a, b) => b.points - a.points)[0]!;
    const after = play({ relics: ['kingmaker'] });
    expect(after.ledger.filter((e) => e.kind === 'relic' && e.relic === 'kingmaker')).toMatchObject(
      [{ discId: best.discId }],
    );
    for (const score of after.discScores) {
      const original = before.find((s) => s.discId === score.discId)!;
      expect(score.multMilli).toBe(original.multMilli * (score.discId === best.discId ? 2 : 1));
    }
  });

  it.each(['vampirePeg', 'equalizerPeg'] as const)(
    '%s transfers base without creating extra points',
    (part) => {
      const drop = play({ placements: topRow(part) });
      let net = 0,
        credits = 0;
      for (const e of drop.ledger) {
        if (e.kind !== 'transfer') {
          expect(net).toBe(0);
          continue;
        }
        for (const op of e.ops)
          if (op.kind === 'addChips') {
            net += op.chips;
            if (op.chips > 0) credits++;
            expect(e.after.chips).toBeGreaterThanOrEqual(0);
          }
      }
      expect(credits).toBeGreaterThan(0);
      expect(net).toBe(0);
    },
  );

  it('shares Conductor with a neighbor and never echoes the transfer back', () => {
    const drop = play({ placements: topRow('conductorPeg') });
    const transfers = drop.ledger.filter((e) => e.kind === 'transfer');
    expect(transfers.length).toBeGreaterThan(0);
    for (const event of transfers) {
      expect(event.discId).not.toBe(event.fromId);
      expect(event.ops).toEqual([{ kind: 'addMult', milli: 400 }]);
    }
  });

  it('only a charged parent grants an inheritance, without draining its own account', () => {
    const placements = topRow('inheritancePeg');
    for (const p of pegs) if (p.row === 1) placements.set(p.id, 'splitterPrism');
    const drop = play({ placements });
    const replay = new ScoreReplay();
    let count = 0;
    for (const e of drop.ledger) {
      const before = replay.begin(e);
      if (e.kind === 'transfer') {
        expect(before).toEqual(DISC_START);
        const parent = settle(replay.scores.get(e.fromId)).raw;
        expect(e.after.chips).toBe(8 + Math.min(500, mulMilli(parent, 500)));
        count++;
      }
      if ('ops' in e) replay.apply(e.ops);
    }
    expect(count).toBeGreaterThan(0);
  });

  it('Compound banks the rounded score at most once per PLONK', () => {
    const drop = play({ seed: 2, placements: new Map(pegs.map((p) => [p.id, 'compoundPeg'])) });
    const prev = new Map<number, Tally>(),
      banked = new Set<number>();
    for (const e of drop.ledger) {
      if (!('after' in e)) continue;
      if (e.kind === 'contact' && e.compounded) {
        expect(banked.has(e.discId)).toBe(false);
        expect(prev.get(e.discId)!.multMilli).toBeGreaterThan(1000);
        expect(e.after).toEqual({
          chips: settle(prev.get(e.discId)!).raw + PARTS.compoundPeg.params.chips,
          multMilli: 1000,
        });
        banked.add(e.discId);
      }
      prev.set(e.discId, e.after);
    }
    expect(banked.size).toBeGreaterThan(0);
  });
});
