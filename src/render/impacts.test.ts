import { expect, it, vi } from 'vitest';
import {
  PHYSICS,
  STARTER_CABINET as cabinet,
  simulateDrop,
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
