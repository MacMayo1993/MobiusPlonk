import { describe, expect, it } from 'vitest';
import { simulateDrop, STARTER_CABINET } from '../core/index.ts';
import { critLabel, guideLayout } from './aimBar.ts';

describe('drop guide', () => {
  it.each([
    [390, 2, 388, 5, 380, false],
    [320, 2, 318, 5, 310, false],
    // A phone whose board runs past both sides of the screen.
    [412, -21, 433, 5, 402, false],
    [844, 323, 521, 20, 804, false],
    // Zoomed in: the rails are off the screen, so the sweep is squeezed to fit.
    [412, -176, 570, 15, 382, true],
  ])(
    'hangs the guide plumb below the chip, or squeezes a zoomed sweep, at %i px, rails %i–%i',
    (_, left, right, origin, width, squeezed) => {
      for (const at of [0, 74, 75, 500, 634, 704, 925, 1000]) {
        const x = left + ((right - left) * at) / 1000 + (at > 0 && at < 1000 ? 0.7 : 0);
        const g = guideLayout(
          { left, right, at, x, y: 210, binX: x + 3, binY: 640 },
          origin,
          70,
          width,
        );
        expect(g.zoneLeft + g.trimLeft).toBeGreaterThanOrEqual(0);
        expect(g.zoneLeft + g.zoneWidth - g.trimRight).toBeLessThanOrEqual(width);
        expect(g.markerX).toBeGreaterThanOrEqual(0);
        expect(g.markerX).toBeLessThanOrEqual(width + 1);
        if (squeezed) {
          expect(g.markerX).toBeCloseTo(g.zoneLeft + (g.zoneWidth * at) / 1000);
          expect(origin + g.markerX + g.offset).toBeCloseTo(x);
          expect(origin + g.markerX + g.end).toBeCloseTo(x + 3);
        } else {
          expect([g.offset, g.end]).toEqual([0, 0]);
          if (at > 75 && at < 925) expect(origin + g.markerX).toBeCloseTo(x);
        }
        expect(g.lead).toBe(140);
        expect(g.length).toBe(570);
        expect(g.topVisible && g.bottomVisible).toBe(true);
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
    expect(g.topVisible).toBe(false);
    expect(g.bottomVisible).toBe(true);
    expect(15 + g.markerX + g.offset).toBeCloseTo(252 + (100 + g.lead) * 0.01);
  });
  it('omits closed mouths and never draws a target on a collapsed lane', () => {
    const guide = { left: 30, right: 300, at: 500, x: 165, y: 180, binX: 165, binY: 601 };
    const single = guideLayout({ ...guide, bottomLaunch: false }, 15, 70, 360);
    expect(single.topVisible).toBe(true);
    expect(single.bottomVisible).toBe(false);
    const clipped = guideLayout(guide, 15, 650, 360);
    expect(clipped.topVisible || clipped.bottomVisible).toBe(false);
  });
});

describe('crit ribbon', () => {
  it('counts the actual opening volley, including extra hopper and Mitosis chips', () => {
    const input = { cabinet: STARTER_CABINET, seed: 5, placements: new Map(), x: 270, crit: true };
    expect(critLabel(simulateDrop(input).ledger)).toBe('Crit · 2 PLONKS');
    const fan = simulateDrop({ ...input, discs: 2, relics: ['goldNotchMitosis'] });
    expect(critLabel(fan.ledger)).toBe('Crit · 4 PLONKS');
  });
});
