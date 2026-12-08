import { describe, expect, it } from 'vitest';
import { ALL_RELIC_IDS, DISC_IDS, HAZARD_IDS, PART_IDS, STAMP_IDS } from '../core/index.ts';
import { buildTutorialPages } from '../ui/tutorial.ts';
import { buildItemDemo, buildPageDemo } from './cardDemos.ts';

describe('Field Guide live Magritte demos', () => {
  it('simulates a live drop for every Field Guide page', () => {
    for (const page of buildTutorialPages()) {
      const scene = buildPageDemo(page.key);
      expect(scene.drop.tracks.length, `page ${page.key}`).toBeGreaterThan(0);
      expect(scene.drop.ticks, `page ${page.key}`).toBeGreaterThan(0);
      expect(scene.title.length).toBeGreaterThan(0);
    }
  });

  it('simulates a live demo for all 103 cards and all 8 hazards', () => {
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
