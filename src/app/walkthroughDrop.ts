import {
  STARTER_CABINET,
  chuteX,
  simulateDrop,
  startContract,
  type PartId,
} from '../core/index.ts';

// A single ordinary chip on the starter board. The seed crosses the left rail, then
// climbs through the Mint and Furnace sockets in that order before reaching the top.
export const walkthroughPegs: ReadonlyMap<number, PartId> = new Map([
  [16, 'mint'],
  [10, 'furnace'],
]);

export function walkthroughDrop() {
  return simulateDrop({
    cabinet: STARTER_CABINET,
    placements: walkthroughPegs,
    x: chuteX(STARTER_CABINET, 0),
    seed: 177,
  });
}

/** A disposable run for the player's timed shot, with the same two pegs as the example. */
export function walkthroughPractice() {
  return startContract(
    177,
    STARTER_CABINET,
    Array.from(walkthroughPegs, ([pegId, part]) => ({ pegId, part })),
  );
}
