import { expect, it } from 'vitest';
import {
  STARTER_CABINET as cabinet,
  buildPegs,
  simulateDrop,
  startContract,
  type PartId,
} from '../core/index.ts';
import { traceJourneys } from './plonkHistory.ts';
import { pegMoments } from './pegMoments.ts';
import { roundContributions, resumeContributions } from './roundContributions.ts';
import { replayImpacts } from '../ui/replayImpacts.ts';
import { replayScenes } from '../ui/replayHighlights.ts';
import { journeyTimeline } from '../ui/plonkTrail.ts';

const parts: PartId[] = ['ouroboros', 'mobiusKnot', 'supernovaPeg', 'mobiusKnot', 'mint'];
const placements = new Map(buildPegs(cabinet).map(({ id }) => [id, parts[id % 5]!]));
const drop = simulateDrop({
  cabinet,
  seed: 7,
  x: 289,
  crit: true,
  placements,
  relics: ['savantEscher', 'savantMagritte', 'savantChirico', 'columnLedger'],
  ranks: [...placements.keys()].map((pegId) => ({ pegId, rank: 3 })),
  stamps: new Map([[3, 'euclidean']]),
});

it('links a credited hit to its reflection exactly once and plays its actual approach', () => {
  const journeys = traceJourneys(drop, 2);
  const map = pegMoments();
  map.add('7/1', journeys, false);
  const j = journeys.get(0)!;
  const replay = replayImpacts(j.stops);
  const best = replay.featured!;
  const stop = j.stops[best.index]!;
  expect(stop.link?.cards).toEqual(['columnLedger', 'savantChirico']);
  expect(stop.link?.gain).toBe(best.points);
  expect(best.points).toBe(2864511762);
  const match = map.find('synergy', stop.peg!)!;
  expect(match.journey).toBe(j);
  expect(match.index).toBe(best.index);
  expect(match.last).toBe(best.last);
  const time = journeyTimeline(j).stopTimes;
  const film = replayScenes(replay, time, false);
  const start = film.display[best.index]!;
  expect(film.sample(start + 240).row).toBe(best.index);
  expect(film.sample(start + 760).row).toBe(best.last);
  expect(film.sample(start + 240).row).toBe(best.index);
  expect(replayScenes(replay, time, true).scenes).toHaveLength(0);
  map.add('7/1', new Map(), false);
  expect(map.find('value', stop.peg!)?.index).toBe(best.index);
  map.add('7/2', new Map(), false);
  expect(map.find('value', stop.peg!)).toBeUndefined();
});

it('keeps gross losses when the same socket pays back, and restores level counts safely', () => {
  const run = startContract(7);
  const first = roundContributions(resumeContributions(null, run), run, drop, placements, false);
  const next = { ...run, stage: 2 as const, dropIndex: 1 };
  const carry = resumeContributions(JSON.parse(JSON.stringify(first)), next);
  expect(carry.pegLinks).toEqual(first.pegLinks);
  expect(Object.keys(carry.pegLinks!).length).toBeGreaterThan(0);
  for (const [id, count] of Object.entries(carry.pegLinks!))
    expect(count).toBeLessThanOrEqual(first.pegHits![Number(id)]!);
  const loss = roundContributions(carry, next, drop, placements, true);
  expect(Object.values(loss.pegPoints!).every((n) => !n)).toBe(true);
  expect(Object.values(loss.pegLosses!).some((n) => n > 0)).toBe(true);
  expect(resumeContributions({ ...first, pegLosses: { 1: -4 } }, next).pegLosses).toBeUndefined();
  expect(resumeContributions(first, { ...next, round: 2 }).pegLinks).toBeUndefined();
});

it('finds a real damaging contact even after the board has been swept', () => {
  const shot = simulateDrop({
    cabinet,
    seed: 5,
    x: 289,
    crit: true,
    placements: new Map([
      [3, 'furnace'],
      [11, 'furnace'],
    ]),
    hazards: new Map([[23, 'leechPeg']]),
  });
  const journeys = traceJourneys(shot, 1);
  const map = pegMoments();
  map.add('5/1', journeys, true);
  const loss = map.find('losses', 3)!;
  expect(loss.weight).toBeGreaterThan(0);
  expect(loss.journey.stops[loss.index]?.peg).toBe(3);
  expect(map.find('losses', 999)).toBeUndefined();
  map.clear();
  expect(map.find('losses', 3)).toBeUndefined();
});

it('opens the paid share of a deferred Supernova without crediting sibling sockets', () => {
  const journeys = traceJourneys(drop, 2);
  const map = pegMoments();
  map.add('7/1', journeys, false);
  const j = journeys.get(0)!;
  const landing = j.stops.findIndex((s) => s.allocations);
  const awards = j.stops[landing]!.allocations!;
  expect(awards).toHaveLength(3);
  expect(awards.reduce((sum, award) => sum + award.points, 0)).toBe(
    j.stops[landing]!.points - j.stops[landing - 1]!.points,
  );
  for (const { pegId, points } of awards) {
    expect(map.find('value', pegId)).toMatchObject({ index: landing, weight: points });
  }
});
