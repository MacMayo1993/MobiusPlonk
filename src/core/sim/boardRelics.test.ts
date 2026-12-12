import { describe, expect, it } from 'vitest';
import {
  chuteX,
  EMPTY_BOARD,
  PLONK_RANK,
  simulateDrop,
  STARTER_CABINET,
  type DropInput,
  type DropResult,
  type LedgerEvent,
} from '../index.ts';

type RelicEvent = Extract<LedgerEvent, { kind: 'relic' }>;
const relicEvents = (drop: DropResult, relic: string): RelicEvent[] =>
  drop.ledger.filter((e): e is RelicEvent => e.kind === 'relic' && e.relic === relic);

function runDrop(overrides: Partial<DropInput> = {}): DropResult {
  return simulateDrop({
    cabinet: STARTER_CABINET,
    placements: new Map(),
    x: chuteX(STARTER_CABINET, 2),
    seed: 17,
    ...overrides,
  });
}

const contactsOf = (drop: DropResult): number[] =>
  drop.ledger.flatMap((e) => (e.kind === 'contact' ? [e.pegId] : []));

const crossingsBy = (drop: DropResult): Map<number, number> => {
  const n = new Map<number, number>();
  for (const e of drop.ledger) if (e.kind === 'cross') n.set(e.discId, (n.get(e.discId) ?? 0) + 1);
  return n;
};

/** Seeds and chutes to search for a drop with a given shape. */
const SAMPLES = Array.from({ length: 60 }, (_, i) => ({
  seed: 100 + i,
  x: chuteX(STARTER_CABINET, i % 5),
}));

describe('board relics', () => {
  it('Heavy Coin widens the PLONK: the same drop strikes a different set of pegs', () => {
    let changed = 0;
    let heavyContacts = 0;
    let plainContacts = 0;
    for (const s of SAMPLES.slice(0, 20)) {
      const plain = contactsOf(runDrop(s));
      const heavy = contactsOf(runDrop({ ...s, relics: ['heavyCoin'] }));
      if (plain.join() !== heavy.join()) changed++;
      plainContacts += plain.length;
      heavyContacts += heavy.length;
    }
    expect(changed).toBeGreaterThan(10);
    expect(heavyContacts).toBeGreaterThanOrEqual(plainContacts);
  });

  it('Lodestone bends paths only where a special peg stands', () => {
    const s = SAMPLES[0]!;
    expect(contactsOf(runDrop({ ...s, relics: ['lodestone'] }))).toEqual(contactsOf(runDrop(s)));
    let changed = 0;
    for (const sample of SAMPLES.slice(0, 20)) {
      const placements = new Map([
        [6, 'mint' as const],
        [12, 'furnace' as const],
        [18, 'chainBell' as const],
      ]);
      const plain = runDrop({ ...sample, placements });
      const pulled = runDrop({ ...sample, placements, relics: ['lodestone'] });
      if (contactsOf(plain).join() !== contactsOf(pulled).join()) changed++;
    }
    expect(changed).toBeGreaterThan(5);
  });

  it('Return Trip pays ×1.5 only for a PLONK that crossed exactly twice', () => {
    let paid = 0;
    let checked = 0;
    for (const s of SAMPLES) {
      const drop = runDrop({ ...s, relics: ['returnTrip'] });
      const crossed = crossingsBy(drop);
      const trips = relicEvents(drop, 'returnTrip');
      for (const e of drop.ledger) {
        if (e.kind !== 'bin') continue;
        checked++;
        const own = trips.filter((t) => t.discId === e.discId);
        const second = own.filter((t) => t.ops[0]?.kind === 'addChips');
        expect(second.map((t) => t.ops)).toEqual(
          (crossed.get(e.discId) ?? 0) >= 2 ? [[{ kind: 'addChips', chips: 30 }]] : [],
        );
        const pays = own.filter((t) => t.ops[0]?.kind === 'mulMult');
        if ((crossed.get(e.discId) ?? 0) === 2) {
          expect(pays.map((t) => t.ops)).toEqual([[{ kind: 'mulMult', factorMilli: 1500 }]]);
          paid++;
        } else expect(pays).toEqual([]);
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(paid).toBeGreaterThan(0);
  });

  it('Return Trip at max rank pays on any even number of crossings', () => {
    let paid = 0;
    for (const s of SAMPLES) {
      const drop = runDrop({
        ...s,
        relics: ['returnTrip'],
        relicRanks: { returnTrip: PLONK_RANK },
      });
      const crossed = crossingsBy(drop);
      for (const t of relicEvents(drop, 'returnTrip')) {
        const n = crossed.get(t.discId) ?? 0;
        if (t.ops[0]?.kind === 'addChips') {
          expect(n).toBeGreaterThanOrEqual(2);
          continue;
        }
        expect(n > 0 && n % 2 === 0).toBe(true);
        paid++;
      }
    }
    expect(paid).toBeGreaterThan(0);
  });

  it('Return Trip counts a Seam Twin copy from its own spawn, not its inherited crossing', () => {
    const drop = runDrop({
      seed: 8,
      x: chuteX(STARTER_CABINET, 0),
      special: 'seamTwin',
      relics: ['returnTrip'],
    });
    const twins = drop.ledger.flatMap((e) =>
      e.kind === 'cross' && e.twinId !== undefined ? [e.twinId] : [],
    );
    expect(twins).toContain(1);
    expect(crossingsBy(drop).get(1)).toBe(2);
    const pays = relicEvents(drop, 'returnTrip').filter((t) => t.discId === 1);
    expect(pays.map((t) => t.ops)).toEqual([
      [{ kind: 'addChips', chips: 30 }],
      [{ kind: 'mulMult', factorMilli: 1500 }],
    ]);
  });

  it('Tally Stick keeps a notch per crossing, pays them on the first landing, and loses one on a dry drop', () => {
    let memory = EMPTY_BOARD;
    let carried = 0;
    let sawBreak = false;
    let sawPay = false;
    for (const s of SAMPLES.slice(0, 30)) {
      const drop = runDrop({ ...s, relics: ['tallyStick'], memory });
      const crossings = [...crossingsBy(drop).values()].reduce((a, b) => a + b, 0);
      const pays = relicEvents(drop, 'tallyStick');
      expect(pays.length).toBeLessThanOrEqual(1);
      if (pays.length === 1) {
        sawPay = true;
        const [op] = pays[0]!.ops;
        expect(op).toMatchObject({ kind: 'addMult' });
        const milli = (op as { milli: number }).milli;
        expect(milli % 50).toBe(0);
        expect(milli).toBeGreaterThanOrEqual(carried * 50);
        expect(milli).toBeLessThanOrEqual((carried + crossings) * 50);
      }
      if (crossings === 0) {
        sawBreak = sawBreak || carried > 0;
        carried = Math.max(0, carried - 1);
        expect(drop.memory.tallyNotches ?? 0).toBe(carried);
      } else {
        carried = Math.min(60, carried + crossings);
        expect(drop.memory.tallyNotches).toBe(carried);
      }
      memory = drop.memory;
    }
    expect(sawPay).toBe(true);
    expect(sawBreak).toBe(true);
  });
});
