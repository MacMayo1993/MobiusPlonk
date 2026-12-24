import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dailyRun } from '../core/index.ts';
import { createDaily, dailyShareText, dailyStreak, dayDate, dayNumber } from './daily.ts';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
});
const day = 4;
const board = dailyRun(day);

function finish(daily: ReturnType<typeof createDaily>, at = 400) {
  const live = daily.beginTilt(at);
  if (typeof live === 'string') throw new Error(live);
  return live.advance(Infinity, 0)!;
}

describe('one daily try', () => {
  it('keeps each drop and ends with one result, in its own save', () => {
    const daily = createDaily();
    daily.start(board);
    const payouts = [finish(daily), finish(daily), finish(daily)].map((r) => r.applied!.delta);
    const result = createDaily().result(day)!;
    expect(result.drops).toEqual(payouts);
    expect(result.score).toBe(daily.run()!.roundScore);
    expect(createDaily().resume(day)).toBeNull();
    expect(daily.beginTilt(400)).toBe('Not aiming');
    expect([...store.keys()]).toEqual(['mobius-plonk/daily/v1']);
  });

  it('settles a drop a reload cut short, with the steering it had', () => {
    const daily = createDaily();
    daily.start(board);
    const live = daily.beginTilt(400);
    if (typeof live === 'string') throw new Error(live);
    live.advance(40, 0);
    live.advance(160, 1000);
    daily.retrySave();
    const resumed = createDaily().resume(day)!;
    expect(resumed.dropsLeft).toBe(2);
    expect(resumed.roundScore).toBe(live.advance(Infinity, 0)!.state.roundScore);
  });

  it('closes yesterday’s unfinished try with what it scored', () => {
    const daily = createDaily();
    daily.start(board);
    const first = finish(daily);
    expect(daily.resume(day + 1)).toBeNull();
    expect(daily.result(day)).toMatchObject({ score: first.state.roundScore });
    expect(daily.result(day)!.drops).toHaveLength(1);
  });

  it('refuses a drop after another tab has moved on', () => {
    const daily = createDaily();
    daily.start(board);
    const other = createDaily();
    other.resume(day);
    finish(other);
    expect(daily.beginTilt(400)).toMatch(/another tab/);
  });

  it('keeps a refused save and stores it once the browser allows', () => {
    const daily = createDaily();
    daily.start(board);
    const set = window.localStorage.setItem;
    const fail = () => {
      throw new Error('full');
    };
    window.localStorage.setItem = fail;
    finish(daily);
    expect(daily.retrySave()).toBe(false);
    window.localStorage.setItem = set;
    expect(daily.retrySave()).toBe(true);
    expect(createDaily().resume(day)!.dropsLeft).toBe(2);

    finish(daily);
    window.localStorage.setItem = fail;
    finish(daily);
    // The finished result is known here, and reaches the save later.
    expect(daily.result(day)!.drops).toHaveLength(3);
    window.localStorage.setItem = set;
    expect(daily.retrySave()).toBe(true);
    expect(createDaily().result(day)).toEqual(daily.result(day));
  });

  it('reads damaged saves as empty', () => {
    store.set('mobius-plonk/daily/v1', '{"results":[{"day":1}],"board":7}');
    expect(createDaily().results()).toEqual([]);
    store.set('mobius-plonk/daily/v1', 'x');
    expect(createDaily().resume(day)).toBeNull();
  });
});

it('counts days by the player’s own calendar and streaks through yesterday', () => {
  expect(dayNumber(new Date(2026, 11, 24, 0, 1))).toBe(1);
  expect(dayNumber(new Date(2026, 11, 24, 23, 59))).toBe(1);
  expect(dayNumber(new Date(2027, 6, 1))).toBe(190);
  expect(dayDate(190).toISOString()).toMatch(/^2027-07-01/);
  const played = [2, 5, 6, 7].map((d) => ({ day: d, score: 1, goal: 1, drops: [1] }));
  expect([7, 8, 9].map((d) => dailyStreak(played, d))).toEqual([3, 3, 0]);
});

it('shares a result as short text', () => {
  const text = dailyShareText(
    { day: 9, score: 12_400, goal: 9000, drops: [9000, 1600, 0] },
    3,
    'u',
  );
  expect(text).toBe('PLÖNK Daily 9 · 12,400\n🟨🟦⬛ Goal beaten · 3 days in a row\nu');
});
