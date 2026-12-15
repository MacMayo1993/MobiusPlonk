import { describe, it, expect } from 'vitest';
import {
  ALL_RELIC_IDS,
  PART_IDS,
  PARTS,
  RELICS,
  simulateDrop,
  settle,
  ScoreReplay,
  socketsFor,
  decodeRun,
  encodeRun,
  startContract,
  step,
  draftOffers,
  shopOffers,
  packCards,
  EMPTY_BOARD,
  STARTER_CABINET as cabinet,
  type PartId,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type RunState,
} from '../index.ts';

const old = [
  'rubberBand',
  'stencil',
  'badPress',
  'vanishingPoint',
  'supernova',
  'wetPaint',
] as const;
const converted = old.map((id) => `${id}Peg` as const);
const play = (parts: [number, PartId][], extra: Partial<DropInput> = {}) =>
  simulateDrop({ cabinet, seed: 1, discs: 1, x: 302, placements: new Map(parts), ...extra });
const events = <K extends LedgerEvent['kind']>(d: DropResult, kind: K) =>
  d.ledger.filter((e): e is Extract<LedgerEvent, { kind: K }> => e.kind === kind);
const earned = (d: DropResult) =>
  events(d, 'transfer')
    .filter((e) => e.landingBonus)
    .map((e) => e.landingBonus);

describe('converted peg inventory', () => {
  it('draws all six in peg packs and keeps the old frames out of every new draw', () => {
    const drawn = new Set<PartId>();
    for (let seed = 1; seed <= 512; seed++) {
      for (const part of draftOffers(seed, 2, [])) drawn.add(part);
      const shop = shopOffers(seed, 2, 0, []).flatMap((o) => (o.kind === 'relic' ? [o.relic] : []));
      const pack = packCards(seed, 'relic', 2, 0, []);
      if (old.some((id) => shop.includes(id) || pack.includes(id)))
        throw Error('legacy frame in stock');
    }
    old.forEach((id, i) => {
      const part = converted[i]!;
      expect(PART_IDS).toContain(part);
      expect(PARTS[part].name).toBe(RELICS[id].name);
      expect(drawn.has(part), part).toBe(true);
      expect(ALL_RELIC_IDS).not.toContain(id);
    });
  });
  it('keeps a pre-conversion gallery playable, including its upgrades and targets', () => {
    const run: RunState = {
      ...startContract(1),
      relics: ['rubberBand', 'vanishingPoint'],
      relicRanks: { rubberBand: 1 },
      exhibits: { choices: { rubberBand: [2, 3] } },
    };
    const save = JSON.parse(encodeRun(run));
    save.rulesVersion = '0.74.0';
    const restored = decodeRun(JSON.stringify(save));
    expect(restored).toEqual(run);
    expect(step(restored!, { type: 'launch', at: 400 }).drop).toBeDefined();
  });
  it('installs, upgrades, moves and removes the two anchors together without taking a frame', () => {
    const starter = {
      ...startContract(33),
      roundScore: 1_000_000,
      stage: 3 as const,
      cash: 60,
      placements: [],
    };
    const cleared = step(starter, { type: 'launch', at: 400 }).state;
    const shop = {
      ...cleared,
      workshop: { ...cleared.workshop!, draft: ['rubberBandPeg' as const] },
    };
    const picked = step(shop, { type: 'pickDraft', index: 0 }).state;
    const placed = step(picked, { type: 'place', pegId: 3 }).state;
    expect(placed.placements.map((p) => p.pegId)).toEqual([2, 3]);
    expect(placed.relics).toEqual([]);
    expect(socketsFor(cabinet, 'rubberBandPeg', 6)).toBeNull();
    const ranked = step(placed, {
      type: 'upgradeCard',
      ability: 'rubberBandPeg',
      rank: 0,
      pegId: 2,
    }).state;
    expect(ranked.placements.map((p) => p.rank)).toEqual([1, 1]);
    const moved = step(ranked, {
      type: 'editPeg',
      pegId: 3,
      part: 'rubberBandPeg',
      rank: 1,
      to: 4,
    }).state;
    expect(moved.placements.map((p) => p.pegId)).toEqual([4, 5]);
    expect(decodeRun(encodeRun(moved))).toEqual(moved);
    expect(
      step(moved, { type: 'editPeg', pegId: 4, part: 'rubberBandPeg', rank: 1 }).state.placements,
    ).toEqual([]);
  });
});

describe('converted peg effects', () => {
  it('uses only complete pairs, gives the bouncing chip +25% per rebound and exhausts each band', () => {
    const band = play(
      [
        [2, 'rubberBandPeg'],
        [3, 'rubberBandPeg'],
      ],
      { x: 262 },
    );
    expect(events(band, 'bandBounce').map((e) => e.left)).toEqual([2, 1, 0]);
    expect(earned(band)).toEqual([750]);
    expect(events(band, 'relic')).toHaveLength(0);
    expect(events(play([[2, 'rubberBandPeg']], { x: 262 }), 'bandBounce')).toHaveLength(0);
    expect(
      earned(
        play(
          [
            [2, 'rubberBandPeg'],
            [3, 'rubberBandPeg'],
          ],
          { x: 262, dive: true },
        ),
      ),
    ).toEqual([]);
  });
  it('prints the highest scoring direct hit once, omitting stamps and subsequent reprints', () => {
    const prev = play(
      [
        [3, 'ballast'],
        [10, 'glassPeg'],
      ],
      { stamps: new Map([[10, 'fractal']]) },
    );
    expect(prev.memory.stencilPrint).toEqual({
      part: 'glassPeg',
      ops: [{ kind: 'mulMult', factorMilli: 2000 }],
    });
    const next = play([[3, 'stencilPeg']], { memory: prev.memory });
    expect(
      events(next, 'contact').filter((e) => e.part === 'stencilPeg' && e.ops.length > 1),
    ).toHaveLength(1);
    expect(earned(next)).toEqual([600]);
    expect(next.memory.stencilPrint).toBeUndefined();
    expect(earned(play([[3, 'stencilPeg']], { memory: next.memory }))).toEqual([]);
  });
  it('stores a ranked copy of a toll as net base and accepts the longest valid knot print', () => {
    const d = play(
      [
        [3, 'tracingPeg'],
        [4, 'tollPeg'],
      ],
      { ranks: [{ pegId: 3, rank: 3 }] },
    );
    expect(d.memory.stencilPrint).toEqual({
      part: 'tracingPeg',
      ops: [{ kind: 'addChips', chips: 45 }],
    });
    const state = { ...startContract(7), boardMemory: d.memory };
    expect(decodeRun(encodeRun(state))).toEqual(state);
    const print = {
      part: 'tracingPeg' as const,
      ops: [
        { kind: 'addChips' as const, chips: 65 },
        ...Array.from({ length: 4 }, () => ({ kind: 'mulMult' as const, factorMilli: 1350 })),
      ],
    };
    const knot = { ...state, boardMemory: { ...d.memory, stencilPrint: print } };
    expect(decodeRun(encodeRun(knot))).toEqual(knot);
  });
  it('banks actual hazard losses, honors Quotient and pays both bank components only once', () => {
    const hazards = new Map([[10, 'rustPeg' as const]]);
    const prev = play(
      [
        [3, 'ballast'],
        [16, 'badPressPeg'],
      ],
      { hazards },
    );
    const lost = events(prev, 'contact').reduce((n, e) => n + (e.lostBase ?? 0), 0);
    expect(lost).toBeGreaterThan(0);
    expect(prev.memory.pressBank).toEqual({ chips: lost, multMilli: 0 });
    const blocked = play(
      [
        [3, 'ballast'],
        [9, 'quotientPeg'],
        [16, 'badPressPeg'],
      ],
      { hazards },
    );
    expect(events(blocked, 'contact').some((e) => e.quotientLinks?.length)).toBe(true);
    expect(blocked.memory.pressBank).toBeUndefined();
    const next = play([[3, 'badPressPeg']], {
      memory: { ...prev.memory, pressBank: { chips: lost, multMilli: 350 } },
    });
    expect(events(next, 'contact')[0]!.ops).toEqual([
      { kind: 'addChips', chips: 20 },
      { kind: 'addChips', chips: lost * 2 },
      { kind: 'addMult', milli: 700 },
    ]);
    expect(next.memory.pressBank).toBeUndefined();
    expect(earned(next)).toEqual([1000]);
  });
  it('passes both faces through Vanishing Point and pulses without chaining', () => {
    for (const [id, face] of [
      [3, 0],
      [68, 1],
    ] as const) {
      const drop = play(
        [
          [id, 'vanishingPointPeg'],
          [id + 1, 'chainBell'],
        ],
        { relics: face ? ['antipodeLauncher'] : [] },
      );
      expect(events(drop, 'contact')[0]).toMatchObject({
        part: 'vanishingPointPeg',
        passed: true,
        face,
      });
      const first = events(drop, 'contact')[0]!;
      const burst = events(drop, 'pulse').filter((e) => e.tick === first.tick);
      expect(burst.length).toBeGreaterThan(0);
      expect(burst.every((e) => e.sourcePegId === id)).toBe(true);
      expect(earned(drop)).toEqual([250]);
    }
  });
  it('carries partial Supernova charge between drops and discharges only once', () => {
    const hit = (memory = EMPTY_BOARD) => play([[3, 'supernovaPeg']], { memory });
    const a = hit(),
      b = hit(a.memory),
      c = hit(b.memory);
    expect(a.memory.pegs[3]).toBeGreaterThan(0);
    expect(b.memory.pegs[3]).toBeGreaterThan(a.memory.pegs[3]!);
    expect(earned(b)).toEqual([]);
    expect(c.memory.pegs[3]).toBe(0);
    expect(earned(c)).toEqual([500]);
    const waves = events(c, 'pulse').filter((e) => e.sourcePegId === 3);
    expect(new Set(waves.map((e) => e.tick)).size).toBe(1);
    expect(waves.length).toBe(4);
  });
  it('dries coats between drops, caps each socket and pays it once per chip', () => {
    let memory = EMPTY_BOARD;
    for (const [i, rate] of [0, 200, 400, 600, 600].entries()) {
      const d = play([[3, 'wetPaintPeg']], { memory });
      expect(earned(d)).toEqual(rate ? [rate] : []);
      expect(d.memory.coats?.[10]).toBe(Math.min(300, (i + 1) * 100));
      memory = d.memory;
    }
  });
  it('validates bank, print and coat saves without accepting invalid indices or operations', () => {
    const boardMemory = {
      ...play([[3, 'ballast']]).memory,
      pressBank: { chips: 54, multMilli: 325 },
      coats: { 3: 200 },
    };
    const state = { ...startContract(1), boardMemory };
    expect(decodeRun(encodeRun(state))).toEqual(state);
    for (const invalid of [
      { coats: { 3: 301 } },
      { coats: { 999: 50 } },
      { pressBank: { chips: -1, multMilli: 0 } },
      { stencilPrint: { part: 'mint', ops: [{ kind: 'addMult', milli: -1 }] } },
    ]) {
      expect(
        decodeRun(
          encodeRun({
            ...state,
            boardMemory: { ...boardMemory, ...invalid } as typeof boardMemory,
          }),
        ),
      ).toBeNull();
    }
  });
  it('keeps a boosted trillion-point landing and its replay identical with tracks disabled', () => {
    const parts = new Map<number, PartId>();
    for (let i = 0; i < 72; i++)
      parts.set(
        i,
        (['glassPeg', 'ballast', 'glassPeg', 'glassPeg', 'glassPeg', 'compoundPeg'] as const)[
          i % 6
        ]!,
      );
    const opts = {
      seed: 5,
      x: 535,
      placements: parts,
      ranks: [...parts.keys()].map((pegId) => ({ pegId, rank: 3 })),
      memory: { ...EMPTY_BOARD, coats: { 6: 300 } },
    };
    const d = play([], opts);
    expect(earned(d)).toEqual([300]);
    expect(d.settlement.payout).toBeGreaterThan(1e12);
    const replay = new ScoreReplay();
    for (const e of d.ledger) {
      replay.begin(e);
      if ('ops' in e) expect(replay.apply(e.ops)).toEqual(e.after);
    }
    expect(settle(replay.total())).toEqual(d.settlement);
    expect(play([], { ...opts, recordTracks: false }).ledger).toEqual(d.ledger);
  });
});
