import { describe, expect, it } from 'vitest';
import {
  buildPegs,
  discPhysics,
  encounter,
  fractalBlock,
  meterX,
  placementMap,
  playWidth,
  RELICS,
  RESOLUTION,
  runUpgradeCost,
  simulateDrop,
  STARTER_CABINET as cabinet,
  startContract,
  step,
  traceDrop,
  upgradeText,
  type DropInput,
  type RelicId,
  type RunState,
} from '../index.ts';

const all = ['kickStart', 'moonDust', 'ironHeart', 'springRim', 'velvetRim', 'sidecar'] as const;
const x = buildPegs(cabinet)[2]!.x + 2;
const play = (relics: readonly RelicId[], input: Partial<DropInput> = {}) =>
  simulateDrop({ cabinet, placements: new Map(), x, seed: 13, relics, ...input });

describe('motion relics', () => {
  it('changes launch speed and gravity in both directions, leaving dive entry alone', () => {
    const pair = play(['kickStart', 'moonDust'], { crit: true });
    for (const [i, sign] of [1, -1].entries()) {
      const { ys } = pair.tracks[i]!;
      // Semi-implicit Euler starts at 240 units/s and gains 468/120 each tick.
      expect(sign * (ys[1]! - ys[0]!)).toBeCloseTo((240 + 468 / 120) / 120, 4);
      expect(sign * (ys[2]! - 2 * ys[1]! + ys[0]!)).toBeCloseTo(468 / 14400, 3);
    }
    const dive = (relics: RelicId[]) => play(relics, { dive: true }).tracks[0]!.ys.slice(0, 8);
    expect(dive(['kickStart'])).toEqual(dive([]));
  });

  it('changes normal bounces, preserves light taps and composes both rims in either order', () => {
    const launch = (relics: RelicId[]) => play(['kickStart', ...relics]).tracks[0]!.ys[4]!;
    expect(launch(['springRim'])).toBeLessThan(launch([]));
    expect(launch(['velvetRim'])).toBeGreaterThan(launch([]));
    const both: RelicId[] = ['springRim', 'velvetRim'];
    expect(launch(['velvetRim', 'springRim'])).toBe(launch(both));
    expect(discPhysics(both)).toMatchObject({ lightRebound: 0.8, rebound: 0.56 });
    const taps = play(['velvetRim']).tracks[0]!.ys.slice(0, 20);
    expect(taps).toEqual(play([]).tracks[0]!.ys.slice(0, 20));
    const hard = play(['velvetRim', 'kickStart']);
    const first = hard.ledger.find((e) => e.kind === 'contact')!;
    expect(hard.ledger.find((e) => e.kind === 'relic')).toMatchObject({
      tick: first.tick,
      discId: first.discId,
      relic: 'velvetRim',
      ops: [{ kind: 'addChips', chips: 8 }],
    });
  });

  it('charges Iron Heart once per chip and skips pass-throughs', () => {
    const result = play(['ironHeart', 'sidecar'], { special: 'washer', discRank: 3 });
    const hits = new Map<number, number>();
    const paid: number[] = [];
    for (const event of result.ledger) {
      if (event.kind === 'contact' && !event.passed)
        hits.set(event.discId, (hits.get(event.discId) ?? 0) + 1);
      if (event.kind === 'relic' && event.relic === 'ironHeart') {
        expect(hits.get(event.discId)).toBe(RELICS.ironHeart.params.maxHits);
        expect(event.ops).toEqual([{ kind: 'addChips', chips: 20 }]);
        paid.push(event.discId);
      }
    }
    expect(result.ledger.some((e) => e.kind === 'contact' && e.passed)).toBe(true);
    expect(paid.sort()).toEqual([0, 1]);
    expect(result.discScores).toHaveLength(2);
    expect(traceDrop(result).settlement).toMatchObject(result.settlement);
  });

  it('rearms Sidecar on new stages even with Extra Token and an existing launch history', () => {
    const base = startContract(939);
    const initial: RunState = { ...base, relics: ['sidecar', 'extraToken'], dropsLeft: 3 };
    const launch = (s: RunState) => step(s, { type: 'launch', at: 400 });
    const first = launch(initial);
    expect(first.outcome).toBe('stage');
    for (const r of [first, launch(first.state)]) {
      const crew = r.drop!.ledger.filter((e) => e.kind === 'launch');
      expect(crew.find((e) => e.sourceRelic === 'sidecar')?.x).toBeCloseTo(
        crew[0]!.x + playWidth(cabinet) / cabinet.chutes,
      );
    }
    const later = launch({ ...initial, dropsLeft: 2, dropIndex: 1, roundScore: 0 });
    expect(later.drop!.ledger.some((e) => e.kind === 'launch' && e.sourceRelic === 'sidecar')).toBe(
      false,
    );
  });

  it('honours face, gallery order and open slots when Sidecar meets a critical release', () => {
    const crew = play(['antipodeLauncher', 'sidecar', 'solarInversion', 'goldNotchMitosis'], {
      crit: true,
      relicRanks: { sidecar: 3, goldNotchMitosis: 3 },
    });
    const group = crew.ledger.filter((e) => e.kind === 'launch');
    expect(group).toHaveLength(RESOLUTION.maxLiveDiscs);
    expect(group.slice(-2).map((e) => e.sourceRelic)).toEqual(['solarInversion', 'sidecar']);
    expect(group.at(-1)).toMatchObject({ face: 1 });
    expect(
      crew.ledger.flatMap((e) =>
        e.kind === 'upgrade' && e.ability === 'sidecar' ? [e.discId] : [],
      ),
    ).toEqual([group.at(-1)!.discId]);
    const maxed = play(['sidecar'], { relicRanks: { sidecar: 3 } });
    expect(maxed.discScores).toHaveLength(3);
    expect(maxed.ledger.filter((e) => e.kind === 'upgrade')).toHaveLength(2);
  });

  it('only permits Fractal to repeat score payments, never the hardware', () => {
    for (const id of all) {
      const pays = id === 'ironHeart' || id === 'velvetRim';
      expect(!fractalBlock(id, 3)).toBe(pays);
      if (!pays) continue;
      const result = play(['kickStart', id], { cardStamps: { [id]: 'fractal' } });
      const first = result.ledger.find((e) => e.kind === 'relic' && e.relic === id);
      expect(first?.kind === 'relic' && first.ops.length).toBe(1);
      const copies = result.ledger.filter(
        (e) => e.kind === 'relic' && e.relic === id && e.cardStamp === 'fractal',
      );
      expect(copies).toHaveLength(1);
    }
  });

  it('disables the whole effect when covered, including upgrades', () => {
    const plan = encounter(startContract(939), cabinet);
    const relicRanks = Object.fromEntries(all.map((id) => [id, 3]));
    expect(
      play(all, { relicRanks, encounter: { ...plan, covered: all.map((_, slot) => slot) } }),
    ).toEqual(play([]));
    for (const id of all) {
      expect([0, 1, 2, 3].map((rank) => runUpgradeCost(id, rank))).toEqual([2, 4, 9, undefined]);
      expect(upgradeText(id, 0)[0]).toBeTruthy();
      expect(upgradeText(id, 2)[1]).toBeTruthy();
    }
  });

  it('escapes locked rail pockets and produces identical results without playback tracks', () => {
    const placements = placementMap(startContract(614).placements);
    for (const j of [6, 46, 160, 219]) {
      const relics: RelicId[] =
        j === 6
          ? ['velvetRim', 'ironHeart']
          : ['kickStart', 'moonDust', 'springRim', 'heavyCoin', 'sidecar', 'solarInversion'];
      const input = {
        placements,
        seed: 39000 + j,
        x: meterX(cabinet, (j * 331) % 1000),
        relicRanks: Object.fromEntries(relics.map((id) => [id, j === 46 ? 0 : 3])),
      };
      const full = play(relics, input);
      expect(full.ledger.some((e) => e.kind === 'cap')).toBe(false);
      expect(play(relics, { ...input, recordTracks: false })).toEqual({ ...full, tracks: [] });
    }
  });
});
