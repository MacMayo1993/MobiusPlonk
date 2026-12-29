import { describe, expect, it } from 'vitest';
import {
  socketsFor,
  startContract,
  chuteX,
  deriveSeed,
  MINT,
  MINT_LEVELS,
  PHYSICS,
  simulateDrop,
  placementMap,
  STARTER_CABINET,
  TIERS,
} from '../core/index.ts';
import {
  awayCap,
  brassBonusMilli,
  calibrate,
  chipPrice,
  dropBrass,
  findMerge,
  hopperInterval,
  levelFor,
  levelProgress,
  mintRate,
  nextHopperSlot,
  hopperLine,
  mintStep,
  priceAt,
  startMint,
  tierCap,
  type MintCommand,
  type MintState,
} from './mint.ts';
import { inventions, inventionsFor, startWithInvention } from './inventions.ts';
import { decodeMint, encodeMint } from './mintSave.ts';

const run = (state: MintState, ...commands: MintCommand[]): MintState => {
  for (const command of commands) {
    const result = mintStep(state, command);
    expect(result.rejected).toBeUndefined();
    state = result.state;
  }
  return state;
};

const rich = (lifetime = 1_000_000_000): MintState => ({
  ...startMint(1),
  brass: lifetime,
  lifetime,
});

describe('editing Mint pegs', () => {
  it.each(['mint', 'furnace'] as const)(
    'keeps a rank-zero pack %s selectable at its stock socket after anchoring',
    (part) => {
      const initial = rich();
      const pegId = initial.placements.find((p) => p.part === part)!.pegId;
      const edit = { type: 'editPeg', part, pegId, rank: 0, to: 0 } as const;
      expect(inventions(run(initial, edit))).toEqual([]);
      const installed = run(
        { ...initial, pendingPack: [part] },
        { type: 'installPackPart', index: 0, pegId },
      );
      expect(inventions(installed).map((p) => p.pegId)).toEqual([pegId]);
      const anchored = decodeMint(encodeMint(run(installed, { type: 'anchorPart', pegId })))!;
      for (const delivery of [false, true]) {
        expect(inventions(anchored, delivery)).toEqual([{ pegId, part }]);
        expect(inventions(run(anchored, edit), delivery)).toEqual([{ pegId: 0, part }]);
      }
      expect(
        startWithInvention(1, anchored, { source: pegId, part, target: 0 }).placements,
      ).toContainEqual({ pegId: 0, part });
      const issued = run(anchored, { type: 'issueInvention', pegId, opening: true });
      expect(inventions(issued, true)).toEqual([]);
    },
  );

  it('sends an invention to any board that has its sockets and pays its part', () => {
    const base = rich();
    const pair = socketsFor(STARTER_CABINET, 'stitchPair', 0)!.map((pegId) => ({
      pegId,
      part: 'stitchPair' as const,
    }));
    const mint: MintState = {
      ...base,
      placements: [...base.placements, { pegId: 3, part: 'chainBell' }, ...pair],
    };
    const parts = (id: string) => inventionsFor(mint, id).map((p) => p.part);
    expect(parts('klein')).toEqual(parts('starter'));
    expect(parts('starter')).toEqual(expect.arrayContaining(['chainBell', 'stitchPair']));
    expect(parts('cylinder')).toContain('chainBell');
    expect(parts('cylinder')).not.toContain('stitchPair');
    const pick = { source: 3, part: 'chainBell', target: 3 } as const;
    const run = startWithInvention(1, mint, pick, 'cylinder');
    expect(run.cabinetId).toBe('cylinder');
    expect(run.placements).toContainEqual({ pegId: 3, part: 'chainBell' });
  });

  it('migrates legacy stock, counts an anchored pair once, and preserves ambiguous purchases', () => {
    const base = rich();
    const placements = base.placements.map(({ pegId, part }) => ({ pegId, part }));
    const pair = socketsFor(STARTER_CABINET, 'wormholePair', 0)!.map((pegId) => ({
      pegId,
      part: 'wormholePair' as const,
    }));
    const legacy = (anchorsUsed: number) =>
      decodeMint(
        JSON.stringify({
          schema: 1,
          mint: { ...base, placements: [...placements, ...pair], anchorsUsed },
        }),
      )!;
    expect(inventions(legacy(1))).toEqual([pair[0]]);
    const ambiguous = legacy(2);
    expect(inventions(ambiguous)).toEqual([...placements, pair[0]]);
    expect(decodeMint(encodeMint(ambiguous))).toEqual(ambiguous);
  });

  it('moves a whole temporary pair, keeps its upgrades and expiry, and leaves other copies alone', () => {
    const src = socketsFor(STARTER_CABINET, 'wormholePair', 0)!;
    const dest = socketsFor(STARTER_CABINET, 'wormholePair', 1)!;
    const placed = { part: 'wormholePair' as const, rank: 2, runsLeft: 3 };
    const board: MintState = { ...rich(), placements: src.map((pegId) => ({ ...placed, pegId })) };
    const edit = { type: 'editPeg' as const, pegId: src[1]!, part: placed.part, rank: 2 };
    expect(mintStep(board, { ...edit, to: src[0]! }).state).toBe(board);
    expect(mintStep(board, { ...edit, rank: 0 }).state).toBe(board);
    const moved = run(board, { ...edit, to: dest[0]! });
    expect(decodeMint(encodeMint(moved))?.placements).toEqual(
      dest.map((pegId) => ({ ...placed, pegId })),
    );
    expect(run(moved, { ...edit, pegId: dest[0]! }).placements).toEqual([]);
    expect(moved.brass).toBe(board.brass);
  });
});
describe('individual Mint peg upgrades', () => {
  it('spends landed Brass once and applies the upgraded reward on the next Mint drop', () => {
    const start = rich(25_000);
    const launch = { type: 'drop', slot: 0, now: 1000 } as const;
    const first = mintStep(start, launch).drop!.ledger.find((event) => event.kind === 'contact')!;
    const pegId = first.pegId;
    const board = { ...start, placements: [{ pegId, part: 'mint' as const }] };
    const buy = { type: 'upgradeCard', ability: 'mint', pegId, rank: 0 } as const;
    const poor = { ...board, brass: 24_999 };
    expect(mintStep(poor, buy).state).toBe(poor);
    const upgraded = run(board, buy);
    expect(upgraded.brass).toBe(0);
    expect(mintStep(upgraded, buy).state).toBe(upgraded);
    const firstHitChips = (m: MintState) =>
      mintStep(m, launch).drop!.ledger.find((event) => event.kind === 'contact')!.after.chips;
    expect(firstHitChips(decodeMint(encodeMint(upgraded))!)).toBe(firstHitChips(board) + 10);
  });
  it('carries every old peg to an equivalent or stronger rank exactly once', () => {
    const mint = {
      ...rich(),
      placements: Array.from({ length: 7 }, (_, rank) => ({
        pegId: rank,
        part: 'mint' as const,
        rank,
      })),
    };
    const migrated = decodeMint(JSON.stringify({ schema: 1, rulesVersion: '0.25.0', mint }))!;
    expect(migrated.placements.map((p) => p.rank)).toEqual([0, 1, 1, 2, 2, 2, 3]);
    expect(decodeMint(encodeMint(migrated))).toEqual(migrated);
  });
  it('charges once for both Wormhole sockets, carries the level into a run and expires the pair', () => {
    const ids = socketsFor(STARTER_CABINET, 'wormholePair', 0)!;
    const other = socketsFor(STARTER_CABINET, 'wormholePair', 1)!;
    let state: MintState = {
      ...rich(),
      placements: [
        ...ids.map((pegId) => ({ pegId, part: 'wormholePair' as const, runsLeft: 1 })),
        ...other.map((pegId) => ({ pegId, part: 'wormholePair' as const })),
      ],
    };
    for (let rank = 0; rank < 3; rank++)
      state = run(state, { type: 'upgradeCard', ability: 'wormholePair', pegId: ids[0]!, rank });
    const durable = decodeMint(encodeMint(state))!;
    expect(durable.brass).toBe(1_000_000_000 - 152_525_000);
    expect(
      startContract(3, STARTER_CABINET, durable.placements)
        .placements.map((p) => p.rank ?? 0)
        .sort(),
    ).toEqual([0, 0, 3, 3]);
    expect(
      mintStep(state, { type: 'upgradeCard', ability: 'wormholePair', pegId: ids[0]!, rank: 3 })
        .rejected,
    ).toBeTruthy();
    expect(
      run(durable, { type: 'issueInvention', pegId: ids[0]!, opening: true }).placements,
    ).toEqual(other.map((pegId) => ({ pegId, part: 'wormholePair' })));
  });
});
describe('prices and levels', () => {
  it('grows prices by the curve and rounds half up', () => {
    expect(priceAt({ base: 10, growthMilli: 1150 }, 0)).toBe(10);
    expect(priceAt({ base: 10, growthMilli: 1150 }, 1)).toBe(12); // 11.5
    expect(priceAt({ base: 10, growthMilli: 1150 }, 2)).toBe(13); // 13.225
    expect(priceAt({ base: 100, growthMilli: 2000 }, 3)).toBe(800);
  });

  it('reads the level off lifetime brass', () => {
    expect(levelFor(0)).toBe(1);
    expect(levelFor(MINT_LEVELS[1]! - 1)).toBe(1);
    expect(levelFor(MINT_LEVELS[1]!)).toBe(2);
    expect(levelFor(Number.MAX_SAFE_INTEGER)).toBe(MINT_LEVELS.length);
    expect(levelProgress(MINT_LEVELS[2]!)).toEqual({
      level: 3,
      from: MINT_LEVELS[2],
      to: MINT_LEVELS[3],
    });
    expect(levelProgress(Number.MAX_SAFE_INTEGER).to).toBeNull();
  });

  it('opens tiers by level', () => {
    expect(TIERS[tierCap(1)]!.id).toBe('gold');
    expect(TIERS[tierCap(3)]!.id).toBe('sapphire');
    expect(TIERS[tierCap(MINT_LEVELS.length)]!.id).toBe('mobius');
  });

  it('speeds the hopper up by level', () => {
    expect(hopperInterval(0)).toBe(MINT.hopper.intervalMs);
    expect(hopperInterval(1)).toBe(2304);
    expect(hopperInterval(MINT.hopper.maxLevel)).toBe(1596);
  });
});

describe('brass', () => {
  it('records the latest Bronze payout when its cooldown starts without banking it twice', () => {
    const launched = mintStep(startMint(3), { type: 'drop', slot: 0, now: 1000 });
    const landed = run(launched.state, {
      type: 'landChip',
      slot: 0,
      deadline: launched.state.readyAt[0]!,
      now: 3000,
      brass: launched.brass!,
    });
    expect(landed.brass).toBe(launched.state.brass);
    expect(decodeMint(encodeMint(landed))?.stats.lastDrop).toBe(launched.brass);
    expect(launched.state.stats.lastDrop).toBeUndefined();
  });

  it('pays payout × value, doubled by a seam crossing, with bonuses', () => {
    expect(dropBrass(300, false, 0, 1000)).toBe(3);
    expect(dropBrass(300, true, 0, 1000)).toBe(6);
    expect(dropBrass(300, false, 2, 1000)).toBe(27);
    expect(dropBrass(375, false, 0, brassBonusMilli(1, 1))).toBe(5); // 4.5 rounds up
    expect(dropBrass(1, false, 0, 1000)).toBe(1); // never nothing
  });

  it('banks a drop at once, on the Mint stream', () => {
    const start = startMint(42);
    const result = mintStep(start, { type: 'drop', slot: 0 });
    const expected = simulateDrop({
      cabinet: STARTER_CABINET,
      placements: placementMap(start.placements),
      x: chuteX(STARTER_CABINET, start.chute),
      seed: deriveSeed(42, 'mint', 0),
    });
    expect(result.drop?.settlement).toEqual(expected.settlement);
    const brass = dropBrass(
      expected.settlement.payout,
      expected.stats.physicalCrossings > 0,
      0,
      1000,
    );
    expect(result.brass).toBe(brass);
    expect(result.state.brass).toBe(brass);
    expect(result.state.lifetime).toBe(brass);
    expect(result.state.stats.drops).toBe(1);
    // Same seed, same commands, same Mint.
    expect(mintStep(start, { type: 'drop', slot: 0 })).toEqual(result);
  });

  it('refuses to drop an empty slot', () => {
    expect(mintStep(startMint(1), { type: 'drop', slot: 3 }).rejected).toBeTruthy();
  });
});

describe('the rack', () => {
  it('shows all ready coins in release order, wrapping after a ready reservation', () => {
    const ready = (slot: number) => [0, 2, 4, 5].includes(slot);
    expect(hopperLine(6, 2, 3, ready)).toEqual([4, 5, 0, 2]);
    expect(hopperLine(6, 2, 0, ready)).toEqual([0, 2, 4, 5]);
    expect(hopperLine(12, 7, null, () => true)).toEqual([8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it('rests a Diamond for 24 seconds from landing and honors its reservation', () => {
    const t = 1000;
    const base = { ...rich(), rack: [7, 0, 0, null, null, null] };
    const dropped = run(base, { type: 'drop', slot: 0, now: t });
    const deadline = dropped.readyAt[0]!;
    const landed = run(dropped, { type: 'landChip', slot: 0, deadline, now: deadline });
    const queued = run(landed, { type: 'queueChip', slot: 0, now: deadline });
    expect(decodeMint(encodeMint(queued))).toEqual(queued);
    const ready = deadline + 24_000;
    expect(queued.readyAt[0]).toBe(ready);
    expect(mintStep(queued, { type: 'drop', slot: 0, now: ready - 1 }).rejected).toBeTruthy();
    expect(nextHopperSlot(queued, 1, new Set(), ready - 1)).toBe(2);
    expect(nextHopperSlot(queued, 1, new Set(), ready)).toBe(0);
    expect(nextHopperSlot(queued, 1, new Set([0]), ready)).toBe(2);
    expect(run(queued, { type: 'drop', slot: 0, now: ready }).queuedSlot).toBeNull();
    const moved = run(queued, { type: 'move', from: 0, to: 3 });
    expect(moved.readyAt[3]).toBe(ready);
    expect(moved.queuedSlot).toBe(3);
    const merged = run(
      { ...moved, rack: [7, 0, 0, 7, null, null] },
      { type: 'merge', from: 3, to: 0 },
    );
    expect(merged.readyAt[0]).toBe(ready);
    expect(merged.queuedSlot).toBe(0);
  });
  it('applies each tier’s rest to away income as well as live drops', () => {
    const cal = { points: 100, flight: 4 };
    const seconds = [3, 5, 7, 10, 13, 16, 20, 24, 32];
    seconds.forEach((rest, tier) => {
      const state = { ...startMint(1), rack: [tier, null, null, null, null, null] };
      expect(mintRate(state, cal)).toBeCloseTo(TIERS[tier]!.value / (4 + rest));
      const result = mintStep(state, { type: 'drop', slot: 0, now: 1000 });
      const flight = Math.ceil((1000 * result.drop!.ticks) / PHYSICS.tickHz / MINT.flightSpeed);
      expect(result.state.readyAt[0]).toBe(rest ? 1000 + flight + rest * 1000 : 0);
    });
  });
  it('buys Bronze chips into the first empty slot at rising prices', () => {
    let state: MintState = { ...startMint(1), brass: 100, lifetime: 100 };
    state = run(state, { type: 'buyChip' });
    expect(state.rack.slice(0, 3)).toEqual([0, 0, null]);
    expect(state.brass).toBe(50);
    expect(chipPrice(state)).toBe(60);
  });

  it('applies the current Bronze price to existing purchase counts', () => {
    const state = { ...startMint(1), chipsBought: 74, brass: 40_000, lifetime: 40_000 };
    expect(chipPrice(state)).toBe(22_398);
    expect(run(state, { type: 'buyChip' })).toMatchObject({ brass: 17_602, chipsBought: 75 });
  });

  it('refuses a chip it cannot afford or has no room for', () => {
    expect(mintStep(startMint(1), { type: 'buyChip' }).rejected).toBe('Not enough brass');
    const full: MintState = { ...rich(), rack: [0, 0, 0, 0, 0, 0] };
    expect(mintStep(full, { type: 'buyChip' }).rejected).toMatch(/full/);
  });

  it('merges two of a tier into one of the next', () => {
    const state = run(
      { ...rich(), rack: [0, null, 0, 1, 1, null] },
      { type: 'merge', from: 2, to: 0 },
    );
    expect(state.rack).toEqual([1, null, null, 1, 1, null]);
    expect(state.stats).toMatchObject({ merges: 1, topTier: 1 });
    expect(mintStep(state, { type: 'merge', from: 0, to: 3 }).state.rack).toEqual([
      null,
      null,
      null,
      2,
      1,
      null,
    ]);
  });

  it('charges the quoted brass fee once and leaves unaffordable pairs intact', () => {
    const priced = { ...rich(), rack: [0, 0, null, null, null, null], brass: 99 };
    const cmd = { type: 'merge', from: 1, to: 0, expectedTier: 0 } as const;
    const denied = mintStep(priced, cmd);
    expect(denied.rejected).toBe('Not enough brass');
    expect(denied.state).toBe(priced);
    expect(mintStep({ ...priced, rack: [1, 1, null, null, null, null] }, cmd).rejected).toMatch(
      /Rack changed/,
    );
    for (const [tier, fee] of MINT.mergeFees.entries()) {
      const ready = { ...priced, brass: fee, rack: [tier, tier, null, null, null, null] };
      const short = { ...ready, brass: fee - 1 };
      expect(mintStep(short, { ...cmd, expectedTier: tier }).state).toBe(short);
      const merged = run(ready, { ...cmd, expectedTier: tier });
      expect(merged.brass).toBe(0);
      expect(merged.lifetime).toBe(ready.lifetime);
      expect(merged.rack.slice(0, 2)).toEqual([tier + 1, null]);
    }
  });

  it('refuses mixed tiers, empty slots and locked tiers', () => {
    const state: MintState = { ...startMint(1), rack: [0, 1, 2, 2, null, null] };
    expect(mintStep(state, { type: 'merge', from: 0, to: 1 }).rejected).toMatch(/same tier/);
    expect(mintStep(state, { type: 'merge', from: 0, to: 4 }).rejected).toBeTruthy();
    expect(mintStep(state, { type: 'merge', from: 0, to: 0 }).rejected).toBeTruthy();
    expect(mintStep(state, { type: 'merge', from: 2, to: 3 }).rejected).toMatch(/level 3/);
  });

  it('stops at the top tier', () => {
    const top = TIERS.length - 1;
    const state: MintState = { ...rich(), rack: [top, top, null, null, null, null] };
    expect(mintStep(state, { type: 'merge', from: 0, to: 1 }).rejected).toMatch(/top tier/);
  });

  it('moves and swaps chips', () => {
    const state = run(
      { ...startMint(1), rack: [0, 1, null, null, null, null] },
      { type: 'move', from: 0, to: 3 },
      { type: 'move', from: 1, to: 3 },
    );
    expect(state.rack).toEqual([null, 0, null, 1, null, null]);
    expect(mintStep(state, { type: 'move', from: 0, to: 1 }).rejected).toBeTruthy();
  });

  it('finds the lowest pair that can merge, skipping chips in the air', () => {
    const state: MintState = { ...startMint(1), rack: [1, 0, 1, 0, 2, 2] };
    expect(findMerge(state)).toEqual({ from: 3, to: 1 });
    expect(findMerge(state, new Set([3]))).toEqual({ from: 2, to: 0 });
    // Gold pairs need level 3 to become Sapphire.
    expect(findMerge(state, new Set([0, 3]))).toBeNull();
  });
});

describe('upgrades', () => {
  it('adds rack slots up to the limit', () => {
    let state = rich();
    for (let i = MINT.startingSlots; i < MINT.maxSlots; i++)
      state = run(state, { type: 'buySlot' });
    expect(state.rack).toHaveLength(MINT.maxSlots);
    expect(mintStep(state, { type: 'buySlot' }).rejected).toBeTruthy();
    expect(rich().brass - state.brass).toBe(500 + 1250 + 3125 + 7813 + 19531 + 48828);
  });

  it('locks upgrades below their level and stops at the maximum', () => {
    expect(mintStep({ ...startMint(1), brass: 1000 }, { type: 'upgradeHopper' }).rejected).toMatch(
      /level 2/,
    );
    let state = rich();
    for (let i = 0; i < MINT.hopper.maxLevel; i++) state = run(state, { type: 'upgradeHopper' });
    expect(state.hopperLevel).toBe(MINT.hopper.maxLevel);
    expect(mintStep(state, { type: 'upgradeHopper' }).rejected).toBe('Fully upgraded');
    state = run(state, { type: 'upgradePolish' });
    expect(state.polishLevel).toBe(1);
  });

  it('chooses chutes on the board only', () => {
    expect(run(startMint(1), { type: 'selectChute', chute: 5 }).chute).toBe(5);
    expect(mintStep(startMint(1), { type: 'selectChute', chute: 6 }).rejected).toBeTruthy();
  });
});

describe('saves', () => {
  it('round-trips a Mint', () => {
    let state = run(startMint(7), { type: 'drop', slot: 0 });
    state = run(state, { type: 'drop', slot: 0, now: state.readyAt[0]! });
    state = { ...state, brass: state.brass + 5000, lifetime: state.lifetime + 5000 };
    state = run(state, { type: 'buyChip' }, { type: 'buySlot' });
    expect(decodeMint(encodeMint(state))).toEqual(state);
  });

  it('drops corrupt or foreign saves', () => {
    const good = JSON.parse(encodeMint(startMint(7)));
    const bad = (patch: object): string =>
      JSON.stringify({ ...good, mint: { ...good.mint, ...patch } });
    expect(decodeMint('not json')).toBeNull();
    expect(decodeMint(JSON.stringify({ ...good, schema: 99 }))).toBeNull();
    expect(decodeMint(bad({ rack: [0, 99, null, null, null, null] }))).toBeNull();
    expect(decodeMint(bad({ rack: [0] }))).toBeNull();
    expect(decodeMint(bad({ brass: 10, lifetime: 5 }))).toBeNull();
    expect(decodeMint(bad({ cabinetId: 'nope' }))).toBeNull();
    expect(decodeMint(bad({ placements: [{ pegId: 0, part: 'constructor' }] }))).toBeNull();
    expect(decodeMint(bad({ chute: 9 }))).toBeNull();
    expect(decodeMint(bad({ shiftLevel: MINT.shift.maxLevel + 1 }))).toBeNull();
    expect(decodeMint(bad({ seenAt: -1 }))).toBeNull();
  });

  it('reads saves from before away earnings', () => {
    const file = JSON.parse(encodeMint(startMint(7)));
    delete file.mint.seenAt;
    delete file.mint.contractBrass;
    delete file.mint.shiftLevel;
    expect(decodeMint(JSON.stringify(file))).toEqual(startMint(7));
  });
});

describe('away', () => {
  const HOUR = 3_600_000;
  const T0 = 1_800_000_000_000;
  const seen = (state: MintState = startMint(3)): MintState =>
    run(state, { type: 'collectAway', now: T0 });

  it('starts counting on the first visit and pays nothing for it', () => {
    const result = mintStep(startMint(3), { type: 'collectAway', now: T0 });
    expect(result.away).toBeUndefined();
    expect(result.state).toEqual({ ...startMint(3), seenAt: T0 });
  });

  it('pays half the on-screen rate for the time away, once', () => {
    const state = seen();
    const result = mintStep(state, { type: 'collectAway', now: T0 + HOUR });
    const expected = Math.round(mintRate(state) * 3600 * 0.5);
    expect(result.away).toEqual({ seconds: 3600, counted: 3600, brass: expected });
    expect(expected).toBeGreaterThan(0);
    expect(result.state.brass).toBe(expected);
    expect(result.state.lifetime).toBe(expected);
    expect(result.state.seenAt).toBe(T0 + HOUR);
    // Collecting again at the same moment pays nothing more.
    const again = mintStep(result.state, { type: 'collectAway', now: T0 + HOUR });
    expect(again.away).toBeUndefined();
    expect(again.state.brass).toBe(expected);
  });

  it('ignores short absences and clocks that went back', () => {
    const state = seen();
    const short = mintStep(state, { type: 'collectAway', now: T0 + 59_999 });
    expect(short.away).toBeUndefined();
    expect(short.state).toEqual({ ...state, seenAt: T0 + 59_999 });
    const back = mintStep(state, { type: 'collectAway', now: T0 - HOUR });
    expect(back.away).toBeUndefined();
    expect(back.state.brass).toBe(0);
    expect(mintStep(state, { type: 'collectAway', now: Number.NaN }).rejected).toBeTruthy();
  });

  it('keeps the paid-through time across a rollback, heartbeat, restore and repeat worker reply', () => {
    const original = seen();
    const end = T0 + HOUR;
    const normal = mintStep(original, { type: 'collectAway', now: end });
    const claim = {
      type: 'creditAway' as const,
      seed: original.seed,
      from: original.seenAt,
      now: end,
      report: normal.away!,
    };
    const paid = mintStep(original, claim);
    expect(paid).toEqual(normal);
    const back = run(paid.state, { type: 'seen', now: T0 }, { type: 'collectAway', now: T0 });
    expect(back.seenAt).toBe(end);
    expect(run(back, claim, { type: 'collectAway', now: end }).brass).toBe(normal.state.brass);
    expect(mintStep(back, { type: 'collectAway', now: end + HOUR }).away!.brass).toBeGreaterThan(0);
  });
  it('stops counting at the cap, which the Night shift raises', () => {
    const state = seen();
    const day = mintStep(state, { type: 'collectAway', now: T0 + 24 * HOUR }).away!;
    expect(day.counted).toBe(MINT.away.capHours * 3600);
    expect(day.seconds).toBe(24 * 3600);
    let shifted = run(rich(), { type: 'upgradeShift' }, { type: 'upgradeShift' });
    expect(awayCap(shifted.shiftLevel)).toBe((MINT.away.capHours + 2) * 3600);
    shifted = run(shifted, { type: 'collectAway', now: T0 });
    const longer = mintStep(shifted, { type: 'collectAway', now: T0 + 24 * HOUR }).away!;
    expect(longer.counted).toBe((MINT.away.capHours + 2) * 3600);
    expect(mintStep(startMint(1), { type: 'upgradeShift' }).rejected).toMatch(/level 3/);
  });

  it('keeps the heartbeat from paying', () => {
    const state = run(seen(), { type: 'seen', now: T0 + HOUR });
    expect(state.seenAt).toBe(T0 + HOUR);
    expect(state.brass).toBe(0);
  });

  it('rates the rack and board without touching the Mint stream', () => {
    const state = startMint(3);
    const calibration = calibrate(state);
    expect(calibration).toEqual(calibrate(state));
    expect(calibration.points).toBeGreaterThan(0);
    expect(calibration.flight).toBeGreaterThan(0.5);
    const bronze = mintRate(state, calibration);
    // Gold pays nine times as much per launch but spends longer cooling between flights.
    const gold: MintState = { ...state, rack: [2, null, null, null, null, null] };
    expect(mintRate(gold, calibration)).toBeCloseTo(
      (bronze * 9 * (calibration.flight + 3)) / (calibration.flight + 7),
    );
    const full: MintState = { ...state, rack: [0, 0, 0, 0, 0, 0] };
    expect(mintRate(full, calibration)).toBeGreaterThan(bronze);
    expect(mintRate(full, calibration)).toBeLessThanOrEqual(
      (1000 / hopperInterval(0)) * calibration.points * 0.01 + 1e-9,
    );
    // Collecting draws nothing from the drop stream.
    const after = run(seen(state), { type: 'collectAway', now: T0 + HOUR });
    expect(after.stats.drops).toBe(0);
  });
});

describe('Mint peg carryover', () => {
  it('keeps partial charge across saves and moves, without carrying other peg memories', () => {
    const mint: MintState = {
      ...startMint(2),
      placements: [
        { part: 'supernovaPeg', pegId: 9 },
        { part: 'abacusPeg', pegId: 2 },
      ],
    };
    const next = run(mint, { type: 'drop', slot: 0, now: 1000 });
    expect(next.pegCarry?.pegs[9]).toBeGreaterThan(0);
    expect(next.pegCarry?.pegs[2]).toBeUndefined();
    const restored = decodeMint(encodeMint(next))!;
    expect(restored).toEqual(next);
    const moved = run(restored, {
      type: 'editPeg',
      part: 'supernovaPeg',
      pegId: 9,
      rank: 0,
      to: 16,
    });
    expect(moved.pegCarry?.pegs).toEqual({ 16: next.pegCarry!.pegs[9] });
    expect(decodeMint(encodeMint({ ...moved, pegCarry: { pegs: { 16: 400 } } }))).toBeNull();
  });
  it.each(['tallyPeg', 'escrowPeg'] as const)(
    'saves a ranked %s bank, moves it and keeps calibration isolated',
    (part) => {
      const m: MintState = { ...startMint(2), placements: [{ part, pegId: 9, rank: 3 }] };
      const next = run(m, { type: 'drop', slot: 0, now: 1000 });
      const stored = next.pegCarry?.pegs[9];
      expect(stored).toBeGreaterThan(0);
      const restored = decodeMint(encodeMint(next))!;
      expect(restored).toEqual(next);
      const moved = run(restored, { type: 'editPeg', part, pegId: 9, rank: 3, to: 16 });
      expect(moved.pegCarry?.pegs).toEqual({ 16: stored });
      const saved = encodeMint(moved);
      expect(calibrate(moved)).toEqual(calibrate(decodeMint(saved)!));
      expect(encodeMint(moved)).toBe(saved);
    },
  );
  it('keeps dried paint and a real print between releases and calibrates without spending either', () => {
    const mint: MintState = {
      ...startMint(2),
      placements: [
        { part: 'wetPaintPeg', pegId: 9 },
        { part: 'stencilPeg', pegId: 2 },
      ],
    };
    const next = run(mint, { type: 'drop', slot: 0, now: 1000 });
    expect(next.pegCarry?.coats?.[2]).toBe(100);
    expect(next.pegCarry?.stencilPrint?.part).toBe('wetPaintPeg');
    const saved = encodeMint(next);
    const trial = calibrate(next);
    expect(calibrate(decodeMint(saved)!)).toEqual(trial);
    expect(encodeMint(next)).toEqual(saved);
    const d = mintStep(next, { type: 'drop', slot: 0, now: 100_000 }).drop!;
    expect(
      d.ledger.some((e) => e.kind === 'transfer' && e.part === 'stencilPeg' && e.landingBonus),
    ).toBe(true);
  });
  it('loans Rubber Band as one invention with both anchors', () => {
    const mint = run(
      { ...startMint(2), pendingPack: ['rubberBandPeg'] },
      { type: 'installPackPart', index: 0, pegId: 3 },
    );
    const anchors = mint.placements.filter((p) => p.part === 'rubberBandPeg');
    expect(anchors.map((p) => p.pegId)).toEqual([2, 3]);
    expect(inventions(mint).filter((p) => p.part === 'rubberBandPeg')).toHaveLength(1);
    const used = run(mint, { type: 'issueInvention', pegId: 2, opening: true });
    for (const p of used.placements.filter((p) => p.part === 'rubberBandPeg')) {
      expect(p.onLoan).toBe(true);
      expect(p.runsLeft).toBe(anchors[0]!.runsLeft! - 1);
    }
  });
});
