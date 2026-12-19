import { describe, expect, it } from 'vitest';
import { INLAYS } from '../art/pegInlays.ts';
import { DISC_IDS, PART_IDS, RELIC_IDS, STAMP_IDS } from '../core/index.ts';
import { PART_COLORS } from '../render/palette.ts';
import { itemArtMarkup, motifArt, PART_JEWELS, type WorkshopItem } from '../ui/workshopArt.ts';

describe('workshop item pictures', () => {
  it('carries every inlay colour into the shop, guide and route marks', () => {
    for (const id of STAMP_IDS) {
      if (id === 'nonEuclidean') continue;
      const colours = new Set(INLAYS[id].map((cut) => cut.colour));
      expect(colours.size).toBeGreaterThan(0);
      for (const tone of colours) {
        const colour = '#' + tone.toString(16).padStart(6, '0');
        expect(itemArtMarkup(id), id).toContain(colour);
        expect(motifArt(id, false), id).toContain(colour);
        if (id === 'minimalist') expect(motifArt(id, false, true)).not.toContain(colour);
      }
    }
  });

  it('give each part the jewel it has on the board', () => {
    for (const id of PART_IDS) {
      expect(PART_JEWELS[id], id).toBe(`#${PART_COLORS[id].toString(16).padStart(6, '0')}`);
    }
  });

  it('draw every part, relic, disc and motif with finite numbers', () => {
    const items: WorkshopItem[] = [...PART_IDS, ...RELIC_IDS, ...DISC_IDS, ...STAMP_IDS];
    for (const id of items) {
      const markup = itemArtMarkup(id);
      expect(markup.length, id).toBeGreaterThan(100);
      expect(markup, id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
