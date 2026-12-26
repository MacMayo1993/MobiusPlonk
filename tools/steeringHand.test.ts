import { expect, it } from 'vitest';
import {
  AIM,
  createRng,
  startContract,
  STARTER_CABINET as cabinet,
  step,
} from '../src/core/index.ts';
import { HANDS, steeredLaunch, wantedLean } from './steeringHand.ts';

const state = startContract(7, cabinet);
const at = Math.round(AIM.span * 0.4);
const steer = (hand: Parameters<typeof steeredLaunch>[3], seed = 1) => {
  const rng = createRng(seed);
  return steeredLaunch(state, cabinet, at, hand, () => rng.next());
};

it('leans toward a catcher the PLONK can still reach', () => {
  const low = cabinet.binTop - 60;
  // Falling beside the ×4 at the right end, and rising beside the one at the left.
  expect(wantedLean(cabinet, [{ x: 440, y: low, up: false }])).toBeGreaterThan(0);
  expect(wantedLean(cabinet, [{ x: 160, y: cabinet.topBins!.bottom + 60, up: true }])).toBeLessThan(
    0,
  );
  expect(wantedLean(cabinet, [])).toBe(0);
});

it('rides the nearest rail while there is height left, then turns to the catchers', () => {
  const high = { x: 160, y: 200, up: false };
  expect(wantedLean(cabinet, [high], 'rails')).toBe(-1);
  expect(wantedLean(cabinet, [{ ...high, x: 440 }], 'rails')).toBe(1);
  const low = { x: 440, y: cabinet.binTop - 60, up: false };
  expect(wantedLean(cabinet, [low], 'rails')).toBe(wantedLean(cabinet, [low]));
});

it('plays the real drop: hands off matches a plain launch, and a hand repeats itself', () => {
  const plain = step(state, { type: 'launch', at }).drop!;
  const idle = steer({ ...HANDS.practiced, effort: 0 }).drop!;
  expect(idle.ledger).toEqual(plain.ledger);
  const rails = steer(HANDS.rails).drop!;
  expect(steer(HANDS.rails).drop!.ledger).toEqual(rails.ledger);
  expect(rails.ledger).not.toEqual(plain.ledger);
});
