import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_CABINET, START_TALLY, type LedgerEvent } from '../core/index.ts';
import { createHaptics } from './haptics.ts';

const contact = {
  kind: 'contact',
  part: null,
  passed: false,
  tick: 1,
  discId: 0,
  pegId: 0,
  face: 0,
  ops: [],
  cash: 0,
  after: START_TALLY,
} as const satisfies LedgerEvent;
const bin = {
  kind: 'bin',
  row: 'bottom',
  bin: 0,
  binOps: 1,
  face: 0,
  tick: 2,
  discId: 0,
  ops: [],
  cash: 0,
  after: START_TALLY,
} as const satisfies LedgerEvent;

describe('phone impact feedback', () => {
  const vibrate = vi.fn(() => true);
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { vibrate });
    vi.stubGlobal('document', { hidden: false });
    vibrate.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('gives a valid lock priority over socket ticks, honoring mute and reduced motion', () => {
    const prefs = { haptics: true };
    const motor = createHaptics(STARTER_CABINET, prefs);
    motor.action('detent', false);
    motor.action('lock', false);
    motor.action('detent', false);
    vi.advanceTimersByTime(320);
    motor.action('forge', true);
    prefs.haptics = false;
    vi.advanceTimersByTime(400);
    motor.action('latch', false);
    expect(vibrate.mock.calls).toEqual([[6], [[6, 184, 18]], [[34, 32, 9]]]);
  });

  it('lets landings interrupt taps, then protects the knock and silence during a burst', () => {
    const motor = createHaptics(STARTER_CABINET, { haptics: true });
    motor.event(contact);
    motor.event(bin);
    for (let i = 0; i < 15; i++) {
      vi.advanceTimersByTime(8);
      motor.event(contact);
      motor.event(bin);
    }
    expect(vibrate.mock.calls).toEqual([[9], [[36, 26, 15]]]);
    vi.advanceTimersByTime(20);
    motor.event(contact);
    expect(vibrate).toHaveBeenLastCalledWith(9);
  });

  it('chooses the catcher on the correct row and gives a charged jackpot its own pattern', () => {
    const motor = createHaptics(STARTER_CABINET, { haptics: true });
    motor.event({ ...bin, bin: 2 }); // cash on the bottom
    vi.advanceTimersByTime(200);
    motor.event({ ...bin, bin: 2, row: 'top' }); // multiplier on the top
    vi.advanceTimersByTime(200);
    motor.event({ ...bin, bin: 1 });
    vi.advanceTimersByTime(200);
    motor.event({ ...bin, bin: 1, jackpotCollected: 200 });
    expect(vibrate.mock.calls).toEqual([
      [[15, 22, 15]],
      [[36, 26, 15]],
      [32],
      [[32, 30, 12, 22, 12]],
    ]);
  });

  it('ignores passes and remote pulses, and stops an active pattern even after disabling vibration', () => {
    const prefs = { haptics: true };
    const motor = createHaptics(STARTER_CABINET, prefs);
    motor.event({ ...contact, passed: true, stamp: 'renaissance', cash: 1 });
    motor.event({ ...contact, kind: 'pulse', sourcePegId: 1, strengthMilli: 1000 });
    expect(vibrate).not.toHaveBeenCalled();
    motor.event({ ...contact, stamp: 'renaissance', cash: 1 });
    prefs.haptics = false;
    motor.stop();
    motor.launch('crit');
    expect(vibrate.mock.calls).toEqual([[[9, 20, 9]], [0]]);
  });

  it('stays silent in a background tab and tolerates unavailable or denied vibration', () => {
    const motor = createHaptics(STARTER_CABINET, { haptics: true });
    vi.stubGlobal('document', { hidden: true });
    motor.launch(null);
    expect(vibrate).not.toHaveBeenCalled();
    vi.stubGlobal('document', { hidden: false });
    for (const api of [
      {},
      { vibrate: () => false },
      {
        vibrate: () => {
          throw new Error('blocked');
        },
      },
    ]) {
      vi.stubGlobal('navigator', api);
      expect(() => {
        motor.launch('crit');
        motor.stop();
      }).not.toThrow();
    }
  });
});

it('gives different materials and rare relics distinct patterns and honours mute', () => {
  const vibrate = vi.fn(() => true);
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('document', { hidden: false });
  try {
    for (const part of ['springCup', 'glassPeg', 'brassBumper', 'seamMagnet'] as const) {
      createHaptics(STARTER_CABINET, { haptics: true }).event({ ...contact, part });
      createHaptics(STARTER_CABINET, { haptics: false }).event({ ...contact, part });
    }
    createHaptics(STARTER_CABINET, { haptics: true }).event({
      ...contact,
      kind: 'relic',
      relic: 'savantMagritte',
    });
    expect(vibrate).toHaveBeenCalledTimes(5);
    expect(new Set(vibrate.mock.calls.map((p) => JSON.stringify(p))).size).toBe(5);
  } finally {
    vi.unstubAllGlobals();
  }
});
