import { expect, it } from 'vitest';
import { settle, type DropTally } from '../core/index.ts';
import { tallyLength, tallySteps, tallyWeight } from './tallySteps.ts';

const drop = (tally: DropTally, tax = 1000, points: readonly number[] = []) => ({
  finalTally: tally,
  settlement: settle(tally, tax),
  discScores: points.map((n, discId) => ({ discId, chips: n, multMilli: 1000, points: n })),
});
const texts = (steps: ReturnType<typeof tallySteps>) => steps.map((s) => `${s.text} ${s.label}`);

it('counts one PLONK as base times mult', () => {
  const steps = tallySteps(drop({ chips: 450, multMilli: 4300 }));
  expect(texts(steps)).toEqual(['450 base', '×4.30 mult']);
  expect(steps.map((s) => s.running)).toEqual([450, 1935]);
});

it('leaves out a mult of one', () => {
  expect(texts(tallySteps(drop({ chips: 80, multMilli: 1000 })))).toEqual(['80 base']);
});

it('adds several PLONKS with the best one last, gathering a crowd', () => {
  const few = tallySteps(
    drop({ chips: 600, multMilli: 1000, discCount: 3 }, 1000, [300, 100, 200]),
  );
  expect(few.map((s) => s.label)).toEqual(['PLONK 2', 'PLONK 3', 'PLONK 1']);
  expect(few.map((s) => s.running)).toEqual([100, 300, 600]);
  const points = [10, 20, 30, 40, 50, 60, 70, 80];
  const many = tallySteps(drop({ chips: 360, multMilli: 1000, discCount: 8 }, 1000, points));
  expect(many).toHaveLength(5);
  expect(many[0]).toMatchObject({ label: '4 PLONKS', running: 100 });
  expect(many.at(-1)!.running).toBe(360);
});

it('shows the mirror and the audit, and ends on the payout', () => {
  const steps = tallySteps(drop({ chips: 100, multMilli: 3000, mirrorFactor: 1500 }, 500));
  expect(texts(steps)).toEqual(['100 base', '×3.00 mult', '×1.5 mirror', '×0.5 audit']);
  expect(steps.map((s) => s.running)).toEqual([100, 300, 450, 225]);
});

it('has nothing to count for an empty drop', () => {
  expect(tallySteps(drop({ chips: 0, multMilli: 2000 }))).toEqual([]);
});

it('stays under a second and a half and is shorter for small or fast drops', () => {
  expect(tallyWeight(3000, 3000)).toBe(1);
  expect(tallyWeight(90_000, 3000)).toBe(1);
  expect(tallyWeight(0, 3000)).toBe(0);
  expect(tallyLength(1, false)).toBe(1500);
  expect(tallyLength(0, false)).toBe(700);
  expect(tallyLength(1, true)).toBeLessThan(700);
});
