import { expect, it } from 'vitest';
import { type LedgerEvent, START_TALLY } from '../core/index.ts';
import { createScoreTrace, scoreInk, SCORE_INKS } from './scoreTrace.ts';

const paid = { ops: [], cash: 0, after: START_TALLY };
const hit = (discId: number, pegId: number, tick: number, plain = false): LedgerEvent => ({
  ...paid,
  kind: 'contact',
  discId,
  pegId,
  tick,
  part: plain ? null : 'mint',
  face: 0,
  passed: false,
});

it('follows distinct sockets per chip across plain hits, with independent pulse, landing and fusion boundaries', () => {
  const trace = createScoreTrace();
  expect(trace.read(hit(0, 1, 1))?.depth).toBe(1);
  expect(trace.read(hit(1, 2, 2))?.depth).toBe(1);
  expect(trace.read(hit(0, 5, 3, true))).toBeUndefined();
  expect(
    trace.read({
      ...paid,
      kind: 'pulse',
      tick: 3,
      discId: 0,
      pegId: 9,
      sourcePegId: 1,
      part: 'mint',
      strengthMilli: 500,
    }),
  ).toBeUndefined();
  expect(trace.read(hit(0, 2, 4))).toEqual({ from: 1, depth: 2 });
  expect(trace.read(hit(0, 1, 5))).toBeUndefined();
  trace.read({ ...paid, kind: 'cross', discId: 0, tick: 7, from: 'left', face: 1, y: 300 });
  expect(trace.read(hit(0, 3, 8))).toEqual({ from: 7, depth: 3 });
  trace.read({
    ...paid,
    kind: 'relic',
    relic: 'violetFusion',
    discId: 0,
    tick: 9,
    fusion: { otherId: 1, face: 0, x: 1, y: 2 },
  });
  expect(trace.read(hit(0, 3, 10))?.depth).toBe(1);
  expect(trace.read(hit(1, 2, 10))?.depth).toBe(1);
  trace.read({ ...paid, kind: 'bin', discId: 0, tick: 11, row: 'top', face: 1, bin: 0, binOps: 0 });
  expect(trace.read(hit(0, 3, 12))?.depth).toBe(1);
});
it('uses score-popup inks for recorded payouts', () => {
  expect(scoreInk({ cash: 0, ops: [] })).toBeUndefined();
  expect(scoreInk({ cash: 0, ops: [{ kind: 'addChips', chips: 8 }] })).toBe(SCORE_INKS.chips);
  expect(scoreInk({ cash: 0, ops: [{ kind: 'mulMult', factorMilli: 1200 }] })).toBe(
    SCORE_INKS.factor,
  );
  expect(scoreInk({ cash: 0, ops: [{ kind: 'addMult', milli: 1250 }] })).toBe(SCORE_INKS.mult);
  expect(scoreInk({ cash: 0, ops: [{ kind: 'mulMult', factorMilli: 800 }] })).toBe(SCORE_INKS.loss);
  expect(scoreInk({ cash: 0, ops: [{ kind: 'addChips', chips: -4 }] })).toBe(SCORE_INKS.loss);
  expect(scoreInk({ cash: -2, ops: [] })).toBe(SCORE_INKS.loss);
  expect(scoreInk({ cash: 2, ops: [] })).toBe(SCORE_INKS.cash);
});
