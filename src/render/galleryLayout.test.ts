import { describe, expect, it } from 'vitest';
import { cardPlace, galleryLayout, SHELF, type GalleryRoom } from './galleryLayout.ts';

const phone: GalleryRoom = {
  boardWidth: 5.8,
  shelfScale: 64,
  openScale: 64,
  spare: 1.9,
  viewport: 390,
  spread: true,
  slotHeight: 731,
  beside: 195,
};
const sideways: GalleryRoom = {
  ...phone,
  shelfScale: 31,
  openScale: 36,
  spare: 0,
  viewport: 844,
  slotHeight: 342,
  beside: 230,
};

describe('galleryLayout', () => {
  it('puts a shelf over the board on an upright phone, inside the screen', () => {
    const shelf = galleryLayout(phone);
    expect(shelf.kind).toBe('shelf');
    expect(shelf.height * 64).toBeGreaterThan(90);
    expect(shelf.width * 64).toBeLessThanOrEqual(390);
  });

  it('never asks for more than the old shelf when there is no room to spare', () => {
    expect(galleryLayout({ ...phone, spare: 0.4 }).height).toBe(SHELF.height);
  });

  it('spreads past a board that a short screen has narrowed, unless told to keep to it', () => {
    const short = { ...phone, shelfScale: 48, openScale: 56, spare: 0.4, viewport: 360 };
    expect(galleryLayout(short).width).toBeGreaterThan(short.boardWidth);
    expect(galleryLayout({ ...short, spread: false }).width).toBeLessThanOrEqual(short.boardWidth);
  });

  it('flanks the board on a sideways phone, clear of the board and the panels', () => {
    const sides = galleryLayout(sideways);
    if (sides.kind !== 'sides') throw new Error('expected columns');
    expect(sides.width * 36).toBeGreaterThan(80);
    expect((sides.x - sides.width / 2) * 36).toBeGreaterThan(5.8 * 18);
    expect((sides.x + sides.width / 2) * 36).toBeLessThan(230);
  });
});

describe('cardPlace', () => {
  for (const [name, room] of [
    ['shelf', phone],
    ['sides', sideways],
  ] as const)
    it.each([1, 2, 3, 4, 5, 6, 7])(`keeps %i cards apart and in bounds on the ${name}`, (count) => {
      const layout = galleryLayout(room);
      const places = Array.from({ length: count }, (_, i) => cardPlace(layout, i, count));
      places.forEach((a, i) => {
        expect(Math.abs(a.y) + a.height / 2).toBeLessThanOrEqual(layout.height / 2 + 1e-9);
        for (const b of places.slice(i + 1))
          expect(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
          ).toBe(true);
      });
    });

  it('reads left to right on the shelf, and down the left column first at the sides', () => {
    const shelf = galleryLayout(phone);
    expect(cardPlace(shelf, 0, 6).x).toBeLessThan(cardPlace(shelf, 1, 6).x);
    const sides = galleryLayout(sideways);
    const at = [0, 1, 2, 3, 4, 5].map((i) => cardPlace(sides, i, 6));
    expect(at.map((p) => Math.sign(p.x))).toEqual([-1, -1, -1, 1, 1, 1]);
    expect(at[0]!.y).toBeGreaterThan(at[1]!.y);
  });

  it('gives fewer cards more room', () => {
    const shelf = galleryLayout(phone);
    expect(cardPlace(shelf, 0, 2).width).toBeGreaterThan(cardPlace(shelf, 0, 6).width * 2);
    expect(cardPlace(shelf, 0, 2).wide).toBe(true);
    expect(cardPlace(shelf, 0, 6).wide).toBe(false);
  });
});
