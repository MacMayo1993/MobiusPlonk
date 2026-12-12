import { describe, expect, it } from 'vitest';
import { ALL_RELIC_IDS, DISC_IDS, HAZARD_IDS, PART_IDS, STAMP_IDS } from '../core/index.ts';
import { buildTutorialPages } from '../ui/tutorial.ts';
import { buildPartDemo, buildItemDemo, buildPageDemo } from './cardDemos.ts';

describe('Field Guide live Magritte demos', () => {
  it('shows the conditions of the mirror, pendulum, twin hopper and both Ledgers', () => {
    for (const id of ['lookingGlass', 'pendulumDrop', 'rowLedger', 'columnLedger']) {
      const { drop } = buildItemDemo('relic', id);
      expect(
        drop.ledger.some(
          (e) =>
            (e.kind === 'relic' && e.relic === id) ||
            ('credits' in e && e.credits?.some((c) => c.relic === id)),
        ),
        id,
      ).toBe(true);
    }
    expect(buildItemDemo('relic', 'twinHopper').drop.tracks).toHaveLength(2);
    expect(buildItemDemo('relic', 'steadyHand').subtitle).toContain('2143');
    expect(buildItemDemo('relic', 'gildedNotch').subtitle).toContain('140');
  });
  it('shows each mid-drop fitting in action', () => {
    for (const id of ['railJet', 'skippingStone', 'wishbone']) {
      const { drop } = buildItemDemo('relic', id);
      expect(
        drop.ledger.some((e) => e.kind === 'relic' && e.relic === id),
        id,
      ).toBe(true);
    }
    expect(buildItemDemo('relic', 'redshift').drop.stats.physicalCrossings).toBeGreaterThan(0);
  });

  it('simulates a live drop for every Field Guide page', () => {
    for (const page of buildTutorialPages()) {
      const scene = buildPageDemo(page.key);
      expect(scene.drop.tracks.length, `page ${page.key}`).toBeGreaterThan(0);
      expect(scene.drop.ticks, `page ${page.key}`).toBeGreaterThan(0);
      expect(scene.title.length).toBeGreaterThan(0);
    }
  });

  it('simulates a live demo for every card and hazard', () => {
    for (const id of PART_IDS) {
      const scene = buildItemDemo('part', id);
      expect(scene.drop.tracks.length, `part:${id}`).toBeGreaterThan(0);
      expect(scene.placements.size, `part:${id}`).toBeGreaterThan(0);
    }
    for (const id of ALL_RELIC_IDS) {
      const scene = buildItemDemo('relic', id);
      expect(scene.drop.tracks.length, `relic:${id}`).toBeGreaterThan(0);
      expect(scene.relics, `relic:${id}`).toContain(id);
    }
    for (const id of DISC_IDS) {
      const scene = buildItemDemo('disc', id);
      expect(scene.drop.tracks.length, `disc:${id}`).toBeGreaterThan(0);
    }
    for (const id of STAMP_IDS) {
      const scene = buildItemDemo('stamp', id);
      expect(scene.drop.tracks.length, `stamp:${id}`).toBeGreaterThan(0);
    }
    for (const id of HAZARD_IDS) {
      const scene = buildItemDemo('hazard', id);
      expect(scene.drop.tracks.length, `hazard:${id}`).toBeGreaterThan(0);
      expect(scene.hazards.size, `hazard:${id}`).toBeGreaterThan(0);
    }
  });
});

it('shows the real Escrow bank and collection at every installed rank', () => {
  for (const rank of [0, 1, 2, 3]) {
    const hits = buildPartDemo('escrowPeg', rank).drop.ledger.filter((e) => e.kind === 'contact');
    const bank = hits.find(
      (e) => e.part === 'escrowPeg' && e.face === 0 && (e.pegMemory ?? 0) > 0,
    )!;
    expect(bank.pegMemory).toBeGreaterThan(0);
    expect(
      hits.some(
        (e) => e.part === 'escrowPeg' && e.face === 1 && e.tick > bank.tick && e.pegMemory === 0,
      ),
    ).toBe(true);
  }
  expect(buildPartDemo('ledgerPeg', 3).drop.cashEarned).toBeGreaterThan(
    buildPartDemo('ledgerPeg', 0).drop.cashEarned,
  );
});

it('demonstrates actual transfers, compounding and a single Kingmaker award', () => {
  for (const id of ['conductorPeg', 'vampirePeg', 'equalizerPeg', 'inheritancePeg'] as const) {
    expect(
      buildPartDemo(id).drop.ledger.some((e) => e.kind === 'transfer' && e.part === id),
      id,
    ).toBe(true);
  }
  expect(
    buildPartDemo('compoundPeg').drop.ledger.some((e) => e.kind === 'contact' && e.compounded),
  ).toBe(true);
  const { drop } = buildItemDemo('relic', 'kingmaker');
  expect(drop.discScores.length).toBeGreaterThan(1);
  expect(drop.ledger.filter((e) => e.kind === 'relic' && e.relic === 'kingmaker')).toHaveLength(1);
});
