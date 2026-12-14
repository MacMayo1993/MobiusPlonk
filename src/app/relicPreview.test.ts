import { expect, it } from 'vitest';
import {
  ALL_RELIC_IDS,
  STARTER_CABINET as cab,
  encodeRun,
  openPack,
  startContract,
  step,
  type RunState,
} from '../core/index.ts';
import { previewRelic, testLaunch } from './relicPreview.ts';

function workshop(): RunState {
  for (let seed = 1; seed < 200; seed++) {
    let run = startContract(seed);
    while (run.phase === 'aiming') run = step(run, { type: 'launch', at: 500 }).state;
    if (run.phase === 'workshop')
      return { ...run, cash: 100, placements: [{ pegId: 8, part: 'furnace', rank: 2 }] };
  }
  throw Error('No Workshop fixture');
}
it('compares both boards at the chosen release position without spending the price', () => {
  const run = workshop(),
    saved = encodeRun(run);
  for (const at of [0, 105, 438, 760, 1000]) {
    const sample = previewRelic(cab, run, 'redshift', 5, at)!;
    expect(sample.aim).toBe(at);
    expect(sample.current.drop).toEqual(testLaunch(cab, run, at)!.current.drop);
    expect(sample.fitted.drop).toEqual(
      testLaunch(cab, { ...run, cash: run.cash - 5, relics: [...run.relics, 'redshift'] }, at)!
        .current.drop,
    );
  }
  for (const at of [-1, 0.5, NaN, 1001])
    expect(previewRelic(cab, run, 'redshift', 5, at)).toBeNull();
  expect(encodeRun(run)).toBe(saved);
});
it('previews every relic without spending, mutating the board or changing the next drop', () => {
  const run = workshop(),
    saved = encodeRun(run);
  for (const id of ALL_RELIC_IDS) {
    const result = previewRelic(cab, run, id, 5)!;
    expect(result.current.active).not.toContain(id);
    expect(result.fitted.active).toContain(id);
    expect(result.fitted.drop.tracks.length).toBeGreaterThan(0);
    expect(result.current.drop.tracks.length).toBeGreaterThan(0);
    if (id === 'lodestone') expect([...result.fitted.highlights]).toEqual([8]);
    if (id === 'extraToken') expect(result.fitted.drops).toBeGreaterThan(result.current.drops);
  }
  expect(encodeRun(run)).toBe(saved);
});
it('keeps the open pack, gallery and undo history intact and matches the actual keep', () => {
  const run = step(workshop(), { type: 'buyPack', pack: 'relic' }).state;
  const saved = encodeRun(run);
  const chosen = step(run, { type: 'pickPack', pack: 'relic', index: 0 }).state;
  const id = chosen.relics.at(-1)!;
  const sample = previewRelic(cab, run, id, 0)!;
  const entered = step(chosen, { type: 'leaveWorkshop' }).state;
  const drop = step(entered, { type: 'launch', at: sample.aim }).drop!;
  expect(sample.fitted.drop.settlement).toEqual(drop.settlement);
  expect(sample.fitted.drop.tracks).toEqual(drop.tracks);
  expect(openPack(run.workshop!)).toBe('relic');
  expect(encodeRun(run)).toBe(saved);
  expect(previewRelic(cab, chosen, id, 0)).toBeNull();
});

it('test drops leave the loaded disc, wear, undo stack, cash and real launch untouched', () => {
  const run: RunState = {
    ...workshop(),
    loadedDisc: 'flywheel',
    placements: [{ part: 'glassPeg', pegId: 3 }],
  };
  const saved = encodeRun(run);
  const entered = step(run, { type: 'leaveWorkshop' }).state;
  for (const at of [0, 450, 970]) {
    const real = step(entered, { type: 'launch', at });
    const trial = testLaunch(cab, run, at)!.current;
    expect(trial.requested).toBe(real.applied!.requested);
    expect(trial.drop.ledger).toEqual(real.drop!.ledger);
    expect(trial.drop.stats).toEqual(real.drop!.stats);
    expect(encodeRun(run)).toBe(saved);
  }
  expect(testLaunch(cab, run, -1)).toBeNull();
  expect(testLaunch(cab, entered, 500)).toBeNull();
});

it('lets players change targets and try reserved stock on a disposable Workshop copy', () => {
  const sample = workshop();
  const before = encodeRun(sample);
  const band = previewRelic(cab, sample, 'rubberBand', 7, 400, {
    type: 'configure',
    id: 'rubberBand',
    values: [2, 3],
  })!;
  expect(band.fitted.choices.rubberBand).toEqual([2, 3]);
  expect(
    previewRelic(cab, sample, 'rubberBand', 7, 400, {
      type: 'configure',
      id: 'rubberBand',
      values: [2, 6],
    }),
  ).toBeNull();
  const stake = previewRelic(cab, sample, 'allIn', 7, 400, {
    type: 'configure',
    id: 'allIn',
    values: [8],
  })!;
  expect(
    stake.fitted.drop.ledger.find((e) => e.kind === 'relic' && e.relic === 'allIn'),
  ).toMatchObject({ cash: -8 });
  const pawn = previewRelic(cab, sample, 'pawnShop', 6, 400, {
    type: 'configure',
    id: 'pawnShop',
    values: [8],
  })!;
  expect(pawn.fitted.dealCash).toBe(4);
  expect(pawn.fitted.installed.has(8)).toBe(false);
  expect(pawn.current.installed.has(8)).toBe(true);
  expect(encodeRun(sample)).toBe(before);
});
