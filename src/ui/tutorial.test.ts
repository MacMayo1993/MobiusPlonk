import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAVANT_IDS } from '../core/index.ts';
import { buildTutorialPages } from './tutorial.ts';

describe('Field Guide tutorial book', () => {
  const pages = buildTutorialPages();

  it('mounts an existing in-game screenshot plate on every page', () => {
    expect(pages.length).toBeGreaterThanOrEqual(12);
    for (const page of pages) {
      const file = resolve('public/tutorial', page.image);
      expect(existsSync(file), `missing plate ${page.image}`).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(5_000);
    }
  });

  it('covers all five chapters and showcases all eight Avante Savants', () => {
    const chapters = new Set(pages.map((p) => p.chapter));
    expect(chapters).toEqual(new Set(['basics', 'cards', 'combos', 'savants', 'house']));

    const savantChips = new Set(
      pages.filter((p) => p.chapter === 'savants').flatMap((p) => p.chips?.map((c) => c.id) ?? []),
    );
    for (const id of SAVANT_IDS) {
      expect(savantChips.has(id), `missing Savant ${id} in Field Guide`).toBe(true);
    }
  });
});
