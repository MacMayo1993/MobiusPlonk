import { describe, expect, it } from 'vitest';
import { calibrate, mintRate, mintStep, startMint, SEAL_SHOP } from './mint.ts';
import { decodeMint, encodeMint } from './mintSave.ts';
import { MINT, roundHalfUp } from '../core/index.ts';

const base = { ...startMint(2), seals: 30, contractSeals: 30 };
const now = 1_000_000_000;
describe('seal shop', () => {
  it('uses separate wallets and reconciles pending legacy brass and new seals independently', () => {
    const first = mintStep(startMint(2), { type: 'depositContracts', earned: 70, seals: 2 }).state;
    const second = mintStep(first, { type: 'depositContracts', earned: 0, seals: 4 }).state;
    expect(second).toMatchObject({
      brass: 70,
      lifetime: 70,
      seals: 4,
      contractBrass: 70,
      contractSeals: 4,
    });
    expect(mintStep(second, { type: 'depositContracts', earned: 70, seals: 4 }).state).toEqual(
      second,
    );
    expect(
      mintStep({ ...base, seals: 0, brass: 1000 }, { type: 'buyStamp' }).rejected,
    ).toBeTruthy();
  });
  it('buys, equips, saves and switches finishes without affecting payouts or tier', () => {
    const bought = mintStep(base, { type: 'selectSkin', skin: 'aurora' }).state;
    expect(bought).toMatchObject({ skin: 'aurora', skins: ['aurora'], seals: 27 });
    const removed = mintStep(bought, { type: 'selectSkin', skin: null }).state;
    const equipped = mintStep(decodeMint(encodeMint(removed))!, {
      type: 'selectSkin',
      skin: 'aurora',
    }).state;
    expect(equipped).toEqual(bought);
    const launch = { type: 'drop', slot: 0, now } as const;
    expect(mintStep(equipped, launch).brass).toBe(mintStep(base, launch).brass);
  });
  it('upgrades three times, doubles physical discs exactly until expiry, and awards a stamp per chip', () => {
    const boosted = mintStep(base, { type: 'buyDouble', now }).state;
    expect(boosted).toMatchObject({ doubleUntil: now + SEAL_SHOP.doubleMs, seals: 28 });
    expect(mintStep(boosted, { type: 'buyDouble', now }).rejected).toBeTruthy();
    const stamped = mintStep(boosted, { type: 'buyStamp' }).state;
    for (const [at, count] of [
      [now - 1, 1],
      [now, 2],
      [boosted.doubleUntil - 1, 2],
      [boosted.doubleUntil, 1],
    ] as const) {
      const launch = { type: 'drop', slot: 0, now: at } as const;
      const r = mintStep(stamped, launch);
      expect(r.drop!.ledger.filter((e) => e.kind === 'launch')).toHaveLength(count);
      expect(r.brass).toBe(mintStep(boosted, launch).brass! + count * 2);
    }
    const third = mintStep(mintStep(stamped, { type: 'buyStamp' }).state, {
      type: 'buyStamp',
    }).state;
    expect(third).toMatchObject({ seals: 4, stampLevel: 3 });
    expect(mintStep(third, { type: 'buyStamp' }).rejected).toBeTruthy();
    expect(mintStep(boosted, { type: 'buyDouble', now: boosted.doubleUntil }).state.seals).toBe(26);
  });
  it('splits away earnings at expiration and collects the interval once', () => {
    const boosted = mintStep(base, { type: 'buyDouble', now }).state;
    const s = { ...boosted, stampLevel: 1, seenAt: boosted.doubleUntil - 30 * 60000 };
    const end = s.seenAt + 3600000;
    const mixed = (mintRate(s) + mintRate(s, calibrate(s, 2), 2)) * 1800;
    const result = mintStep(decodeMint(encodeMint(s))!, { type: 'collectAway', now: end });
    expect(result.away!.brass).toBe(roundHalfUp((mixed * MINT.away.efficiencyMilli) / 1000));
    expect(mintStep(result.state, { type: 'collectAway', now: end }).away).toBeUndefined();
  });
  it('migrates old wallets without converting brass or unlocking cosmetics', () => {
    const file = JSON.parse(encodeMint({ ...base, brass: 70, lifetime: 70, contractBrass: 70 }));
    for (const key of ['seals', 'contractSeals', 'skins', 'skin', 'doubleUntil', 'stampLevel'])
      delete file.mint[key];
    expect(decodeMint(JSON.stringify(file))).toMatchObject({
      brass: 70,
      contractBrass: 70,
      seals: 0,
      contractSeals: 0,
      skins: [],
      skin: null,
      stampLevel: 0,
      doubleUntil: 0,
    });
  });
});
