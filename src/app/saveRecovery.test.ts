import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decodeRun,
  decodeTilt,
  meterFor,
  step,
  encodeRun,
  STARTER_CABINET,
  startContract,
  socketsFor,
  type PartId,
} from '../core/index.ts';
import { canTradeDraft, inventions, startWithInvention } from '../meta/inventions.ts';
import { startMint } from '../meta/mint.ts';
import { decodeMint, encodeMint } from '../meta/mintSave.ts';
import { createController } from './controller.ts';
import { createMintController } from './mintController.ts';
import {
  MINT_SAVE_KEY,
  readCabinetEntry,
  recoverCabinet,
  recoveryOptions,
  reloadCabinet,
  RUN_SAVE_KEY,
  snapshotSaves,
} from './saveRecovery.ts';

const prefix = 'mobius-plonk/';
const mintKey = prefix + MINT_SAVE_KEY;
const runKey = prefix + RUN_SAVE_KEY;
const pair = (ids: number[], part: PartId = 'wormholePair') =>
  ids.map((pegId) => ({ pegId, part, rank: 2 }));
const saveMint = (ids = [0, 5]) =>
  encodeMint({ ...startMint(1), brass: 1200, lifetime: 1200, placements: pair(ids) });

describe('saved cabinet recovery', () => {
  let data: Map<string, string>;
  let session: Map<string, string>;
  let blocked: boolean;
  let reload: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    data = new Map();
    session = new Map();
    blocked = false;
    // A phone opening the dev server over LAN HTTP has getRandomValues but no randomUUID.
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    reload = vi.fn();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
    });
    vi.stubGlobal('window', {
      location: { reload },
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem(key: string, value: string) {
          if (blocked) throw new Error('Quota');
          data.set(key, value);
        },
        removeItem: (key: string) => data.delete(key),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('records only accepted forces, restores a clear once and protects against a late tab', () => {
    const run = { ...startContract(5), roundScore: 1390, stage: 3 as const };
    data.set(runKey, encodeRun(run));
    const bank = createMintController(() => 17);
    const first = createController(bank);
    expect(first.resume()).toEqual(run);
    const live = first.beginTilt(675);
    if (typeof live === 'string') throw Error(live);
    expect(first.dispatch({ type: 'launch', at: 675 }).rejected).toBeTruthy();
    expect(first.beginTilt(675)).toBe('Not aiming');
    expect(decodeTilt(data.get(runKey)!)).toEqual({ at: 675, intervals: [] });
    live.advance(16, -90);
    live.advance(32, -90);
    live.advance(46, 0);
    live.advance(95, 80);
    live.advance(97, 600);
    expect(first.retrySave()).toBe(true);
    expect(decodeTilt(data.get(runKey)!)).toEqual({
      at: 675,
      intervals: [
        [0, 32, -90],
        [46, 95, 80],
        [95, 97, 120],
      ],
    });
    const saved = data.get(runKey)!;
    const result = live.advance(Infinity, 0)!;
    expect(result.outcome).toBe('cleared');
    expect(result.seals).toBeGreaterThan(0);
    expect(live.advance(Infinity, 10)).toBe(result);
    expect(first.run()).toEqual(result.state);
    expect(decodeTilt(data.get(runKey)!)).toBeUndefined();
    // Reproduce closure before the result had committed, including a stale writer.
    data.set(runKey, saved);
    const reopened = createController(bank);
    expect(reopened.resume()).toEqual(result.state);
    expect(reopened.resume()).toEqual(result.state);
    expect(bank.state().contractSeals).toBe(result.seals);
    expect(JSON.parse(data.get(runKey)!).sealsEarned).toBe(result.seals);
  });

  it('retains another tab’s new Contract and never resurrects an abandoned flight', () => {
    const bank = createMintController(() => 17);
    const first = createController(bank);
    first.start(5);
    const live = first.beginTilt(460);
    if (typeof live === 'string') throw Error(live);
    live.advance(62, -60);
    const next = createController(bank);
    const replacement = next.start(2);
    live.advance(140, 120);
    expect(first.retrySave()).toBe(false);
    expect(live.advance(Infinity, 0)?.rejected).toMatch(/another tab/);
    expect(first.savedRun()).toEqual(replacement);
    const second = next.beginTilt(500);
    if (typeof second === 'string') throw Error(second);
    next.abandon();
    second.advance(Infinity, 0);
    expect(next.savedRun()).toBeNull();
  });

  it('reserves the stop immediately and recovers a launch even before the first tick', () => {
    const bank = createMintController(() => 17);
    const first = createController(bank);
    const started = first.start(5);
    first.beginTilt(610);
    const expected = step(started, { type: 'launch', at: 610 }).state;
    expect(createController(bank).resume()).toEqual(expected);
    expect(createController(bank).resume()).toEqual(expected);
  });

  it('recovers an automatic stop between batches and rejects the old writer', () => {
    const bank = createMintController(() => 17);
    const first = createController(bank);
    const run = first.start(5);
    const flight = first.beginTilt(675);
    if (typeof flight === 'string') throw Error(flight);
    expect(flight.advance(64, 0)).toBeUndefined();
    expect(decodeTilt(data.get(runKey)!)).toEqual({ at: 675, intervals: [] });
    const expected = step(run, { type: 'launch', at: 675 }).state;
    const next = createController(bank);
    expect(next.resume()).toEqual(expected);
    expect(flight.advance(Infinity, 0)?.rejected).toMatch(/another tab/);
    expect(next.resume()).toEqual(expected);
    expect(decodeTilt(data.get(runKey)!)).toBeUndefined();
  });

  it('rejects malformed, overlapping and unbounded steering journals', () => {
    for (const intervals of [
      [[1, 1, 120]],
      [[0, 2, 121]],
      [
        [0, 8, -10],
        [7, 20, 20],
      ],
      [[0, 7201, -120]],
      [[1, 20, null]],
    ]) {
      expect(decodeTilt(JSON.stringify({ tilt: { at: 500, intervals } }))).toBeUndefined();
    }
  });

  it('publishes a charged Mint and its new Contract together and resumes exactly once', () => {
    const original = {
      ...startMint(7),
      placements: [{ pegId: 2, part: 'mint' as const, runsLeft: 1 }],
    };
    data.set(mintKey, encodeMint(original));
    data.set(runKey, encodeRun(startContract(8)));
    const mint = createMintController(() => 9);
    const controller = createController(mint);
    const before = snapshotSaves();
    blocked = true;
    expect(() => controller.start(10, { source: 2, part: 'mint', target: 2 })).toThrow(/charges/);
    expect(snapshotSaves()).toEqual(before);
    expect(mint.state()).toEqual(original);
    blocked = false;
    expect(controller.start(10, { source: 2, part: 'mint', target: 2 }).placements).toContainEqual({
      pegId: 2,
      part: 'mint',
    });
    expect(decodeMint(snapshotSaves().mint!)!.placements).toEqual([]);
    const reopened = createMintController(() => 0);
    const resumed = createController(reopened);
    expect(resumed.resume()?.seed).toBe(10);
    reopened.dispatch({ type: 'seen', now: 500 });
    resumed.dispatch({ type: 'launch', at: 500 });
    expect(decodeMint(snapshotSaves().mint!)?.seenAt).toBe(500);
    expect(decodeRun(snapshotSaves().run!)?.stats.drops).toBe(1);
  });

  it('starts successive charged Contracts on LAN HTTP and resumes the latest after reload', () => {
    data.set(
      mintKey,
      encodeMint({
        ...startMint(7),
        placements: [{ pegId: 2, part: 'mint', runsLeft: 2 }],
      }),
    );
    const controller = createController(createMintController(() => 0));
    expect(controller.start(11, { source: 2, part: 'mint', target: 2 }).placements).toContainEqual({
      pegId: 2,
      part: 'mint',
    });
    expect(decodeMint(snapshotSaves().mint!)?.placements[0]?.runsLeft).toBe(1);
    const generation = () => JSON.parse(data.get(prefix + 'contract-start/v1')!).id;
    const first = generation();
    const reopened = createController(createMintController(() => 0));
    expect(reopened.resume()?.seed).toBe(11);
    expect(reopened.start(12, { source: 2, part: 'mint', target: 2 }).placements).toContainEqual({
      pegId: 2,
      part: 'mint',
    });
    expect(generation()).not.toBe(first);
    expect(decodeMint(snapshotSaves().mint!)?.placements).toEqual([]);
    expect(createController(createMintController(() => 0)).resume()?.seed).toBe(12);
  });

  it('caps the opening at one invention and independently commits the round-three trade', () => {
    const base = startMint(8);
    const ids = socketsFor(STARTER_CABINET, 'wormholePair', 0)!;
    const state = {
      ...base,
      placements: [
        ...base.placements,
        ...ids.map((pegId) => ({ pegId, part: 'wormholePair' as const, rank: 2, runsLeft: 2 })),
        { pegId: 1, part: 'vaneMagnet' as const, facing: 3 as const, runsLeft: 1 },
        { pegId: 2, part: 'ledgerPeg' as const, runsLeft: 3 },
      ],
    };
    data.set(mintKey, encodeMint(state));
    const mint = createMintController(() => 8),
      controller = createController(mint);
    expect(controller.start(7).placements).toEqual(startContract(7).placements);
    expect(mint.state()).toEqual(state);
    expect(() =>
      controller.start(7, { source: 0, part: 'wormholePair', target: state.placements[0]!.pegId }),
    ).toThrow();
    const run = controller.start(7, { source: 0, part: 'wormholePair', target: 0 });
    expect(run.placements).toHaveLength(base.placements.length + 2);
    expect(run.placements.filter((p) => p.part === 'wormholePair').map((p) => p.rank)).toEqual([
      2, 2,
    ]);
    expect(
      mint
        .state()
        .placements.filter((p) => p.part === 'wormholePair')
        .map((p) => p.runsLeft),
    ).toEqual([1, 1]);
    expect(inventions(mint.state(), true).map((p) => p.pegId)).toEqual([1, 2]);
    const pick = { source: 1, part: 'vaneMagnet' as const, target: 3 };
    expect(() => controller.deliver(pick)).toThrow(/level-three/);
    // Put a cleared round-three save through the same load path as refreshing in the shop.
    const cleared = step(
      { ...run, round: 3, roundsCleared: 2, stage: 3, roundScore: 1_000_000 },
      { type: 'launch', at: 500 },
    ).state;
    expect(canTradeDraft(cleared)).toBe(true);
    expect(
      canTradeDraft({ ...cleared, workshop: { ...cleared.workshop!, draftTaken: true } }),
    ).toBe(false);
    expect(canTradeDraft({ ...cleared, workshop: { ...cleared.workshop!, rerolls: 1 } })).toBe(
      false,
    );
    const legacy = { ...cleared };
    delete (legacy as { mintOpening?: boolean }).mintOpening;
    expect(canTradeDraft(legacy)).toBe(false);
    const generation = JSON.parse(data.get(prefix + 'contract-start/v1')!).id;
    data.set(prefix + generation + '/run/v1', encodeRun(cleared));
    controller.resume();
    expect(() => controller.deliver({ source: 0, part: 'wormholePair', target: 9 })).toThrow();
    const before = snapshotSaves();
    blocked = true;
    expect(() => controller.deliver(pick)).toThrow(/save/);
    expect(snapshotSaves()).toEqual(before);
    blocked = false;
    const delivered = controller.deliver(pick);
    expect(delivered.placements).toContainEqual({ pegId: 3, part: 'vaneMagnet', facing: 3 });
    expect(delivered.cash).toBe(cleared.cash);
    expect(delivered.workshop).toMatchObject({ draftTaken: true, undo: [] });
    expect(mint.state().placements.some((p) => p.pegId === 1)).toBe(false);
    expect(mint.state().placements.find((p) => p.pegId === 2)?.runsLeft).toBe(3);
    expect(controller.dispatch({ type: 'pickDraft', index: 0 }).rejected).toBeDefined();
    expect(controller.dispatch({ type: 'undo' }).rejected).toBeDefined();
    const reload = createController(createMintController(() => 8));
    expect(reload.resume()).toEqual(delivered);
    expect(() => reload.deliver(pick)).toThrow();
    const reroll = reload.dispatch({ type: 'reroll' });
    expect(reroll.rejected).toBeUndefined();
    expect(canTradeDraft(reroll.state)).toBe(false);
    expect(reload.dispatch({ type: 'pickDraft', index: 0 }).rejected).toBeDefined();
  });

  it('preserves anchored charges, blocks reusing a moved opening copy, and allows a separate copy of the same design', () => {
    const base = startMint(4);
    data.set(
      mintKey,
      encodeMint({
        ...base,
        placements: [
          ...base.placements,
          { pegId: 0, part: 'ledgerPeg' },
          { pegId: 1, part: 'ledgerPeg', runsLeft: 2 },
        ],
      }),
    );
    const mint = createMintController(() => 4),
      controller = createController(mint);
    controller.start(1, { source: 0, part: 'ledgerPeg', target: 0 });
    expect(
      mint.dispatch({ type: 'editPeg', pegId: 0, part: 'ledgerPeg', rank: 0, to: 3 }).rejected,
    ).toBeUndefined();
    expect(inventions(mint.state(), true).map((p) => p.pegId)).toEqual([1]);
    expect(inventions(mint.state()).find((p) => p.pegId === 3)?.runsLeft).toBeUndefined();
    expect(
      startWithInvention(2, mint.state(), { source: 3, part: 'ledgerPeg', target: 0 }).placements,
    ).toHaveLength(3);
  });

  it('keeps the title and preview read-only, saves originals, and pays only the pending reward', () => {
    data.set(mintKey, saveMint());
    data.set(runKey, encodeRun(startContract(2, STARTER_CABINET, pair([0, 6])), 70, 5));
    const before = snapshotSaves();
    createController(
      createMintController(() => 1, false),
      false,
    );
    expect(recoveryOptions('mint', before.mint!).map((choice) => choice.fits)).toEqual([
      true,
      false,
    ]);
    expect(snapshotSaves()).toEqual(before);
    expect(data.size).toBe(2);
    expect(recoverCabinet(before, 'mint', 'starter-58')).toBeNull();
    expect(snapshotSaves().run).toBe(before.run);
    expect([...data.values()]).toContain(JSON.stringify(before));
    const mint = createMintController(() => 1, false);
    const contract = createController(mint, false);
    expect(mint.state().cabinetId).toBe('starter-58');
    expect(contract.savedRun()?.cabinetId).toBe('starter');
    contract.syncRewards();
    contract.syncRewards();
    expect(mint.state()).toMatchObject({ brass: 1270, contractBrass: 70, contractSeals: 5 });
    const started = contract.start(3, { source: 0, part: 'wormholePair', target: 0 });
    expect(started.cabinetId).toBe('starter-58');
    expect(started.placements).toEqual(expect.arrayContaining(pair([0, 5])));
    expect(started.placements).toHaveLength(4);
  });

  it('rejects conflicting paired placements, another tab, and a failed backup without replacing saves', () => {
    const both = [...pair([0, 5]), ...pair([13, 19])];
    const mixed = encodeMint({ ...startMint(1), placements: both });
    expect(recoveryOptions('mint', mixed).map((choice) => choice.fits)).toEqual([false, false]);
    data.set(mintKey, saveMint());
    const before = snapshotSaves();
    data.set(runKey, encodeRun(null, 12, 3));
    expect(recoverCabinet(before, 'mint', 'starter-58')).toContain('another tab');
    expect(data.get(mintKey)).toBe(before.mint);
    blocked = true;
    expect(recoverCabinet(snapshotSaves(), 'mint', 'starter-58')).toContain('back up');
    expect(data.get(mintKey)).toBe(before.mint);
  });

  it('switches Contract independently and preserves a current Mint, including its last peg', () => {
    data.set(mintKey, encodeMint({ ...startMint(1), placements: pair([71], 'mint') }));
    data.set(runKey, encodeRun(startContract(2, STARTER_CABINET, pair([0, 5]))));
    const before = snapshotSaves();
    expect(recoverCabinet(before, 'run', 'starter-58')).toBeNull();
    expect(decodeRun(snapshotSaves().run!)?.cabinetId).toBe('starter-58');
    expect(decodeMint(snapshotSaves().mint!)?.placements[0]?.pegId).toBe(71);
    expect(snapshotSaves().mint).toBe(before.mint);
    expect(reloadCabinet('contract')).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(readCabinetEntry()).toBe('contract');
    expect(readCabinetEntry()).toBeNull();
  });

  it('validates the saved Undo board and restores the same old pair and cash', () => {
    let base = startContract(1);
    while (base.phase === 'aiming') {
      const at = meterFor(base).zones.find((zone) => zone.kind === 'crit')!.from;
      base = step(base, { type: 'launch', at }).state;
    }
    expect(base.workshop).not.toBeNull();
    const shop = base.workshop!;
    const undo = {
      cash: 75,
      placements: pair([0, 5]),
      relics: [],
      draftTaken: false,
      shopRelics: shop.shopRelics,
      shopPart: shop.shopPart,
      partsInstalled: 2,
    };
    data.set(runKey, encodeRun({ ...base, workshop: { ...shop, undo: [undo] } }));
    const source = snapshotSaves();
    expect(recoveryOptions('run', source.run!).map((option) => option.fits)).toEqual([true, false]);
    expect(recoverCabinet(source, 'run', 'starter-58')).toBeNull();
    const decoded = decodeRun(snapshotSaves().run!)!;
    const undone = step(decoded, { type: 'undo' });
    expect(undone.rejected).toBeUndefined();
    expect(undone.state).toMatchObject({
      cabinetId: 'starter-58',
      cash: 75,
      placements: pair([0, 5]),
    });
  });

  it('rejects an old tab writing after the Mint is recovered elsewhere', () => {
    data.set(mintKey, saveMint());
    const staleMint = createMintController(() => 1, false);
    expect(recoverCabinet(snapshotSaves(), 'mint', 'starter-58')).toBeNull();
    const recovered = data.get(mintKey);
    expect(staleMint.dispatch({ type: 'drop', slot: 0, now: 10_000 }).rejected).toContain(
      'changed',
    );
    expect(data.get(mintKey)).toBe(recovered);
  });
});
