import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  deriveSeed,
  EMPTY_BOARD,
  placementMap,
  settle,
  startContract,
  step,
  PARTS,
  simulateDrop,
  STARTER_CABINET as cabinet,
  ScoreReplay,
  type DropInput,
  type PartId,
  type StampId,
} from '../core/index.ts';
import {
  describe as describeEvent,
  dropReceipt,
  galleryTag,
  lineText,
  opsText,
  sharesOf,
} from './receipt.ts';

const pegs = buildPegs(cabinet);
const at = (row: number, col: number) => pegs.find((p) => p.row === row && p.col === col)!;

/** A busy board: copiers, echoes, multipliers, stamps on parts and plain pegs, a hazard. */
const placements = new Map<number, PartId>([
  [at(0, 2).id, 'echoChamber'],
  [at(1, 2).id, 'scalingCore'],
  [at(1, 1).id, 'tracingPeg'],
  [at(2, 3).id, 'chainBell'],
  [at(3, 2).id, 'mobiusKnot'],
  [at(4, 4).id, 'relay'],
  [at(5, 1).id, 'mint'],
]);
const stamps = new Map<number, StampId>([
  [at(1, 2).id, 'abstract'],
  [at(2, 2).id, 'euclidean'],
  [at(3, 3).id, 'fractal'],
  [at(5, 1).id, 'renaissance'],
  [at(6, 0).id, 'minimalist'],
  [at(4, 2).id, 'surreal'],
]);
const input = (seed: number): DropInput => ({
  cabinet,
  placements,
  stamps,
  hazards: new Map([[at(4, 3).id, 'rustPeg']]),
  relics: ['brassResonance'],
  x: at(0, 2).x,
  discs: 2,
  seed: deriveSeed(seed, 'drop', 3, 0),
});
const partAt = (id: number) => placements.get(id);

describe('drop receipt', () => {
  it('lists both ×4 landings without inventing a ×16 multiplier', () => {
    const drop = simulateDrop({ cabinet, seed: 1, x: 106, crit: true, placements: new Map() });
    const receipt = dropReceipt(drop, () => undefined);
    const bins = receipt.lines.find((l) => l.source.id === 'bins')!;
    expect(lineText(bins)).toBe('×4.00 (2 times)');
    expect(receipt.payout).toBe(4290 + 7504);
  });

  it('counts independent stamp boosts instead of showing a five-digit product for three PLONKs', () => {
    const drop = simulateDrop({
      cabinet,
      seed: 1,
      x: 106,
      crit: true,
      discs: 2,
      placements: new Map(),
      stamps: new Map(pegs.map((p) => [p.id, 'abstract'])),
    });
    const receipt = dropReceipt(drop, () => undefined);
    const stamp = receipt.lines.find((l) => l.source.id === 'stamp:abstract')!;
    expect(lineText(stamp)).toBe('+20.00 mult · ×1.25 (45 times)');
    expect(drop.discScores.map((s) => s.multMilli)).toEqual([44_243, 198_798, 314_058]);
    expect(receipt.payout).toBe(157_224);
  });

  it('attributes a charged rail crossing to Turnstile Toll', () => {
    const drop = simulateDrop({
      cabinet,
      placements: new Map(),
      seed: 3,
      x: cabinet.railLeft + 1,
      dive: true,
      hazards: new Map([[0, 'toll']]),
      memory: { ...EMPTY_BOARD, hazardStacks: { 0: 3 } },
    });
    const cross = drop.ledger.find((e) => e.kind === 'cross')!;
    expect(sharesOf(cross, partAt)).toMatchObject([
      {
        source: { id: 'hazard:toll', label: 'Turnstile Toll' },
        ops: [{ kind: 'addMult', milli: -150 }],
        cash: 0,
      },
    ]);
  });

  it('splits every scored event without losing or doubling an op or a dollar', () => {
    for (let seed = 0; seed < 60; seed++) {
      const drop = simulateDrop(input(seed));
      const replay = new ScoreReplay();
      let cash = 0;
      for (const event of drop.ledger) {
        replay.begin(event);
        const shares = sharesOf(event, partAt);
        if ('ops' in event) {
          expect(shares.flatMap((s) => s.ops)).toHaveLength(event.ops.length);
          expect(shares.reduce((sum, s) => sum + s.cash, 0)).toBe(event.cash);
        }
        for (const s of shares) {
          replay.apply(s.ops);
          cash += s.cash;
        }
      }
      const tally = replay.total();
      expect(tally.chips).toBe(drop.finalTally.chips);
      expect(tally.multMilli).toBe(drop.finalTally.multMilli);
      expect(cash).toBe(drop.cashEarned);
    }
  });

  it('tags gallery lines with their frame and the directions they were read', () => {
    let tagged = 0;
    for (let seed = 0; seed < 60; seed++) {
      const drop = simulateDrop({
        ...input(seed),
        relics: ['brassResonance', 'chorusEffect'],
        cardStamps: { chorusEffect: 'euclidean' },
      });
      const reads = drop.ledger.filter((e) => e.kind === 'relic' && e.relic === 'brassResonance');
      const line = dropReceipt(drop, partAt).lines.find(
        (l) => l.source.id === 'relic:brassResonance',
      );
      if (!line) continue;
      tagged++;
      expect(line.gallery).toEqual({
        slot: 0,
        blue: reads.filter((e) => e.kind === 'relic' && e.read === 1).length,
        red: reads.filter((e) => e.kind === 'relic' && e.read === -1).length,
      });
      expect(line.gallery!.blue + line.gallery!.red).toBe(line.hits);
    }
    expect(tagged).toBeGreaterThan(0);
    expect(galleryTag({ slot: 1, blue: 3, red: 1 })).toBe('Frame 2 · Blue → 3 · ← Red 1');
    expect(galleryTag({ slot: 0, blue: 0, red: 2 })).toBe('Frame 1 · ← Red 2');
  });

  it('names stamps and echoes apart from the part they ride on', () => {
    const ids = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      for (const line of dropReceipt(simulateDrop(input(seed)), partAt).lines)
        ids.add(line.source.id);
    }
    for (const id of [
      'stamp:abstract',
      'stamp:euclidean',
      'part:scalingCore',
      'part:echoChamber',
      'plain',
    ])
      expect(ids).toContain(id);
  });

  it('ranks by worth: the payout lost without each source', () => {
    const drop = simulateDrop(input(4));
    const receipt = dropReceipt(drop, partAt);
    expect(receipt.payout).toBe(drop.settlement.payout);
    const worths = receipt.lines.map((l) => Math.abs(l.worth));
    expect(worths).toEqual([...worths].sort((a, b) => b - a));
    // On a scoring drop something is worth something.
    if (receipt.payout > 0) expect(receipt.lines[0]!.worth).toBeGreaterThan(0);
  });

  it('credits Renaissance and Mint separately for every hit', () => {
    const all = new Map<number, PartId>(pegs.map((p) => [p.id, 'mint']));
    const drop = simulateDrop({
      cabinet,
      placements: all,
      stamps: new Map(pegs.map((p) => [p.id, 'renaissance' as StampId])),
      x: cabinet.width / 2,
      discs: 2,
      seed: 0,
    });
    const contacts = drop.ledger.filter((e) => e.kind === 'contact');
    expect(contacts.length).toBeGreaterThan(new Set(contacts.map((e) => e.pegId)).size);
    const receipt = dropReceipt(drop, (id) => all.get(id));
    const leaf = receipt.lines.find((l) => l.source.id === 'stamp:renaissance')!;
    const mint = receipt.lines.find((l) => l.source.id === 'part:mint')!;
    expect(leaf.cash).toBe(contacts.length);
    expect(mint.cash).toBe(contacts.length * PARTS.mint.params.cash);
    const contactCash = contacts.reduce((sum, e) => sum + e.cash, 0);
    expect(mint.cash).toBe(contactCash - leaf.cash);
  });

  it('keeps actual catcher scores apart from disc landing bonuses', () => {
    for (const special of ['loadedDie', 'carbonCopy'] as const) {
      const drop = simulateDrop({ ...input(1), special });
      const landing = drop.ledger.find((e) => e.kind === 'bin' && e.discId === 0)!;
      if (landing.kind !== 'bin') throw Error('Expected a landing');
      const [catcher, disc] = sharesOf(landing, partAt);
      expect(catcher!.source.id).toBe('bins');
      expect(catcher!.ops).toEqual(landing.ops.slice(0, landing.binOps));
      expect(disc!.source.id).toBe('disc:' + special);
      expect(disc!.ops.length).toBeGreaterThan(0);
    }
  });

  it('describes an event in words, and flags multipliers', () => {
    expect(
      opsText(
        [
          { kind: 'addChips', chips: 35 },
          { kind: 'addMult', milli: 400 },
          { kind: 'mulMult', factorMilli: 1250 },
        ],
        1,
      ),
    ).toBe('+35 PLONKS · +0.40 mult · ×1.25 · +$1');
    expect(opsText([{ kind: 'addChips', chips: -20 }])).toBe('−20 PLONKS');
    const drop = simulateDrop(input(1));
    const abstract = drop.ledger.find((e) => e.kind === 'contact' && e.stamp === 'abstract');
    if (abstract) expect(describeEvent(abstract, partAt)!.multiplies).toBe(true);
  });
});

it('credits the final mirror with the exact rounded settlement change, including tax and the bank floor', () => {
  const start = startContract(30001);
  const result = step(
    { ...start, relics: ['lookingGlass'], boardMemory: { ...EMPTY_BOARD, lastSlab: 11 } },
    { type: 'launch', at: 400 },
  );
  const drop = result.drop!;
  const partAt = (id: number) => placementMap(start.placements).get(id);
  const line = dropReceipt(drop, partAt, result.applied).lines.find(
    (l) => l.source.id === 'relic:lookingGlass',
  )!;
  expect([drop.settlement.payout, line.worth, line.payoutFactor]).toEqual([662, 221, 1500]);
  expect(lineText(line)).toContain('payout');
  const taxed = { ...drop, settlement: settle(drop.finalTally, 500) };
  const untaxedBase = { chips: drop.finalTally.chips, multMilli: drop.finalTally.multMilli };
  const without = settle(untaxedBase, 500).payout;
  expect(dropReceipt(taxed, partAt).lines.find((l) => l.source.id === line.source.id)?.worth).toBe(
    taxed.settlement.payout - without,
  );
  const debt = {
    ...taxed,
    ledger: taxed.ledger.map((e) => (e.kind === 'launch' ? { ...e, dive: true } : e)),
  };
  const before = without + 1;
  const applied = {
    ...result.applied!,
    before,
    after: 0,
    requested: -taxed.settlement.payout,
    delta: -before,
  };
  expect(
    dropReceipt(debt, partAt, applied).lines.find((l) => l.source.id === line.source.id)?.worth,
  ).toBe(-1);
});

it('identifies who made or returned extra chips and who raised plain-peg rewards', () => {
  const start = startContract(30001);
  const installed = placementMap(start.placements);
  for (const [id, kind] of [
    ['prismCascade', 'spawn'],
    ['savantEscher', 'return'],
    ['polarityPolish', 'polish'],
  ] as const) {
    const { drop, applied } = step({ ...start, relics: [id] }, { type: 'launch', at: 789 });
    const count = drop!.ledger.filter((e) =>
      e.kind === 'split' || e.kind === 'launch'
        ? e.sourceRelic === id
        : (e.kind === 'pulse' || e.kind === 'contact') && e.polished,
    ).length;
    expect(count).toBeGreaterThan(0);
    const line = dropReceipt(drop!, (peg) => installed.get(peg), applied).lines.find(
      (l) => l.source.id === 'relic:' + id,
    );
    expect(line?.triggered).toEqual({ kind, count });
    expect(lineText(line!)).toMatch(/Returned|Spawned|Boosted/);
  }
});
