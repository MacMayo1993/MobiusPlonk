import { describe, it, expect } from 'vitest';
import { Object3D, Vector3 } from 'three';
import { STARTER_CABINET as cabinet, simulateDrop, type RelicId } from '../core/index.ts';
import { createPassage } from '../render/fx/replayPassage.ts';
import { journeyTimeline } from '../ui/plonkTrail.ts';
import { dropMoment, momentClip, replayScenes } from '../ui/replayHighlights.ts';
import { replayImpacts, specialsPace } from '../ui/replayImpacts.ts';
import { traceJourneys } from './plonkHistory.ts';

function replay(relics: RelicId[] = ['savantGalton'], number = 1) {
  return traceJourneys(
    simulateDrop({
      cabinet,
      seed: 4,
      x: 289,
      placements: new Map([[3, 'furnace']]),
      relics,
      crit: true,
    }),
    number,
  );
}

describe('Replay highlights', () => {
  it('lights the fan in ledger order on a single physics tick, including on rewind', () => {
    const j = replay().get(2)!;
    const before = structuredClone(j);
    const timeline = journeyTimeline(j);
    const impacts = replayImpacts(j.stops);
    const story = replayScenes(impacts, timeline.stopTimes, false);
    const scene = story.scenes[0]!;
    const { start, duration, targets, index, at, last } = scene;
    expect(targets.map((t) => t.peg)).toEqual([2, 4, 9, 10]);
    expect(story.sample(start).row).toBe(index);
    for (const [n, target] of targets.entries()) {
      const ms = start + target.arrival * duration;
      expect(story.sample(ms - 0.01).row).toBe(index + n);
      expect(story.sample(ms)).toMatchObject({ row: index + n + 1, time: at });
      expect(j.stops[index + n + 1]?.peg).toBe(target.peg);
    }
    expect(story.sample(start + 0.95 * duration).row).toBe(last);
    expect(story.sample(story.duration)).toEqual({ time: timeline.duration });
    expect(story.sample(start).row).toBe(index);
    expect(specialsPace(impacts, timeline.stopTimes, story.scenes)(start, 200)).toBeCloseTo(
      start + 200,
    );
    expect(j).toEqual(before);
    const calm = replayScenes(impacts, timeline.stopTimes, true);
    expect(calm.scenes).toEqual([]);
    expect(calm.display).toEqual(timeline.stopTimes);
  });
  it('uses the departing face and score until the rail crossing finishes', () => {
    const j = replay([]).get(0)!;
    const timeline = journeyTimeline(j);
    const story = replayScenes(replayImpacts(j.stops), timeline.stopTimes, false);
    const { start, duration, index, at } = story.scenes.find((s) => s.crossing)!;
    const half = story.sample(start + duration / 2);
    expect(half.row).toBe(index - 1);
    expect(half.time).toBeLessThan(at);
    expect(half.cue?.progress).toBeCloseTo(0.5);
    expect(story.display[index]).toBe(start + duration);
    expect(story.sample(start + duration).time).toBeCloseTo(at);
    expect(story.sample(start + duration + 1).cue).toBeUndefined();
    expect(story.sample(start + duration / 2)).toEqual(half);
  });
  it('rides the half twist in both directions and arrives at the recorded sample', () => {
    const passage = createPassage();
    const coin = new Object3D();
    const a = new Vector3(2, -1, 0.1),
      b = new Vector3(-2, 1, 0.1);
    for (const face of [0, 1]) {
      passage.ride(a, b, 0, 1 - face, face, coin);
      expect(coin.position).toEqual(a);
      expect(coin.rotation.y).toBeCloseTo((1 - face) * Math.PI);
      passage.ride(a, b, 0.5, 1 - face, face, coin);
      expect(coin.position.z).toBeGreaterThan(a.z);
      expect(coin.rotation.y).toBeCloseTo(Math.PI / 2);
      passage.ride(a, b, 1, 1 - face, face, coin);
      expect(coin.position.distanceTo(b)).toBeLessThan(0.00001);
      expect(coin.rotation.y).toBeCloseTo(face * Math.PI);
      a.multiplyScalar(-1);
      b.multiplyScalar(-1);
    }
  });
  it('rides a straight join without turning the chip over', () => {
    const passage = createPassage();
    const coin = new Object3D();
    for (const t of [0, 0.5, 1]) {
      passage.ride(new Vector3(2, -1, 0.1), new Vector3(-2, -1, 0.1), t, 1, 1, coin);
      expect(coin.rotation.y).toBeCloseTo(Math.PI);
    }
  });
  it('ranks the complete hit across siblings, stays on this drop and holds its result', () => {
    const list = replay();
    const winning = list.get(2)!;
    const selected = list.get(1)!;
    const other = replay(['savantEscher', 'savantMagritte'], 2).get(2)!;
    const result = dropMoment([other, selected, winning], selected)!;
    expect(result.journey).toBe(winning);
    expect(result.points).toBe(8);
    const { index, last } = result;
    expect(last - index).toBe(4);
    expect(winning.stops[last]!.points - winning.stops[index - 1]!.points).toBe(result.points);
    const story = replayScenes(
      replayImpacts(winning.stops),
      journeyTimeline(winning).stopTimes,
      false,
    );
    const clip = momentClip(story, index, last, 0);
    expect(clip(0).time).toBeLessThan(story.display[index]!);
    expect(clip(1250).time).toBe(story.display[index]);
    expect(clip(4000)).toEqual(clip(3100));
    expect(clip(4000).row).toBe(last);
    expect(clip(4000).time).toBeLessThan(story.display[last + 1]!);
  });
  it('connects the signature to its actual parent contact or bin and the child opening', () => {
    for (const book of [replay(), replay(['savantEscher', 'savantMagritte'])]) {
      for (const child of book.values()) {
        if (!child.origin) continue;
        const source = book
          .get(child.origin.parent)!
          .stops.find((s) => s.spawn?.twin === child.score.discId)!;
        expect(source.spawn!.item).toBe(child.origin.item);
        expect(source.tick).toBe(child.stops[0]!.tick);
        if (child.origin.item === 'savantEscher') expect(source.bin).toBeDefined();
        else expect(source.peg).toBe(child.origin.peg);
      }
    }
  });
});
