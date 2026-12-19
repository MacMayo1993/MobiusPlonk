import { describe, expect, it } from 'vitest';
import { ALL_RELIC_IDS, DISC_IDS, HAZARD_IDS, PART_IDS, STAMP_IDS } from '../core/index.ts';
import { buildTutorialPages } from '../ui/tutorial.ts';
import { buildPartDemo, buildItemDemo, buildPageDemo, demoWindow } from './cardDemos.ts';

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
  it('demonstrates the point cards through their landing payouts', () => {
    for (const id of ['abacusPeg', 'keystone'] as const) {
      const { drop } = buildPartDemo(id);
      expect(
        drop.ledger.some((e) => e.kind === 'transfer' && e.part === id && e.landingBonus === 500),
        id,
      ).toBe(true);
    }
    for (const id of ['rowLedger', 'columnLedger', 'polarityPolish']) {
      const { drop } = buildItemDemo('relic', id);
      expect(
        drop.ledger.some((e) => e.kind === 'relic' && e.relic === id && e.landingBonus === 250),
        id,
      ).toBe(true);
    }
  });

  it('shows each mid-drop fitting in action', () => {
    for (const id of ['railJet', 'skippingStone', 'wishbone', 'redshift', 'velvetRim']) {
      const { drop } = buildItemDemo('relic', id);
      expect(
        drop.ledger.some((e) => e.kind === 'relic' && e.relic === id),
        id,
      ).toBe(true);
    }
    expect(
      buildItemDemo('relic', 'velvetRim').drop.ledger.some(
        (e) =>
          e.kind === 'relic' &&
          e.relic === 'velvetRim' &&
          e.ops.some((op) => op.kind === 'addMult'),
      ),
    ).toBe(true);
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

it('starts every illustration within a short lead-in of its effect', () => {
  const passive = new Set([
    'pawnShop',
    'layaway',
    'twinHopper',
    'extraToken',
    'steadyHand',
    'gildedNotch',
    'heavyCoin',
    'lodestone',
    'kickStart',
    'moonDust',
    'springRim',
    'nonEuclidean',
  ]);
  const scenes = [
    ...buildTutorialPages().map((page) => buildPageDemo(page.key)),
    ...PART_IDS.map((id) => buildItemDemo('part', id)),
    ...ALL_RELIC_IDS.map((id) => buildItemDemo('relic', id)),
    ...STAMP_IDS.map((id) => buildItemDemo('stamp', id)),
    ...DISC_IDS.map((id) => buildItemDemo('disc', id)),
    ...HAZARD_IDS.map((id) => buildItemDemo('hazard', id)),
  ];
  for (const scene of scenes) {
    const { fromTick, cue, loopAt } = demoWindow(scene);
    expect(loopAt - fromTick).toBeGreaterThan(0);
    if (passive.has(scene.key.split(':')[1]!)) {
      expect(fromTick).toBe(0);
      continue;
    }
    expect(cue, scene.key).toBeDefined();
    expect(cue!.tick - fromTick, scene.key).toBeGreaterThanOrEqual(0);
    expect(cue!.tick - fromTick, scene.key).toBeLessThanOrEqual(78);
    expect(cue!.tick, scene.key).toBeLessThan(loopAt);
  }
});

it('demonstrates actual house penalties, fusion and the final course of the clearing drop', () => {
  for (const [id, action] of Object.entries({
    toll: 'block',
    shutter: 'block',
    counterweight: 'tip',
    crowdGate: 'hold',
    wetInk: 'load',
  })) {
    expect(demoWindow(buildItemDemo('hazard', id)).cue).toMatchObject({
      kind: 'house',
      hazard: id,
      action,
    });
  }
  expect(demoWindow(buildPageDemo('09-combo-swarm')).cue).toMatchObject({
    kind: 'relic',
    relic: 'violetFusion',
  });
  expect(demoWindow(buildPageDemo('02-workshop')).loopAt).toBe(Infinity);
});

it('shows the actual landing benefit of all six converted pegs at every rank', () => {
  for (const id of [
    'stencilPeg',
    'wetPaintPeg',
    'supernovaPeg',
    'badPressPeg',
    'rubberBandPeg',
    'vanishingPointPeg',
  ] as const) {
    for (const rank of [0, 1, 2, 3]) {
      const scene = buildPartDemo(id, rank);
      expect(scene.relics).toEqual([]);
      expect(
        scene.drop.ledger.some((e) => e.kind === 'transfer' && e.part === id && e.landingBonus),
        id,
      ).toBe(true);
    }
  }
});

it('cues the actual save or reversal in every counter demonstration', () => {
  for (const part of ['aegisPeg', 'fastPassPeg', 'skeletonKeyPeg', 'gyroscopePeg'] as const) {
    for (const rank of [0, 1, 2, 3]) {
      const { cue } = demoWindow(buildPartDemo(part, rank));
      expect(cue, part).toMatchObject({
        kind: 'guard',
        part,
        bonusMilli: [500, 600, 750, 1000][rank],
      });
    }
  }
  const scene = buildItemDemo('relic', 'turnabout');
  expect(demoWindow(scene).cue).toMatchObject({ kind: 'relic', relic: 'turnabout' });
});

it('shows both Magritte landings, a wrapped splash and a completed mirror pair before looping', () => {
  const visible = (id: string) => {
    const scene = buildItemDemo('relic', id);
    const { fromTick, loopAt } = demoWindow(scene);
    return scene.drop.ledger
      .filter((e) => e.tick >= fromTick && e.tick < loopAt)
      .filter((e) => e.kind === 'relic')
      .filter((e) => e.relic === id);
  };
  expect(visible('savantMagritte')).toMatchObject([
    { partnerId: 0, discId: 1, after: { chips: 193, multMilli: 3700 } },
    { landingBonus: 1000 },
    { landingBonus: 1000 },
  ]);
  expect(visible('savantDali')).toMatchObject([{ splashes: [4, 0] }]);
  expect(visible('savantChirico').some((e) => e.ops.length === 2)).toBe(true);
  expect(visible('savantGalton').some((e) => e.landingBonus === 250)).toBe(true);
  expect(visible('savantEscher')[0]?.after.multMilli).toBe(5000);
});

it('demonstrates matching plain and fitted collars, both Abstract operations and a broken ring in the guide clip', () => {
  const scene = buildPageDemo('06-motifs');
  const { fromTick, loopAt } = demoWindow(scene);
  const plain = [...scene.stamps].filter(([id]) => !scene.placements.has(id)).map(([, s]) => s);
  const fitted = [...scene.stamps]
    .filter(([id]) => scene.placements.get(id) === 'chainBell')
    .map(([, s]) => s);
  expect(new Set(plain).size).toBe(6);
  expect(fitted).toEqual(plain);
  const hits = scene.drop.ledger.filter(
    (e) => e.kind === 'contact' && e.tick >= fromTick && e.tick < loopAt,
  );
  const ops = hits.flatMap((e) =>
    e.kind === 'contact' && e.stamp === 'abstract' ? [e.ops.at(-1)?.kind] : [],
  );
  expect(ops.slice(0, 2)).toEqual(['mulMult', 'addMult']);
  expect(hits.some((e) => e.kind === 'contact' && scene.stamps.get(e.pegId) === 'minimalist')).toBe(
    true,
  );
});
