import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decodeRun,
  meterFor,
  step,
  encodeRun,
  STARTER_CABINET,
  startContract,
  type PartId,
} from '../core/index.ts';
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
    expect(() => controller.start(10)).toThrow(/charges/);
    expect(snapshotSaves()).toEqual(before);
    expect(mint.state()).toEqual(original);
    blocked = false;
    expect(controller.start(10).placements).toContainEqual({ pegId: 2, part: 'mint' });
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
    expect(controller.start(11).placements).toContainEqual({ pegId: 2, part: 'mint' });
    expect(decodeMint(snapshotSaves().mint!)?.placements[0]?.runsLeft).toBe(1);
    const generation = () => JSON.parse(data.get(prefix + 'contract-start/v1')!).id;
    const first = generation();
    const reopened = createController(createMintController(() => 0));
    expect(reopened.resume()?.seed).toBe(11);
    expect(reopened.start(12).placements).toContainEqual({ pegId: 2, part: 'mint' });
    expect(generation()).not.toBe(first);
    expect(decodeMint(snapshotSaves().mint!)?.placements).toEqual([]);
    expect(createController(createMintController(() => 0)).resume()?.seed).toBe(12);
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
    expect(contract.start(3)).toMatchObject({ cabinetId: 'starter-58', placements: pair([0, 5]) });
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
