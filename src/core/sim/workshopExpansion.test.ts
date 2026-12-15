import { describe, expect, it } from 'vitest';
import { binIndexAt, buildPegs, STARTER_CABINET as cabinet } from '../cabinet.ts';
import { type PartId } from '../content/parts.ts';
import { DISCS, DISC_IDS } from '../content/discs.ts';
import { HAZARDS } from '../content/hazards.ts';
import { EMPTY_BOARD, startContract } from '../run/state.ts';
import { step } from '../run/step.ts';
import { meterFor } from '../run/aim.ts';
import { encodeRun, decodeRun } from '../save/save.ts';
import { simulateDrop, type DropInput } from './simulateDrop.ts';
import type { LedgerEvent } from '../events.ts';

const pegs = buildPegs(cabinet);
const drop = (options: Partial<DropInput> = {}) =>
  simulateDrop({ cabinet, placements: new Map(), seed: 0, x: pegs[2]!.x, ...options });
const socket = (part: PartId, id = 2) => new Map([[id, part]]);
const chips = (n: number) => ({ kind: 'addChips', chips: n });
const bins = (result: ReturnType<typeof drop>) => result.ledger.filter((e) => e.kind === 'bin');
const contacts = (result: ReturnType<typeof drop>) =>
  result.ledger.filter((e) => e.kind === 'contact');
const slab = (bin: Extract<LedgerEvent, { kind: 'bin' }>) =>
  bin.bin + (bin.row === 'top' ? cabinet.bins.length : 0);

describe('Workshop discs', () => {
  it('Carbon Copy stamps and repeats the first scoring peg once', () => {
    const result = drop({ special: 'carbonCopy', placements: socket('mint') });
    const first = contacts(result)[0]!;
    expect(first.ops.length).toBeGreaterThan(0);
    expect(result.tracks[0]!.marks).toHaveLength(1);
    expect(bins(result)[0]!.ops.slice(-first.ops.length)).toEqual(first.ops);
    expect(bins(result)[0]!.copyStamp).toBe(true);
  });
  it('Flywheel spends three spokes on three distinct hits and changes the path', () => {
    const result = drop({ special: 'flywheel' });
    expect(result.tracks[0]!.marks!.map((m) => m.value)).toEqual([2, 1, 0]);
    const hits = contacts(result);
    hits.slice(0, 3).forEach((hit) => expect(hit.ops).toContainEqual(chips(15)));
    expect(result.tracks[0]!.xs[35]).not.toEqual(drop().tracks[0]!.xs[35]);
  });
  it('Washer scores while passing through exactly one solid peg', () => {
    const result = drop({ special: 'washer', placements: socket('mint') });
    const through = contacts(result).filter((e) => e.passed);
    expect(through).toHaveLength(1);
    expect(through[0]?.pegId).toBe(2);
    expect(through[0]?.ops).toEqual(contacts(drop({ placements: socket('mint') }))[0]?.ops);
    expect(result.tracks[0]!.ys[40]).toBeGreaterThan(drop().tracks[0]!.ys[40]!);
  });
  it('Loaded Die cycles its pips and pays the value shown at rest', () => {
    const payouts = new Set<number>();
    for (let seed = 0; seed < 24; seed++) {
      const result = drop({ seed, special: 'loadedDie' });
      const marks = result.tracks[0]!.marks!;
      marks.forEach((m, i) => expect(m.value).toBe(1 + ((i + 1) % 6)));
      const pips = marks.at(-1)?.value ?? 1;
      const award = pips === 6 ? 80 : 10 * pips;
      expect(bins(result)[0]!.ops.at(-1)).toEqual(chips(award));
      payouts.add(award);
    }
    expect(payouts.has(80)).toBe(true);
  });
  it('pays the new designs on the lead disc only, according to its own path', () => {
    const successes = new Set<string>();
    const misses = new Set<string>();
    for (const special of ['deadeye', 'honeycomb', 'switchback'] as const) {
      for (let seed = 0; seed < 32; seed++) {
        const x = pegs[seed % 6]!.x;
        const result = drop({ special, seed, x, discs: 2 });
        const land = bins(result).find((b) => b.discId === 0)!;
        const pegsHit = new Set(
          contacts(result)
            .filter((c) => c.discId === 0)
            .map((c) => c.pegId),
        );
        const crossed = result.ledger.some((e) => e.kind === 'cross' && e.discId === 0);
        const pays =
          special === 'deadeye'
            ? land.bin === binIndexAt(cabinet, x)
            : special === 'honeycomb'
              ? pegsHit.size > 0
              : crossed;
        expect(land.discBonus).toBe(pays ? special : undefined);
        if (pays) {
          successes.add(special);
          expect(land.ops.at(-1)).toEqual(
            special === 'switchback'
              ? { kind: 'addMult', milli: 750 }
              : chips(special === 'deadeye' ? 75 : Math.min(6, pegsHit.size) * 8),
          );
        } else misses.add(special);
        expect(bins(result).find((b) => b.discId === 1)?.discBonus).toBeUndefined();
      }
    }
    expect(successes.size).toBe(3);
    expect(misses.has('deadeye')).toBe(true);
    expect(misses.has('switchback')).toBe(true);
  });
  it('splits once at a blue-to-red rail exit and the two rising discs exchange speed on contact', () => {
    // A dive enters a clear stretch of the left rail, away from any peg.
    const result = drop({ special: 'seamTwin', dive: true, seed: 0, x: 300 });
    const split = result.ledger.filter((e) => e.kind === 'cross' && e.twinId !== undefined);
    expect(split).toHaveLength(1);
    const event = split[0]!;
    if (event.kind !== 'cross') throw Error('Expected a rail crossing');
    const lead = result.tracks[event.discId]!;
    const twin = result.tracks[event.twinId!]!;
    expect(twin.startTick).toBe(event.tick);
    expect(bins(result)).toHaveLength(2);
    for (const disc of [lead, twin]) {
      const i = event.tick - disc.startTick;
      expect(disc.faces[i]).toBe(1);
      expect(disc.ys[i + 1]).toBeLessThan(disc.ys[i]!);
    }
    // The outside disc launches faster and catches the inside one. After the impact
    // the inside disc pulls ahead, before either touches a peg.
    expect(
      result.ledger.some(
        (e) => e.kind === 'contact' && e.tick >= event.tick && e.tick <= event.tick + 3,
      ),
    ).toBe(false);
    const leadTravel = Math.abs(lead.xs[event.tick + 3]! - lead.xs[event.tick + 2]!);
    const twinTravel = Math.abs(twin.xs[3]! - twin.xs[2]!);
    expect(twinTravel).toBeGreaterThan(leadTravel);
  });
  it('keeps a Split Disc whole on a drop that never crosses', () => {
    const result = drop({ special: 'seamTwin', x: 300 });
    expect(result.stats.physicalCrossings).toBe(0);
    expect(result.tracks).toHaveLength(1);
  });
  it('pays only owned card upgrades on their triggers', () => {
    const r = drop({
      special: 'flywheel',
      discRank: 3,
      relics: ['steadyHand'],
      relicRanks: { steadyHand: 2, twistedRibbon: 3 },
    });
    const bonuses = r.ledger.filter((e) => e.kind === 'upgrade').filter((e) => !e.landingBonus);
    expect(bonuses.map((e) => [e.ability, e.ops])).toEqual([
      ['flywheel', [chips(30)]],
      ['steadyHand', [chips(30)]],
    ]);
  });
  it.each(DISC_IDS)(
    'saves, refunds, and consumes %s exactly once, including on a crit',
    (special) => {
      const workshop = step(
        { ...startContract(7), stage: 3 as const, roundScore: 2000 },
        { type: 'launch', at: 400 },
      ).state;
      const loaded = step(workshop, { type: 'buyDisc', disc: special }).state;
      expect(loaded.cash).toBe(workshop.cash - DISCS[special].price);
      expect(
        step({ ...workshop, cash: 0 }, { type: 'buyDisc', disc: special }).rejected,
      ).toBeTruthy();
      expect(loaded.discRack).toEqual([special]);
      const saved = decodeRun(encodeRun(loaded))!;
      expect(step(saved, { type: 'undo' }).state.cash).toBe(workshop.cash);
      expect(step(saved, { type: 'undo' }).state.loadedDisc).toBeNull();
      const aiming = step(step(saved, { type: 'leaveWorkshop' }).state, {
        type: 'armDisc',
        disc: special,
      }).state;
      const crit = meterFor(aiming).zones.find((z) => z.kind === 'crit')!;
      const result = step(aiming, { type: 'launch', at: crit.from });
      expect(result.drop!.tracks.slice(0, 2).map((t) => t.special)).toEqual([special, undefined]);
      expect(decodeRun(encodeRun(result.state))!.loadedDisc).toBeNull();
    },
  );
});

describe('routing and scoring pegs', () => {
  it('Turnstile reverses the next kick across drops', () => {
    const placements = socket('turnstile');
    const first = drop({ placements });
    const second = drop({ placements, memory: first.memory });
    expect(contacts(first)[0]!.ops).toEqual([chips(24)]);
    expect(contacts(second)[0]!.ops).toEqual([{ kind: 'addMult', milli: 400 }]);
    expect(first.memory.pegs[2]).toBe(1);
    expect(second.memory.pegs[2]).toBe(0);
    expect(first.tracks[0]!.xs[35]).toBeLessThan(second.tracks[0]!.xs[35]!);
  });
  it('Spring Cup holds position for 24 ticks before firing against gravity, once per disc', () => {
    const result = drop({ placements: socket('springCup') });
    const held = contacts(result).filter((c) => c.held);
    expect(held).toHaveLength(1);
    const pulses = result.ledger.filter((e) => e.kind === 'pulse' && e.sourcePegId === 2);
    expect(pulses.length).toBeGreaterThan(0);
    for (const pulse of pulses)
      expect(pulse).toMatchObject({ tick: held[0]!.tick, strengthMilli: 500 });
    const released = result.ledger.find((e) => e.kind === 'fling' && e.spring)!;
    expect(released.tick - held[0]!.tick).toBe(24);
    const track = result.tracks[0]!;
    expect(new Set(track.ys.slice(held[0]!.tick, released.tick)).size).toBe(1);
    expect(track.ys[released.tick + 1]).toBeLessThan(track.ys[released.tick]!);
  });
  it('Escrow holds same-face contributions and pays the opposite face', () => {
    const placements = socket('escrowPeg');
    const opts = { placements, x: pegs[2]!.x + 4, seed: 375 };
    const first = drop(opts);
    expect(first.memory.pegs[2]).toBe(15);
    expect(contacts(first)[0]!.ops).toEqual([chips(8)]);
    expect(drop({ ...opts, memory: first.memory }).memory.pegs[2]).toBe(30);
    const collected = drop({ ...opts, memory: { ...EMPTY_BOARD, pegs: { 2: -30 } } });
    expect(collected.memory.pegs[2]).toBe(0);
    expect(contacts(collected)[0]!.ops).toEqual([chips(8), chips(45)]);
  });
  it('Bank Shot pays on a timely crossing and expires after three more contacts', () => {
    for (const seed of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const result = drop({ placements: socket('bankShot', 0), x: pegs[0]!.x, seed });
      let left = 0;
      for (const e of result.ledger) {
        if (e.kind === 'contact') left = e.part === 'bankShot' ? 3 : Math.max(0, left - 1);
        if (e.kind === 'cross') {
          expect(Boolean(e.bankShot)).toBe(left > 0);
          if (left > 0) expect(e.ops).toContainEqual(chips(50));
          left = 0;
        }
      }
      if (seed === 3)
        expect(result.ledger.some((e) => e.kind === 'cross' && e.bankShot)).toBe(true);
    }
  });
});

describe('landing and Rift relics', () => {
  it('Looking Glass mirrors both row and column and boosts the whole payout once', () => {
    const normal = drop();
    const lastSlab = 2 * cabinet.bins.length - 1 - slab(bins(normal)[0]!);
    const result = drop({ relics: ['lookingGlass'], memory: { ...EMPTY_BOARD, lastSlab } });
    expect(result.settlement.payout).toBe(Math.round(normal.settlement.payout * 1.5));
    expect(result.memory.lastSlab).toBe(normal.memory.lastSlab);
    expect(drop({ relics: ['lookingGlass'], memory: result.memory }).settlement).toEqual(
      normal.settlement,
    );
  });
  it('Full House pays on the fourth distinct slab only, even with a Rift debit', () => {
    const hazards = new Map([[2, 'rift' as const]]);
    const landing = slab(bins(drop({ hazards }))[0]!);
    const lit = [0, 1, 2, 3].filter((id) => id !== landing).slice(0, 3);
    const options: Partial<DropInput> = { hazards, relics: ['fullHouse'] };
    const result = drop({ ...options, memory: { ...EMPTY_BOARD, lit } });
    const bonus = result.ledger.find((e) => e.kind === 'relic' && e.relic === 'fullHouse');
    expect(bonus).toMatchObject({ ops: [chips(60)], cash: 5 });
    expect(result.finalTally.chips).toBe(drop({ hazards }).finalTally.chips + 60);
    expect(result.memory.lit).toHaveLength(4);
    expect(
      drop({ ...options, memory: result.memory }).ledger.some(
        (e) => e.kind === 'relic' && e.relic === 'fullHouse',
      ),
    ).toBe(false);
  });
  it('Bookends triggers once when ordinary discs come to rest on opposite rows', () => {
    const options: Partial<DropInput> = { relics: ['bookends'], x: 90, seed: 3 };
    const result = drop({ ...options, discs: 2 });
    expect(new Set(bins(result).map((b) => b.row)).size).toBe(2);
    expect(result.ledger.filter((e) => e.kind === 'relic' && e.relic === 'bookends')).toMatchObject(
      [
        {
          ops: [
            { kind: 'addMult', milli: 1000 },
            { kind: 'mulMult', factorMilli: 1150 },
          ],
        },
      ],
    );
    expect(drop(options).ledger.some((e) => e.kind === 'relic' && e.relic === 'bookends')).toBe(
      false,
    );
  });
  it('lets Quotient protect a Rift without consuming or paying the Strap', () => {
    const options: Partial<DropInput> = {
      hazards: new Map([[2, 'rift']]),
      relics: ['groundingStrap'],
      relicRanks: { groundingStrap: 2 },
    };
    const protectedDrop = drop({ ...options, placements: socket('quotientPeg', 1) });
    expect(
      protectedDrop.ledger.some(
        (e) => e.kind === 'contact' && e.hazard === 'rift' && e.quotientLinks,
      ),
    ).toBe(true);
    expect(protectedDrop.memory.grounded).toBeFalsy();
    expect(protectedDrop.tracks[0]!.groundedAt).toBeUndefined();
    expect(
      protectedDrop.ledger.some((e) => e.kind === 'upgrade' && e.ability === 'groundingStrap'),
    ).toBe(false);
    const next = drop({ ...options, memory: protectedDrop.memory });
    expect(next.tracks[0]!.groundedAt).toBeDefined();
    expect(
      next.ledger.filter((e) => e.kind === 'upgrade' && e.ability === 'groundingStrap'),
    ).toHaveLength(1);
  });
  it('Grounding Strap restores the first ejecta at the far rail and is spent for the round', () => {
    const options: Partial<DropInput> = {
      hazards: new Map([[2, 'rift']]),
      relics: ['groundingStrap'],
    };
    const result = drop(options);
    const track = result.tracks[0]!;
    // The coating sheds at the far rail: the spell ends at the crossing back in.
    expect(track.negadisc).toEqual([{ from: expect.any(Number), until: track.groundedAt }]);
    expect(track.groundedAt).toBeGreaterThan(track.negadisc![0]!.from);
    expect(
      result.ledger.find((e) => e.kind === 'cross' && e.tick === track.groundedAt),
    ).toMatchObject({ negadisc: true });
    const next = drop({ ...options, memory: result.memory });
    expect(next.tracks[0]!.groundedAt).toBeUndefined();
    const spell = next.tracks[0]!.negadisc![0]!;
    expect(spell.until - spell.from).toBeGreaterThan(HAZARDS.rift.params.negaTicks);
  });
  it('rearms round relics and preserves the previous landing and peg memory', () => {
    const workshop = step(
      { ...startContract(7), stage: 3 as const, roundScore: 2000 },
      { type: 'launch', at: 400 },
    ).state;
    const boardMemory = { lastSlab: 2, grounded: true, lit: [3], pegs: { 2: 30 } };
    const saved = decodeRun(encodeRun({ ...workshop, boardMemory }))!;
    expect(step(saved, { type: 'leaveWorkshop' }).state.boardMemory).toEqual({
      ...boardMemory,
      grounded: false,
      lit: [],
    });
  });
});
