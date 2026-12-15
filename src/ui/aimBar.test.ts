import { describe, expect, it } from 'vitest';
import { guideLayout } from './aimBar.ts';

describe('drop guide', () => {
  it.each([
    [390, 2, 388, 15, 360],
    [320, 2, 318, 15, 290],
    [390, 2, 388, 78, 297],
    [844, 323, 521, 20, 804],
    [412, -176, 570, 15, 382],
  ])(
    'keeps the sweep and every zone on the same scale at %i px, rails %i–%i',
    (_, left, right, origin, width) => {
      for (const at of [0, 74, 75, 500, 634, 704, 925, 1000]) {
        const x = left + ((right - left) * at) / 1000 + (at > 0 && at < 1000 ? 0.7 : 0);
        const g = guideLayout(
          { left, right, at, x, y: 210, binX: x + 3, binY: 640 },
          origin,
          70,
          width,
        );
        expect(g.zoneLeft).toBeGreaterThanOrEqual(0);
        expect(g.zoneLeft + g.zoneWidth).toBeLessThanOrEqual(width);
        expect(g.markerX).toBeCloseTo(g.zoneLeft + (g.zoneWidth * at) / 1000);
        expect(origin + g.markerX + g.offset).toBeCloseTo(x);
        expect(origin + g.markerX + g.end).toBeCloseTo(x + 3);
        expect(g.lead).toBe(140);
        expect(g.length).toBe(570);
      }
    },
  );
  it('joins the visible lane when zoom puts the launch behind the HUD', () => {
    const g = guideLayout(
      { left: -140, right: 650, at: 500, x: 252, y: -30, binX: 261, binY: 870 },
      15,
      70,
      360,
    );
    expect(g.lead).toBeGreaterThan(0);
    expect(15 + g.markerX + g.offset).toBeCloseTo(252 + (100 + g.lead) * 0.01);
  });
});
