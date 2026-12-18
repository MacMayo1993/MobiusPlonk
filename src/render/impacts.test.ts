import { expect, it, vi } from 'vitest';
import {
  PHYSICS,
  STARTER_CABINET as cabinet,
  simulateDrop,
  startLiveDrop,
  type LedgerEvent,
} from '../core/index.ts';
import { impactSeconds, landingCues } from './impacts.ts';
import { createPlayback } from './playback.ts';

const drop = simulateDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
const contact = drop.ledger.find((e) => e.kind === 'contact')!;
const bin = drop.ledger.find((e) => e.kind === 'bin')!;

it('reserves the pause for standout interactions', () => {
  expect(impactSeconds(contact, 0)).toBe(0);
  expect(impactSeconds({ ...contact, part: 'mint' }, 3)).toBe(0.038);
  expect(impactSeconds({ ...contact, part: 'mint', passed: true }, 3)).toBe(0);
  expect(impactSeconds({ ...contact, ops: [{ kind: 'mulMult', factorMilli: 2000 }] }, 0)).toBe(
    0.045,
  );
  expect(impactSeconds(bin, 0)).toBe(0);
  expect(impactSeconds({ ...bin, jackpotCollected: 30 }, 0)).toBe(0.05);
});

it('holds on the contact tick with no repeated events, then plays the same result', () => {
  const view = createPlayback({ sync: vi.fn() }, cabinet);
  const seen: LedgerEvent[] = [];
  const onFinish = vi.fn(),
    onBank = vi.fn();
  view.start(drop, {
    onFinish,
    onBank,
    onEvent: (e) => {
      seen.push(e);
      if (e === contact) view.holdImpact(0.05);
    },
  });
  view.update((contact.tick + 1) / PHYSICS.tickHz);
  expect(view.tick()).toBe(contact.tick);
  view.update(0.04);
  expect(view.tick()).toBe(contact.tick);
  expect(seen.at(-1)).toBe(contact);
  view.update(60);
  expect(seen).toEqual(drop.ledger);
  expect(onFinish).toHaveBeenCalledWith(drop);
  expect(onBank).toHaveBeenCalledExactlyOnceWith({ row: bin.row, bin: bin.bin, points: 1794 });
});

it('limits pauses to three per drop, respects cooldown, and skips without replaying deposits', () => {
  const view = createPlayback({ sync: vi.fn() }, cabinet);
  const onFinish = vi.fn(),
    onBank = vi.fn();
  view.start(drop, { onEvent: vi.fn(), onBank, onFinish });
  for (let i = 0; i < 3; i++) {
    const t = view.tick();
    view.holdImpact(0.05);
    view.update(0.05);
    expect(view.tick()).toBe(t);
    view.holdImpact(0.05);
    view.update(1);
    expect(view.tick()).toBeCloseTo(t + PHYSICS.tickHz);
  }
  view.holdImpact(0.05);
  view.update(0.05);
  expect(view.tick()).toBeCloseTo(3.05 * PHYSICS.tickHz);
  view.skip();
  expect(onBank).not.toHaveBeenCalled();
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(drop);
  view.setSpeed(4);
  view.start(drop, { onEvent: vi.fn(), onFinish, onBank });
  view.holdImpact(0.05);
  view.update(0.05);
  expect(view.tick()).toBeCloseTo(0.2 * PHYSICS.tickHz);
  view.update(60);
  expect(onBank).toHaveBeenCalledTimes(1);
});

it('transfers each sibling’s final score after personal catcher effects, before drop bonuses', () => {
  const pair = simulateDrop({ cabinet, seed: 2, x: 132, crit: true, placements: new Map() });
  const cues = landingCues(pair);
  expect([...cues.values()].map((v) => v.points).sort((a, b) => a - b)).toEqual([968, 1864]);
  const reward = { ...contact, tick: bin.tick, after: { chips: 100, multMilli: 3000 } };
  const global: LedgerEvent = { ...reward, global: true, after: { chips: 999, multMilli: 100000 } };
  const ledger = [bin, reward, global];
  const adjusted = landingCues({
    ...drop,
    ledger,
    discScores: [{ discId: bin.discId, ...reward.after, points: 300 }],
  });
  expect([...adjusted.keys()]).toEqual([reward]);
  expect(adjusted.get(reward)?.points).toBe(300);
});

it('runs live physics only as far as the playhead and sends each bank and event once', () => {
  let riding = false;
  const view = createPlayback({ sync: vi.fn() }, cabinet, () => riding);
  const live = startLiveDrop({ cabinet, seed: 2, x: 132, crit: true, placements: new Map() });
  const seen: LedgerEvent[] = [];
  const onFinish = vi.fn(),
    onBank = vi.fn();
  view.start(live, { onFinish, onBank, onEvent: (e) => seen.push(e) });
  view.update(0.1);
  expect(live.frame.ticks).toBe(12);
  riding = true;
  view.update(1);
  expect(live.frame.ticks).toBe(12);
  riding = false;
  view.holdImpact(0.05);
  view.update(0.04);
  expect(live.frame.ticks).toBe(12);
  for (let i = 0; i < 1000 && view.isPlaying(); i++) view.update(0.073);
  const done = live.advance(Infinity)!;
  expect(seen).toEqual(done.ledger);
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(done);
  const cues = landingCues(done);
  expect(onBank.mock.calls.map((c) => c[0])).toEqual(
    done.ledger.map((e) => cues.get(e)).filter(Boolean),
  );
});

it('holds an early landing of a live drop until it settles, and never holds a recorded one', () => {
  const view = createPlayback({ sync: vi.fn() }, cabinet);
  const live = startLiveDrop({ cabinet, seed: 2, x: 132, crit: true, placements: new Map() });
  const log: string[] = [];
  view.start(live, {
    onFinish: vi.fn(),
    onBank: () => log.push('bank'),
    onEvent: (e) => e.kind === 'bin' && log.push('bin'),
    onPending: (row, bin) => log.push(`pending ${row} ${bin}`),
    onSettle: () => log.push('settle'),
  });
  for (let i = 0; i < 1000 && view.isPlaying(); i++) view.update(0.073);
  const first = live.advance(Infinity)!.ledger.find((e) => e.kind === 'bin')!;
  // The first chip lands while the second still flies; the second lands after settling.
  expect(log.slice(0, 3)).toEqual(['bin', `pending ${first.row} ${first.bin}`, 'settle']);
  expect(log.filter((l) => l.startsWith('pending'))).toHaveLength(1);
  expect(log.filter((l) => l === 'settle')).toHaveLength(1);

  const recorded = createPlayback({ sync: vi.fn() }, cabinet);
  const onPending = vi.fn(),
    onSettle = vi.fn();
  recorded.start(drop, { onFinish: vi.fn(), onEvent: vi.fn(), onPending, onSettle });
  recorded.update(60);
  expect(onPending).not.toHaveBeenCalled();
  expect(onSettle).not.toHaveBeenCalled();
});

it('can Skip a live flight during lead-in or after steering without replaying deposits', () => {
  for (const time of [0, 1]) {
    const view = createPlayback({ sync: vi.fn() }, cabinet);
    const live = startLiveDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
    const onFinish = vi.fn(),
      onBank = vi.fn();
    view.start(
      { frame: live.frame, advance: (t) => live.advance(t, Number.isFinite(t) ? 90 : 0) },
      { onFinish, onEvent: vi.fn(), onBank },
      undefined,
      90,
    );
    view.update(time);
    const at = live.frame.ticks;
    view.skip();
    view.skip();
    const expected = startLiveDrop({ cabinet, seed: 1, x: 405, placements: new Map() });
    expected.advance(at, 90);
    expect(onFinish).toHaveBeenCalledExactlyOnceWith(expected.advance(Infinity));
    expect(onBank).not.toHaveBeenCalled();
  }
});

it.each([1, 4])(
  'buffers a neutral drop at %d× without early events or duplicate payout',
  (speed) => {
    const input = { cabinet, seed: 2, x: 132, crit: true, placements: new Map() };
    const expected = simulateDrop(input);
    const cues = landingCues(expected);
    for (const skip of [false, true]) {
      const player = createPlayback({ sync() {} }, cabinet);
      const live = startLiveDrop(input);
      const seen: LedgerEvent[] = [];
      const onBank = vi.fn(),
        onFinish = vi.fn();
      player.setSpeed(speed);
      player.start(
        { ...live, automatic: true },
        {
          onEvent: (e) => seen.push(e),
          onBank,
          onFinish,
        },
        undefined,
        90,
      );
      expect(live.frame.ticks).toBe(0);
      player.update(1 / 60);
      expect(live.frame.ticks).toBe(64);
      expect(player.tick()).toBeLessThan(0);
      expect(seen).toHaveLength(0);
      if (skip) player.skip();
      for (let i = 0; i < 5000 && player.isPlaying(); i++) {
        player.update(1 / 60);
        expect(seen.at(-1)?.tick ?? -Infinity).toBeLessThanOrEqual(player.tick());
      }
      player.skip();
      expect(seen).toEqual(expected.ledger);
      expect(onFinish).toHaveBeenCalledExactlyOnceWith(expected);
      expect(onBank.mock.calls.map((c) => c[0])).toEqual(
        skip ? [] : expected.ledger.map((e) => cues.get(e)).filter(Boolean),
      );
    }
  },
);
