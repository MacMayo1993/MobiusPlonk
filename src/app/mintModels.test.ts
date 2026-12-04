import { describe, expect, it } from 'vitest';
import { MINT, MINT_LEVELS, startContract } from '../core/index.ts';
import { startMint, type MintState } from '../meta/mint.ts';
import { brassText, contractHint, levelUnlocks, mintModel, rateText } from './mintModels.ts';

const view = (state: MintState, airborne: number[] = []) => ({
  brass: state.brass,
  lifetime: state.lifetime,
  airborne: new Set(airborne),
  rate: 0,
  contract: 'New run',
});

describe('Mint models', () => {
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
    expect(levelUnlocks(3)).toEqual(['Sapphire chips', '+10% brass']);
    expect(levelUnlocks(MINT.polish.unlockLevel)).toContain('Polish');
  });

  it('offers what the landed bank can pay for', () => {
    const state: MintState = {
      ...startMint(1),
      brass: 60,
      lifetime: 60,
      rack: [0, 0, null, null, null, null],
    };
    const model = mintModel(state, view(state));
    expect(model.chip).toEqual({ price: '50', offer: 'buy' });
    expect(model.merge).toBe('→ Silver');
    expect(model.level).toBe(1);
    expect(model.nextUnlock).toBe('Lv 2: Hopper upgrades, +10% brass');
    expect(model.upgrades.map((u) => u.offer)).toEqual(['poor', 'locked', 'locked']);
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

  it('says where the saved Contract stands', () => {
    expect(contractHint(null)).toBe('New run');
    expect(contractHint(startContract(1))).toBe('Resume R1');
    expect(contractHint({ ...startContract(1), phase: 'won', won: true })).toBe('Endless');
  });
});
