import { describe, expect, it } from 'vitest';
import { MINT, MINT_LEVELS, TIERS, startContract } from '../core/index.ts';
import { startMint, type MintState } from '../meta/mint.ts';
import {
  awayModel,
  brassText,
  contractHint,
  durationText,
  levelUnlocks,
  mintModel,
  slotModels,
  rateText,
} from './mintModels.ts';

const view = (state: MintState, airborne: number[] = []) => ({
  brass: state.brass,
  lifetime: state.lifetime,
  airborne: new Set(airborne),
  rate: 0,
  contract: '',
});

import { mintTrailColour } from '../render/palette.ts';

describe('Mint models', () => {
  it('keeps all nine tiers and their tail colours distinct in each cosmetic finish', () => {
    const rack = TIERS.map((_, i) => i);
    for (const skin of [null, 'porcelain', 'aurora'] as const) {
      const slots = slotModels({ ...startMint(1), rack, skin }, new Set());
      expect(slots.map((s) => s.name)).toEqual(TIERS.map((t) => t.name));
      expect(new Set(slots.map((s) => s.finish)).size).toBe(TIERS.length);
      expect(new Set(slots.map((s) => mintTrailColour(s.finish!))).size).toBe(TIERS.length);
      for (const s of slots)
        expect(mintTrailColour(s.finish!)).toBe(parseInt(s.metal.slice(1), 16));
    }
    expect(mintTrailColour(undefined)).toBeUndefined();
    expect(mintTrailColour('loadedDie/1')).toBeUndefined();
  });

  it('writes big brass compactly', () => {
    expect(brassText(999_999)).toBe('999,999');
    expect(brassText(1_234_567)).toBe('1.23M');
    expect(brassText(45_600_000)).toBe('45.6M');
    expect(brassText(7_000_000_000)).toBe('7B');
    expect(rateText(0)).toBe('');
    expect(rateText(2.25)).toBe('+2.3/s');
    expect(rateText(1500)).toBe('+1,500/s');
  });

  it('names what each level brings', () => {
    expect(levelUnlocks(2)).toEqual(['Hopper upgrades', '+10% brass']);
    expect(levelUnlocks(3)).toEqual([
      'Sapphire PLONKS',
      'Night shift',
      '+1 permanent peg anchor',
      '+10% brass',
    ]);
    expect(levelUnlocks(MINT.polish.unlockLevel)).toContain('Polish');
  });

  it('offers what the landed bank can pay for', () => {
    const state: MintState = {
      ...startMint(1),
      brass: 100,
      lifetime: 100,
      rack: [0, 0, null, null, null, null],
    };
    const model = mintModel(state, view(state));
    expect(model.chip).toEqual({ price: '50', offer: 'buy' });
    expect(model.merge).toEqual({ from: 1, to: 0 });
    expect(model.slots[0]?.mergeOffer).toEqual({
      target: 'Silver',
      price: '100',
      affordable: true,
    });
    expect(mintModel(state, { ...view(state), brass: 99 }).slots[0]?.mergeOffer?.affordable).toBe(
      false,
    );
    expect(model.level).toBe(1);
    expect(model.nextUnlock).toBe('Lv 2: Hopper upgrades, +10% brass');
    expect(model.upgrades.map((u) => u.offer)).toEqual(['poor', 'locked', 'locked', 'locked']);
    // Brass still in the air is not spendable yet.
    expect(mintModel(state, { ...view(state), brass: 20 }).chip.offer).toBe('poor');
  });

  it('marks chips in the air and leaves them out of merges', () => {
    const state: MintState = { ...startMint(1), rack: [0, 0, null, null, null, null] };
    const model = mintModel(state, view(state, [1]));
    expect(model.slots[1]!.airborne).toBe(true);
    expect(model.merge).toBeNull();
  });

  it('fills the level bar between thresholds and stops at the top', () => {
    const half = (MINT_LEVELS[1]! + MINT_LEVELS[2]!) / 2;
    const state: MintState = { ...startMint(1), lifetime: half };
    expect(mintModel(state, view(state)).levelFill).toBeCloseTo(0.5);
    const top: MintState = { ...startMint(1), lifetime: Number.MAX_SAFE_INTEGER };
    expect(mintModel(top, view(top))).toMatchObject({ levelFill: 1, nextUnlock: 'Top level' });
  });

  it('surfaces pack readiness, Mint-level anchors, expiring pegs, and active 2× boost countdowns', () => {
    const now = 1_000_000_000;
    const state: MintState = {
      ...startMint(1),
      seals: 24,
      lifetime: MINT_LEVELS[2]!,
      doubleUntil: now + 90 * 60_000,
      placements: [...startMint(1).placements, { pegId: 0, part: 'chainBell', runsLeft: 1 }],
    };
    const model = mintModel(state, { ...view(state), now });
    expect(model.packsReady).toBe(2);
    expect(model.anchorsReady).toBe(1);
    expect(model.boostLabel).toBe('2× PLONKS · 1 h 30 min');
    expect(model.expiringPegs).toBe(1);
  });

  it('says where the saved Contract stands', () => {
    expect(contractHint(null)).toBe('New Game');
    expect(contractHint(startContract(1))).toBe('Level 1 · Preview');
    expect(contractHint({ ...startContract(1), stage: 3, rung: 2 })).toBe(
      'Step 2 · Level 1 · Closing',
    );
    expect(contractHint({ ...startContract(1), cabinetId: 'klein' })).toBe(
      'Klein · Level 1 · Preview',
    );
    expect(contractHint({ ...startContract(1), phase: 'won', won: true })).toBe('Endless unlocked');
  });

  it('writes absences in plain units', () => {
    expect(durationText(59)).toBe('1 min');
    expect(durationText(45 * 60 + 30)).toBe('45 min');
    expect(durationText(3600)).toBe('1 h');
    expect(durationText(5 * 3600 + 12 * 60)).toBe('5 h 12 min');
    expect(durationText(24 * 3600)).toBe('1 day');
    expect(durationText(76 * 3600)).toBe('3 days 4 h');
  });

  it('explains the return screen, and the cap when there was one', () => {
    const state = startMint(1);
    const short = awayModel({ seconds: 1800, counted: 1800, brass: 1234 }, state);
    expect(short).toEqual({
      brass: '1,234',
      away: 'Away 30 min',
      note: 'The hopper kept going at 50% of its usual pace.',
    });
    const long = awayModel({ seconds: 9 * 3600, counted: 7200, brass: 99 }, state);
    expect(long.note).toBe(
      'The hopper ran for the first 2 h at 50% of its usual pace. Night shift, at level 3, keeps it going longer.',
    );
    const shifted = { ...state, lifetime: MINT_LEVELS[2]!, shiftLevel: MINT.shift.maxLevel };
    expect(awayModel({ seconds: 99 * 3600, counted: 8 * 3600, brass: 1 }, shifted).note).toBe(
      'The hopper ran for the first 8 h at 50% of its usual pace.',
    );
  });
});
