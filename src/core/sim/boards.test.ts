import { describe, expect, it } from 'vitest';
import {
  BOARD_IDS,
  BOARDS,
  CYLINDER_CABINET,
  KLEIN_CABINET,
  STARTER_CABINET,
  binIndexAt,
  buildPegs,
  cabinetById,
  chuteX,
  launchHeight,
  sameSockets,
  simulateDrop,
  type Cabinet,
  type DropInput,
  type LedgerEvent,
} from '../index.ts';

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1);
const play = (cabinet: Cabinet, seed: number, extra: Partial<DropInput> = {}) =>
  simulateDrop({
    seed,
    discs: 1,
    x: chuteX(cabinet, seed % cabinet.chutes),
    cabinet,
    placements: new Map(),
    ...extra,
  });
const only = <K extends LedgerEvent['kind']>(ledger: readonly LedgerEvent[], kind: K) =>
  ledger.filter((e): e is Extract<LedgerEvent, { kind: K }> => e.kind === kind);

describe('boards', () => {
  it('has a cabinet for every board, with the same sockets on each', () => {
    for (const id of BOARD_IDS) {
      expect(cabinetById(id)?.id).toBe(id);
      expect(sameSockets(cabinetById(id)!, STARTER_CABINET)).toBe(true);
    }
    expect(BOARDS.starter.unsold).toEqual([]);
  });

  it('is settled by the seed alone', () => {
    for (const cabinet of [CYLINDER_CABINET, KLEIN_CABINET])
      expect(play(cabinet, 7, { discs: 3 })).toEqual(play(cabinet, 7, { discs: 3 }));
  });
});

describe('the Cylinder', () => {
  it('brings a disc back in at the same height on the same face, and lands it at the bottom', () => {
    let crossings = 0;
    for (const seed of SEEDS) {
      const { ledger } = play(CYLINDER_CABINET, seed);
      for (const e of only(ledger, 'cross')) {
        crossings++;
        expect(e).toMatchObject({ straight: true, face: 0 });
      }
      for (const e of only(ledger, 'bin')) expect(e).toMatchObject({ row: 'bottom', face: 0 });
    }
    expect(crossings).toBeGreaterThan(50);
  });

  it('still sends a disc to the top row through an Inverter Gate', () => {
    const placements = new Map(
      buildPegs(CYLINDER_CABINET).map((p) => [p.id, 'inverterGate'] as const),
    );
    const rows = SEEDS.flatMap((seed) =>
      only(play(CYLINDER_CABINET, seed, { placements }).ledger, 'bin').map((e) => e.row),
    );
    expect(new Set(rows)).toEqual(new Set(['top', 'bottom']));
  });

  it('pays the cards that wait for the twist only when something else turns a disc over', () => {
    const relics = ['savantMobius', 'savantEuclid'] as const;
    const fired = (placements: DropInput['placements']) =>
      new Set(
        SEEDS.slice(0, 60).flatMap((seed) =>
          only(play(CYLINDER_CABINET, seed, { relics, placements }).ledger, 'relic').map(
            (e) => e.relic,
          ),
        ),
      );
    expect(fired(new Map())).toEqual(new Set());
    const gates = new Map(buildPegs(CYLINDER_CABINET).map((p) => [p.id, 'inverterGate'] as const));
    expect(fired(gates)).toEqual(new Set(['savantMobius']));
  });

  it('lets Half Twist reflect an exit without turning the disc over', () => {
    const reflected = SEEDS.slice(0, 60).flatMap((seed) => {
      const { ledger } = play(CYLINDER_CABINET, seed, { relics: ['kleinBottle'] });
      expect(only(ledger, 'cross').every((e) => e.face === 0)).toBe(true);
      return only(ledger, 'relic').filter((e) => e.relic === 'kleinBottle');
    });
    expect(reflected.length).toBeGreaterThan(0);
  });
});

describe('the Klein board', () => {
  const open = KLEIN_CABINET.openColumn!;

  it('sends each disc through the open column once, then catches it there', () => {
    const from = new Set<string>();
    let caught = 0;
    for (const seed of SEEDS) {
      const { ledger } = play(KLEIN_CABINET, seed, { discs: 3 });
      const wraps = only(ledger, 'wrap');
      expect(new Set(wraps.map((e) => e.discId)).size).toBe(wraps.length);
      for (const e of wraps) {
        from.add(e.from);
        expect(e.from).toBe(e.face === 0 ? 'bottom' : 'top');
        expect(binIndexAt(KLEIN_CABINET, e.x)).toBe(open);
        expect(e.column).toBe(open);
        expect(e.y).toBe(launchHeight(KLEIN_CABINET, e.face));
      }
      for (const e of only(ledger, 'bin'))
        if (e.bin === open) {
          caught++;
          expect(wraps.some((w) => w.discId === e.discId)).toBe(true);
        }
    }
    expect(from).toEqual(new Set(['bottom', 'top']));
    expect(caught).toBeGreaterThan(0);
  });

  it('plays like the first board until a disc reaches the open column', () => {
    for (const seed of SEEDS) {
      const klein = play(KLEIN_CABINET, seed);
      if (only(klein.ledger, 'wrap').length) continue;
      expect(klein).toEqual(play(STARTER_CABINET, seed));
    }
  });
});
