import { hazardApplied, type LedgerEvent, type Synergy } from '../core/index.ts';

/** A vibration pattern alternates on and off in milliseconds. The synth uses
 * those same attacks in seconds, including the silence between strikes. */
export function attacks(pattern: readonly number[]) {
  const offsets: number[] = [];
  let ms = 0;
  for (let i = 0; i < pattern.length; i++) {
    if (i % 2 === 0) offsets.push(ms / 1000);
    ms += pattern[i]!;
  }
  return offsets;
}

function rhythm(pattern: number[]) {
  return { pattern, at: attacks(pattern) };
}

// Crossings travel between speakers. The two ends of the seam, the launch
// meter and the different catchers share their timing with the motor.
export const rhythms = {
  cross: rhythm([18, 122, 32]),
  crit: rhythm([12, 22, 12, 22, 32]),
  nega: rhythm([43, 24, 12]),
  mult: rhythm([36, 26, 15]),
  cash: rhythm([15, 22, 15]),
  jackpot: rhythm([32, 30, 12, 22, 12]),
};

function accent(pattern: number[], degrees: number[], wave: OscillatorType = 'sine', bend = 1) {
  return { ...rhythm(pattern), degrees, wave, bend };
}

const pairs = {
  quasar: accent([10, 32, 12, 52, 24], [-3, 2, 10], 'sine', 1.22),
  slingshot: accent([18, 59, 10], [1, 8], 'triangle', 1.52),
  screenPrint: accent([9, 63, 9], [6, 6], 'triangle'),
  bloodline: accent([22, 44, 11], [-4, 1], 'triangle'),
  hall: accent([7, 41, 7, 41, 7], [9, 6, 9]),
  molten: accent([26, 29, 8, 36, 6], [-2, 5, 12], 'sine', 0.91),
} satisfies Record<Synergy, ReturnType<typeof accent>>;

const saved = accent([9, 52, 16], [4, 10]);
const rust = accent([14, 21, 12, 25, 7], [-2, -4, -6], 'sawtooth', 0.65);
const leech = accent([32, 38, 13], [-3, -6], 'triangle', 0.5);
const rift = accent([12, 23, 36], [0, -6], 'sine', 0.36);
const mechanism = accent([21, 37, 9], [-2, -5], 'triangle', 0.66);

export function impactAccent(event: LedgerEvent) {
  if (event.kind === 'guard') return saved;
  if (event.kind === 'house')
    return event.action === 'block' || event.action === 'hold' || event.action === 'tip'
      ? mechanism
      : null;
  if (event.kind !== 'contact' && event.kind !== 'transfer' && event.kind !== 'bandBounce')
    return null;
  if (event.synergy) return pairs[event.synergy];
  if (event.kind !== 'contact' || !event.hazard || event.guarded || event.passed) return null;
  if (event.reversed || event.quotientLinks?.length) return saved;
  if (event.hazard !== 'rustPeg' && event.hazard !== 'leechPeg' && event.hazard !== 'rift')
    return null;
  if (!hazardApplied(event)) return saved;
  return event.hazard === 'rustPeg' ? rust : event.hazard === 'leechPeg' ? leech : rift;
}
