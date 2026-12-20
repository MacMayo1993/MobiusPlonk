import { afterEach, expect, it, vi } from 'vitest';
import { PAIR_IDS, STARTER_CABINET, START_TALLY, type LedgerEvent } from '../core/index.ts';
import { attacks, impactAccent } from './accents.ts';
import { createHaptics } from './haptics.ts';
import { createSound } from './sound.ts';
import { materialAttacks, vibrations } from './materials.ts';

const contact = {
  kind: 'contact',
  tick: 1,
  discId: 0,
  pegId: 3,
  face: 0,
  part: null,
  passed: false,
  ops: [],
  cash: 0,
  after: START_TALLY,
} as const satisfies LedgerEvent;
const hall = { ...contact, synergy: 'hall' } as const;

afterEach(() => vi.unstubAllGlobals());

it('gives each pair its own rhythm and aligns every note to a motor onset', () => {
  const patterns = PAIR_IDS.map((synergy) => {
    const cue = impactAccent({ ...contact, synergy })!;
    expect(cue.at.length).toBe(cue.degrees.length);
    expect(cue.at).toEqual(attacks(cue.pattern));
    return cue.pattern.join(',');
  });
  expect(new Set(patterns).size).toBe(PAIR_IDS.length);
  expect(materialAttacks.spring).toEqual([0, 0.064]);
  expect(materialAttacks.relic).toEqual([0, 0.034, 0.078]);
  expect(materialAttacks.glass).toEqual(attacks(vibrations.glass));
});
it('does not play a loss for a converted, pinned or guarded drain', () => {
  const rust = { ...contact, hazard: 'rustPeg', ops: [{ kind: 'addChips', chips: -12 }] } as const;
  const damage = impactAccent(rust)!;
  expect(damage.bend).toBeLessThan(1);
  expect(impactAccent({ ...rust, reversed: true })?.degrees).toEqual([4, 10]);
  expect(impactAccent({ ...rust, ops: [] })).toBe(impactAccent({ ...rust, reversed: true }));
  expect(impactAccent({ ...rust, guarded: true })).toBeNull();
  expect(impactAccent({ ...rust, passed: true })).toBeNull();
});

it('schedules audio and haptic strikes together, coalesces a burst and respects independent settings', () => {
  const starts: number[] = [];
  const vibrate = vi.fn(() => true);
  const param = {
    value: 0,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  const node = {
    connect: () => node,
    gain: param,
    pan: param,
    frequency: param,
    threshold: param,
    ratio: param,
    stop: vi.fn(),
    start: (time: number) => starts.push(time),
  };
  let now = 0;
  class Context {
    state = 'running';
    sampleRate = 1024;
    get currentTime() {
      return now;
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(1024) };
    }
    createGain() {
      return node;
    }
    createStereoPanner() {
      return node;
    }
    createDynamicsCompressor() {
      return node;
    }
    createOscillator() {
      return node;
    }
  }
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('performance', { now: () => now * 1000 });
  const prefs = { sound: true, haptics: true, reducedMotion: false, volume: 0.7 };
  const audio = createSound(STARTER_CABINET, prefs);
  const motor = createHaptics(STARTER_CABINET, prefs);
  audio.unlock();
  function hit() {
    audio.event(hall);
    motor.event(hall);
  }
  for (let i = 0; i < 30; i++) hit();
  expect(starts).toEqual([0, 0.048, 0.096]);
  expect(vibrate.mock.calls).toEqual([[[7, 41, 7, 41, 7]]]);
  // Reduced motion cuts the vibration to one pulse and leaves the sound whole.
  prefs.reducedMotion = true;
  now = 1;
  hit();
  expect(starts).toEqual([0, 0.048, 0.096, 1, 1.048, 1.096]);
  expect(vibrate).toHaveBeenLastCalledWith(7);
  prefs.sound = false;
  now = 2;
  audio.refresh();
  expect(param.setTargetAtTime).toHaveBeenLastCalledWith(0, 2, 0.02);
  hit();
  expect(starts).toHaveLength(6);
  expect(vibrate).toHaveBeenCalledTimes(3);
  prefs.haptics = false;
  prefs.sound = true;
  now = 3;
  audio.refresh();
  hit();
  expect(starts.slice(-3)).toEqual([3, 3.048, 3.096]);
  expect(vibrate).toHaveBeenCalledTimes(3);
});
