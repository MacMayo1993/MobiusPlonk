import { describe, expect, it } from 'vitest';
import {
  chuteX,
  RELICS,
  simulateDrop,
  STARTER_CABINET,
  type CardStamps,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type RelicId,
} from '../index.ts';

type RelicEvent = Extract<LedgerEvent, { kind: 'relic' }>;
type BinEvent = Extract<LedgerEvent, { kind: 'bin' }>;

const drop = (relics: readonly RelicId[], seed: number, extra: Partial<DropInput> = {}) =>
  simulateDrop({
    cabinet: STARTER_CABINET,
    placements: new Map(),
    x: chuteX(STARTER_CABINET, seed % STARTER_CABINET.chutes),
    seed,
    discs: 2,
    relics,
    ...extra,
  });

/** Each landing and the cards that answered it, in the order they were read. */
function landings(result: DropResult): { bin: BinEvent; answers: RelicEvent[] }[] {
  const out: { bin: BinEvent; answers: RelicEvent[] }[] = [];
  result.ledger.forEach((e, i) => {
    if (e.kind !== 'bin') return;
    const answers: RelicEvent[] = [];
    for (const next of result.ledger.slice(i + 1)) {
      if (next.kind === 'relic') answers.push(next);
      else if (next.kind !== 'upgrade' && next.kind !== 'split') break;
    }
    out.push({ bin: e, answers });
  });
  return out;
}

const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
const allLandings = (relics: readonly RelicId[]) =>
  seeds.flatMap((seed) => landings(drop(relics, seed)));

describe('positional cards', () => {
  it('Frontispiece pays when read first and Colophon when read last', () => {
    const faces = new Set<number>();
    for (const [gallery, face] of [
      [['frontispiece', 'steadyHand', 'colophon'], 0],
      [['colophon', 'steadyHand', 'frontispiece'], 1],
    ] as const) {
      for (const { bin, answers } of allLandings(gallery)) {
        faces.add(bin.face);
        const cards = answers.map((a) => a.relic);
        const reads = bin.face === face;
        expect(cards.includes('frontispiece')).toBe(reads);
        expect(cards.includes('colophon')).toBe(reads);
        if (!reads) continue;
        expect(cards.indexOf('frontispiece')).toBeLessThan(cards.indexOf('colophon'));
        const opening = answers.find((a) => a.relic === 'frontispiece')!;
        const closing = answers.find((a) => a.relic === 'colophon')!;
        expect(opening.ops).toEqual([
          {
            kind: 'addMult',
            milli: Math.max(
              RELICS.frontispiece.params.multMilli,
              Math.round(bin.after.multMilli * 0.02),
            ),
          },
        ]);
        expect(closing.ops).toEqual([
          { kind: 'mulMult', factorMilli: RELICS.colophon.params.factorMilli },
        ]);
        expect([opening.read, closing.read]).toEqual([bin.face === 0 ? 1 : -1, opening.read]);
      }
    }
    // Both faces landed, so both directions were exercised.
    expect(faces).toEqual(new Set([0, 1]));
  });

  it('Ditto Mark repeats the card read just before it', () => {
    let repeats = 0;
    for (const { bin, answers } of allLandings(['dittoMark', 'pocketMagnet'])) {
      const magnet = answers.find((a) => a.relic === 'pocketMagnet');
      const ditto = answers.find((a) => a.relic === 'dittoMark');
      // A red landing reads right to left: Pocket Magnet pays, then Ditto Mark repeats it.
      expect(!!magnet).toBe(bin.face === 1);
      expect(ditto?.cash).toBe(magnet?.cash);
      if (ditto) repeats++;
    }
    expect(repeats).toBeGreaterThan(0);
    // Hung to the magnet's right, a red chip reads Ditto Mark first: nothing to repeat.
    for (const { answers } of allLandings(['pocketMagnet', 'dittoMark']))
      expect(answers.some((a) => a.relic === 'dittoMark')).toBe(false);
  });

  it('Hinge pays for each card that paid before it on the same event', () => {
    let paid = 0;
    for (const { bin, answers } of allLandings(['hinge', 'pocketMagnet'])) {
      const hinge = answers.find((a) => a.relic === 'hinge');
      if (bin.face === 1) {
        expect(hinge?.ops).toEqual([
          {
            kind: 'addMult',
            milli: Math.max(
              RELICS.hinge.params.multPerCardMilli,
              Math.round(bin.after.multMilli * 0.0075),
            ),
          },
        ]);
        paid++;
      } else expect(hinge).toBeUndefined();
    }
    expect(paid).toBeGreaterThan(0);
    for (const { answers } of allLandings(['pocketMagnet', 'hinge']))
      expect(answers.some((a) => a.relic === 'hinge')).toBe(false);
  });
});

describe('editions are read the way the last chip to land reads the gallery', () => {
  const stamps: CardStamps = { steadyHand: 'surreal', extraToken: 'abstract' };
  const lastFace = (result: DropResult) => landings(result).at(-1)!.bin.face;

  it('+mult then ×mult pays more than ×mult then +mult', () => {
    const plusFirst: RelicId[] = ['steadyHand', 'extraToken'];
    const timesFirst: RelicId[] = ['extraToken', 'steadyHand'];
    const seen = new Set<number>();
    for (const seed of seeds) {
      const a = drop(plusFirst, seed, { cardStamps: stamps, discs: 1 });
      const b = drop(timesFirst, seed, { cardStamps: stamps, discs: 1 });
      // Neither card changes how the chips fall.
      expect(a.ticks).toBe(b.ticks);
      const face = lastFace(a);
      seen.add(face);
      // Blue reads left to right, so the left-hand gallery adds before it multiplies.
      const better = face === 0 ? a : b;
      const worse = face === 0 ? b : a;
      expect(better.finalTally.multMilli).toBeGreaterThan(worse.finalTally.multMilli);
    }
    expect(seen).toEqual(new Set([0, 1]));
  });
});
