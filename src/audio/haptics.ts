import type { LedgerEvent, MeterZoneKind } from '../core/index.ts';

/**
 * Phone vibration for a Contract drop, driven by ledger events like the sound beside it: a tap
 * for each peg strike, a heavier one for a part, a hard double knock for a hazard, a double
 * for a seam crossing, a long fade when a Rift ejects a disc, a thud for a landing. Uses the Vibration API, which Android
 * browsers have and iOS Safari does not; where it is missing every call does nothing. Browsers
 * only vibrate after the player has touched the page, which a drop always follows.
 *
 * Strikes are throttled: a busy drop would otherwise hold the motor on, and one long buzz reads
 * as nothing.
 */
export interface Haptics {
  event(event: LedgerEvent): void;
  /** The drop meter's verdict at launch. */
  launch(zone: MeterZoneKind | null): void;
  /** Stop any vibration now (a skip, leaving the screen). */
  stop(): void;
}

export interface HapticsPrefs {
  readonly haptics: boolean;
}

/** Shortest gap between two strike taps, in milliseconds. */
const STRIKE_GAP_MS = 55;

export function createHaptics(prefs: HapticsPrefs): Haptics {
  const vibrate = (pattern: number | number[]): void => {
    if (!prefs.haptics || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Some browsers throw when vibration is blocked; it is only ever a flourish.
    }
  };
  let lastStrike = -Infinity;
  const strike = (ms: number): void => {
    const now = performance.now();
    if (now - lastStrike < STRIKE_GAP_MS) return;
    lastStrike = now;
    vibrate(ms);
  };

  return {
    event(event) {
      switch (event.kind) {
        case 'contact':
          if (event.hazard) {
            // A hazard: a hard double knock that cuts through the strikes.
            lastStrike = performance.now() + 80;
            vibrate([40, 30, 40]);
          } else if (!event.passed) {
            strike(event.part ? 22 : 9);
          }
          break;
        case 'fling':
          strike(35);
          break;
        case 'eject':
          lastStrike = performance.now() + 300;
          vibrate([20, 20, 30, 20, 220]);
          break;
        case 'shatter':
          // The glass breaking: a crack and a scatter.
          lastStrike = performance.now() + 100;
          vibrate([30, 25, 12, 15, 12]);
          break;
        case 'split':
        case 'stitchRelease':
          strike(28);
          break;
        case 'cross':
          lastStrike = performance.now() + 120;
          vibrate([35, 50, 45]);
          break;
        case 'bin':
          lastStrike = performance.now();
          vibrate(30);
          break;
        default:
          break;
      }
    },
    launch(zone) {
      lastStrike = performance.now() + 150;
      if (zone === 'crit') vibrate([20, 40, 20, 40, 60]);
      else if (zone === 'red' || zone === 'void') vibrate(180);
      else vibrate(12);
    },
    stop() {
      vibrate(0);
    },
  };
}
