import { expect, it } from 'vitest';
import { STARTER_CABINET as cabinet } from '../core/index.ts';
import { clearPathArt } from './plonkHistory.ts';

it('lifts the pen at rail crossings and same-face warps and draws siblings independently', () => {
  const art = clearPathArt(cabinet, 2, 786, [
    [
      [275, 88, 0, 0],
      [550, 240, 0, 0],
      [49, 240, 1, 1],
      [110, 210, 1, 0],
      [450, 180, 1, 1],
      [430, 68, 1, 0],
    ],
    [
      [275, 702, 1, 0],
      [315, 612, 1, 0],
    ],
  ]);
  expect(art).not.toContain('<circle');
  expect(art.match(/<path /g)).toHaveLength(3);
  expect(art).toContain('viewBox="46 2 508 786"');
  expect(art).toContain('d="M275 88L550 240"');
  expect(art).toContain('d="M49 240L110 210M450 180L430 68"');
  expect(art).toContain('d="M275 702L315 612"');
  expect(art).not.toContain('L49 240');
  expect(art).not.toContain('L450 180');
});

it('distinguishes all four faces on glass', () => {
  const colours = [0, 1, 2, 3].map((ink) => {
    const art = clearPathArt(cabinet, 2, 786, [
      [
        [260, 88, ink, 0],
        [270, 92, ink, 0],
      ],
    ]);
    return art.match(/<path [^>]*stroke="([^"]+)"/)?.[1];
  });
  expect(colours).not.toContain(undefined);
  expect(new Set(colours).size).toBe(4);
});
