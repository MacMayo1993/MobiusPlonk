import { describe, expect, it } from 'vitest';
import { anchorsAvailable, calibrate, mintRate, mintStep, startMint, SEAL_SHOP } from './mint.ts';
import { decodeMint, encodeMint } from './mintSave.ts';
import { MINT, MINT_LEVELS, roundHalfUp, sealsForRound, startContract } from '../core/index.ts';

const base = { ...startMint(2), seals: 30, contractSeals: 30 };
const now = 1_000_000_000;
describe('seal shop', () => {
  it('uses separate wallets and reconciles pending legacy brass and new seals independently', () => {
    const first = mintStep(startMint(2), { type: 'depositContracts', earned: 70, seals: 2 }).state;
    const second = mintStep(first, { type: 'depositContracts', earned: 0, seals: 4 }).state;
    expect(second).toMatchObject({
      brass: 70,
      lifetime: 70,
      seals: SEAL_SHOP.startingSeals + 4,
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
  it('quadruples brass from the same launch, including stamps, until expiry', () => {
    const stamped = { ...base, stampLevel: 1 };
    const buy = { type: 'buyQuadBrass', now } as const;
    expect(mintStep({ ...stamped, seals: 3 }, buy).rejected).toBeTruthy();
    const boosted = decodeMint(encodeMint(mintStep(stamped, buy).state))!;
    expect(boosted.seals).toBe(stamped.seals - 4);
    expect(mintStep(boosted, { type: 'buyDouble', now }).rejected).toBeTruthy();
    for (const [at, factor] of [
      [now - 1, 1],
      [now, 4],
      [boosted.doubleUntil - 1, 4],
      [boosted.doubleUntil, 1],
    ] as const) {
      const launch = { type: 'drop', slot: 0, now: at } as const;
      const result = mintStep(boosted, launch);
      expect(result.drop!.ledger.filter((e) => e.kind === 'launch')).toHaveLength(1);
      expect(result.brass).toBe(factor * mintStep(stamped, launch).brass!);
    }
    const seenAt = boosted.doubleUntil - 1_800_000;
    const away = mintStep({ ...boosted, seenAt }, { type: 'collectAway', now: seenAt + 3_600_000 });
    expect(away.away?.brass).toBe(
      roundHalfUp((mintRate(stamped) * (4 * 1800 + 1800) * MINT.away.efficiencyMilli) / 1000),
    );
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
  it('opens 3-card Peg Packs for 10 seals, tracks 5-run durability, and permanently anchors parts every 3 Mint levels', () => {
    expect(
      mintStep({ ...base, seals: SEAL_SHOP.packPrice - 1 }, { type: 'openPack' }).rejected,
    ).toBeTruthy();

    const opened = mintStep(base, { type: 'openPack' }).state;
    expect(opened.seals).toBe(base.seals - SEAL_SHOP.packPrice);
    expect(opened.pendingPack).toHaveLength(SEAL_SHOP.packChoices);
    expect(new Set(opened.pendingPack).size).toBe(SEAL_SHOP.packChoices);
    expect(opened.packsOpened).toBe(1);
    expect(mintStep(opened, { type: 'openPack' }).rejected).toBeTruthy();

    // Open pack survives save/reload cleanly.
    const reloaded = decodeMint(encodeMint(opened))!;
    expect(reloaded.pendingPack).toEqual(opened.pendingPack);

    const pickedPart = reloaded.pendingPack![0]!;
    const installed = mintStep(reloaded, {
      type: 'installPackPart',
      index: 0,
      pegId: 0,
    }).state;
    expect(installed.pendingPack).toBeNull();
    const forged = installed.placements.find((p) => p.pegId === 0);
    expect(forged).toMatchObject({ part: pickedPart, runsLeft: SEAL_SHOP.partRuns });

    // Carries into a run and burns 1 charge per run started, retiring after its 5th run.
    let current = installed;
    for (let run = 1; run <= SEAL_SHOP.partRuns; run++) {
      const started = startContract(run, undefined, current.placements);
      expect(started.placements.some((p) => p.pegId === 0 && p.part === pickedPart)).toBe(true);
      current = mintStep(current, { type: 'issueInvention', pegId: 0, opening: true }).state;
    }
    expect(current.placements.some((p) => p.pegId === 0)).toBe(false);
    // Starter parts stay permanent across all runs.
    expect(current.placements.length).toBeGreaterThanOrEqual(2);

    // Mint level 3 unlocks 1 permanent anchor; anchoring removes runsLeft so charges never wear out.
    const lv3 = { ...installed, lifetime: MINT_LEVELS[2]! };
    expect(anchorsAvailable(installed)).toBe(0);
    expect(mintStep(installed, { type: 'anchorPart', pegId: 0 }).rejected).toBeTruthy();
    expect(anchorsAvailable(lv3)).toBe(1);
    const anchored = mintStep(lv3, { type: 'anchorPart', pegId: 0 }).state;
    expect(anchorsAvailable(anchored)).toBe(0);
    expect(anchored.placements.find((p) => p.pegId === 0)?.runsLeft).toBeUndefined();
    const afterFive = Array.from({ length: 5 }).reduce(
      (s: typeof anchored) =>
        mintStep(s, { type: 'issueInvention', pegId: 0, opening: true }).state,
      anchored,
    );
    expect(afterFive.placements.find((p) => p.pegId === 0)?.part).toBe(pickedPart);

    // Skip pack clears pendingPack cleanly.
    const secondPack = mintStep(anchored, { type: 'openPack' }).state;
    expect(mintStep(secondPack, { type: 'skipPack' }).state.pendingPack).toBeNull();
  });
  it('pays 28 seals across a 10-round win (10 by R3) and 3 per Endless clear', () => {
    let total = 0;
    for (let r = 1; r <= 10; r++) total += sealsForRound(r);
    expect(total).toBe(28);
    expect(sealsForRound(1) + sealsForRound(2) + sealsForRound(3)).toBe(SEAL_SHOP.packPrice);
    expect(sealsForRound(1)).toBe(4);
    expect(sealsForRound(3)).toBe(3);
    expect(sealsForRound(6)).toBe(2);
    expect(sealsForRound(10)).toBe(6);
    expect(sealsForRound(11)).toBe(3);
  });
});
