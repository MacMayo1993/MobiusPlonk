import { describe, expect, it } from 'vitest';
import {
  deriveSeed,
  MINT,
  MINT_LEVELS,
  simulateDrop,
  placementMap,
  STARTER_CABINET,
  TIERS,
} from '../core/index.ts';
import {
  brassBonusMilli,
  chipPrice,
  dropBrass,
  findMerge,
  hopperInterval,
  levelFor,
  levelProgress,
  mintStep,
  priceAt,
  startMint,
  tierCap,
  type MintCommand,
  type MintState,
} from './mint.ts';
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
    expect(hopperInterval(1)).toBe(2112);
    expect(hopperInterval(MINT.hopper.maxLevel)).toBeLessThan(700);
  });
});

describe('brass', () => {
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
      chute: start.chute,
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
  it('buys Bronze chips into the first empty slot at rising prices', () => {
    let state: MintState = { ...startMint(1), brass: 100, lifetime: 100 };
    state = run(state, { type: 'buyChip' });
    expect(state.rack.slice(0, 3)).toEqual([0, 0, null]);
    expect(state.brass).toBe(50);
    expect(chipPrice(state)).toBe(60);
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
    let state = run(startMint(7), { type: 'drop', slot: 0 }, { type: 'drop', slot: 0 });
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
  });
});
