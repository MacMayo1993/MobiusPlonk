import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  jackpotBin,
  mirrorSocket,
  STARTER_CABINET as cabinet,
  type Peg,
} from '../cabinet.ts';
import { ROUNDS, stageQuota } from '../content/contract.ts';
import { PARTS, PART_IDS, type PartId } from '../content/parts.ts';
import { RELICS } from '../content/relics.ts';
import { PLAIN_PEG } from '../content/rules.ts';
import { PLONK_RANK } from '../content/upgrades.ts';
import type { DropResult, LedgerEvent } from '../events.ts';
import { deriveSeed } from '../rng.ts';
import { traceDrop } from '../scoreTrace.ts';
import { START_TALLY } from '../scoring.ts';
import { draftOffers, shopStock } from '../run/offers.ts';
import { EMPTY_BOARD, startContract, type RunState } from '../run/state.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { socketsFor, step } from '../run/step.ts';
import { simulateDrop, type DropInput } from './simulateDrop.ts';

const pegs = buildPegs(cabinet);
const pegAt = (row: number, col: number): Peg => pegs.find((p) => p.row === row && p.col === col)!;
const events = <K extends LedgerEvent['kind']>(r: DropResult, kind: K) =>
  r.ledger.filter((e): e is Extract<LedgerEvent, { kind: K }> => e.kind === kind);

/** Drops straight at `aim` over many seeds. */
const drops = (input: Partial<DropInput> & { aim: Peg }, n = 120): DropResult[] =>
  Array.from({ length: n }, (_, s) =>
    simulateDrop({
      cabinet,
      placements: new Map(),
      ...input,
      x: input.aim.x,
      seed: deriveSeed(s, 'drop', 1, 0),
    }),
  );

/** Contacts on one peg, across results. */
const contactsOn = (results: DropResult[], pegId: number) =>
  results.flatMap((r) => events(r, 'contact').filter((e) => e.pegId === pegId));

describe('copiers', () => {
  const tracer = pegAt(0, 2);
  const right = pegAt(0, 3);

  it('a Tracing Peg pays what the part to its right pays', () => {
    const hits = contactsOn(
      drops({
        aim: tracer,
        placements: new Map<number, PartId>([
          [tracer.id, 'tracingPeg'],
          [right.id, 'scalingCore'],
        ]),
      }),
      tracer.id,
    );
    expect(hits.length).toBeGreaterThan(10);
    const p = PARTS.scalingCore.params;
    for (const e of hits) {
      expect(e.ops).toEqual([
        { kind: 'addChips', chips: p.chips },
        { kind: 'addMult', milli: p.multMilli },
      ]);
    }
  });

  it('at the end of a row it reaches through the seam to the first peg', () => {
    const last = pegAt(0, 6);
    const first = pegAt(0, 0);
    const hits = contactsOn(
      drops({
        aim: last,
        placements: new Map<number, PartId>([
          [last.id, 'tracingPeg'],
          [first.id, 'mint'],
        ]),
      }),
      last.id,
    );
    expect(hits.length).toBeGreaterThan(10);
    for (const e of hits)
      expect(e.ops).toEqual([{ kind: 'addChips', chips: PARTS.mint.params.chips }]);
  });

  it('a Mirror Peg copies across the board as the other face', () => {
    const mirror = pegAt(0, 1);
    const across = mirrorSocket(cabinet, mirror);
    expect(across.col).toBe(5);
    const results = drops({
      aim: mirror,
      placements: new Map<number, PartId>([
        [mirror.id, 'mirrorPeg'],
        [across.id, 'oneSidedPeg'],
      ]),
    });
    // A cobalt disc reads as vermilion, so it gets the One-Sided Peg's vermilion multiplier.
    const cobaltHits = contactsOn(results, mirror.id).filter((e) => e.face === 0);
    expect(cobaltHits.length).toBeGreaterThan(10);
    for (const e of cobaltHits) {
      expect(e.ops).toEqual([{ kind: 'addMult', milli: PARTS.oneSidedPeg.params.multMilli }]);
    }
  });

  describe.each(['escrowPeg', 'lantern'] as const)('Mirror Peg copying an empty %s', (part) => {
    const input = {
      cabinet,
      x: pegs[2]!.x + 4,
      placements: new Map<number, PartId>([
        [2, 'mirrorPeg'],
        [4, part],
      ]),
    };
    const hit = (seed: number, relics: NonNullable<DropInput['relics']>) =>
      contactsOn([simulateDrop({ ...input, seed, relics })], 2)[0]!;
    const polish = RELICS.polarityPolish.params;

    it('keeps the blue contact but pays the red plain multiplier', () => {
      const blue = hit(375, []);
      expect(blue.face).toBe(0);
      expect(blue.ops).toEqual([{ kind: 'addMult', milli: PLAIN_PEG.vermilionMultMilli }]);
      const polished = hit(375, ['polarityPolish']);
      expect(polished.ops).toEqual([{ kind: 'addMult', milli: polish.vermilionMultMilli }]);
      expect(polished.credits).toMatchObject([
        {
          relic: 'polarityPolish',
          op: { kind: 'addMult', milli: polish.vermilionMultMilli - PLAIN_PEG.vermilionMultMilli },
        },
      ]);
    });

    it('keeps the red contact but pays the blue plain chips', () => {
      const red = hit(3, ['antipodeLauncher']);
      expect(red.face).toBe(1);
      expect(red.ops).toEqual([{ kind: 'addChips', chips: PLAIN_PEG.cobaltChips }]);
      const polished = hit(3, ['antipodeLauncher', 'polarityPolish']);
      expect(polished.ops).toEqual([{ kind: 'addChips', chips: polish.cobaltChips }]);
      expect(polished.credits).toMatchObject([
        {
          relic: 'polarityPolish',
          op: { kind: 'addChips', chips: polish.cobaltChips - PLAIN_PEG.cobaltChips },
        },
      ]);
    });
  });
});

describe('echoes and relays', () => {
  it('an Echo Chamber makes the next part on another peg score twice', () => {
    const chamber = pegAt(0, 2);
    const results = drops({
      aim: chamber,
      placements: new Map<number, PartId>([
        [chamber.id, 'echoChamber'],
        ...pegs.filter((p) => p.row === 1 || p.row === 2).map((p) => [p.id, 'mint'] as const),
      ]),
    });
    const echoed = results.flatMap((r) => events(r, 'contact').filter((e) => e.echoed));
    expect(echoed.length).toBeGreaterThan(10);
    for (const e of echoed) {
      expect(e.part).toBe('mint');
      const chips = PARTS.mint.params.chips;
      expect(e.ops).toEqual([
        { kind: 'addChips', chips },
        { kind: 'addChips', chips },
      ]);
    }
  });

  it('a Relay fires one peg in the next row along the disc’s gravity, at full strength', () => {
    const relay = pegAt(1, 3);
    const results = drops({ aim: relay, placements: new Map([[relay.id, 'relay']]) });
    let relayed = 0;
    for (const r of results) {
      for (const contact of events(r, 'contact').filter((e) => e.pegId === relay.id)) {
        const pulses = events(r, 'pulse').filter(
          (e) => e.tick === contact.tick && e.sourcePegId === relay.id,
        );
        expect(pulses).toHaveLength(1);
        const target = pegs[pulses[0]!.pegId]!;
        expect(target.row).toBe(relay.row + (contact.face === 0 ? 1 : -1));
        expect(pulses[0]!.strengthMilli).toBe(1000);
        relayed++;
      }
    }
    expect(relayed).toBeGreaterThan(10);
  });
});

describe('Wormhole Pair', () => {
  const left = pegAt(1, 1);
  const right = mirrorSocket(cabinet, left);

  it('occupies a peg and its mirror, never a row’s centre', () => {
    expect(socketsFor(cabinet, 'wormholePair', left.id)).toEqual([left.id, right.id]);
    expect(socketsFor(cabinet, 'wormholePair', pegAt(0, 3).id)).toBeNull();
  });

  it('sends a disc out of the other socket, once per disc', () => {
    const results = drops({
      aim: left,
      placements: new Map<number, PartId>([
        [left.id, 'wormholePair'],
        [right.id, 'wormholePair'],
      ]),
    });
    let warps = 0;
    for (const r of results) {
      const warpEvents = events(r, 'warp');
      expect(warpEvents.length).toBeLessThanOrEqual(r.tracks.length);
      for (const w of warpEvents) {
        const track = r.tracks[w.discId]!;
        const x = track.xs[w.tick - track.startTick]!;
        const to = pegs[w.toPegId]!;
        // Out of the other socket, at the same offset it went in at.
        expect(Math.abs(x - to.x)).toBeLessThan(cabinet.discRadius + cabinet.pegRadius + 1);
        warps++;
      }
    }
    expect(warps).toBeGreaterThan(10);
  });
});

describe('parts that wear out', () => {
  it('a Glass Peg that shatters plays plain for the rest of the drop and is reported spent', () => {
    const glass = pegAt(0, 2);
    const results = drops({ aim: glass, placements: new Map([[glass.id, 'glassPeg']]) }, 300);
    const broke = results.filter((r) => events(r, 'shatter').length > 0);
    expect(broke.length).toBeGreaterThan(5);
    for (const r of broke) {
      expect(r.spent).toEqual([glass.id]);
      const at = events(r, 'shatter')[0]!.tick;
      const later = events(r, 'contact').filter((e) => e.pegId === glass.id && e.tick > at);
      for (const e of later) expect(e.part).toBeNull();
    }
    const whole = results.filter((r) => events(r, 'shatter').length === 0);
    for (const r of whole) expect(r.spent).toEqual([]);
  });

  it('a Sugar Peg dissolves after eight drops and the run takes it off the board', () => {
    const sugar = pegAt(4, 2);
    let state: RunState = {
      ...startContract(9),
      placements: [{ pegId: sugar.id, part: 'sugarPeg' }],
      // Keep the round going: an unreachable quota is easiest with a run already lost-proof.
      dropsLeft: 20,
    };
    for (let i = 0; i < 8; i++) {
      expect(state.placements.some((p) => p.part === 'sugarPeg')).toBe(true);
      state = { ...step(state, { type: 'launch', at: 0 }).state, phase: 'aiming', roundScore: 0 };
    }
    expect(state.placements.some((p) => p.part === 'sugarPeg')).toBe(false);
    expect(state.boardMemory?.pegs[sugar.id]).toBeUndefined();
  });

  it('a Crucible melts the part to its left when a round is cleared', () => {
    const crucible = pegAt(2, 3);
    const left = pegAt(2, 2);
    const state: RunState = {
      ...startContract(3),
      placements: [
        { pegId: left.id, part: 'ledgerPeg' },
        { pegId: crucible.id, part: 'crucible' },
      ],
      stage: 3 as const,
      roundScore: 100_000,
    };
    const result = step(state, { type: 'launch', at: 500 });
    expect(result.outcome).toBe('cleared');
    expect(result.melted).toEqual([{ pegId: left.id, part: 'ledgerPeg' }]);
    expect(result.state.placements).toEqual([{ pegId: crucible.id, part: 'crucible' }]);
    expect(result.state.boardMemory!.pegs[crucible.id]).toBe(PARTS.ledgerPeg.price);
  });
});

describe('hazard benders', () => {
  it('a Rust Peg beside a Quotient Peg pays its chips instead of taking them', () => {
    const rust = pegAt(1, 3);
    const quotient = pegAt(1, 4);
    const results = drops({
      aim: rust,
      placements: new Map([[quotient.id, 'quotientPeg']]),
      hazards: new Map([[rust.id, 'rustPeg']]),
    });
    let hits = 0;
    for (const result of results) {
      let before = START_TALLY;
      for (const e of result.ledger) {
        if (!('ops' in e)) continue;
        if (e.kind === 'contact' && e.pegId === rust.id) {
          const chips = Math.min(80, 20 + Math.round(Math.max(0, before.chips - 500) * 0.2));
          expect(e.ops).toEqual([{ kind: 'addChips', chips }]);
          expect(e.quotientLinks).toEqual([
            { source: quotient.id, target: rust.id, hazard: 'rustPeg' },
          ]);
          hits++;
        }
        before = e.after;
      }
    }
    expect(hits).toBeGreaterThan(10);
  });

  it('caps each protected hit after combining both charges of Double Drain', () => {
    const hazards = new Map([
      [2, 'rustPeg'],
      [4, 'leechPeg'],
    ] as const);
    const drop = (seed: number) =>
      simulateDrop({
        cabinet,
        hazards,
        seed,
        x: pegs[2]!.x,
        placements: new Map(
          pegs.filter((p) => p.id !== 2 && p.id !== 4).map((p) => [p.id, 'quotientPeg']),
        ),
        roundsCleared: 9,
        boss: 'leechKing',
        discs: 4,
        launchSpacing: 0,
        relics: ['savantEuclid', 'brassResonance', 'savantMiro'],
      });
    const hits = events(drop(7), 'contact').filter((e) => e.hazard);
    expect(hits.map((e) => e.ops)).toContainEqual([{ kind: 'addChips', chips: 44 }]);
    expect(hits.map((e) => e.ops)).toContainEqual([{ kind: 'addChips', chips: 80 }]);
    expect(hits.map((e) => e.ops)).toContainEqual([{ kind: 'addMult', milli: 1000 }]);
    for (const hit of hits) {
      expect(hit.ops).toHaveLength(1);
      expect(hit.quotientLinks).toMatchObject([{ target: hit.pegId, hazard: hit.hazard }]);
    }

    const proof = drop(8);
    expect(events(proof, 'relic').flatMap((e) => e.quotientLinks ?? [])).toContainEqual(
      expect.objectContaining({ target: 2, hazard: 'rustPeg' }),
    );
    const replay = traceDrop(proof)
      .events.flatMap((e) => e.operations)
      .filter((o) => o.pegId === 2);
    expect(replay).toMatchObject([{ cause: 'euclid-replay', op: { kind: 'addChips', chips: 80 } }]);
  });

  it('a Rift beside a Quotient Peg throws the disc without darkening it', () => {
    const rift = pegAt(2, 2);
    const results = drops({
      aim: rift,
      placements: new Map([[pegAt(2, 3).id, 'quotientPeg']]),
      hazards: new Map([[rift.id, 'rift']]),
    });
    expect(results.some((r) => events(r, 'eject').length > 0)).toBe(true);
    for (const r of results) {
      expect(r.tracks.every((t) => t.negadisc === undefined)).toBe(true);
      for (const e of events(r, 'eject')) expect(e.protectedByQuotient).toBe(true);
      for (const hit of events(r, 'contact').filter((e) => e.hazard === 'rift'))
        expect(hit.quotientLinks).toEqual([
          { source: pegAt(2, 3).id, target: rift.id, hazard: 'rift' },
        ]);
    }
  });

  it('a Shadow Peg gives a dark disc ×2, undarkened', () => {
    const rift = pegAt(2, 2);
    const placements = new Map<number, PartId>(
      pegs.filter((p) => p.row >= 3).map((p) => [p.id, 'shadowPeg']),
    );
    const results = drops({ aim: rift, placements, hazards: new Map([[rift.id, 'rift']]) }, 200);
    let dark = 0;
    for (const r of results) {
      const spell = r.tracks[0]!.negadisc?.[0];
      if (!spell) continue;
      for (const e of events(r, 'contact')) {
        if (e.part !== 'shadowPeg' || e.tick < spell.from || e.tick >= spell.until) continue;
        expect(e.ops).toEqual([{ kind: 'mulMult', factorMilli: 2000 }]);
        dark++;
      }
    }
    expect(dark).toBeGreaterThan(3);
  });
});

describe('the round and the disc', () => {
  it('a Curfew Lamp triples its first three hits only on the last drop of a round', () => {
    const lamp = pegAt(0, 2);
    const input = { aim: lamp, placements: new Map([[lamp.id, 'duskLamp' as PartId]]) };
    const last = drops({ ...input, lastDrop: true });
    const early = contactsOn(drops(input), lamp.id);
    expect(contactsOn(last, lamp.id).length).toBeGreaterThan(10);
    for (const result of last) {
      for (const [i, hit] of contactsOn([result], lamp.id).entries()) {
        expect(hit.ops).toEqual([{ kind: 'mulMult', factorMilli: i < 3 ? 3000 : 2000 }]);
      }
    }
    for (const e of early) expect(e.ops).toEqual([{ kind: 'addChips', chips: 10 }]);
  });

  it('a Two-Faced Peg pays both faces', () => {
    const peg = pegAt(0, 2);
    const hits = contactsOn(
      drops({ aim: peg, placements: new Map([[peg.id, 'twoFacedPeg']]) }),
      peg.id,
    );
    expect(hits.length).toBeGreaterThan(10);
    for (const e of hits) {
      expect(e.ops).toEqual([
        { kind: 'addChips', chips: PLAIN_PEG.cobaltChips * 4 },
        { kind: 'addMult', milli: PLAIN_PEG.vermilionMultMilli * 4 },
      ]);
    }
  });

  it('Ballast makes the disc fall faster after it', () => {
    const peg = pegAt(0, 2);
    const time = (part: PartId | null) => {
      const results = drops({ aim: peg, placements: new Map(part ? [[peg.id, part]] : []) });
      return results.reduce((sum, r) => sum + r.ticks, 0) / results.length;
    };
    expect(time('ballast')).toBeLessThan(time(null));
  });
});

describe('rarity', () => {
  it('weights the draft and the shop toward common parts', () => {
    const counts = { common: 0, uncommon: 0, rare: 0 };
    for (let seed = 0; seed < 400; seed++) {
      for (const part of draftOffers(seed, 3, [])) counts[PARTS[part].rarity]++;
      counts[PARTS[shopStock(seed, 3, 0, []).part].rarity]++;
    }
    expect(counts.common).toBeGreaterThan(counts.uncommon);
    expect(counts.uncommon).toBeGreaterThan(counts.rare);
    expect(counts.rare).toBeGreaterThan(0);
  });

  it('every part can be offered once all hazard types are present', () => {
    const seen = new Set<PartId>();
    for (let seed = 0; seed < 600; seed++)
      for (const part of draftOffers(seed, 10, [])) seen.add(part);
    expect([...seen].sort()).toEqual([...PART_IDS].sort());
  });
});

describe('Abacus Peg', () => {
  it('tracks separate banks through a round clear, save and next launch', () => {
    const initial: RunState = {
      ...startContract(3),
      placements: [
        { pegId: 0, part: 'abacusPeg' },
        { pegId: 1, part: 'abacusPeg' },
      ],
      stage: 3 as const,
      roundScore: 499,
    };
    let launch: { readonly type: 'launch'; readonly at: number } = { type: 'launch', at: 91 };
    let shop = step(initial, launch).state;
    for (let at = 80; at <= 300; at += 5) {
      const candidate = step(initial, { type: 'launch', at }).state;
      if (
        candidate.phase === 'workshop' &&
        (candidate.boardMemory?.pegs?.[0] ?? 0) > 0 &&
        (candidate.boardMemory?.pegs?.[1] ?? 0) > 0
      ) {
        launch = { type: 'launch', at };
        shop = candidate;
        break;
      }
    }
    expect(shop.phase).toBe('workshop');
    const bank0 = shop.boardMemory!.pegs![0]!;
    const bank1 = shop.boardMemory!.pegs![1]!;
    expect(bank0).toBeGreaterThan(0);
    expect(bank1).toBeGreaterThan(0);
    const resumed = decodeRun(encodeRun(shop))!;
    const next = step(step(resumed, { type: 'leaveWorkshop' }).state, launch);
    const hits = events(next.drop!, 'contact').filter((hit) => hit.part === 'abacusPeg');
    const peg0Hit = hits.find((hit) => hit.pegId === 0)!;
    expect(peg0Hit).toMatchObject({
      pegId: 0,
      pegMemory: bank0 + 4,
      ops: [{ kind: 'addChips', chips: bank0 + 4 }],
    });
    expect(next.state.boardMemory?.pegs?.[0]).toBeGreaterThanOrEqual(bank0 + 4);
    expect(next.state.boardMemory?.pegs?.[1]).toBeGreaterThanOrEqual(bank1);
  });
});

describe('Jackpot Peg', () => {
  const peg = pegAt(0, 1);
  const placements = new Map<number, PartId>([[peg.id, 'jackpotPeg']]);
  const input = { cabinet, placements, x: peg.x };
  it('shares a single capped bank between feeders and clamps older banks before payout', () => {
    const bin = jackpotBin(cabinet, peg.x)!;
    const other = pegs.find(
      (p) => p.row === 0 && p.id !== peg.id && jackpotBin(cabinet, p.x) === bin,
    )!;
    const feeders = new Map<number, PartId>([
      [peg.id, 'jackpotPeg'],
      [other.id, 'jackpotPeg'],
    ]);
    const bank = (amount: number) => ({
      ...EMPTY_BOARD,
      jackpots: { [bin]: amount },
    });
    for (const [rank, cap] of [
      [0, 200],
      [PLONK_RANK, 350],
    ] as const) {
      const ranks = [{ pegId: other.id, rank }];
      const capped = simulateDrop({
        ...input,
        placements: feeders,
        ranks,
        seed: 1,
        memory: bank(cap - 5),
      });
      expect(events(capped, 'contact').find((e) => e.pegId === peg.id)?.jackpot?.total).toBe(cap);
      expect(capped.memory.jackpots?.[bin]).toBe(cap);
      const saved = decodeRun(encodeRun({ ...startContract(1), boardMemory: bank(100_000) }))!;
      const loaded = simulateDrop({
        ...input,
        placements: feeders,
        ranks,
        seed: 389,
        memory: saved.boardMemory!,
      });
      expect(loaded.memory.jackpots?.[bin]).toBe(cap);
      expect(
        events(loaded, 'bin').find((event) => event.row === 'bottom' && event.bin === bin),
      ).toMatchObject({ jackpotCollected: cap });
    }
  });
  it('adds ten chips per hit, even after a payout and a save/reload', () => {
    const charged = simulateDrop({ ...input, seed: 1 });
    const hits = events(charged, 'contact').filter((event) => event.jackpot);
    expect(hits[0]?.jackpot).toEqual({ bin: 1, total: 10 });
    expect(charged.memory.jackpots).toEqual({ 1: 50 });
    const first = simulateDrop({ ...input, seed: 389, memory: charged.memory });
    expect(events(first, 'bin')[0]).toMatchObject({
      row: 'bottom',
      bin: 1,
      jackpotCollected: 70,
    });
    const resumed = decodeRun(encodeRun({ ...startContract(1), boardMemory: first.memory }))!;
    expect(resumed.boardMemory?.jackpots).toEqual({ 1: 70 });
    const next = simulateDrop({ ...input, seed: 389, memory: resumed.boardMemory! });
    expect(events(next, 'bin')[0]?.ops.at(-1)).toEqual({ kind: 'addChips', chips: 90 });
    expect(next.memory.jackpots).toEqual({ 1: 90 });
  });

  it('keeps the bin upgrade through the workshop, the next round and Endless', () => {
    const state = startContract(3);
    const memory = simulateDrop({ ...input, seed: 1 }).memory;
    const clear = step(
      {
        ...state,
        boardMemory: memory,
        stage: 3 as const,
        roundScore: stageQuota(ROUNDS[0]!.quota, 1, 3),
      },
      { type: 'launch', at: 500 },
    );
    expect(clear.state.phase).toBe('workshop');
    const endless = step({ ...clear.state, round: 10, phase: 'won' }, { type: 'continueEndless' });
    for (const shop of [clear.state, endless.state]) {
      expect(shop.boardMemory?.jackpots).toEqual({ 1: 50 });
      const next = step(shop, { type: 'leaveWorkshop' });
      expect(next.state.round).toBe(shop.round + 1);
      expect(next.state.boardMemory?.jackpots).toEqual({ 1: 50 });
    }
    expect(startContract(3).boardMemory?.jackpots).toBeUndefined();
  });
});

describe('stacking pegs', () => {
  it.each(['monolith', 'ouroboros'] as const)('%s caps payouts from a mature engine', (part) => {
    const peg = pegAt(0, 0);
    for (const [rank, factorMilli] of [
      [0, 1750],
      [PLONK_RANK, 2250],
    ] as const) {
      const results = drops(
        {
          aim: peg,
          placements: new Map([[peg.id, part]]),
          ranks: [{ pegId: peg.id, rank }],
          memory: { ...EMPTY_BOARD, pegs: { [peg.id]: 100 } },
        },
        12,
      );
      const hits = contactsOn(results, peg.id);
      expect(hits.length).toBeGreaterThan(0);
      for (const result of results) {
        for (const [i, hit] of contactsOn([result], peg.id).entries()) {
          expect(hit.ops).toContainEqual({
            kind: 'mulMult',
            factorMilli: i < 3 ? factorMilli : 1000 + (factorMilli - 1000) / 2,
          });
        }
      }
    }
  });
  it('Monolith gains ×0.15 permanently whenever a peg is installed, stamped, or upgraded', () => {
    const start = startContract(2);
    const shop = step(
      {
        ...start,
        stage: 3 as const,
        roundScore: 500,
        placements: [{ pegId: 0, part: 'monolith' }],
      },
      { type: 'launch', at: 500 },
    ).state;
    expect(shop.phase).toBe('workshop');
    // Pick the first draft part and install it on peg 1 — Monolith on peg 0 should bump to 1.
    const picked = step(shop, { type: 'pickDraft', index: 0 }).state;
    const placed = step(picked, { type: 'place', pegId: 1 }).state;
    expect(placed.boardMemory?.pegs[0]).toBe(1);
    // Upgrade peg 1 — Monolith on peg 0 should bump to 2.
    const upgraded = step({ ...placed, cash: 50 }, { type: 'upgradePart', pegId: 1 }).state;
    expect(upgraded.boardMemory?.pegs[0]).toBe(2);
    // Drop onto peg 0: 2 stacks => ×1.30 mult.
    const drop = simulateDrop({
      cabinet,
      placements: new Map<number, PartId>([[0, 'monolith']]),
      x: pegAt(0, 0).x,
      seed: 1,
      memory: upgraded.boardMemory!,
    });
    const hit = events(drop, 'contact').find((e) => e.pegId === 0);
    expect(hit?.ops).toContainEqual({ kind: 'mulMult', factorMilli: 1300 });
  });

  it('Ouroboros tracks rail crossings across drops and scales ×0.10 per 5 crossings', () => {
    const peg = pegAt(0, 0);
    const placements = new Map<number, PartId>([[peg.id, 'ouroboros']]);
    // With 10 prior crossings in memory, hitting Ouroboros pays ×1.20 mult.
    const drop = simulateDrop({
      cabinet,
      placements,
      x: peg.x,
      seed: 1,
      memory: { pegs: { [peg.id]: 10 }, lastSlab: null, lit: [], grounded: false },
    });
    const hit = events(drop, 'contact').find((e) => e.pegId === peg.id);
    expect(hit?.ops).toContainEqual({ kind: 'mulMult', factorMilli: 1200 });
    expect(drop.memory.pegs[peg.id]).toBe(10 + drop.stats.physicalCrossings);
  });

  it('Bellows permanently gains +12 chips per chip-to-chip collision', () => {
    const peg = pegAt(0, 2);
    const placements = new Map<number, PartId>([[peg.id, 'bellows']]);
    // Launch 4 discs closely spaced over peg 2 so they collide and stack Bellows.
    const multi = simulateDrop({
      cabinet,
      placements,
      x: peg.x,
      discs: 4,
      launchSpacing: 14,
      seed: 3,
    });
    expect(multi.memory.pegs[peg.id] ?? 0).toBeGreaterThan(0);
    // Hitting Bellows with 3 stored collisions pays 15 + 3 * 12 = 51 chips.
    const single = simulateDrop({
      cabinet,
      placements,
      x: peg.x,
      seed: 1,
      memory: { pegs: { [peg.id]: 3 }, lastSlab: null, lit: [], grounded: false },
    });
    const hit = events(single, 'contact').find((e) => e.pegId === peg.id);
    expect(hit?.ops).toContainEqual({ kind: 'addChips', chips: 51 });
  });

  it('Debt Collector scales +0.15 mult on negachip losses and Rust/Leech drains', () => {
    const base: RunState = {
      ...startContract(1),
      roundScore: 5000,
      placements: [{ pegId: 0, part: 'debtCollector' }],
    };
    // Dropping in the left black Non-Orientable Dead Zone launches a negachip and bumps Debt Collector.
    const nega = step(base, { type: 'launch', at: 10 }).state;
    expect(nega.boardMemory?.pegs[0]).toBe(1);
    // Hitting Debt Collector with 2 debt stacks pays +0.20 + 2 * 0.15 = +0.50 mult.
    const hitDrop = simulateDrop({
      cabinet,
      placements: new Map<number, PartId>([[0, 'debtCollector']]),
      x: pegAt(0, 0).x,
      seed: 1,
      memory: { pegs: { 0: 2 }, lastSlab: null, lit: [], grounded: false },
    });
    const hit = events(hitDrop, 'contact').find((e) => e.pegId === 0);
    expect(hit?.ops).toContainEqual({ kind: 'addMult', milli: 500 });
  });

  it('Pendulum Weight permanently paints +4 chips onto subsequent pegs and survives save/reload', () => {
    const top = pegAt(0, 2);
    const placements = new Map<number, PartId>([[top.id, 'pendulumWeight']]);
    const first = simulateDrop({ cabinet, placements, x: top.x, seed: 4 });
    const paintedIds = Object.keys(first.memory.painted ?? {}).map(Number);
    expect(paintedIds.length).toBeGreaterThan(0);
    expect(paintedIds).not.toContain(top.id);
    const targetId = paintedIds[0]!;
    expect(first.memory.painted![targetId]).toBeGreaterThanOrEqual(4);
    const resumed = decodeRun(encodeRun({ ...startContract(1), boardMemory: first.memory }))!;
    expect(resumed.boardMemory?.painted?.[targetId]).toBe(first.memory.painted![targetId]);
  });
});
