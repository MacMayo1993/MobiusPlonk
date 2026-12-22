import { expect, it } from 'vitest';
import { createMusic, dropHeat, STEP, stepNotes, type MusicNote } from './music.ts';

const voices = (step: number, heat: number, tense = false) =>
  stepNotes(step, heat, tense).map((n) => n.voice);

it('adds layers as the drop heats up, and drops to a heartbeat for the last PLONK', () => {
  expect(voices(0, 0.1)).toEqual(['pad', 'pad']);
  expect(voices(0, 0.3)).toContain('bass');
  expect(voices(0, 0.3)).not.toContain('pluck');
  expect(voices(1, 0.7)).toEqual(['pluck', 'tick']);
  expect(new Set(voices(4, 1, true))).toEqual(new Set(['heart']));
  expect(dropHeat(0, 100, 0)).toBeLessThan(dropHeat(50, 100, 0));
  expect(dropHeat(50, 100, 0)).toBeLessThan(dropHeat(50, 100, 4));
  expect(dropHeat(1e9, 100, 9)).toBe(1);
});

it('books each step once, and picks up after a gap without a burst', () => {
  let now: number | null = 10;
  const booked: [MusicNote, number][] = [];
  const fades: number[] = [];
  const music = createMusic(
    () => now,
    (note, at) => booked.push([note, at]),
    (level) => fades.push(level),
  );
  music.tick();
  expect(booked).toHaveLength(0);
  music.start();
  music.tick();
  const first = booked.length;
  music.tick();
  expect(booked).toHaveLength(first);
  now = 60;
  music.setHeat(1);
  music.tick();
  const late = booked.slice(first).map(([, at]) => at);
  expect(Math.min(...late)).toBeGreaterThanOrEqual(60);
  expect(new Set(late).size).toBeLessThanOrEqual(Math.ceil(0.25 / STEP) + 1);
  now = null;
  const total = booked.length;
  music.tick();
  music.stop();
  now = 90;
  music.tick();
  expect(booked).toHaveLength(total);
  expect(fades).toEqual([1, 0]);
});
