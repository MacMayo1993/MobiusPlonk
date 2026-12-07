/**
 * Reading the gallery. The cards hang in an order the player chooses (RunState.relics, left to
 * right). When an event wakes several cards, they answer one at a time in the order the chip's
 * face reads the vitrine: a blue chip reads left to right, a red chip right to left. A drop's
 * settlement is read the way its last chip to land in a catcher reads.
 *
 * Order matters because answers compound: +0.40 mult then ×1.25 is not ×1.25 then +0.40.
 */

import type { Face } from '../events.ts';
import { applyOps, type ScoreOp, type Tally } from '../scoring.ts';

/** +1 reads the frames left to right (a blue chip); −1 reads them right to left (a red chip). */
export type ReadStep = 1 | -1;

export const readStep = (face: Face): ReadStep => (face === 0 ? 1 : -1);

/** Frame indices `0 … count − 1` in the order a chip of this face reads them. */
export function readingOrder(count: number, face: Face): number[] {
  const order = Array.from({ length: Math.max(0, count) }, (_, i) => i);
  return face === 0 ? order : order.reverse();
}

/** Where a card sits in the reading of one event. */
export interface Reading {
  /** The card's frame, counted from the left from 0. */
  readonly slot: number;
  readonly step: ReadStep;
  /** Cards in the gallery. */
  readonly count: number;
}

/** The frame read just before this one (left on blue, right on red), or null at the start. */
export const behind = (r: Reading): number | null => {
  const slot = r.slot - r.step;
  return slot >= 0 && slot < r.count ? slot : null;
};

/** The frame read just after this one (right on blue, left on red), or null at the end. */
export const ahead = (r: Reading): number | null => {
  const slot = r.slot + r.step;
  return slot >= 0 && slot < r.count ? slot : null;
};

export const readFirst = (r: Reading): boolean => behind(r) === null;
export const readLast = (r: Reading): boolean => ahead(r) === null;

/**
 * Move the card in frame `from` to frame `to`; the cards between slide over by one. Returns null
 * for a frame outside the gallery. Free and instant: it never touches cash, offers or undo.
 */
export function reorderGallery<T>(gallery: readonly T[], from: number, to: number): T[] | null {
  const n = gallery.length;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
  if (from < 0 || from >= n || to < 0 || to >= n) return null;
  const next = [...gallery];
  const [card] = next.splice(from, 1);
  next.splice(to, 0, card!);
  return next;
}

/**
 * Restore `previous` (a workshop undo snapshot) without undoing a rearrangement made since:
 * cards in both keep the current order, and a card only `previous` holds (one the undo brings
 * back) returns to the frame it had there.
 */
export function keepArrangement<T>(previous: readonly T[], current: readonly T[]): T[] {
  const kept = current.filter((card) => previous.includes(card));
  previous.forEach((card, i) => {
    if (!kept.includes(card)) kept.splice(Math.min(i, kept.length), 0, card);
  });
  return kept;
}

/** One card's answer to an event, as plain score operations (for tests and previews). */
export interface Answer {
  readonly ops: readonly ScoreOp[];
}

/**
 * The tally after a gallery answers one event in reading order. The simulation does the same,
 * card by card (sim/simulateDrop.ts `readGallery`); this pure form states the rule.
 */
export function readAnswers(tally: Tally, answers: readonly Answer[], face: Face): Tally {
  return readingOrder(answers.length, face).reduce(
    (t, slot) => applyOps(t, answers[slot]!.ops),
    tally,
  );
}
