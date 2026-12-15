import { expect, it, vi } from 'vitest';
import {
  STARTER_CABINET as cab,
  encodeRun,
  step,
  startContract,
  previewPegLaunch,
  simulateDrop,
  EMPTY_BOARD,
  type RunState,
  type PartId,
} from '../core/index.ts';
import { pegTrial, trialResults, fittedLinks } from './pegTrials.ts';
import {
  loadContributions,
  resumeContributions,
  roundContributions,
} from './roundContributions.ts';

function stock(): RunState {
  const w = step(
    {
      ...startContract(5),
      cash: 45,
      stage: 3,
      roundScore: 3e9,
      placements: [{ pegId: 15, part: 'supernovaPeg' }],
      discRack: ['washer'],
      loadedDisc: 'washer',
    },
    { type: 'launch', at: 420 },
  ).state;
  return {
    ...w,
    discRack: ['washer'],
    loadedDisc: 'washer',
    workshop: {
      ...w.workshop!,
      shopOffers: [{ kind: 'part', part: 'blackHole', stamp: 'fractal' }],
    },
  };
}
it('uses the real stamped placement and shared practice streams without spending, saving or advancing the run', () => {
  const run = stock();
  const saved = encodeRun(run);
  const pending = step(run, { type: 'buyShopOffer', index: 0 }).state;
  const trial = pegTrial(cab, run, {
    id: 'blackHole',
    edition: 'fractal',
    price: pending.workshop!.pending!.price,
  })!;
  expect(trial.aims).toHaveLength(5);
  expect(trial.sorted[0]?.partners[0]?.effect).toBe('quasar');
  for (const slot of trial.sorted.slice(0, 2)) {
    const real = step(step(pending, { type: 'place', pegId: slot.pegId }).state, {
      type: 'leaveWorkshop',
    }).state;
    const sample = trial.measure(slot.pegId);
    for (const [i, at] of trial.aims.entries()) {
      expect(sample.sample(i).payout).toBe(previewPegLaunch(real, at, i)!.settlement.payout);
    }
  }
  expect(encodeRun(run)).toBe(saved);
  expect(trial.measure(null).sample(0)).toEqual(trial.measure(null).sample(0));
});
it('removes the whole old pair before finding links, and avoids duplicate anchors', () => {
  const before = new Map<number, PartId>([
    [9, 'rubberBandPeg'],
    [10, 'rubberBandPeg'],
    [3, 'springCup'],
  ]);
  expect(fittedLinks(cab, before, [9], 'springCup')).toEqual([]);
  const options = pegTrial(cab, stock(), { id: 'rubberBandPeg', price: 0 })!.options;
  expect(options[0]!.ids).toEqual([0, 1]);
  expect(options.find((o) => o.pegId === 1)).toBeUndefined();
});
it('reports median changes, individual wins and hit counts independently', () => {
  const rows = (values: number[]) => values.map((payout, i) => ({ payout, hit: i < 3 }));
  expect(trialResults(rows([800, 200, 100, 100, 100]), rows([100, 100, 110, 220, 999]))).toEqual({
    wins: 2,
    hits: 3,
    payout: 100,
    delta: -10,
  });
});
it('preserves all-stage score shares and idle pegs on reload and resets on level change', () => {
  const run = startContract(4);
  const parts = new Map<number, PartId>([
    [3, 'mint'],
    [71, 'glassPeg'],
  ]);
  const d = simulateDrop({ cabinet: cab, x: 302, seed: 1, placements: parts, memory: EMPTY_BOARD });
  const first = roundContributions(resumeContributions(null, run), run, d, parts, false);
  const earned = first.rows.find((r) => r.id === 'part:mint')!;
  expect(first.activity?.sockets[3]?.points).toBe(earned.points);
  expect(first.activity?.sockets[3]?.cash).toBe(earned.cash);
  expect(first.activity?.sockets[71]?.hits).toBe(0);
  const second = { ...run, stage: 2 as const, dropIndex: 1, roundScore: 0 };
  const next = roundContributions(
    resumeContributions(JSON.parse(JSON.stringify(first)), second),
    second,
    d,
    parts,
    false,
  );
  expect(next.activity!.total).toEqual(2 * d.settlement.payout);
  expect(next.activity!.sockets[3]!.points).toBe(2 * earned.points);
  expect(resumeContributions(next, { ...run, round: 2 }).activity).toBeUndefined();
  expect(
    resumeContributions(
      {
        ...first,
        activity: { total: 1, sockets: { 3: { part: 'mint', hits: -1, points: 7, cash: 0 } } },
      },
      second,
    ).activity,
  ).toBeUndefined();
});

it('suppresses a projected pair if the Collector takes either end next level', () => {
  const w = stock();
  const collector = { ...w, round: 3, workshop: { ...w.workshop!, nextRound: 4 } };
  const preview = pegTrial(cab, collector, { id: 'blackHole', price: 6 })!;
  expect(preview.options.some((o) => o.partners.length > 0)).toBe(false);
  expect(preview.measure(2).absent).toBe(true);
  expect(preview.measure(2).sample(0).hit).toBe(false);
});

it('restores socket totals through the browser storage reader and accepts earlier saves', () => {
  const state = stock();
  const data = {
    ...resumeContributions(null, state),
    activity: {
      total: state.roundScore,
      sockets: { 15: { part: 'supernovaPeg', cash: 0, hits: 3, points: 897 } },
    },
  };
  let saved = JSON.stringify(data);
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => (key === 'mobius-plonk/round-contributions/v1' ? saved : null),
    },
  });
  try {
    expect(loadContributions(state).activity).toEqual(data.activity);
    saved = JSON.stringify({ ...data, activity: undefined });
    expect(loadContributions(state).activity).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('recommends sockets that protect a forecast hazard without changing the live board', () => {
  const initial = stock();
  const run = { ...initial, workshop: { ...initial.workshop!, nextRound: 10 } };
  const before = encodeRun(run);
  for (const id of ['skeletonKeyPeg', 'gyroscopePeg', 'fastPassPeg'] as const) {
    const trial = pegTrial(cab, run, { id, price: 5 })!;
    expect(trial.sorted[0]!.protects.length, id).toBeGreaterThan(0);
    expect(trial.sorted.some((o) => !o.protects.length)).toBe(true);
  }
  expect(encodeRun(run)).toEqual(before);
});
